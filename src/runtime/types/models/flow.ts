import type { MutationReceipt } from '#v/infra/contracts'
import type { BaseModel } from './base'

export type Flow = {
  name?: string
  description?: string
  nodes?: FlowNode[]
  edges?: FlowEdge[]
} & BaseModel

export type FlowNode = {
  flowId?: number
  flow?: Flow
  name?: string
  positionX?: number
  positionY?: number
  width?: number
  height?: number
  data?: Record<string, any>
  sourceEdges?: FlowEdge[]
  targetEdges?: FlowEdge[]
} & BaseModel

export type FlowEdge = {
  flowId?: number
  flow?: Flow
  sourceNodeId?: number
  sourceNode?: FlowNode
  sourceNodeHandlePos?: string
  targetNodeId?: number
  targetNode?: FlowNode
  targetNodeHandlePos?: string
  label?: string
  condition?: string
  order?: number
  data?: Record<string, any>
} & BaseModel

/**
 * 鼠标位置类型
 */
export interface FlowMousePosition {
  x: number
  y: number
}

/**
 * Resize 尺寸类型
 */
export interface UseFlowResizeDimensions {
  width: number
  height: number
  x?: number
  y?: number
}

/**
 * Flow CRUD API 接口
 * 由使用者传入，在节点/边的增删改操作时调用
 * 所有方法都是可选的，未提供时执行纯本地操作
 */
export interface FlowApi {
  /** 创建节点，返回创建后的节点或回执（含服务端生成的 id 等字段） */
  createNode?: (node: FlowNode) => Promise<MutationReceipt | FlowNode> | Promise<void>
  /** 更新节点（位置、尺寸、名称等） */
  updateNode?: (node: FlowNode) => Promise<MutationReceipt | FlowNode> | Promise<void>
  /** 删除节点 */
  deleteNode?: (id: number) => Promise<MutationReceipt> | Promise<void>
  /** 创建边/连接，返回创建后的边或回执 */
  createEdge?: (edge: FlowEdge) => Promise<MutationReceipt | FlowEdge> | Promise<void>
  /** 更新边（label 等） */
  updateEdge?: (edge: FlowEdge) => Promise<MutationReceipt | FlowEdge> | Promise<void>
  /** 删除边 */
  deleteEdge?: (id: number) => Promise<MutationReceipt> | Promise<void>
}
