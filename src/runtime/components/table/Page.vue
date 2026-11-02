<script setup lang="ts" generic="T">
import { computed, ref } from 'vue'
import type { VTableProps } from '#v/types'
import AccessTable from './AccessTable.vue'

const props = withDefaults(defineProps<VTableProps<T>>(), { singleRow: true, singleColumn: false, toolbarVisible: true })
const table = ref<any>(null)
defineExpose({ data: computed(() => table.value?.data ?? []), stats: computed(() => table.value?.stats ?? []), refresh: () => table.value?.refresh(), createRow: (row: T) => table.value?.createRow(row), updateRow: (row: T) => table.value?.updateRow(row), deleteRow: (row: T) => table.value?.deleteRow(row) })
</script>

<template>
  <AccessTable ref="table" v-bind="props" :page="true">
    <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps || {}" />
    </template>
  </AccessTable>
</template>
