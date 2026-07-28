import { createSharedComposable } from '@vueuse/core'
import { useApi, usePostFetch, useGetFetch } from './useApi'
import type { ApiGroup, TableColumn, UserTableColumn, MergedTableColumn, RequestResult } from '#v/types'
import type { Ref } from 'vue'

export const useTableColumnApi = createSharedComposable((): ApiGroup<TableColumn> & {
  getMergedColumns(tblName: string): Promise<{ data: Ref<RequestResult<MergedTableColumn[]>> }>
  saveUserColumns(tblName: string, configs: UserTableColumn[]): Promise<{ data: Ref<RequestResult<void>> }>
} => ({
  ...useApi<TableColumn>('/table-columns'),
  async getMergedColumns(tblName: string) {
    return useGetFetch<MergedTableColumn[]>(`/table-columns/merged?tblName=${encodeURIComponent(tblName)}`)
  },
  async saveUserColumns(tblName: string, configs: UserTableColumn[]) {
    return usePostFetch('/table-columns/user-config', { tblName, configs })
  }
}))
