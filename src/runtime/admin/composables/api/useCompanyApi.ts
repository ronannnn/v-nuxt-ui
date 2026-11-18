import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { Company } from '#v/types/index'

export const useCompanyApi = createSharedComposable(() => useApi<Company>('/companies'))
