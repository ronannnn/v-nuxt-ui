import { shallowRef, ref, watch } from 'vue'
import type { Node, Edge, Connection } from '@vue-flow/core'
import type { ComputedRef, ShallowRef, Ref } from 'vue'
import type { Flow, FlowNode, FlowEdge, FlowApi, UseFlowResizeDimensions } from '#v/types/index'
import { GRID_SIZE } from '#v/flow/constants/flow'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface UseFlowOptions {
  flow: ComputedRef<Flow | undefined>
  onUpdateModel?: ComputedRef<((model: Flow) => void) | undefined>
  /** CRUD API 回调，在节点/边增删改时调用 */
  api?: ComputedRef<FlowApi | undefined>
}

export interface UseFlowReturn {
  nodes: ShallowRef<Node[]>
  edges: ShallowRef<Edge[]>
  GRID_SIZE: number
  /** 是否有 API 操作正在进行 */
  loading: Ref<boolean>
  deleteNode: (nodeId: string) => Promise<void>
  deleteEdge: (edgeId: string) => Promise<void>
  createEdge: (params: Connection) => Promise<void>
  /** 重连边：乐观更新，立即移动到新位置（带 opacity），API 完成后恢复 */
  reconnectEdge: (oldEdgeId: string, connection: Connection) => Promise<void>
  updateNodePosition: (nodeId: string, x: number, y: number) => Promise<void>
  updateNodeDimensions: (nodeId: string, dimensions: UseFlowResizeDimensions) => Promise<void>
  updateNode: (updatedNode: FlowNode) => Promise<void>
  createNode: () => Promise<void>
  syncNodes: (createHandlers: (nodeId: string) => Record<string, any>) => void
  updateEdgeLabel: (edgeId: string, label: string) => Promise<void>
  syncEdges: (createHandlers: (edgeId: string) => Record<string, any>) => void
}

/**
 * Flow 业务逻辑 Composable
 * 管理节点和边的 CRUD 操作，并同步到外部数据模型
 */
export function useFlow(options: UseFlowOptions): UseFlowReturn {
  const { flow, onUpdateModel, api } = options
  const { text } = useLibraryLocale()

  const nodeVersions = new Map<number, number>()
  const edgeVersions = new Map<number, number>()
  async function checked(operation: Promise<unknown>, kind: 'node' | 'edge'): Promise<Record<string, any> | undefined> {
    const result = await operation
    if (result && typeof result === 'object') {
      if ('id' in result && 'version' in result && typeof result.id === 'number' && typeof result.version === 'number') {
        (kind === 'node' ? nodeVersions : edgeVersions).set(result.id, result.version)
      }
      return result as Record<string, any>
    }
    return undefined
  }

  // VueFlow 的节点和边数据（使用 shallowRef 避免 @vue-flow/core 深层类型的 TS2589 错误）
  const nodes = shallowRef<Node[]>([])
  const edges = shallowRef<Edge[]>([])

  // Loading 状态：追踪并发 API 请求数量
  const _pendingCount = ref(0)
  const loading = ref(false)
  const pendingEdgeDeletes = new Map<string, Promise<void>>()

  /** 包装异步操作，自动管理 loading 状态 */
  const withLoading = async <T>(fn: () => Promise<T>): Promise<T> => {
    _pendingCount.value++
    loading.value = true
    try {
      return await fn()
    } finally {
      _pendingCount.value--
      if (_pendingCount.value <= 0) {
        _pendingCount.value = 0
        loading.value = false
      }
    }
  }

  const getErrorMessage = (error: unknown) => {
    return error instanceof Error ? error.message : String(error)
  }

  const deleteEdgeById = async (edgeId: string) => {
    if (!edges.value.some(e => e.id === edgeId)) return

    const existingDelete = pendingEdgeDeletes.get(edgeId)
    if (existingDelete) {
      await existingDelete
      return
    }

    const deletePromise = (async () => {
      if (api?.value?.deleteEdge) {
        if (!Number.isNaN(Number(edgeId))) {
          try {
            await checked(api.value.deleteEdge(Number(edgeId)), 'edge')
          } catch (error) {
            throw new Error(
              text(
                `删除连线 ${edgeId} 失败: ${getErrorMessage(error)}`,
                `Failed to delete edge ${edgeId}: ${getErrorMessage(error)}`
              ),
              { cause: error }
            )
          }
        }
      }

      edges.value = edges.value.filter(e => e.id !== edgeId)
    })()

    pendingEdgeDeletes.set(edgeId, deletePromise)

    try {
      await deletePromise
    } finally {
      pendingEdgeDeletes.delete(edgeId)
    }
  }

  // 将 FlowNode 转换为 VueFlow Node
  const toVueFlowNode = (node: FlowNode): Node => ({
    id: String(node.id),
    type: 'custom',
    position: { x: node.positionX ?? 0, y: node.positionY ?? 0 },
    data: {
      ...node,
      id: node.id,
      name: node.name,
      width: node.width,
      height: node.height,
      ...(node.data ? { meta: node.data } : {})
    }
  })

  // 将 FlowEdge 转换为 VueFlow Edge
  const toVueFlowEdge = (edge: FlowEdge): Edge => ({
    id: String(edge.id),
    type: 'custom',
    source: String(edge.sourceNodeId),
    target: String(edge.targetNodeId),
    sourceHandle: edge.sourceNodeHandlePos ?? undefined,
    targetHandle: edge.targetNodeHandlePos ?? undefined,
    label: edge.label,
    ...(edge.data ? { data: { ...edge.data } } : {})
  })

  let lastEmittedFlow: Flow | undefined

  // 从 Flow 数据初始化
  watch(
    () => flow.value,
    (newFlow) => {
      if (!newFlow || newFlow === lastEmittedFlow) return
      nodeVersions.clear()
      edgeVersions.clear()
      for (const node of newFlow.nodes ?? []) {
        if (node.id !== undefined && node.version !== undefined) nodeVersions.set(node.id, node.version)
      }
      for (const edge of newFlow.edges ?? []) {
        if (edge.id !== undefined && edge.version !== undefined) edgeVersions.set(edge.id, edge.version)
      }
      nodes.value = (newFlow.nodes ?? []).map(toVueFlowNode)
      edges.value = (newFlow.edges ?? []).map(toVueFlowEdge)
    },
    { immediate: true }
  )

  // 通知外部数据更新
  const emitUpdate = () => {
    if (!onUpdateModel?.value) return

    const updatedFlow: Flow = {
      id: flow.value?.id ?? 0,
      ...flow.value,
      nodes: nodes.value.map((n) => {
        const baseNode = flow.value?.nodes?.find(item => String(item.id) === n.id)
        const id = n.data.id ?? Number(n.id)
        return {
          ...baseNode,
          id,
          version: nodeVersions.get(id) ?? baseNode?.version,
          name: n.data.name ?? '',
          positionX: n.position.x,
          positionY: n.position.y,
          width: n.data.width,
          height: n.data.height
        } as FlowNode
      }),
      edges: edges.value.map((e) => {
        const baseEdge = flow.value?.edges?.find(item => String(item.id) === e.id)
        const id = Number(e.id) || undefined
        return {
          ...baseEdge,
          id,
          version: id !== undefined ? (edgeVersions.get(id) ?? baseEdge?.version) : baseEdge?.version,
          sourceNodeId: Number(e.source),
          targetNodeId: Number(e.target),
          sourceNodeHandlePos: e.sourceHandle ?? undefined,
          targetNodeHandlePos: e.targetHandle ?? undefined,
          label: typeof e.label === 'string' ? e.label : undefined
        } as FlowEdge
      })
    }
    lastEmittedFlow = updatedFlow
    onUpdateModel.value(updatedFlow)
  }

  // 删除节点
  const deleteNode = async (nodeId: string) => {
    const doDelete = async () => {
      const relatedEdgeIds = [...new Set(edges.value
        .filter(e => e.source === nodeId || e.target === nodeId)
        .map(e => e.id))]

      try {
        await Promise.all(relatedEdgeIds.map(edgeId => deleteEdgeById(edgeId)))
      } catch (error) {
        emitUpdate()
        throw new Error(
          text(
            `删除节点 ${nodeId} 的关联连线失败: ${getErrorMessage(error)}`,
            `Failed to delete edges connected to node ${nodeId}: ${getErrorMessage(error)}`
          ),
          { cause: error }
        )
      }

      if (api?.value?.deleteNode) {
        try {
          await checked(api.value.deleteNode(Number(nodeId)), 'node')
        } catch (error) {
          emitUpdate()
          throw new Error(
            text(
              `删除节点 ${nodeId} 失败: ${getErrorMessage(error)}`,
              `Failed to delete node ${nodeId}: ${getErrorMessage(error)}`
            ),
            { cause: error }
          )
        }
      }

      nodes.value = nodes.value.filter(n => n.id !== nodeId)
      emitUpdate()
    }
    if (api?.value) await withLoading(doDelete)
    else await doDelete()
  }

  // 删除边
  const deleteEdge = async (edgeId: string) => {
    const doDelete = async () => {
      await deleteEdgeById(edgeId)
      emitUpdate()
    }
    if (api?.value) await withLoading(doDelete)
    else await doDelete()
  }

  // 创建边
  const createEdge = async (params: Connection) => {
    const doCreate = async () => {
      let edgeId = `e-${params.source}-${params.sourceHandle}-${params.target}-${params.targetHandle}-${Date.now()}`
      const label: string | undefined = undefined

      if (api?.value?.createEdge) {
        const created = await checked(api.value.createEdge({
          id: 0,
          flowId: flow.value?.id,
          sourceNodeId: Number(params.source),
          targetNodeId: Number(params.target),
          sourceNodeHandlePos: params.sourceHandle ?? undefined,
          targetNodeHandlePos: params.targetHandle ?? undefined
        }), 'edge')
        if (created && typeof created === 'object' && 'id' in created && created.id !== undefined) {
          edgeId = String(created.id)
        }
      }

      const newEdge: Edge = {
        id: edgeId,
        type: 'custom',
        source: params.source,
        target: params.target,
        sourceHandle: params.sourceHandle ?? undefined,
        targetHandle: params.targetHandle ?? undefined,
        label
      }
      edges.value = [...edges.value, newEdge]
      emitUpdate()
    }
    if (api?.value) await withLoading(doCreate)
    else await doCreate()
  }

  // 重连边（乐观更新：立即移动到新位置，带 opacity 表示 pending 状态）
  const reconnectEdge = async (oldEdgeId: string, connection: Connection) => {
    // 没有 API 时，直接本地删旧建新
    if (!api?.value) {
      edges.value = edges.value.filter(e => e.id !== oldEdgeId)
      const newEdge: Edge = {
        id: `e-${connection.source}-${connection.sourceHandle}-${connection.target}-${connection.targetHandle}-${Date.now()}`,
        type: 'custom',
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined
      }
      edges.value = [...edges.value, newEdge]
      emitUpdate()
      return
    }

    // 保存旧边（用于 rollback）
    const oldEdge = edges.value.find(e => e.id === oldEdgeId)
    const oldEdgeBackup = oldEdge ? { ...oldEdge } : undefined

    // 乐观更新：立即替换为新边，带 opacity 表示 pending
    const tempId = `e-pending-${Date.now()}`
    const pendingEdge: Edge = {
      id: tempId,
      type: 'custom',
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? undefined,
      targetHandle: connection.targetHandle ?? undefined,
      label: oldEdge?.label,
      style: { ...((oldEdge?.style as Record<string, any>) ?? {}), opacity: 0.5 }
    }
    edges.value = [...edges.value.filter(e => e.id !== oldEdgeId), pendingEdge]
    emitUpdate()

    // 后台调用 API
    await withLoading(async () => {
      try {
        // 1. 删除旧边
        if (api.value?.deleteEdge) {
          if (!Number.isNaN(Number(oldEdgeId))) {
            await checked(api.value.deleteEdge(Number(oldEdgeId)), 'edge')
          }
        }

        // 2. 创建新边
        let finalId = tempId
        const label: string | undefined = typeof pendingEdge.label === 'string' ? pendingEdge.label : undefined

        if (api.value?.createEdge) {
          const created = await checked(api.value.createEdge({
            id: 0,
            flowId: flow.value?.id,
            sourceNodeId: Number(connection.source),
            targetNodeId: Number(connection.target),
            sourceNodeHandlePos: connection.sourceHandle ?? undefined,
            targetNodeHandlePos: connection.targetHandle ?? undefined,
            label
          }), 'edge')
          if (created && typeof created === 'object' && 'id' in created && created.id !== undefined) {
            finalId = String(created.id)
          }
        }

        // 3. 成功：用最终数据替换 pending 边，移除 opacity
        const idx = edges.value.findIndex(e => e.id === tempId)
        if (idx !== -1) {
          const { opacity: _, ...restStyle } = (edges.value[idx]!.style as Record<string, any>) ?? {}
          edges.value[idx] = {
            ...edges.value[idx]!,
            id: finalId,
            label,
            style: Object.keys(restStyle).length > 0 ? restStyle : undefined
          } as Edge
          edges.value = [...edges.value]
          emitUpdate()
        }
      } catch {
        // 失败：rollback，恢复旧边
        edges.value = edges.value.filter(e => e.id !== tempId)
        if (oldEdgeBackup) {
          edges.value = [...edges.value, oldEdgeBackup]
        }
        emitUpdate()
      }
    })
  }

  // 更新节点位置
  const updateNodePosition = async (nodeId: string, x: number, y: number) => {
    const doUpdate = async () => {
      const node = nodes.value.find(n => n.id === nodeId)
      if (node) {
        if (api?.value?.updateNode) {
          await checked(api.value.updateNode({
            id: node.data.id ?? Number(nodeId),
            version: nodeVersions.get(Number(nodeId)),
            positionX: x,
            positionY: y
          } as FlowNode), 'node')
        }
        node.position = { x, y }
        emitUpdate()
      }
    }
    if (api?.value) await withLoading(doUpdate)
    else await doUpdate()
  }

  // 更新节点尺寸
  const updateNodeDimensions = async (nodeId: string, dimensions: UseFlowResizeDimensions) => {
    const doUpdate = async () => {
      const node = nodes.value.find(n => n.id === nodeId)
      if (node) {
        if (api?.value?.updateNode) {
          await checked(api.value.updateNode({
            id: node.data.id ?? Number(nodeId),
            version: nodeVersions.get(Number(nodeId)),
            width: dimensions.width,
            height: dimensions.height,
            ...(dimensions.x !== undefined ? { positionX: dimensions.x } : {}),
            ...(dimensions.y !== undefined ? { positionY: dimensions.y } : {})
          } as FlowNode), 'node')
        }
        if (dimensions.x !== undefined || dimensions.y !== undefined) {
          node.position = {
            x: dimensions.x ?? node.position.x,
            y: dimensions.y ?? node.position.y
          }
        }
        node.data = {
          ...node.data,
          width: dimensions.width,
          height: dimensions.height
        }
        emitUpdate()
      }
    }
    if (api?.value) await withLoading(doUpdate)
    else await doUpdate()
  }

  // 更新边标签
  const updateEdgeLabel = async (edgeId: string, label: string) => {
    const doUpdate = async () => {
      const edge = edges.value.find(e => e.id === edgeId)
      if (edge) {
        if (api?.value?.updateEdge) {
          if (!Number.isNaN(Number(edgeId))) {
            await checked(api.value.updateEdge({
              id: Number(edgeId),
              version: edgeVersions.get(Number(edgeId)),
              sourceNodeId: Number(edge.source),
              targetNodeId: Number(edge.target),
              sourceNodeHandlePos: edge.sourceHandle ?? undefined,
              targetNodeHandlePos: edge.targetHandle ?? undefined,
              label: label || undefined
            } as FlowEdge), 'edge')
          }
        }
        edge.label = label || undefined
        emitUpdate()
      }
    }
    if (api?.value) await withLoading(doUpdate)
    else await doUpdate()
  }

  // 更新节点数据
  const updateNode = async (updatedNode: FlowNode) => {
    const doUpdate = async () => {
      const index = nodes.value.findIndex(n => n.id === String(updatedNode.id))
      if (index !== -1) {
        if (api?.value?.updateNode) {
          await checked(api.value.updateNode({ ...updatedNode, version: nodeVersions.get(updatedNode.id) ?? updatedNode.version }), 'node')
        }
        nodes.value[index]!.data = {
          ...nodes.value[index]!.data,
          ...updatedNode,
          id: updatedNode.id,
          name: updatedNode.name
        }
        emitUpdate()
      }
    }
    if (api?.value) await withLoading(doUpdate)
    else await doUpdate()
  }

  // 创建新节点
  const createNode = async () => {
    const doCreate = async () => {
      const positionX = Math.round((200 + Math.random() * 200) / GRID_SIZE) * GRID_SIZE
      const positionY = Math.round((200 + Math.random() * 200) / GRID_SIZE) * GRID_SIZE
      const defaultName = text(`节点 ${nodes.value.length + 1}`, `Node ${nodes.value.length + 1}`)

      let nodeId = Date.now()
      const nodeName = defaultName
      const nodeWidth = 120
      const nodeHeight = 40

      if (api?.value?.createNode) {
        const created = await checked(api.value.createNode({
          id: 0,
          flowId: flow.value?.id,
          name: defaultName,
          positionX,
          positionY,
          width: 120,
          height: 40
        }), 'node')
        if (created && typeof created === 'object' && 'id' in created && typeof created.id === 'number') {
          nodeId = created.id
        }
      }

      const newNode: Node = {
        id: String(nodeId),
        type: 'custom',
        position: { x: positionX, y: positionY },
        data: {
          id: nodeId,
          name: nodeName,
          width: nodeWidth,
          height: nodeHeight
        }
      }
      nodes.value = [...nodes.value, newNode]
      emitUpdate()
    }
    if (api?.value) await withLoading(doCreate)
    else await doCreate()
  }

  // 同步节点数据（添加事件处理器和样式）
  const syncNodes = (createHandlers: (nodeId: string) => Record<string, any>) => {
    nodes.value.forEach((node) => {
      const handlers = createHandlers(node.id)
      Object.assign(node.data, handlers)
    })
  }

  // 同步边数据（添加事件处理器）
  const syncEdges = (createHandlers: (edgeId: string) => Record<string, any>) => {
    edges.value.forEach((edge) => {
      const handlers = createHandlers(edge.id)
      if (!edge.data) edge.data = {}
      Object.assign(edge.data, handlers)
    })
  }

  return {
    nodes,
    edges,
    GRID_SIZE,
    loading,
    deleteNode,
    deleteEdge,
    createEdge,
    reconnectEdge,
    updateNodePosition,
    updateNodeDimensions,
    updateNode,
    createNode,
    syncNodes,
    updateEdgeLabel,
    syncEdges
  }
}
