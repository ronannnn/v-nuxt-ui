import { createSharedComposable } from '@vueuse/core'
import { useGetFetch, usePostFetch } from './useApi'
import type { MergedTableColumn, ColumnMetaOverride } from '#v/types'

export const useColumnMetaApi = createSharedComposable(() => ({
  getMergedColumns(resource: string) {
    return useGetFetch<MergedTableColumn[]>(`/column-metas/merged?tblName=${encodeURIComponent(resource)}`)
  },
  saveUserColumns(resource: string, configs: ColumnMetaOverride[]) {
    return usePostFetch<undefined>('/column-metas/user-overrides', { tblName: resource, configs })
  }
}))
