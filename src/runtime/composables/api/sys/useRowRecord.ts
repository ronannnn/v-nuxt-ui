import { createSharedComposable } from '@vueuse/core'
import { usePostFetch } from '../useApi'
import type { PageResult, RowRecord, RowRecordPayload } from '#v/types'
import type { UseFetchOptions } from 'nuxt/app'

// Audit history has a read-only use case, not generic writable CRUD.
export const useRowRecordApi = createSharedComposable(() => ({
  getHistory: (payload: RowRecordPayload, options: UseFetchOptions<PageResult<RowRecord>> = {}) =>
    usePostFetch<PageResult<RowRecord>>('/row-records/history', payload, options)
}))
