import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import type { IssueRecord } from '#v/types/index'

export const useIssueRecordApi = createSharedComposable(() => useApi<IssueRecord>('/sys/issues'))
