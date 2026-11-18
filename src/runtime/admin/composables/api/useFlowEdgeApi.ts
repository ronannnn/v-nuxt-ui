import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { FlowEdge } from '#v/types/index'

export const useFlowEdgeApi = createSharedComposable(() => useApi<FlowEdge>('/flows/edges'))
