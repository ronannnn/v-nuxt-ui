import type {
  FlowLaneGraphData,
  FlowLaneNode,
  FlowLaneStatus,
  FlowTimeMarker,
  FlowTimeMarkerKind
} from '../types/flowLane'

export type FlowIndexedItem
  = | (FlowLaneNode & { isTimeMarker?: false })
    | (FlowTimeMarker & { isTimeMarker: true, y: number })

export interface FlowLaneIndex {
  map: Record<string, FlowIndexedItem>
  nodes: FlowLaneNode[]
  timeMarkers: FlowTimeMarker[]
  nexts: Record<string, string[]>
  laneColorMap: Record<string, string>
  partyCounts: Record<string, number>
}

export interface FlowFocusState {
  focusItem: FlowIndexedItem | null
  preSet: Set<string>
  nxtSet: Set<string>
  isPartySpotlight: boolean
}

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

export const isFlowStatusDone = (status: FlowLaneStatus): boolean => status === 'done'

function collectAllFlowNodes(data: FlowLaneGraphData): FlowLaneNode[] {
  return [
    data.root,
    ...data.lanes.flatMap(lane => lane.nodes),
    ...(data.gateNode ? [data.gateNode] : []),
    ...(data.trunkNodes ?? []),
    ...(data.extraNodes ?? [])
  ]
}

export function buildFlowLaneIndex(data: FlowLaneGraphData): FlowLaneIndex {
  const nodes = collectAllFlowNodes(data)
  const timeMarkers = data.timeMarkers ?? []
  const map: Record<string, FlowIndexedItem> = {}
  const nexts: Record<string, string[]> = {}
  const laneColorMap = Object.fromEntries(data.lanes.map(lane => [lane.id, lane.color]))

  const pushNext = (fromId: string, toId: string) => {
    if (!fromId || !toId) return
    const list = nexts[fromId] ?? (nexts[fromId] = [])
    if (!list.includes(toId)) list.push(toId)
  }

  for (const node of nodes) {
    map[node.id] = { ...node, isTimeMarker: false }
    for (const prereqId of node.prereqs ?? []) pushNext(prereqId, node.id)
  }
  for (const marker of timeMarkers) {
    map[marker.id] = { ...marker, isTimeMarker: true, y: 0 }
    for (const targetId of marker.targets ?? []) pushNext(marker.id, targetId)
  }
  for (const [fromId, toId] of data.edges ?? []) pushNext(fromId, toId)

  const partyCounts: Record<string, number> = { all: nodes.length + timeMarkers.length }
  const tallyParties = (list: Array<{ parties?: string[] }>) => {
    for (const item of list) {
      for (const pid of item.parties ?? []) partyCounts[pid] = (partyCounts[pid] ?? 0) + 1
    }
  }
  for (const party of data.parties ?? []) if (party.id !== 'all') partyCounts[party.id] = 0
  tallyParties(nodes)
  tallyParties(timeMarkers)
  return { map, nodes, timeMarkers, nexts, laneColorMap, partyCounts }
}

export function resolveFlowFocusState(index: FlowLaneIndex, pinnedId: string, activeParty: string): FlowFocusState {
  const focusItem = pinnedId ? (index.map[pinnedId] ?? null) : null
  return {
    focusItem,
    preSet: new Set<string>(focusItem && !focusItem.isTimeMarker ? (focusItem.prereqs ?? []) : []),
    nxtSet: new Set<string>(focusItem ? (index.nexts[focusItem.id] ?? []) : []),
    isPartySpotlight: !focusItem && Boolean(activeParty) && activeParty !== 'all'
  }
}

function parseIsoDayMs(iso: string): number {
  const parts = iso.split('-').map(Number)
  return parts.length !== 3 || parts.some(Number.isNaN) ? Date.UTC(2026, 11, 12) : Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!)
}

const formatShortUtcMd = (utcMs: number) => {
  const d = new Date(utcMs)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
}

/**
 * Parse a Chinese/English flow timeLabel like '实 12-16 06:40', '箱5逼近12-20', or '红线 12-30'
 * into a UTC millisecond timestamp anchored near `referenceStartMs`.
 */
export function parseFlowTimeLabelMs(timeLabel: string | undefined, referenceStartMs: number): number | null {
  if (!timeLabel) return null
  const match = timeLabel.match(/(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/)
  if (!match) return null
  const month = Number(match[1])
  const day = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const hour = match[3] ? Math.min(23, Math.max(0, Number(match[3]))) : 12
  const minute = match[4] ? Math.min(59, Math.max(0, Number(match[4]))) : 0
  const refDate = new Date(referenceStartMs)
  const year = refDate.getUTCMonth() + 1 >= 11 && month <= 2 ? refDate.getUTCFullYear() + 1 : refDate.getUTCFullYear()
  return Date.UTC(year, month - 1, day, hour, minute)
}

function resolveFlowTimestamps(
  data: FlowLaneGraphData,
  allNodes: FlowLaneNode[],
  allMarkers: FlowTimeMarker[],
  cfgStartMs: number,
  cfgEndMs: number,
  undatedStepMs: number = 8 * HOUR_MS
): { nodeTimeMs: Record<string, number>, markerTimeMs: Record<string, number>, empMinMs: number, empMaxMs: number } {
  const nodeTimeMs: Record<string, number> = {}
  const markerTimeMs: Record<string, number> = {}

  for (const node of allNodes) {
    const parsed = parseFlowTimeLabelMs(node.timeLabel, cfgStartMs)
    if (parsed !== null) nodeTimeMs[node.id] = parsed
  }
  for (const marker of allMarkers) {
    const parsed = parseFlowTimeLabelMs(marker.timeLabel, cfgStartMs)
    if (parsed !== null) markerTimeMs[marker.id] = parsed
  }

  const parsedValues = [...Object.values(nodeTimeMs), ...Object.values(markerTimeMs)]
  const empMinMs = parsedValues.length ? Math.min(...parsedValues) : cfgStartMs + 2 * DAY_MS
  const empMaxMs = parsedValues.length ? Math.max(...parsedValues) : cfgEndMs

  for (let pass = 0; pass < 6; pass++) {
    for (const node of allNodes) {
      if (nodeTimeMs[node.id] !== undefined) continue
      const prereqTimes = (node.prereqs ?? []).map(pid => nodeTimeMs[pid] ?? markerTimeMs[pid]).filter((val): val is number => val !== undefined)
      if (prereqTimes.length > 0) nodeTimeMs[node.id] = Math.max(...prereqTimes) + undatedStepMs
    }
  }

  const viewW = Math.max(1, data.viewWidth ?? 1)
  const spanMs = Math.max(DAY_MS, empMaxMs - empMinMs)
  const fillUndated = <T extends { id: string, x?: number }>(list: T[], store: Record<string, number>) => {
    list.forEach((item, idx) => {
      if (store[item.id] === undefined) {
        const rawRatio = item.x !== undefined ? item.x / viewW : idx / Math.max(1, list.length - 1)
        store[item.id] = empMinMs + Math.min(1, Math.max(0, rawRatio)) * spanMs
      }
    })
  }
  fillUndated(allNodes, nodeTimeMs)
  fillUndated(allMarkers, markerTimeMs)

  return { nodeTimeMs, markerTimeMs, empMinMs, empMaxMs }
}

const MILESTONE_COLOR_VAR: Record<FlowTimeMarkerKind, string> = {
  schedule: 'var(--fl-ms-schedule)',
  deadline: 'var(--fl-ms-deadline)',
  reminder: 'var(--fl-ms-reminder)',
  redline: 'var(--fl-ms-redline)'
}

function formatGitShortTime(timeLabel: string | undefined, utcMs: number): string {
  if (!timeLabel) return formatShortUtcMd(utcMs)
  return timeLabel.startsWith('实 ') ? timeLabel.slice(2) : timeLabel
}

function detectSideBranchIds(
  visibleNodes: FlowLaneNode[],
  declOrder: Map<string, number>
): Set<string> {
  const visibleNodeMap = new Map(visibleNodes.map(n => [n.id, n]))
  const sameLaneChildren = new Map<string, FlowLaneNode[]>()
  for (const node of visibleNodes) {
    for (const pid of node.prereqs ?? []) {
      const parent = visibleNodeMap.get(pid)
      if (!parent || parent.lane !== node.lane) continue
      const list = sameLaneChildren.get(pid) ?? []
      list.push(node)
      sameLaneChildren.set(pid, list)
    }
  }

  const sideBranchIds = new Set<string>()
  for (const children of sameLaneChildren.values()) {
    if (children.length <= 1) continue
    const childIds = new Set(children.map(c => c.id))
    const scored = [...children].sort((a, b) => {
      const aFeedsSibling = children.some(other => other.id !== a.id && (other.prereqs ?? []).includes(a.id)) ? 1 : 0
      const bFeedsSibling = children.some(other => other.id !== b.id && (other.prereqs ?? []).includes(b.id)) ? 1 : 0
      if (aFeedsSibling !== bFeedsSibling) return aFeedsSibling - bFeedsSibling
      const aScore = (a.status === 'untriggered' ? 2 : 0) + (a.status === 'blocked' ? 1 : 0)
      const bScore = (b.status === 'untriggered' ? 2 : 0) + (b.status === 'blocked' ? 1 : 0)
      if (aScore !== bScore) return aScore - bScore
      return (declOrder.get(a.id) ?? 0) - (declOrder.get(b.id) ?? 0)
    })
    for (let i = 1; i < scored.length; i++) {
      if (childIds.has(scored[i]!.id)) sideBranchIds.add(scored[i]!.id)
    }
  }
  return sideBranchIds
}

export type FlowActionSeverity = 'blocked' | 'redline' | 'active' | 'waiting' | 'ready'

export interface FlowBlockerSummary {
  id: string
  title: string
  laneName: string
  color: string
  role: string
  subtitle: string
  risk?: string
  isTimeMarker: boolean
  impactTitles: string[]
}

export interface FlowNextActionItem {
  id: string
  severity: FlowActionSeverity
  role: string
  laneName: string
  title: string
  summary: string
  impactTitle?: string
  color: string
}

export interface FlowActionPlan {
  health: 'blocked' | 'at_risk' | 'active' | 'done'
  headline: string
  subheadline: string
  blockers: FlowBlockerSummary[]
  nextActions: FlowNextActionItem[]
  primaryTargetId: string
}

export interface FlowMatrixGraphOptions {
  canvasWidth?: number
  hideUntriggered?: boolean
  showMilestones?: boolean
  collapsedStages?: string[]
  autoFoldCompletedStages?: boolean
  isZh?: boolean
}

export interface FlowMatrixColumn {
  id: string
  kind: 'time' | 'lane'
  colIndex: number
  name: string
  color: string
  x1: number
  x2: number
  width: number
  spineX: number
  totalCount: number
  doneCount: number
  blockedCount: number
  activeCount: number
}

export interface FlowMatrixStageBand {
  id: string
  index: number
  name: string
  y: number
  headerHeight: number
  bodyHeight: number
  status: 'done' | 'blocked' | 'in_progress' | 'pending'
  doneCount: number
  totalCount: number
  blockedCount: number
  isCollapsed: boolean
  itemIds: string[]
  timeRangeLabel: string
  collapsedAnchors: Array<{ dotX: number, color: string }>
}

export interface FlowMatrixNode {
  id: string
  kind: 'node' | 'milestone'
  stageId: string
  colIndex: number
  isTrunkSpan: boolean
  isSideBranch: boolean
  laneId: string
  laneName: string
  color: string
  dotX: number
  dotY: number
  cardX: number
  cardY: number
  cardW: number
  cardH: number
  title: string
  subtitle: string
  timeLabel: string
  shortTime: string
  status: FlowLaneStatus
  statusLabel?: string
  isGate?: boolean
  markerKind?: FlowTimeMarkerKind
  parties: string[]
  role?: string
  node?: FlowLaneNode
  marker?: FlowTimeMarker
}

export interface FlowMatrixEdge {
  key: string
  fromId: string
  toId: string
  x1: number
  y1: number
  x2: number
  y2: number
  path: string
  color: string
  dashed: boolean
  isCrossLane: boolean
  isMilestoneTrigger: boolean
}

export interface FlowMatrixSpine {
  id: string
  kind: 'time' | 'lane'
  x: number
  y1: number
  y2: number
  color: string
}

export interface FlowMatrixGraph {
  columns: FlowMatrixColumn[]
  stages: FlowMatrixStageBand[]
  nodes: FlowMatrixNode[]
  edges: FlowMatrixEdge[]
  spines: FlowMatrixSpine[]
  totalWidth: number
  maxWidth: number
  totalHeight: number
  untriggeredCount: number
  milestoneCount: number
  totalNodesCount: number
  doneNodesCount: number
  blockedNodesCount: number
  defaultFocusId: string
  collapsibleStageIds: string[]
}

const MATRIX_STAGE_H = 30
const MATRIX_ROW_H = 68
const MATRIX_CARD_H = 48
const MATRIX_CARD_Y_OFFSET = 10
const MATRIX_STAGE_PAD_B = 12

function collectImpactTitles(idx: FlowLaneIndex, sourceId: string): string[] {
  const result: string[] = []
  for (const nextId of idx.nexts[sourceId] ?? []) {
    const next = idx.map[nextId]
    if (!next || next.isTimeMarker || next.status === 'done' || next.status === 'untriggered') continue
    if (!result.includes(next.title)) result.push(next.title)
  }
  return result
}

export function analyzeFlowActionPlan(
  data: FlowLaneGraphData,
  index?: FlowLaneIndex,
  isZh: boolean = true
): FlowActionPlan {
  const idx = index ?? buildFlowLaneIndex(data)
  const laneMap = Object.fromEntries(data.lanes.map(lane => [lane.id, lane]))
  const relevantNodes = idx.nodes.filter(node => node.status !== 'untriggered')
  const blockedNodes = relevantNodes.filter(node => node.status === 'blocked')
  const activeRedlines = idx.timeMarkers.filter(
    marker => marker.kind === 'redline' && (marker.status === 'blocked' || marker.status === 'in_progress')
  )

  const pushBlocker = (id: string, title: string, laneName: string, color: string, role: string, subtitle: string, isTimeMarker: boolean, risk?: string) => {
    blockers.push({ id, title, laneName, color, role, subtitle, risk, isTimeMarker, impactTitles: collectImpactTitles(idx, id) })
  }
  const blockers: FlowBlockerSummary[] = []
  for (const node of blockedNodes) {
    const lane = laneMap[node.lane]
    pushBlocker(node.id, node.title, node.laneName || lane?.name || (isZh ? '主干交付' : 'Gate & delivery'), lane?.color ?? 'var(--fl-error-color)', node.role || (isZh ? '经办岗' : 'Owner'), node.subtitle || '', false, node.risk)
  }
  for (const marker of activeRedlines.filter(m => m.status === 'blocked')) {
    pushBlocker(marker.id, marker.title, isZh ? '时效红线' : 'Redline', 'var(--fl-ms-redline)', isZh ? '风控预警' : 'Risk control', marker.timeLabel, true, marker.output || marker.risk)
  }

  const nextActions: FlowNextActionItem[] = []
  const seenIds = new Set<string>()
  const pushAction = (item: FlowNextActionItem) => {
    if (seenIds.has(item.id) || nextActions.length >= 4) return
    seenIds.add(item.id)
    nextActions.push(item)
  }

  for (const blk of blockers) {
    const impact = blk.impactTitles[0]
    pushAction({
      id: blk.id,
      severity: blk.isTimeMarker ? 'redline' : 'blocked',
      role: blk.role,
      laneName: blk.laneName,
      title: blk.title,
      summary: blk.isTimeMarker
        ? (isZh ? `加急处理红线「${blk.title}」(${blk.subtitle})` : `Resolve redline "${blk.title}" (${blk.subtitle})`)
        : (isZh
            ? `解除「${blk.title}」阻断${impact ? `，解锁「${impact}」` : ''}`
            : `Clear blocker "${blk.title}"${impact ? ` to unblock "${impact}"` : ''}`),
      impactTitle: impact,
      color: blk.color
    })
  }

  for (const marker of activeRedlines.filter(m => m.status === 'in_progress')) {
    const impact = collectImpactTitles(idx, marker.id)[0]
    pushAction({
      id: marker.id,
      severity: 'redline',
      role: isZh ? '时效盯防' : 'Deadline watch',
      laneName: isZh ? '重要时间线' : 'Key timeline',
      title: marker.title,
      summary: isZh ? `盯紧红线「${marker.title}」(${marker.timeLabel})` : `Monitor "${marker.title}" (${marker.timeLabel})`,
      impactTitle: impact,
      color: 'var(--fl-ms-redline)'
    })
  }

  const blockedSet = new Set(blockedNodes.map(n => n.id))
  const frontierActive = relevantNodes.filter(n => n.status === 'in_progress' || n.status === 'waiting')
  const nonStarvedActive = frontierActive.filter(
    node => !(node.prereqs ?? []).some(pid => blockedSet.has(pid))
  )
  const orderedActive = nonStarvedActive.length > 0 ? nonStarvedActive : frontierActive

  for (const node of orderedActive) {
    const lane = laneMap[node.lane]
    const laneName = node.laneName || lane?.name || (isZh ? '主干交付' : 'Gate & delivery')
    const actionVerb = node.status === 'waiting'
      ? (isZh ? '跟进确认' : 'Follow up')
      : (isZh ? '推进完成' : 'Complete')
    pushAction({
      id: node.id,
      severity: node.status === 'waiting' ? 'waiting' : 'active',
      role: node.role || laneName,
      laneName,
      title: node.title,
      summary: isZh
        ? `${actionVerb}「${node.title}」${node.subtitle ? `（${node.subtitle}）` : ''}`
        : `${actionVerb} "${node.title}"`,
      color: lane?.color ?? 'var(--fl-trunk-color)'
    })
  }

  for (const node of relevantNodes) {
    if (node.status !== 'pending') continue
    const prereqs = (node.prereqs ?? []).map(pid => idx.map[pid]).filter((p): p is FlowIndexedItem => Boolean(p))
    if (prereqs.length > 0 && prereqs.every(p => isFlowStatusDone(p.status))) {
      const lane = laneMap[node.lane]
      const laneName = node.laneName || lane?.name || (isZh ? '主干交付' : 'Gate & delivery')
      pushAction({
        id: node.id,
        severity: 'ready',
        role: node.role || laneName,
        laneName,
        title: node.title,
        summary: isZh ? `前置已齐，可启动「${node.title}」` : `Ready to start "${node.title}"`,
        color: lane?.color ?? 'var(--fl-trunk-color)'
      })
    }
  }

  const hasAllDone = relevantNodes.length > 0 && relevantNodes.every(n => isFlowStatusDone(n.status))
  const health: FlowActionPlan['health'] = blockedNodes.length > 0 || blockers.length > 0
    ? 'blocked'
    : activeRedlines.length > 0
      ? 'at_risk'
      : hasAllDone
        ? 'done'
        : 'active'

  const primaryBlocker = blockers[0]
  const primaryNext = nextActions[0]
  const headline = health === 'blocked' && primaryBlocker
    ? (isZh
        ? `当前卡在「${primaryBlocker.title}」${primaryBlocker.impactTitles[0] ? ` · 影响「${primaryBlocker.impactTitles[0]}」` : ''}`
        : `Blocked at "${primaryBlocker.title}"`)
    : health === 'at_risk' && primaryNext
      ? (isZh ? `时效预警：${primaryNext.summary}` : primaryNext.summary)
      : health === 'done'
        ? (isZh ? '全流程环节已闭环办结，可转入归档或财务复核' : 'All workflow steps completed')
        : primaryNext
          ? (isZh ? `当前焦点：${primaryNext.summary}` : primaryNext.summary)
          : (isZh ? '流程正常推进中' : 'Workflow progressing')

  const doneCount = relevantNodes.filter(n => isFlowStatusDone(n.status)).length
  const subheadline = isZh
    ? `已完成 ${doneCount}/${relevantNodes.length} 步${blockers.length ? ` · ${blockers.length} 处异常阻断待解除` : ''}`
    : `${doneCount}/${relevantNodes.length} steps complete`

  return {
    health,
    headline,
    subheadline,
    blockers,
    nextActions,
    primaryTargetId: primaryBlocker?.id ?? primaryNext?.id ?? relevantNodes[relevantNodes.length - 1]?.id ?? ''
  }
}

interface MatrixEdgeAnchor {
  dotX: number
  dotY: number
  cardLeft: number
  cardRight: number
  cardTop: number
  cardBottom: number
  stageId: string
  colIndex: number
  colX1: number
  colX2: number
  colWidth: number
  isTrunkSpan: boolean
  isSideBranch: boolean
  isCollapsed: boolean
  isMilestone: boolean
  color: string
}

function buildMatrixEdgePath(
  from: MatrixEdgeAnchor,
  to: MatrixEdgeAnchor,
  mode: 'straight' | 'fork' | 'merge',
  bypassGutterX: number | null
): string {
  const x1 = from.dotX
  const y1 = from.isCollapsed || from.isMilestone ? from.dotY : from.cardBottom
  const x2 = to.dotX
  const y2 = to.isCollapsed ? to.dotY : to.cardTop

  // Smooth cubic Bezier bypass curve comfortably clear of intermediate cards in the same column
  if (bypassGutterX !== null) {
    const gx = Math.round(bypassGutterX)
    const exitY = Math.min(y1 + 20, Math.round(y1 + (y2 - y1) * 0.28))
    const enterY = Math.max(y2 - 20, Math.round(y2 - (y2 - y1) * 0.28))
    if (enterY > exitY + 8) {
      const c1y = Math.round(y1 + (exitY - y1) * 0.65)
      const c2y = Math.round(enterY + (y2 - enterY) * 0.35)
      return `M ${x1} ${y1} C ${x1} ${c1y}, ${gx} ${c1y}, ${gx} ${exitY} L ${gx} ${enterY} C ${gx} ${c2y}, ${x2} ${c2y}, ${x2} ${y2}`
    }
    return `M ${x1} ${y1} C ${gx} ${y1}, ${gx} ${y2}, ${x2} ${y2}`
  }

  // Straight vertical centerline segment
  if (x1 === x2 && y2 >= y1) return `M ${x1} ${y1} L ${x2} ${y2}`

  // Time-track milestone trigger -> clean direct horizontal or smooth Bezier into card left edge
  if (from.isMilestone) {
    const tx = to.isCollapsed ? x2 : to.cardLeft
    const ty = to.dotY
    if (Math.abs(ty - y1) <= 4) {
      return `M ${x1} ${y1} L ${tx} ${ty}`
    }
    const cx = Math.round(x1 + (tx - x1) * 0.52)
    return `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${ty}, ${tx} ${ty}`
  }

  // Symmetrical multi-column fork / merge / cross-lane: smooth Linear-grade cubic Bezier
  const dy = Math.max(12, y2 - y1)
  if (mode === 'fork') {
    const stemEnd = Math.round(Math.min(y1 + 10, y1 + dy * 0.24))
    const span = Math.max(16, y2 - stemEnd)
    const c1y = Math.round(stemEnd + span * 0.56)
    const c2y = Math.round(stemEnd + span * 0.44)
    return `M ${x1} ${y1} L ${x1} ${stemEnd} C ${x1} ${c1y}, ${x2} ${c2y}, ${x2} ${y2}`
  }
  if (mode === 'merge') {
    const joinStart = Math.round(Math.max(y2 - 10, y2 - dy * 0.24))
    const span = Math.max(16, joinStart - y1)
    const c1y = Math.round(y1 + span * 0.56)
    const c2y = Math.round(y1 + span * 0.44)
    return `M ${x1} ${y1} C ${x1} ${c1y}, ${x2} ${c2y}, ${x2} ${joinStart} L ${x2} ${y2}`
  }
  const midY = Math.round((y1 + y2) / 2)
  return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
}

export function buildFlowMatrixGraph(
  data: FlowLaneGraphData,
  options: FlowMatrixGraphOptions = {}
): FlowMatrixGraph {
  const hideUntriggered = options.hideUntriggered ?? true
  const showMilestones = options.showMilestones ?? true
  const autoFold = options.autoFoldCompletedStages ?? true
  const isZh = options.isZh ?? true

  const cfgStartMs = data.timeline?.startDate ? parseIsoDayMs(data.timeline.startDate) : Date.UTC(2026, 11, 10)
  const cfgEndMs = data.timeline?.endDate ? parseIsoDayMs(data.timeline.endDate) : Date.UTC(2026, 11, 31)
  const allNodes = collectAllFlowNodes(data)
  const allMarkers = data.timeMarkers ?? []
  const { nodeTimeMs, markerTimeMs, empMinMs } = resolveFlowTimestamps(data, allNodes, allMarkers, cfgStartMs, cfgEndMs, 30 * 60 * 1000)

  const declOrder = new Map<string, number>()
  allNodes.forEach((node, idx) => declOrder.set(node.id, idx))
  allMarkers.forEach((marker, idx) => declOrder.set(marker.id, allNodes.length + idx))

  const laneIndexMap = new Map<string, number>()
  const laneColorMap: Record<string, string> = {}
  const laneNameMap: Record<string, string> = {}
  data.lanes.forEach((lane, idx) => {
    laneIndexMap.set(lane.id, idx + 1)
    laneColorMap[lane.id] = lane.color
    laneNameMap[lane.id] = lane.name
  })

  const untriggeredCount = allNodes.filter(n => n.status === 'untriggered').length + allMarkers.filter(m => m.status === 'untriggered').length
  const visibleNodes = allNodes.filter(n => !hideUntriggered || n.status !== 'untriggered')
  const visibleMarkers = showMilestones ? allMarkers.filter(m => !hideUntriggered || m.status !== 'untriggered') : []

  // Collapse transitive same-lane shortcuts across non-blocked sequential detours (e.g. missing-doc flow stays on spine)
  const visibleMap = new Map(visibleNodes.map(n => [n.id, n]))
  const prereqMap = new Map<string, string[]>()
  for (const node of visibleNodes) {
    const rawPrereqs = Array.from(new Set(node.prereqs ?? []))
    const reduced = rawPrereqs.filter((pid) => {
      const p = visibleMap.get(pid)
      if (!p || p.lane !== node.lane) return true
      return !rawPrereqs.some((otherId) => {
        if (otherId === pid) return false
        const other = visibleMap.get(otherId)
        return Boolean(
          other
          && other.lane === node.lane
          && other.status !== 'blocked'
          && (other.prereqs ?? []).includes(pid)
        )
      })
    })
    prereqMap.set(node.id, reduced)
  }
  const prunedNodesForBranch = visibleNodes.map(n => ({ ...n, prereqs: prereqMap.get(n.id) ?? [] }))
  const sideBranchIds = detectSideBranchIds(prunedNodesForBranch, declOrder)

  const laneCount = Math.max(1, data.lanes.length)
  const timeColW = showMilestones ? (laneCount >= 4 ? 132 : 148) : 0
  const laneMinW = laneCount >= 4 ? 176 : 236
  const laneMaxW = laneCount >= 4 ? 216 : 280
  const minCanvasWidth = timeColW + laneCount * laneMinW
  const maxWidth = timeColW + laneCount * laneMaxW
  const totalWidth = Math.min(maxWidth, Math.max(minCanvasWidth, Math.floor(options.canvasWidth ?? maxWidth)))
  const rightPad = 14
  const laneColW = Math.floor((totalWidth - timeColW - rightPad) / laneCount)
  const mainCenterX = Math.round(timeColW + (laneCount * laneColW) / 2)

  const colStats = (items: Array<{ status: FlowLaneStatus }>) => ({
    totalCount: items.length,
    doneCount: items.filter(i => isFlowStatusDone(i.status)).length,
    blockedCount: items.filter(i => i.status === 'blocked').length,
    activeCount: items.filter(i => i.status === 'in_progress' || i.status === 'waiting').length
  })
  const columns: FlowMatrixColumn[] = []
  if (showMilestones) {
    columns.push({
      id: '__time__',
      kind: 'time',
      colIndex: 0,
      name: isZh ? '重要时间线' : 'Key timeline',
      color: 'var(--fl-time-rail)',
      x1: 0,
      x2: timeColW,
      width: timeColW,
      spineX: timeColW - 14,
      ...colStats(visibleMarkers)
    })
  }
  data.lanes.forEach((lane, idx) => {
    const x1 = timeColW + idx * laneColW
    const x2 = x1 + laneColW
    const colWidth = x2 - x1
    columns.push({
      id: lane.id,
      kind: 'lane',
      colIndex: idx + 1,
      name: lane.name,
      color: lane.color,
      x1,
      x2,
      width: colWidth,
      spineX: Math.round(x1 + colWidth / 2),
      ...colStats(lane.nodes.filter(n => n.status !== 'untriggered'))
    })
  })

  // Resolve macro stage definitions (explicit stageId on items or sensible 3-stage fallback)
  const declaredStages = (data.stages ?? []).filter(s => Boolean(s.id))
  const hasExplicitStages = declaredStages.length > 0 && visibleNodes.some(n => Boolean(n.stageId))
  const stageSpecs: Array<{ id: string, name: string }> = hasExplicitStages
    ? declaredStages.map(s => ({ id: s.id!, name: s.name }))
    : [
        { id: '__s_intake__', name: isZh ? '① 接单与启动' : '1. Intake' },
        { id: '__s_parallel__', name: isZh ? '② 并行主线推进' : '2. Parallel mainlines' },
        { id: '__s_delivery__', name: isZh ? '③ 合流门禁与交付' : '3. Gate & delivery' }
      ]

  const stageIdsSet = new Set(stageSpecs.map(s => s.id))
  const gateMs = data.gateNode ? (nodeTimeMs[data.gateNode.id] ?? empMinMs) : Number.MAX_SAFE_INTEGER
  const trunkSet = new Set([
    ...(data.gateNode ? [data.gateNode.id] : []),
    ...(data.trunkNodes ?? []).map(n => n.id),
    ...(data.extraNodes ?? []).map(n => n.id)
  ])

  const resolveStageId = (itemStageId: string | undefined, id: string, timeMs: number): string => {
    if (hasExplicitStages && itemStageId && stageIdsSet.has(itemStageId)) return itemStageId
    if (!hasExplicitStages) {
      if (id === data.root.id) return '__s_intake__'
      if (trunkSet.has(id) || timeMs >= gateMs) return '__s_delivery__'
      return '__s_parallel__'
    }
    return stageSpecs[stageSpecs.length - 1]!.id
  }

  interface MatrixDraft {
    id: string
    kind: 'node' | 'milestone'
    stageId: string
    colIndex: number
    isTrunkSpan: boolean
    isSideBranch: boolean
    laneId: string
    laneName: string
    color: string
    timeMs: number
    timeLabel: string
    shortTime: string
    title: string
    subtitle: string
    status: FlowLaneStatus
    statusLabel?: string
    isGate?: boolean
    markerKind?: FlowTimeMarkerKind
    parties: string[]
    role?: string
    node?: FlowLaneNode
    marker?: FlowTimeMarker
    isRoot: boolean
    order: number
  }

  const drafts: MatrixDraft[] = []
  for (const node of visibleNodes) {
    const laneCol = laneIndexMap.get(node.lane)
    const isTrunkSpan = laneCol === undefined
    const colIndex = isTrunkSpan ? 1 : laneCol
    const timeMs = nodeTimeMs[node.id] ?? empMinMs
    drafts.push({
      id: node.id,
      kind: 'node',
      stageId: resolveStageId(node.stageId, node.id, timeMs),
      colIndex,
      isTrunkSpan,
      isSideBranch: sideBranchIds.has(node.id),
      laneId: node.lane,
      laneName: node.laneName ?? laneNameMap[node.lane] ?? (node.id === data.root.id ? (isZh ? '入口' : 'Intake') : (isZh ? '门禁交付' : 'Gate & delivery')),
      color: laneColorMap[node.lane] ?? 'var(--fl-trunk-color)',
      timeMs,
      timeLabel: node.timeLabel ?? '',
      shortTime: formatGitShortTime(node.timeLabel, timeMs),
      title: node.title,
      subtitle: node.subtitle ?? '',
      status: node.status,
      statusLabel: node.statusLabel,
      isGate: node.isGate,
      parties: node.parties ?? [],
      role: node.role,
      node,
      isRoot: node.id === data.root.id,
      order: declOrder.get(node.id) ?? 0
    })
  }
  for (const marker of visibleMarkers) {
    const timeMs = markerTimeMs[marker.id] ?? empMinMs
    drafts.push({
      id: marker.id,
      kind: 'milestone',
      stageId: resolveStageId(marker.stageId, marker.id, timeMs),
      colIndex: 0,
      isTrunkSpan: false,
      isSideBranch: false,
      laneId: '__time__',
      laneName: isZh ? '重要时间线' : 'Key timeline',
      color: MILESTONE_COLOR_VAR[marker.kind],
      timeMs,
      timeLabel: marker.timeLabel,
      shortTime: formatGitShortTime(marker.timeLabel, timeMs),
      title: marker.title,
      subtitle: '',
      status: marker.status,
      markerKind: marker.kind,
      parties: marker.parties ?? [],
      marker,
      isRoot: false,
      order: declOrder.get(marker.id) ?? 0
    })
  }

  const colByIdx = new Map<number, FlowMatrixColumn>(columns.map(c => [c.colIndex, c]))
  const draftMap = new Map(drafts.map(d => [d.id, d]))
  const stageBuckets = new Map<string, MatrixDraft[]>()
  for (const s of stageSpecs) stageBuckets.set(s.id, [])
  for (const d of drafts) {
    const list = stageBuckets.get(d.stageId)
    if (list) list.push(d)
  }

  const nonEmptySpecs = stageSpecs.filter(s => (stageBuckets.get(s.id)?.length ?? 0) > 0)
  const stageMeta = nonEmptySpecs.map((spec) => {
    const items = stageBuckets.get(spec.id)!
    const biz = items.filter(i => i.kind === 'node')
    const blockedCount = items.filter(i => i.status === 'blocked').length
    const doneCount = biz.filter(i => isFlowStatusDone(i.status)).length
    const totalCount = biz.length
    const allItemsDone = items.every(i => isFlowStatusDone(i.status))
    const status: FlowMatrixStageBand['status'] = blockedCount > 0
      ? 'blocked'
      : allItemsDone
        ? 'done'
        : items.some(i => i.status === 'in_progress' || i.status === 'waiting')
          ? 'in_progress'
          : 'pending'
    return { spec, items, blockedCount, doneCount, totalCount, allItemsDone, status }
  })

  const firstNonDoneStageIdx = stageMeta.findIndex(s => !s.allItemsDone)
  const collapsibleStageIds = stageMeta
    .filter(s => s.allItemsDone && s.items.length >= 3)
    .map(s => s.spec.id)

  const keepPrecedingStage = firstNonDoneStageIdx === -1 || firstNonDoneStageIdx === stageMeta.length - 1
  const foldLimitIdx = firstNonDoneStageIdx === -1
    ? stageMeta.length - 1
    : keepPrecedingStage
      ? firstNonDoneStageIdx - 1
      : firstNonDoneStageIdx

  const collapsedSet = options.collapsedStages !== undefined
    ? new Set(options.collapsedStages)
    : new Set(
        autoFold
          ? stageMeta
              .filter((s, idx) => s.allItemsDone && s.items.length >= 3 && idx > 0 && idx < foldLimitIdx)
              .map(s => s.spec.id)
          : []
      )

  const matrixNodes: FlowMatrixNode[] = []
  const stages: FlowMatrixStageBand[] = []
  const anchorById = new Map<string, MatrixEdgeAnchor>()
  let cursorY = 0

  const resolveGeometry = (d: MatrixDraft) => {
    if (d.kind === 'milestone') {
      const timeCol = colByIdx.get(0) ?? { x1: 0, x2: timeColW, width: timeColW, spineX: Math.max(20, timeColW - 14) }
      return {
        dotX: timeCol.spineX,
        cardX: 8,
        cardW: Math.max(84, timeCol.width - 28),
        colX1: timeCol.x1,
        colX2: timeCol.x2,
        colWidth: timeCol.width
      }
    }
    if (d.isTrunkSpan) {
      const baseW = Math.min(totalWidth - timeColW - 36, 288)
      const cardW = d.isSideBranch ? Math.max(168, baseW - 16) : Math.max(180, baseW)
      const dotX = d.isSideBranch ? mainCenterX + 14 : mainCenterX
      const cardX = Math.max(timeColW + 14, Math.min(totalWidth - cardW - 12, Math.round(dotX - cardW / 2)))
      return {
        dotX,
        cardX,
        cardW,
        colX1: timeColW,
        colX2: totalWidth,
        colWidth: totalWidth - timeColW
      }
    }
    const col = colByIdx.get(d.colIndex) ?? columns[columns.length - 1]!
    if (d.isSideBranch) {
      const cardW = Math.max(108, Math.min(col.width - 42, laneCount >= 4 ? 148 : 204))
      const dotX = Math.min(col.x2 - 18, col.spineX + 6)
      const cardX = Math.min(col.x2 - cardW - 10, Math.round(dotX - cardW / 2))
      return {
        dotX,
        cardX,
        cardW,
        colX1: col.x1,
        colX2: col.x2,
        colWidth: col.width
      }
    }
    const cardW = Math.max(114, Math.min(col.width - 38, laneCount >= 4 ? 156 : 214))
    const dotX = col.spineX
    const cardX = Math.round(col.spineX - cardW / 2)
    return {
      dotX,
      cardX,
      cardW,
      colX1: col.x1,
      colX2: col.x2,
      colWidth: col.width
    }
  }

  stageMeta.forEach((meta, idx) => {
    const isCollapsed = collapsedSet.has(meta.spec.id)
    const stageY = cursorY
    const times = meta.items.map(i => i.timeMs)
    const tMin = Math.min(...times)
    const tMax = Math.max(...times)
    const d1 = formatShortUtcMd(tMin)
    const d2 = formatShortUtcMd(tMax)
    const timeRangeLabel = d1 === d2 ? d1 : `${d1} – ${d2}`

    const anchorDots = new Map<number, string>()
    for (const item of meta.items) {
      const { dotX } = resolveGeometry(item)
      if (!anchorDots.has(dotX)) anchorDots.set(dotX, item.color)
    }

    if (isCollapsed) {
      const headerCy = stageY + MATRIX_STAGE_H / 2
      for (const item of meta.items) {
        const geo = resolveGeometry(item)
        anchorById.set(item.id, {
          dotX: geo.dotX,
          dotY: headerCy,
          cardLeft: geo.cardX,
          cardRight: geo.cardX + geo.cardW,
          cardTop: headerCy,
          cardBottom: headerCy,
          stageId: meta.spec.id,
          colIndex: item.colIndex,
          colX1: geo.colX1,
          colX2: geo.colX2,
          colWidth: geo.colWidth,
          isTrunkSpan: item.isTrunkSpan,
          isSideBranch: item.isSideBranch,
          isCollapsed: true,
          isMilestone: item.kind === 'milestone',
          color: item.color
        })
      }
      stages.push({
        id: meta.spec.id,
        index: idx,
        name: meta.spec.name,
        y: stageY,
        headerHeight: MATRIX_STAGE_H,
        bodyHeight: 0,
        status: meta.status,
        doneCount: meta.doneCount,
        totalCount: meta.totalCount,
        blockedCount: meta.blockedCount,
        isCollapsed: true,
        itemIds: meta.items.map(i => i.id),
        timeRangeLabel,
        collapsedAnchors: Array.from(anchorDots.entries()).map(([dotX, color]) => ({ dotX, color }))
      })
      cursorY += MATRIX_STAGE_H
      return
    }

    // Topologically + chronologically order items inside this stage
    const stageIdSet = new Set(meta.items.map(i => i.id))
    const inDeg = new Map<string, number>()
    const out = new Map<string, string[]>()
    for (const item of meta.items) {
      inDeg.set(item.id, 0)
      out.set(item.id, [])
    }
    for (const item of meta.items) {
      if (!item.node) continue
      for (const pid of prereqMap.get(item.id) ?? item.node.prereqs ?? []) {
        if (!stageIdSet.has(pid) || pid === item.id) continue
        out.get(pid)!.push(item.id)
        inDeg.set(item.id, (inDeg.get(item.id) ?? 0) + 1)
      }
    }

    const cmp = (a: MatrixDraft, b: MatrixDraft) => {
      if (a.isRoot !== b.isRoot) return a.isRoot ? -1 : 1
      if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs
      if (a.colIndex !== b.colIndex) return a.colIndex - b.colIndex
      return a.order - b.order
    }

    const ready = meta.items.filter(i => (inDeg.get(i.id) ?? 0) === 0).sort(cmp)
    const ordered: MatrixDraft[] = []
    const emitted = new Set<string>()
    while (ordered.length < meta.items.length) {
      let next = ready.shift()
      if (!next) {
        next = meta.items.filter(i => !emitted.has(i.id)).sort(cmp)[0]
        if (!next) break
      }
      if (emitted.has(next.id)) continue
      emitted.add(next.id)
      ordered.push(next)
      for (const cid of out.get(next.id) ?? []) {
        const rem = (inDeg.get(cid) ?? 0) - 1
        inDeg.set(cid, rem)
        if (rem === 0 && !emitted.has(cid)) {
          const child = draftMap.get(cid)
          if (child) {
            ready.push(child)
            ready.sort(cmp)
          }
        }
      }
    }

    // Place business items first (preserving parallel columns side-by-side!), then align markers nicely
    const bodyTop = stageY + MATRIX_STAGE_H + 4
    const colNextRow = new Array<number>(laneCount + 1).fill(0)
    const rowOf = new Map<string, number>()

    const bizOrdered = ordered.filter(i => i.kind === 'node')
    const msOrdered = ordered.filter(i => i.kind === 'milestone')

    for (const item of bizOrdered) {
      const inStageBizPrereqs = (item.node?.prereqs ?? []).filter(pid => stageIdSet.has(pid) && draftMap.get(pid)?.kind === 'node')
      const minPrereqRow = inStageBizPrereqs.reduce((maxR, pid) => Math.max(maxR, (rowOf.get(pid) ?? -1) + 1), 0)
      let row = minPrereqRow
      if (item.isTrunkSpan) {
        for (let c = 1; c <= laneCount; c++) row = Math.max(row, colNextRow[c] ?? 0)
        for (let c = 1; c <= laneCount; c++) colNextRow[c] = row + 1
      } else {
        row = Math.max(row, colNextRow[item.colIndex] ?? 0)
        colNextRow[item.colIndex] = row + 1
      }
      rowOf.set(item.id, row)
    }

    const msCaps = new Array<number>(msOrdered.length).fill(Number.MAX_SAFE_INTEGER)
    for (let k = msOrdered.length - 1; k >= 0; k--) {
      const ms = msOrdered[k]!
      const ownDepCap = bizOrdered
        .filter(b => (b.node?.prereqs ?? []).includes(ms.id))
        .reduce((minR, b) => Math.min(minR, rowOf.get(b.id) ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER)
      const nextCap = k < msOrdered.length - 1 ? msCaps[k + 1]! - 1 : Number.MAX_SAFE_INTEGER
      msCaps[k] = Math.min(ownDepCap, nextCap)
    }

    for (let k = 0; k < msOrdered.length; k++) {
      const ms = msOrdered[k]!
      let desiredRow = colNextRow[0] ?? 0
      const placedTargetRows = (ms.marker?.targets ?? [])
        .map(tid => rowOf.get(tid))
        .filter((r): r is number => r !== undefined)
      const dependentRows = bizOrdered
        .filter(b => (b.node?.prereqs ?? []).includes(ms.id))
        .map(b => rowOf.get(b.id))
        .filter((r): r is number => r !== undefined)
      const anchorRows = [...placedTargetRows, ...dependentRows]
      if (anchorRows.length > 0) desiredRow = Math.max(desiredRow, Math.min(Math.min(...anchorRows), msCaps[k]!))
      rowOf.set(ms.id, desiredRow)
      colNextRow[0] = desiredRow + 1
    }

    const totalStageRows = Math.max(1, ...Array.from(rowOf.values()).map(r => r + 1))
    const bodyHeight = totalStageRows * MATRIX_ROW_H + MATRIX_STAGE_PAD_B

    for (const item of ordered) {
      const row = rowOf.get(item.id) ?? 0
      const rowTop = bodyTop + row * MATRIX_ROW_H
      const dotY = rowTop + MATRIX_ROW_H / 2
      const cardY = rowTop + MATRIX_CARD_Y_OFFSET
      const geo = resolveGeometry(item)

      matrixNodes.push({
        id: item.id,
        kind: item.kind,
        stageId: meta.spec.id,
        colIndex: item.colIndex,
        isTrunkSpan: item.isTrunkSpan,
        isSideBranch: item.isSideBranch,
        laneId: item.laneId,
        laneName: item.laneName,
        color: item.color,
        dotX: geo.dotX,
        dotY,
        cardX: geo.cardX,
        cardY,
        cardW: geo.cardW,
        cardH: MATRIX_CARD_H,
        title: item.title,
        subtitle: item.subtitle,
        timeLabel: item.timeLabel,
        shortTime: item.shortTime,
        status: item.status,
        statusLabel: item.statusLabel,
        isGate: item.isGate,
        markerKind: item.markerKind,
        parties: item.parties,
        role: item.role,
        node: item.node,
        marker: item.marker
      })

      anchorById.set(item.id, {
        dotX: geo.dotX,
        dotY,
        cardLeft: geo.cardX,
        cardRight: geo.cardX + geo.cardW,
        cardTop: cardY,
        cardBottom: cardY + MATRIX_CARD_H,
        stageId: meta.spec.id,
        colIndex: item.colIndex,
        colX1: geo.colX1,
        colX2: geo.colX2,
        colWidth: geo.colWidth,
        isTrunkSpan: item.isTrunkSpan,
        isSideBranch: item.isSideBranch,
        isCollapsed: false,
        isMilestone: item.kind === 'milestone',
        color: item.color
      })
    }

    stages.push({
      id: meta.spec.id,
      index: idx,
      name: meta.spec.name,
      y: stageY,
      headerHeight: MATRIX_STAGE_H,
      bodyHeight,
      status: meta.status,
      doneCount: meta.doneCount,
      totalCount: meta.totalCount,
      blockedCount: meta.blockedCount,
      isCollapsed: false,
      itemIds: meta.items.map(i => i.id),
      timeRangeLabel,
      collapsedAnchors: []
    })

    cursorY = bodyTop + bodyHeight
  })

  const totalHeight = Math.max(120, cursorY)

  // Vertical backbone spines for both the clock axis and each business mainline
  const spines: FlowMatrixSpine[] = []
  const collapsedDots = stages.filter(s => s.isCollapsed).map(s => s.y + s.headerHeight / 2)
  for (const col of columns) {
    const colNodes = col.kind === 'time'
      ? matrixNodes.filter(n => n.kind === 'milestone')
      : matrixNodes.filter(n => !n.isTrunkSpan && n.colIndex === col.colIndex)
    const ys = [...colNodes.map(n => n.dotY), ...collapsedDots]
    if (ys.length >= 2) {
      spines.push({
        id: `spine-${col.id}`,
        kind: col.kind,
        x: col.spineX,
        y1: Math.min(...ys),
        y2: Math.max(...ys),
        color: col.color
      })
    }
  }

  // Build crisp centered & bypass-aware SVG edges from strict node prerequisites
  const edges: FlowMatrixEdge[] = []
  const dedupeCollapsed = new Set<string>()
  for (const item of drafts) {
    if (!item.node) continue
    const toAnchor = anchorById.get(item.id)
    if (!toAnchor) continue
    for (const pid of prereqMap.get(item.id) ?? Array.from(new Set(item.node.prereqs ?? []))) {
      const fromItem = draftMap.get(pid)
      const fromAnchor = anchorById.get(pid)
      if (!fromItem || !fromAnchor) continue
      if (fromAnchor.isCollapsed && toAnchor.isCollapsed && fromAnchor.stageId === toAnchor.stageId) continue
      if (fromAnchor.dotY > toAnchor.dotY) continue

      const dedupeKey = `${fromAnchor.isCollapsed ? fromAnchor.stageId : pid}:${fromAnchor.dotX}->${toAnchor.isCollapsed ? toAnchor.stageId : item.id}:${toAnchor.dotX}`
      if ((fromAnchor.isCollapsed || toAnchor.isCollapsed) && dedupeCollapsed.has(dedupeKey)) continue
      dedupeCollapsed.add(dedupeKey)

      const isMilestoneTrigger = fromItem.kind === 'milestone'
      const isCrossLane = !isMilestoneTrigger && !fromAnchor.isTrunkSpan && !toAnchor.isTrunkSpan && fromAnchor.colIndex !== toAnchor.colIndex
      const mode: 'straight' | 'fork' | 'merge' = fromAnchor.dotX === toAnchor.dotX
        ? 'straight'
        : toAnchor.isTrunkSpan
          ? 'merge'
          : fromAnchor.isTrunkSpan
            ? 'fork'
            : fromItem.laneId === item.laneId
              ? (toAnchor.dotX > fromAnchor.dotX ? 'fork' : 'merge')
              : 'merge'

      // Detect intermediate cards sitting horizontally across direct line -> sweep cleanly along outer gutter
      let bypassGutterX: number | null = null
      if (!isMilestoneTrigger && !fromAnchor.isCollapsed && !toAnchor.isCollapsed && fromAnchor.colIndex === toAnchor.colIndex) {
        const blockingCards = matrixNodes.filter((other) => {
          if (other.id === pid || other.id === item.id) return false
          if (other.dotY <= fromAnchor.dotY || other.dotY >= toAnchor.dotY) return false
          return (other.cardX - 6 <= fromAnchor.dotX && fromAnchor.dotX <= other.cardX + other.cardW + 6)
            || (other.cardX - 6 <= toAnchor.dotX && toAnchor.dotX <= other.cardX + other.cardW + 6)
        })
        if (blockingCards.length > 0) {
          const useRight = toAnchor.isSideBranch || fromAnchor.isSideBranch
          if (useRight) {
            const maxCardRight = Math.max(fromAnchor.cardRight, toAnchor.cardRight, ...blockingCards.map(c => c.cardX + c.cardW))
            bypassGutterX = Math.min(totalWidth - 8, maxCardRight + 13)
          } else {
            const minCardLeft = Math.min(fromAnchor.cardLeft, toAnchor.cardLeft, ...blockingCards.map(c => c.cardX))
            bypassGutterX = Math.max(toAnchor.colX1 + 8, minCardLeft - 13)
          }
        }
      }

      const dashed = isMilestoneTrigger || item.node.prereqMeta?.[pid]?.kind === 'conditional'
      const hasBlockedEndpoint = fromItem.status === 'blocked' || item.status === 'blocked'
      const color = isMilestoneTrigger
        ? fromAnchor.color
        : hasBlockedEndpoint && (fromAnchor.isSideBranch || toAnchor.isSideBranch)
          ? 'var(--fl-error-color)'
          : toAnchor.isTrunkSpan && !fromAnchor.isTrunkSpan
            ? fromAnchor.color
            : fromAnchor.isTrunkSpan && !toAnchor.isTrunkSpan
              ? toAnchor.color
              : isCrossLane
                ? fromAnchor.color
                : toAnchor.color

      edges.push({
        key: `${pid}->${item.id}`,
        fromId: pid,
        toId: item.id,
        x1: fromAnchor.dotX,
        y1: fromAnchor.dotY,
        x2: toAnchor.dotX,
        y2: toAnchor.dotY,
        path: buildMatrixEdgePath(fromAnchor, toAnchor, mode, bypassGutterX),
        color,
        dashed,
        isCrossLane,
        isMilestoneTrigger
      })
    }
  }

  const relevantNodes = allNodes.filter(n => n.status !== 'untriggered')
  const totalNodesCount = relevantNodes.length
  const doneNodesCount = relevantNodes.filter(n => isFlowStatusDone(n.status)).length
  const blockedNodesCount = relevantNodes.filter(n => n.status === 'blocked').length

  const actionPlan = analyzeFlowActionPlan(data, buildFlowLaneIndex(data), isZh)
  return {
    columns,
    stages,
    nodes: matrixNodes,
    edges,
    spines,
    totalWidth,
    maxWidth,
    totalHeight,
    untriggeredCount,
    milestoneCount: visibleMarkers.length,
    totalNodesCount,
    doneNodesCount,
    blockedNodesCount,
    defaultFocusId: actionPlan.primaryTargetId,
    collapsibleStageIds
  }
}
