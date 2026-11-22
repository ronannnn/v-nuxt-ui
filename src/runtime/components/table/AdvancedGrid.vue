<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, h, ref } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import UButton from '@nuxt/ui/components/Button.vue'
import { getGroupedRowModel } from '@tanstack/table-core'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{
  data: T[]
  columns: TableColumn<T>[]
  rowKey?: string
  treeField?: string
  labelField?: string
  groupBy?: string
  virtualize?: boolean
  height?: number
}>()
const { text } = useLibraryLocale()
const expanded = ref<true | Record<string, boolean>>({})
const grouping = computed(() => (props.groupBy ? [props.groupBy] : []))
const rowIdOf = (row: T) => String(row[props.rowKey ?? 'id'])
const columns = computed(() =>
  props.columns.map((col, index) => {
    if (index > 0 || (!props.treeField && !props.groupBy && typeof col.cell === 'function')) return col
    return {
      ...col,
      cell: (ctx: any) =>
        h(
          'div',
          {
            class: 'flex items-center gap-2',
            style: { paddingLeft: `${ctx.row.depth * 20}px` }
          },
          [
            ctx.row.getCanExpand()
              ? h(UButton, {
                  'icon': ctx.row.getIsExpanded()
                    ? 'i-lucide-chevron-down'
                    : 'i-lucide-chevron-right',
                  'color': 'neutral',
                  'variant': 'ghost',
                  'size': 'xs',
                  'aria-expanded': ctx.row.getIsExpanded(),
                  'aria-label': ctx.row.getIsExpanded()
                    ? text('折叠分组', 'Collapse group')
                    : text('展开分组', 'Expand group'),
                  'onClick': () => ctx.row.toggleExpanded()
                })
              : h('span', { class: 'w-6' }),
            h(
              'span',
              { class: ctx.row.getCanExpand() ? 'font-medium' : '' },
              ctx.row.getIsGrouped()
                ? `${ctx.row.groupingValue} (${ctx.row.subRows.length})`
                : String(
                    props.labelField
                      ? ctx.row.original[props.labelField]
                      : (ctx.getValue() ?? '')
                  )
            )
          ]
        )
    } as TableColumn<T>
  })
)
const children = (row: T) =>
  props.treeField ? (row[props.treeField] as T[] | undefined) : undefined
</script>

<template>
  <div class="overflow-hidden">
    <div
      v-if="treeField || groupBy"
      class="flex items-center justify-between border-b border-default px-4 py-3"
    >
      <span class="text-sm text-muted">{{
        text("展开查看层级与分组数据", "Expand to explore hierarchy and groups")
      }}</span><UButton
        size="xs"
        color="neutral"
        variant="outline"
        :aria-expanded="expanded === true"
        :label="
          expanded === true
            ? text('全部折叠', 'Collapse all')
            : text('全部展开', 'Expand all')
        "
        @click="expanded = expanded === true ? {} : true"
      />
    </div>
    <UTable
      v-model:expanded="expanded"
      :data="data"
      :watch-options="{ deep: false }"
      :columns="columns"
      :grouping="grouping"
      :grouping-options="{
        getGroupedRowModel: getGroupedRowModel(),
        groupedColumnMode: false
      }"
      :get-sub-rows="children"
      :get-row-id="rowIdOf"
      :virtualize="virtualize ? { estimateSize: 49, overscan: 8 } : false"
      sticky
      :style="{ maxHeight: `${height ?? 520}px` }"
      :ui="{ thead: '!bg-default !backdrop-blur-none', th: 'bg-default border-b px-4 font-bold h-(--ui-table-header-height)', td: 'group-has-[td:not(:empty)]:border-b' }"
    >
      <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
        <slot :name="name" v-bind="slotProps || {}" />
      </template>
    </UTable>
  </div>
</template>

<style scoped>
:deep(tbody > tr > td[colspan]:empty) {
  display: none;
}
</style>
