<script setup lang="ts" generic="T">
import { computed, ref } from 'vue'
import type { VTableProps, VColumn } from '#v/types'
import { useAuth } from '#v/composables/useAuth'
import { permissionSettingsKey } from '#v/utils/permissions'
import { useResourcePermission } from '#v/composables/useResourcePermission'
import TableView from './TableView.vue'

const props = defineProps<VTableProps<T> & { page?: boolean }>()
const resource = computed(() => props.resource || props.useApiGroup?.().resource || props.name)
const access = useResourcePermission(resource)
const { loginUser } = useAuth()
const view = ref<any>(null)
const allowedProps = computed(() => ({
  ...props,
  resource: resource.value,
  settingsKey: permissionSettingsKey(props.settingsKey || props.name, loginUser.value?.id || 0, access.permission.value),
  bizColumns: props.bizColumns.filter((column) => {
    const key = 'accessorKey' in column ? String(column.accessorKey) : ''
    if (column.permissionFields?.length) return column.permissionFields.every(field => access.canColumn(field, 'view'))
    return !key || access.canColumn(key, 'view')
  }).map((column) => {
    const key = 'accessorKey' in column ? String(column.accessorKey) : ''
    return { ...column, filterOption: key && access.canColumn(key, 'filter') ? column.filterOption : undefined,
      sortOption: key && access.canColumn(key, 'sort') ? column.sortOption : undefined } as VColumn<T>
  }),
  extraWhereQueryOptions: props.extraWhereQueryOptions?.filter(option => access.canColumn(String(option.field), 'filter')),
  extraOrderQueryOptions: props.extraOrderQueryOptions?.filter(option => access.canColumn(String(option.field), 'sort')),
  disableCreation: props.disableCreation || !access.can('create'),
  disableRowCopy: props.disableRowCopy || !access.can('create'),
  disableRowUpdate: props.disableRowUpdate || !access.can('edit'),
  disableRowDeletion: props.disableRowDeletion || !access.can('delete'),
  disableBatchDeletion: props.disableBatchDeletion || !access.can('delete'),
  exportExcel: access.can('export') ? props.exportExcel : undefined
}))
const key = computed(() => JSON.stringify(access.permission.value))
defineExpose({
  data: computed(() => view.value?.data ?? []), stats: computed(() => view.value?.stats ?? []),
  refresh: () => view.value?.refresh(),
  createRow: (row: T) => view.value?.createRow(row), updateRow: (row: T) => view.value?.updateRow(row), deleteRow: (row: T) => view.value?.deleteRow(row)
})
</script>

<template>
  <TableView
    v-if="access.ready.value && access.can('view')"
    :key="key"
    ref="view"
    v-bind="allowedProps"
  >
    <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps || {}" />
    </template>
  </TableView>
  <div v-else class="p-4 space-y-3" role="status">
    <p>{{ access.loading.value ? '正在检查访问权限…' : access.error.value ? '无法读取访问权限' : '无权查看此资源' }}</p>
    <UButton
      v-if="!access.loading.value"
      label="重新检查"
      color="neutral"
      variant="outline"
      @click="access.reload"
    />
  </div>
</template>
