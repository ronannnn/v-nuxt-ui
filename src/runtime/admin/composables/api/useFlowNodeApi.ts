import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { FlowNode } from '#v/types/index'

export const useFlowNodeApi = createSharedComposable(() => useApi<FlowNode>('/flows/nodes'))
