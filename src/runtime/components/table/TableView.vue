<script setup lang="ts" generic="T">
import { useId } from 'vue'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { VTableProps } from '#v/types'
import { useProTableView } from '#v/composables/table/useTableView'
import USlideover from '@nuxt/ui/components/Slideover.vue'
import TableHeader from '#v/components/table/header/index.vue'
import TableQueryWhereDrawer from '#v/components/table/query/filter/Drawer.vue'
import TableQueryOrder from '#v/components/table/query/sort/index.vue'
import TablePagination from '#v/components/table/Pagination.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'

const props = withDefaults(defineProps<VTableProps<T> & { page?: boolean }>(), {
  singleRow: true,
  singleColumn: false,
  toolbarVisible: true
})

defineSlots<{
  'where-extra'?: () => any
  'where-inner-top'?: () => any
  'where-inner-bottom'?: () => any
  'where-inner-left'?: () => any
  'where-inner-right'?: () => any
}>()

const querySlotNames = ['where-extra', 'where-inner-top', 'where-inner-bottom', 'where-inner-left', 'where-inner-right'] as const

const tableAppearance = useTableAppearance()
const tablePortalId = `v-table-portal-${useId().replace(/[^A-Za-z0-9_-]/g, '-')}`
const {
  // data
  data,
  createRow,
  updateRow,
  deleteRow,
  stats,
  // crud
  fetchList,
  // row selection
  rowSelection,
  onUpdateRowSelection,
  // props
  tblProps,
  tblWhereQueryProps,
  tblHeaderProps,
  tblPaginationProps,
  // others
  tblContextMenuItems,
  // view
  tableWidth,
  updateTableWidth,
  tblClasses,
  tblUi
} = useProTableView<T>(props)

// expose
defineExpose({ createRow, updateRow, deleteRow, refresh: fetchList, stats, data })
</script>

<template>
  <div class="flex-1 flex flex-col overflow-hidden divide-y divide-default">
    <!-- A normal page header or actions mounted next to an embedding view's tabs. -->
    <div v-if="!toolbarPortal" data-slot="table-header" class="flex h-(--ui-header-height) shrink-0 items-center gap-3 bg-default px-4">
      <div class="flex min-w-0 items-center gap-2">
        <LayoutButtonCollapse v-if="page" />
        <span class="truncate font-semibold text-highlighted">{{ cnName }}</span>
      </div>
      <TableHeader
        v-if="toolbarVisible"
        v-bind="tblHeaderProps"
        :query-trigger-id="tablePortalId"
        class="ml-auto"
      />
    </div>
    <Teleport v-else-if="toolbarVisible" :to="toolbarPortal">
      <TableHeader v-bind="tblHeaderProps" :query-trigger-id="tablePortalId" />
    </Teleport>

    <!-- table -->
    <div :id="tablePortalId" ref="table" class="relative flex-1 flex flex-col h-full overflow-hidden">
      <!-- table -->
      <UContextMenu :size="tableAppearance.size" :items="tblContextMenuItems">
        <ScrollArea class="flex-1">
          <UTable
            v-bind="tblProps"
            :row-selection="rowSelection"
            :class="tblClasses"
            :ui="tblUi"
            @resize="updateTableWidth"
            @update:row-selection="onUpdateRowSelection"
          >
            <template v-if="expandable" #expanded="{ row }">
              <div
                class="px-1 py-3 sticky inset-4 bg-default"
                :style="{
                  width: `${tableWidth - 38}px`
                }"
              >
                <KeepAlive>
                  <component :is="expandVNode?.(row.original)" :key="row.original[rowKey as keyof T]" role="expand-row" />
                </KeepAlive>
              </div>
            </template>
          </UTable>
        </ScrollArea>
      </UContextMenu>
    </div>

    <!-- pagination -->
    <TablePagination v-bind="tblPaginationProps" class="z-2" />

    <TableQueryWhereDrawer
      ref="proTableQueryWhere"
      :portal-id="tablePortalId"
      :query-props="tblWhereQueryProps"
    >
      <template v-for="slot in querySlotNames.filter(slot => !!$slots[slot])" :key="slot" #[slot]>
        <slot :name="slot" />
      </template>
    </TableQueryWhereDrawer>

    <!-- query order -->
    <USlideover
      :open="tblHeaderProps.orderQueryProps.orderQueryOpen"
      side="top"
      :overlay="false"
      :modal="false"
      inset
      :portal="`#${tablePortalId}`"
      :ui="{
        content: '!absolute z-2 h-fit w-fit ml-auto'
      }"
      @update:open="tblHeaderProps.orderQueryProps.onUpdateOrderQueryOpen"
    >
      <template #content>
        <TableQueryOrder
          v-bind="tblHeaderProps.orderQueryProps"
          :trigger-fetching="tblHeaderProps.orderQueryProps.triggerFetching"
        />
      </template>
    </USlideover>
  </div>
</template>
