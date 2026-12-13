import type {
  FlowLaneGraphData,
  FlowLaneNode,
  FlowLaneStatus,
  FlowTimeMarker,
  FlowTimeMarkerKind,
  FlowTimeScale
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

export interface FlowCalendarTick {
  key: string
  label: string
  subLabel?: string
  x1: number
  x2: number
  centerX: number
  isToday: boolean
  isWeekend: boolean
}

export interface FlowCalendarGroup {
  key: string
  label: string
  x1: number
  x2: number
}

export interface FlowTimelineMilestone {
  marker: FlowTimeMarker
  groupedMarkers: FlowTimeMarker[]
  displayTitle: string
  startMs: number
  shortDate: string
  anchorX: number
  leftPx: number
  widthPx: number
  subRow: number
}

export interface FlowTimelineBar {
  id: string
  laneId: string
  node?: FlowLaneNode
  isFoldedGroup: boolean
  foldedNodes: FlowLaneNode[]
  foldedCount: number
  title: string
  dateLabel: string
  status: FlowLaneStatus
  startMs: number
  endMs: number
  leftPx: number
  widthPx: number
  subRow: number
  color: string
  parties: string[]
}

export interface FlowTimelineLaneRow {
  id: string
  name: string
  color: string
  totalCount: number
  doneCount: number
  blockedCount: number
  activeCount: number
  hasFoldableDone: boolean
  isExpanded: boolean
  subRowCount: number
  bars: FlowTimelineBar[]
}

export interface FlowTimelineGridLine {
  key: string
  x: number
  major: boolean
}

export interface FlowTimelineBoard {
  scale: FlowTimeScale
  pxPerDay: number
  rangeStartMs: number
  rangeEndMs: number
  rangeLabel: string
  totalWidth: number
  groups: FlowCalendarGroup[]
  ticks: FlowCalendarTick[]
  gridLines: FlowTimelineGridLine[]
  todayX: number | null
  focusX: number
  untriggeredCount: number
  totalNodesCount: number
  doneNodesCount: number
  blockedNodesCount: number
  milestones: FlowTimelineMilestone[]
  milestoneRowCount: number
  lanes: FlowTimelineLaneRow[]
}

export interface FlowTimelineBoardOptions {
  scale?: FlowTimeScale
  hideUntriggered?: boolean
  foldCompleted?: boolean
  expandedLanes?: string[]
  isZh?: boolean
}

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const SCALE_SPECS: Record<FlowTimeScale, { pxPerDay: number, minBarW: number, maxBarW: number }> = {
  day: { pxPerDay: 68, minBarW: 146, maxBarW: 214 },
  week: { pxPerDay: 34, minBarW: 118, maxBarW: 168 },
  month: { pxPerDay: 11.5, minBarW: 92, maxBarW: 136 }
}
const KIND_WEIGHT: Record<FlowTimeMarkerKind, number> = { redline: 4, reminder: 3, deadline: 2, schedule: 1 }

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

function getIsoWeekInfo(utcMs: number): { year: number, week: number } {
  const date = new Date(utcMs)
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7))
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1)
  return { year: date.getUTCFullYear(), week: Math.ceil(((date.getTime() - yearStart) / DAY_MS + 1) / 7) }
}

const formatMonthGroupLabel = (year: number, monthIndex: number, isZh: boolean) =>
  isZh ? `${year}年${monthIndex + 1}月` : `${EN_MONTHS[monthIndex] ?? ''} ${year}`

const startOfUtcDayMs = (utcMs: number) => {
  const d = new Date(utcMs)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

const formatShortUtcMd = (utcMs: number) => {
  const d = new Date(utcMs)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
}

function estimateTextPx(text: string): number {
  let width = 0
  for (const ch of text) width += ch.charCodeAt(0) > 127 ? 10.6 : 6.2
  return width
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

function packIntervalsGreedy<T extends { leftPx: number, widthPx: number }>(
  items: T[],
  gapPx: number
): { items: Array<T & { subRow: number }>, rowCount: number } {
  const sorted = [...items].sort((a, b) => a.leftPx - b.leftPx)
  const rowEnds: number[] = []
  const packed = sorted.map((item) => {
    let row = rowEnds.findIndex(endX => endX + gapPx <= item.leftPx)
    if (row === -1) {
      row = rowEnds.length
      rowEnds.push(item.leftPx + item.widthPx)
    } else {
      rowEnds[row] = item.leftPx + item.widthPx
    }
    return { ...item, subRow: row }
  })
  return { items: packed, rowCount: Math.max(1, rowEnds.length) }
}

const clampLeft = (rawLeft: number, widthPx: number, totalWidth: number) =>
  Math.min(Math.max(8, totalWidth - widthPx - 8), Math.max(8, Math.round(rawLeft)))

export function buildFlowTimelineBoard(
  data: FlowLaneGraphData,
  options: FlowTimelineBoardOptions = {}
): FlowTimelineBoard {
  const scale = options.scale ?? data.timeline?.defaultScale ?? 'day'
  const hideUntriggered = options.hideUntriggered ?? true
  const foldCompleted = options.foldCompleted ?? false
  const expandedSet = new Set(options.expandedLanes ?? [])
  const isZh = options.isZh ?? true
  const { pxPerDay, minBarW, maxBarW } = SCALE_SPECS[scale]

  const cfgStartMs = data.timeline?.startDate ? parseIsoDayMs(data.timeline.startDate) : Date.UTC(2026, 11, 10)
  const cfgEndMs = data.timeline?.endDate ? parseIsoDayMs(data.timeline.endDate) : Date.UTC(2026, 11, 31)
  const todayMs = data.timeline?.currentDate ? parseIsoDayMs(data.timeline.currentDate) : null

  const allNodes = collectAllFlowNodes(data)
  const allMarkers = data.timeMarkers ?? []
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
      if (prereqTimes.length > 0) nodeTimeMs[node.id] = Math.max(...prereqTimes) + 8 * HOUR_MS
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

  const itemValues = [...Object.values(nodeTimeMs), ...Object.values(markerTimeMs)]
  const minItemMs = Math.min(cfgStartMs, ...itemValues)
  const maxItemMs = Math.max(cfgEndMs, ...itemValues)

  let rangeStartMs = startOfUtcDayMs(minItemMs) - DAY_MS
  let rangeEndMs = startOfUtcDayMs(maxItemMs) + 4 * DAY_MS
  const ticks: FlowCalendarTick[] = []
  const groups: FlowCalendarGroup[] = []
  const gridLines: FlowTimelineGridLine[] = []
  let totalWidth = 920

  const appendGroup = (key: string, label: string, x1: number, x2: number) => {
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.x2 = x2
    else groups.push({ key, label, x1, x2 })
  }

  if (scale === 'day') {
    const dayCount = Math.max(18, Math.round((rangeEndMs - rangeStartMs) / DAY_MS))
    rangeEndMs = rangeStartMs + dayCount * DAY_MS
    totalWidth = dayCount * pxPerDay
    for (let i = 0; i < dayCount; i++) {
      const dayMs = rangeStartMs + i * DAY_MS
      const d = new Date(dayMs)
      const x1 = i * pxPerDay
      const x2 = (i + 1) * pxPerDay
      const dow = d.getUTCDay()
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth()
      ticks.push({ key: `${year}-${month + 1}-${d.getUTCDate()}`, label: String(d.getUTCDate()), x1, x2, centerX: (x1 + x2) / 2, isToday: todayMs !== null && dayMs === todayMs, isWeekend: dow === 0 || dow === 6 })
      appendGroup(`${year}-${month}`, formatMonthGroupLabel(year, month, isZh), x1, x2)
      if (i > 0 && dow === 1) gridLines.push({ key: `g-${dayMs}`, x: x1, major: true })
    }
  } else if (scale === 'week') {
    const minDay = startOfUtcDayMs(minItemMs)
    const weekSpanMs = 7 * DAY_MS
    rangeStartMs = minDay - ((new Date(minDay).getUTCDay() + 6) % 7) * DAY_MS
    const minNeededWeeks = Math.max(5, Math.ceil((startOfUtcDayMs(maxItemMs) + 5 * DAY_MS - rangeStartMs) / weekSpanMs))
    rangeEndMs = rangeStartMs + minNeededWeeks * weekSpanMs
    const weekColW = 7 * pxPerDay
    totalWidth = minNeededWeeks * weekColW
    for (let i = 0; i < minNeededWeeks; i++) {
      const wStart = rangeStartMs + i * weekSpanMs
      const d = new Date(wStart)
      const midD = new Date(wStart + 3 * DAY_MS)
      const info = getIsoWeekInfo(wStart)
      const x1 = i * weekColW
      const x2 = (i + 1) * weekColW
      ticks.push({ key: `W${info.year}-${info.week}`, label: `W${String(info.week).padStart(2, '0')}`, subLabel: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, x1, x2, centerX: (x1 + x2) / 2, isToday: todayMs !== null && todayMs >= wStart && todayMs < wStart + weekSpanMs, isWeekend: false })
      appendGroup(`${midD.getUTCFullYear()}-${midD.getUTCMonth()}`, formatMonthGroupLabel(midD.getUTCFullYear(), midD.getUTCMonth(), isZh), x1, x2)
      if (i > 0) gridLines.push({ key: `g-${wStart}`, x: x1, major: true })
    }
  } else {
    const startAnchor = new Date(startOfUtcDayMs(minItemMs))
    const firstMonthStart = new Date(Date.UTC(startAnchor.getUTCFullYear(), startAnchor.getUTCMonth(), 1))
    const monthCount = 3
    rangeStartMs = firstMonthStart.getTime()
    rangeEndMs = Date.UTC(firstMonthStart.getUTCFullYear(), firstMonthStart.getUTCMonth() + monthCount, 1)
    totalWidth = Math.max(820, Math.round(Math.round((rangeEndMs - rangeStartMs) / DAY_MS) * pxPerDay))
    for (let i = 0; i < monthCount; i++) {
      const mStart = Date.UTC(firstMonthStart.getUTCFullYear(), firstMonthStart.getUTCMonth() + i, 1)
      const mEnd = Date.UTC(firstMonthStart.getUTCFullYear(), firstMonthStart.getUTCMonth() + i + 1, 1)
      const d = new Date(mStart)
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth()
      const x1 = ((mStart - rangeStartMs) / (rangeEndMs - rangeStartMs)) * totalWidth
      const x2 = ((mEnd - rangeStartMs) / (rangeEndMs - rangeStartMs)) * totalWidth
      ticks.push({ key: `${year}-${month + 1}`, label: isZh ? `${month + 1}月` : (EN_MONTHS[month] ?? String(month + 1)), x1, x2, centerX: (x1 + x2) / 2, isToday: todayMs !== null && todayMs >= mStart && todayMs < mEnd, isWeekend: false })
      appendGroup(String(year), isZh ? `${year}年` : String(year), x1, x2)
      if (i > 0) gridLines.push({ key: `g-${mStart}`, x: x1, major: true })
    }
  }

  const msToX = (ms: number): number => Math.round(((ms - rangeStartMs) / Math.max(DAY_MS, rangeEndMs - rangeStartMs)) * totalWidth * 10) / 10
  const todayX = todayMs !== null && todayMs >= rangeStartMs && todayMs < rangeEndMs ? msToX(todayMs + 12 * HOUR_MS) : null

  const untriggeredMarkers = allMarkers.filter(m => m.status === 'untriggered')
  const dayBuckets = new Map<string, Array<{ marker: FlowTimeMarker, startMs: number }>>()
  for (const marker of allMarkers.filter(m => !hideUntriggered || m.status !== 'untriggered')) {
    const startMs = markerTimeMs[marker.id] ?? empMinMs
    const bucketKey = formatShortUtcMd(startMs)
    const list = dayBuckets.get(bucketKey) ?? []
    list.push({ marker, startMs })
    dayBuckets.set(bucketKey, list)
  }

  const packedMilestones = packIntervalsGreedy(Array.from(dayBuckets.entries()).map(([shortDate, entries]) => {
    const sorted = [...entries].sort((a, b) => KIND_WEIGHT[b.marker.kind] - KIND_WEIGHT[a.marker.kind])
    const lead = sorted[0]!
    const groupedMarkers = sorted.map(e => e.marker)
    const extraCount = groupedMarkers.length - 1
    const leadTitle = lead.marker.title.length > 10 && extraCount > 0 ? `${lead.marker.title.slice(0, 9)}…` : lead.marker.title
    const displayTitle = extraCount > 0 ? `${leadTitle} +${extraCount}` : lead.marker.title
    const widthPx = Math.min(196, Math.max(104, Math.round(estimateTextPx(displayTitle) + estimateTextPx(shortDate) + 36)))
    const anchorX = msToX(lead.startMs)
    return { marker: lead.marker, groupedMarkers, displayTitle, startMs: lead.startMs, shortDate, anchorX, leftPx: clampLeft(anchorX - 10, widthPx, totalWidth), widthPx }
  }), 8)

  const untriggeredNodes = allNodes.filter(n => n.status === 'untriggered')
  const deliveryNodes = [...(data.gateNode ? [data.gateNode] : []), ...(data.trunkNodes ?? []), ...(data.extraNodes ?? [])]
  const rawLanes = [
    ...data.lanes.map((lane, idx) => ({ id: lane.id, name: lane.name, color: lane.color, nodes: idx === 0 ? [data.root, ...lane.nodes] : [...lane.nodes] })),
    ...(deliveryNodes.length > 0 ? [{ id: '__delivery__', name: isZh ? '门禁与交付办结' : 'Gate & delivery', color: '#0f766e', nodes: deliveryNodes }] : [])
  ]

  const hasAnyNonDone = allNodes.some(n => n.status !== 'done' && n.status !== 'untriggered')
  let totalNodesCount = 0, doneNodesCount = 0, blockedNodesCount = 0
  let latestActiveFocusX: number | null = null
  let latestFallbackFocusX: number | null = null

  const lanes: FlowTimelineLaneRow[] = rawLanes.map((lane) => {
    const relevantNodes = lane.nodes.filter(n => n.status !== 'untriggered')
    const laneDone = relevantNodes.filter(n => isFlowStatusDone(n.status))
    const laneBlocked = relevantNodes.filter(n => n.status === 'blocked')
    const laneActive = relevantNodes.filter(n => n.status === 'in_progress' || n.status === 'waiting')
    totalNodesCount += relevantNodes.length
    doneNodesCount += laneDone.length
    blockedNodesCount += laneBlocked.length

    const visibleNodes = lane.nodes.filter(n => !hideUntriggered || n.status !== 'untriggered')
    const hasFoldableDone = laneDone.length >= 2 && (hasAnyNonDone || laneDone.length < visibleNodes.length)
    const isExpanded = expandedSet.has(lane.id)
    const shouldFold = foldCompleted && hasFoldableDone && !isExpanded

    const barSeeds: Array<Omit<FlowTimelineBar, 'subRow'>> = []
    if (shouldFold) {
      const doneSorted = visibleNodes.filter(n => isFlowStatusDone(n.status)).sort((a, b) => (nodeTimeMs[a.id] ?? empMinMs) - (nodeTimeMs[b.id] ?? empMinMs))
      if (doneSorted.length >= 2) {
        const firstMs = nodeTimeMs[doneSorted[0]!.id] ?? empMinMs
        const lastMs = nodeTimeMs[doneSorted[doneSorted.length - 1]!.id] ?? firstMs
        const d1 = formatShortUtcMd(firstMs)
        const d2 = formatShortUtcMd(lastMs)
        const foldedTitle = isZh ? `已完成 ${doneSorted.length} 项` : `${doneSorted.length} completed`
        const foldedDate = d1 === d2 ? d1 : `${d1}–${d2}`
        const rawLeft = Math.max(8, Math.round(msToX(firstMs)))
        const widthPx = Math.max(Math.round(estimateTextPx(foldedTitle) + estimateTextPx(foldedDate) + 66), Math.min(280, Math.round(msToX(lastMs) - rawLeft + 68)))
        barSeeds.push({
          id: `folded-${lane.id}`, laneId: lane.id, isFoldedGroup: true, foldedNodes: doneSorted, foldedCount: doneSorted.length,
          title: foldedTitle, dateLabel: foldedDate, status: 'done', startMs: firstMs, endMs: lastMs + 8 * HOUR_MS,
          leftPx: clampLeft(rawLeft, widthPx, totalWidth), widthPx, color: lane.color, parties: Array.from(new Set(doneSorted.flatMap(n => n.parties ?? [])))
        })
      }
    }

    for (const node of (shouldFold ? visibleNodes.filter(n => !isFlowStatusDone(n.status)) : visibleNodes)) {
      const startMs = nodeTimeMs[node.id] ?? empMinMs
      const dateLabel = formatShortUtcMd(startMs)
      const widthPx = Math.min(maxBarW, Math.max(minBarW, Math.round(estimateTextPx(node.title) + estimateTextPx(dateLabel) + 46)))
      const leftPx = clampLeft(msToX(startMs), widthPx, totalWidth)
      barSeeds.push({
        id: node.id, laneId: lane.id, node, isFoldedGroup: false, foldedNodes: [], foldedCount: 0,
        title: node.title, dateLabel, status: node.status, startMs, endMs: startMs + 8 * HOUR_MS,
        leftPx, widthPx, color: lane.color, parties: node.parties ?? []
      })
      const center = leftPx + widthPx / 2
      if (node.status === 'blocked' || node.status === 'in_progress') {
        latestActiveFocusX = latestActiveFocusX === null ? center : Math.max(latestActiveFocusX, center)
      } else if (node.status === 'waiting' || node.status === 'done') {
        latestFallbackFocusX = latestFallbackFocusX === null ? center : Math.max(latestFallbackFocusX, center)
      }
    }

    const packed = packIntervalsGreedy(barSeeds, 10)
    return {
      id: lane.id, name: lane.name, color: lane.color, totalCount: relevantNodes.length,
      doneCount: laneDone.length, blockedCount: laneBlocked.length, activeCount: laneActive.length,
      hasFoldableDone, isExpanded, subRowCount: packed.rowCount, bars: packed.items
    }
  })

  return {
    scale, pxPerDay, rangeStartMs, rangeEndMs, totalWidth, groups, ticks, gridLines, todayX,
    rangeLabel: `${formatShortUtcMd(rangeStartMs)} – ${formatShortUtcMd(rangeEndMs - DAY_MS)}`,
    focusX: latestActiveFocusX ?? todayX ?? latestFallbackFocusX ?? Math.round(totalWidth * 0.5),
    untriggeredCount: untriggeredNodes.length + untriggeredMarkers.length,
    totalNodesCount, doneNodesCount, blockedNodesCount,
    milestones: packedMilestones.items, milestoneRowCount: packedMilestones.rowCount, lanes
  }
}
