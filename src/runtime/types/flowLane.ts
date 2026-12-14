export type FlowLaneStatus = 'done' | 'in_progress' | 'waiting' | 'blocked' | 'untriggered' | 'pending'

export type FlowTimeMarkerKind = 'schedule' | 'deadline' | 'reminder' | 'redline'

export interface FlowPartyOption {
  id: string
  label: string
  color?: string
  icon?: string
}

export interface FlowStageBand {
  id?: string
  name: string
  x1?: number
  x2?: number
}

export interface FlowPrereqMeta {
  kind: 'hard' | 'conditional'
  reason?: string
}

export interface FlowTimeMarker {
  id: string
  stageId?: string
  kind: FlowTimeMarkerKind
  level?: 1 | 2
  align?: 'left' | 'right'
  x?: number
  title: string
  timeLabel: string
  status: FlowLaneStatus
  statusLabel?: string
  targets?: string[]
  parties?: string[]
  source?: string
  input?: string
  output?: string
  system?: string
  risk?: string
}

export interface FlowLaneNode {
  id: string
  lane: string
  laneName?: string
  stageId?: string
  x?: number
  y?: number
  title: string
  subtitle?: string
  timeLabel?: string
  kindLabel?: string
  isGate?: boolean
  status: FlowLaneStatus
  statusLabel?: string
  role?: string
  prereqs?: string[]
  prereqMeta?: Record<string, FlowPrereqMeta>
  parties?: string[]
  inputFrom?: string
  input?: string
  output?: string
  system?: string
  risk?: string
}

export interface FlowLaneTrack {
  id: string
  name: string
  color: string
  y?: number
  waitCross?: boolean
  nodes: FlowLaneNode[]
}

export interface FlowCrossLink {
  from: string
  to: string
  kind?: 'hard' | 'conditional'
  label?: string
}

export type FlowTimeScale = 'day' | 'week' | 'month'

export interface FlowTimelineConfig {
  /** ISO date (YYYY-MM-DD) aligned with the left content start (after stage 0 / header zone or x=0) */
  startDate: string
  /** ISO date (YYYY-MM-DD) aligned with the right edge of the graph */
  endDate: string
  /** ISO date (YYYY-MM-DD) highlighted as Today with the coral marker */
  currentDate?: string
  defaultScale?: FlowTimeScale
}

export interface FlowGateCheckItem {
  label: string
  value: string
  status: 'ok' | 'partial' | 'missing'
}

export interface FlowLaneGraphData {
  viewWidth?: number
  viewHeight?: number
  timeline?: FlowTimelineConfig
  root: FlowLaneNode
  lanes: FlowLaneTrack[]
  gateNode?: FlowLaneNode
  gateChecklist?: FlowGateCheckItem[]
  gateCardTitle?: string
  trunkNodes?: FlowLaneNode[]
  extraNodes?: FlowLaneNode[]
  timeMarkers?: FlowTimeMarker[]
  stages?: FlowStageBand[]
  edges?: [string, string][]
  crossLinks?: FlowCrossLink[]
  parties?: FlowPartyOption[]
}
