<script setup lang="ts">
import { getOprColumns } from '#v/constants/columns'
import type { IssueRecord, VColumn } from '#v/types/index'
import { useOverlay } from '@nuxt/ui/composables'
import { useIssueRecordApi } from '#v/admin/composables/api/useIssueRecordApi'
import SysIssueRecordsSaveModal from './SaveModal.vue'
import TablePage from '#v/components/table/Page.vue'

const overlay = useOverlay()
const saveModal = overlay.create(SysIssueRecordsSaveModal)

const columns: VColumn<IssueRecord>[] = [
  {
    accessorKey: 'description',
    header: '描述',
    filterOption: {
      type: 'input'
    }
  },
  ...getOprColumns()
]
</script>

<template>
  <TablePage
    name="issue_records"
    cn-name="改进建议"
    :use-api-group="useIssueRecordApi"
    :biz-columns="columns"
    :extra-order-query-options="[
      { field: 'createdAt', label: '创建时间', defaultOpr: 'desc' }
    ]"
    :display-fn-in-delete-modal="model => model.description"
    @edit-row-from-modal="async (row: IssueRecord) => await saveModal.open({ model: row }).result"
  />
</template>
