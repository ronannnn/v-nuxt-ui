<script setup lang="ts">
import { useOverlay } from '@nuxt/ui/composables'
import { useJobTitleApi } from '#v/admin/composables/api/useJobTitleApi'
import SysJobTitlesSaveModal from './SaveModal.vue'
import { getOprColumns } from '#v/constants/columns'
import { booleanOptions } from '#v/constants/options'
import UBadge from '@nuxt/ui/components/Badge.vue'
import { h } from 'vue'
import TablePage from '#v/components/table/Page.vue'
import type { VColumn, JobTitle } from '#v/types/index'

const overlay = useOverlay()
const saveModal = overlay.create(SysJobTitlesSaveModal)

const columns: VColumn<JobTitle>[] = [
  {
    accessorKey: 'name',
    header: '职位名称',
    sortOption: true,
    filterOption: {
      type: 'input',
      initHide: false
    }
  },
  {
    accessorKey: 'description',
    header: '描述',
    sortOption: true,
    filterOption: {
      type: 'input'
    }
  },
  {
    accessorKey: 'disabled',
    header: '禁用',
    cell: ({ cell }) => h(
      UBadge,
      {
        modelValue: cell.getValue(),
        label: cell.getValue() ? '是' : '否',
        variant: 'soft',
        color: cell.getValue() ? 'error' : 'neutral'
      }
    ),
    sortOption: true,
    filterOption: {
      type: 'select',
      items: booleanOptions
    }
  },
  {
    accessorKey: 'remark',
    header: '备注',
    sortOption: true
  },
  ...getOprColumns()
]
</script>

<template>
  <TablePage
    name="job_titles"
    cn-name="职位信息"
    :use-api-group="useJobTitleApi"
    :biz-columns="columns"
    :extra-order-query-options="[
      { field: 'createdAt', label: '创建时间', defaultOpr: 'desc' }
    ]"
    :display-fn-in-delete-modal="model => model.name"
    @edit-row-from-modal="async (row: JobTitle) => await saveModal.open({ model: row }).result"
  />
</template>
