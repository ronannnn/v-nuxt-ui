import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { JobTitle } from '#v/types/index'

export const useJobTitleApi = createSharedComposable(() => useApi<JobTitle>('/job-titles'))
