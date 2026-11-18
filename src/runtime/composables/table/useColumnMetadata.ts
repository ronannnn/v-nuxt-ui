import { ref } from 'vue'
import { useTableApi } from '#v/composables/api/useTableApi'
import { useColumnMetaApi } from '#v/composables/api/useColumnMetaApi'
import type { Table, MergedTableColumn, ColumnMetaOverride } from '#v/types'

export function useColumnMetadata() {
  const tables = ref<Table[]>([])
  const tablesLoading = ref(false)
  const metadata = useColumnMetaApi()
  async function fetchTables() {
    tablesLoading.value = true
    try {
      const { data } = await useTableApi().listAll()
      if (data.value.error) throw data.value.error
      tables.value = data.value.data.list
    } finally {
      tablesLoading.value = false
    }
  }
  async function fetchMergedColumns(resource: string): Promise<MergedTableColumn[]> {
    const { data } = await metadata.getMergedColumns(resource)
    if (data.value.error) throw data.value.error
    return data.value.data
  }
  async function saveUserColumns(resource: string, configs: ColumnMetaOverride[]) {
    const { data } = await metadata.saveUserColumns(resource, configs)
    if (data.value.error) throw data.value.error
  }
  return { tables, tablesLoading, fetchTables, fetchMergedColumns, saveUserColumns }
}
