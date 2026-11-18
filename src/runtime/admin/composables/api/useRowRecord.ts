import type { ApiRequestOptions } from '#v/types/request'
import { createSharedComposable } from '@vueuse/core'
import { usePostFetch } from '../../../composables/api/useApi'
import type { PageResult, RowRecord, RowRecordPayload } from '#v/types/index'

// Audit history has a read-only use case, not generic writable CRUD.
export const useRowRecordApi = createSharedComposable(() => ({
  getHistory: (payload: RowRecordPayload, options: ApiRequestOptions<PageResult<RowRecord>> = {}) =>
    usePostFetch<PageResult<RowRecord>>('/row-records/history', payload, options)
}))
