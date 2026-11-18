<script setup lang="ts">
import { h, ref, watch } from 'vue'
import type { TableColumn } from '#v/types/index'
import { useOverlay } from '@nuxt/ui/composables'
import UButton from '@nuxt/ui/components/Button.vue'
import { useTableColumnApi } from '#v/composables/api/useTableColumnApi'
import { useResourcePermission } from '#v/composables/useResourcePermission'
import TableColumnModal from './TableColumnModal.vue'

const props = defineProps<{ tableId: number }>()
const api = useTableColumnApi()
const access = useResourcePermission('table_columns')
const modal = useOverlay().create(TableColumnModal)
const columns = ref<TableColumn[]>([])
const error = ref('')
const loading = ref(false)
let generation = 0
async function load() {
  const current = ++generation
  columns.value = []
  if (!props.tableId || !access.can('view')) return
  loading.value = true
  try {
    const result = await api.listAll({ whereQuery: { items: [{ field: 'tableId', opr: 'eq', value: props.tableId }] } })
    if (current !== generation) return
    if (result.data.value.error) error.value = result.data.value.error.message
    else columns.value = result.data.value.data.list
  } finally {
    if (current === generation) loading.value = false
  }
}
watch([() => props.tableId, access.permission], load, { immediate: true })
async function edit(column: TableColumn) {
  await modal.open({ column, onSaveColumn: async (value: TableColumn) => {
    const result = await api.update({ id: column.id, version: column.version, label: value.label,
      orderNo: value.orderNo, width: value.width, fixed: value.fixed, visible: value.visible })
    if (result.data.value.error) {
      error.value = result.data.value.error.message
      return false
    }
    await load()
    return true
  } }).result
}
const fields = [
  { accessorKey: 'columnKey', header: '字段' }, { accessorKey: 'label', header: '名称' },
  { accessorKey: 'orderNo', header: '顺序' }, { accessorKey: 'width', header: '宽度' },
  { id: 'actions', header: '操作', cell: ({ row }: { row: { original: TableColumn } }) => access.can('edit')
    ? h(UButton, { label: '编辑', size: 'xs', variant: 'ghost', onClick: () => edit(row.original) })
    : null }
]
</script>

<template>
  <section class="mt-4 space-y-3 border-t border-default pt-4">
    <h3 class="font-medium">
      字段定义与展示
    </h3>
    <p class="text-xs text-muted">
      字段由服务端模型注册，展示设置独立保存。
    </p>
    <UAlert v-if="error" :description="error" color="error" />
    <UTable
      v-if="access.can('view')"
      :data="columns"
      :columns="fields"
      :loading="loading"
    />
    <p v-else class="text-sm text-muted">
      无权查看字段配置。
    </p>
  </section>
</template>
