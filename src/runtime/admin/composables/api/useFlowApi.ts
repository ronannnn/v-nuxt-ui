import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { ApiGroup, Flow } from '#v/types/index'

export const useFlowApi = createSharedComposable((): ApiGroup<Flow> => ({
  ...useApi<Flow>('/flows')
}))
