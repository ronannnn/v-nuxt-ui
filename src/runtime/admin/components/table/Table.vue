<script setup lang="ts">
import type { VColumn, Table } from '#v/types/index'
import { useOverlay } from '@nuxt/ui/composables'
import { useTableApi } from '#v/composables/api/useTableApi'
import { getOprColumns } from '#v/constants/columns'
import TablePage from '#v/components/table/Page.vue'
import SaveModal from './SaveModal.vue'

const modal = useOverlay().create(SaveModal)
const columns: VColumn<Table>[] = [
  { accessorKey: 'name', header: '表名', sortOption: true, filterOption: { type: 'input', initHide: false } },
  { accessorKey: 'label', header: '显示名', filterOption: { type: 'input', initHide: false } },
  ...getOprColumns<Table>()
]
</script>

<template>
  <TablePage
    name="tables"
    resource="tables"
    cn-name="资源配置"
    :use-api-group="useTableApi"
    :biz-columns="columns"
    :disable-creation="true"
    :disable-row-copy="true"
    :disable-row-deletion="true"
    :disable-batch-deletion="true"
    @edit-row-from-modal="async (row: Table) => (await modal.open({ model: { ...row } }).result) === true"
  />
</template>
