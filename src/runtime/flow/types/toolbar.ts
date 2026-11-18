import type { FlowEdgeStrokeType, FlowEdgePathType, FlowArrowType } from '../constants/flow'
import type { FlowColorMode } from '../composables/useFlowStyles'

export interface FlowToolbarProps {
  onAddNode?: () => void
  /** 是否有 API 操作正在进行，用于禁用交互 */
  loading?: boolean
  edgeStrokeWidth?: number
  edgeStrokeType?: FlowEdgeStrokeType
  edgePathType?: FlowEdgePathType
  edgeMarkerStart?: FlowArrowType
  edgeMarkerEnd?: FlowArrowType
  edgeAnimated?: boolean
  edgeColorOpacity?: number
  edgeColor?: string
  edgeLabelColor?: string
  editable?: boolean
  nodeShowBorder?: boolean
  nodeBorderWidth?: number
  nodeBorderRadius?: number
  nodeBorderColor?: string
  nodeBgColor?: string
  nodeFontColor?: string
  nodeFontSize?: number
  nodeHandleSize?: number
  nodeHandleColor?: string
  /** 颜色模式 */
  colorMode?: FlowColorMode
  /** 统一颜色名称 */
  unifiedColor?: string
  /** 是否统一模式 */
  isUnifiedMode?: boolean
  onEdgeStrokeWidthChange: (width: number) => void
  onEdgeStrokeTypeChange?: (type: FlowEdgeStrokeType) => void
  onEdgePathTypeChange?: (type: FlowEdgePathType) => void
  onEdgeMarkerStartChange?: (type: FlowArrowType) => void
  onEdgeMarkerEndChange?: (type: FlowArrowType) => void
  onToggleEdgeAnimated?: () => void
  onEdgeColorOpacityChange?: (opacity: number) => void
  onEdgeColorChange?: (color: string) => void
  onEdgeLabelColorChange?: (color: string) => void
  onToggleNodeShowBorder?: () => void
  onNodeBorderWidthChange?: (width: number) => void
  onNodeBorderRadiusChange?: (radius: number) => void
  onNodeBorderColorChange?: (color: string) => void
  onNodeBgColorChange?: (color: string) => void
  onNodeFontColorChange?: (color: string) => void
  onNodeFontSizeChange?: (size: number) => void
  onNodeHandleSizeChange?: (size: number) => void
  onNodeHandleColorChange?: (color: string) => void
  onColorModeChange?: (mode: FlowColorMode) => void
  onUnifiedColorChange?: (name: string) => void
}
