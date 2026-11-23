<script setup lang="ts" generic="T extends Record<string, any>">
import {
  computed,
  onMounted,
  onDeactivated,
  nextTick,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useToast } from '#imports'
import { createReusableTemplate } from '@vueuse/core'
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import type {
  QueryRequest,
  ResourcePermission
} from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useResourceQuery } from '#v/infra/useResourceQuery'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import FilterGroup from './query/filter/FilterGroup.vue'
import SaveQueryForm from './query/filter/SaveQueryForm.vue'
import SavedGroupBadges from './query/filter/SavedGroupBadges.vue'
import { filterFieldItems, initialFilterCondition, type FilterChoice } from './query/filter/filterConditions'
import QueryAdd from './query/QueryAdd.vue'
import QueryPanel from './query/QueryPanel.vue'
import type { Size } from '#v/types'
import { queryFieldIcon } from '#v/constants/table'
import { useResourceTableFilters } from '#v/composables/table/useResourceTableFilters'
import { useResourceTableColumns } from '#v/composables/table/useResourceTableColumns'
import { useResourceTableActions } from '#v/composables/table/useResourceTableActions'
import { useTableScrollEdges } from '#v/composables/table/useTableScrollEdges'
import TablePagination from './Pagination.vue'
import SortEditor from './query/sort/Editor.vue'
import { tableControlHeight, type TableDensity } from '#v/constants/tableSizes'
import TableColumnSettings from './ColumnSettings.vue'
import { describeColumn, useResourceColumnSettings } from '#v/composables/table/useResourceColumnSettings'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useTableToolbarOverflow } from '#v/composables/table/useTableToolbarOverflow'
import { defaultTableDisplaySettings, useTableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import TableSettingsPanel from './SettingsPanel.vue'
import TableDisplaySettings from './DisplaySettings.vue'
import ResourceTableDeleteModal from './ResourceTableDeleteModal.vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import ScrollArea from '#v/components/ScrollArea.vue'

const props = defineProps<{
  source: QuerySource<T> & {
    delete?: (id: number) => Promise<void>
    batchDelete?: (ids: number[]) => Promise<void>
    exportAll?: (query: QueryRequest, onItem: (item: T) => void, signal?: AbortSignal) => Promise<number>
  }
  columns: TableColumn<T>[]
  /** Include identity in this key when preferences are user-specific. */
  settingsKey: string
  rowKey?: string
  searchFields?: string[]
  filterChoices?: Record<string, FilterChoice[]>
  title?: string
  expandable?: boolean
  rowMenuItems?: (row: T) => DropdownMenuItem[] | DropdownMenuItem[][]
  bulkMenuItems?: (rows: T[]) => DropdownMenuItem[] | DropdownMenuItem[][]
  readOnly?: boolean
  fill?: boolean
  tree?: boolean
  treeColumn?: string
  parentKey?: string
  size?: Size
  paginationSize?: Size
  /** @deprecated Built-in toolbar buttons use sm. */
  toolbarSize?: Size
  /** @deprecated Built-in row action buttons use sm. */
  rowActionSize?: Size
  iconSize?: number
  expandIconSize?: number
  defaultColumnWidth?: number
  density?: TableDensity
  rowHeight?: number
  paginationMode?: 'offset' | 'cursor'
  showQuickSearch?: boolean
  /** @deprecated Filters now use one list of rule rows. */
  queryColumns?: 1 | 2 | 3 | 4
}>()
const emit = defineEmits<{
  create: []
  edit: [row: T]
  detail: [row: T]
  loaded: [permission: ResourcePermission]
}>()
const { text } = useLibraryLocale()
const toast = useToast()
const state = useResourceQuery<T>(
  () => props.source,
  props.tree
    ? { page: { mode: 'offset', number: 1, size: 500 } }
    : props.paginationMode === 'cursor'
      ? { page: { mode: 'cursor', size: 10 }, includeTotal: false }
      : {}
)
const {
  items,
  total,
  pageInfo,
  loading,
  error,
  metadata,
  permission,
  paginationMode: activePaginationMode,
  page,
  size: pageSize,
  cursorStack,
  filter,
  sort,
  can,
  canColumn,
  resetCursor,
  nextCursorPage,
  prevCursorPage,
  refresh
} = state
const {
  search,
  rules,
  ruleLogic,
  filterWidth,
  savedFilterGroups,
  activeFilterCount,
  draftFilterCount,
  resetFilterDraft,
  saveFilterGroup,
  loadFilterGroup,
  removeSavedFilterGroup,
  applyFilterDraft
} = useResourceTableFilters<T>({
  settingsKey: () => props.settingsKey,
  fields: () => filterMetadata.value?.fields,
  searchFields: () => props.searchFields,
  filter
})
const selection = ref<Record<string, boolean>>({})
const expanded = ref<true | Record<string, boolean>>({})
const filterOpen = ref(false)
const filterPickerOpen = ref(false)
const [DefineFilterTrigger, ReuseFilterTrigger] = createReusableTemplate()
const pendingFilterFocus = ref<{ field: string } | 'group'>()
const filterGroup = useTemplateRef('filterGroup')
function onFilterAutoFocus() {
  const target = pendingFilterFocus.value
  pendingFilterFocus.value = undefined
  if (target === 'group') filterGroup.value?.startGroup()
  else if (target) filterGroup.value?.focusField(target.field)
}
const filterSaveOpen = ref(false)
const settingsOpen = ref(false)
const columnsOpen = ref(false)
const orderOpen = ref(false)
const toolbarMenuOpen = ref(false)
const { overflowed, actionAttrs } = useTableToolbarOverflow()
let pendingToolbarOverlay: 'filter' | 'sort' | undefined
const table = useTemplateRef<{ tableRef?: HTMLTableElement | null }>('table')
const tableContainer = useTemplateRef<HTMLElement>('tableContainer')
const displaySettings = useTableDisplaySettings()
const tableAppearance = useTableAppearance()
const effectiveButtonSize = computed(() => tableAppearance.value.size)
const effectivePaginationSize = computed(() => props.paginationSize ?? 'xs')
const effectiveIconSize = computed(() => tableAppearance.value.icon)
const tableTextClass = computed(() => tableAppearance.value.text)
const route = useRoute()
function closePanels() {
  settingsOpen.value = false
  columnsOpen.value = false
  filterOpen.value = false
  filterPickerOpen.value = false
  orderOpen.value = false
  pendingToolbarOverlay = undefined
  toolbarMenuOpen.value = false
  filterSaveOpen.value = false
}
watch(filterOpen, (open) => {
  if (!open) filterSaveOpen.value = false
})
watch(draftFilterCount, (count) => {
  if (!count) filterSaveOpen.value = false
})
watch(() => route.fullPath, closePanels)
watch(() => props.settingsKey, closePanels)
onBeforeRouteLeave(closePanels)
onDeactivated(closePanels)
const allowedColumn = (column: TableColumn<T>) => !('accessorKey' in column) || canColumn(String(column.accessorKey), 'view')
const baseColumns = computed(() => props.columns.filter(allowedColumn))
const deniedColumns = computed(() => permission.value
  ? props.columns.filter(column => !allowedColumn(column)).map(describeColumn)
  : [])
const {
  visibility,
  pinning,
  sizing,
  order,
  fieldLabels,
  configurable,
  settingsColumns,
  updateColumnGroup,
  fixColumn,
  toggleColumn,
  resetColumnSettings
} = useResourceColumnSettings(() => props.settingsKey, () => baseColumns.value, () => [
  ...(can('view') ? ['select'] : []),
  ...(props.expandable && !props.tree ? ['expand'] : [])
])

const {
  rowIdOf,
  selectedIds,
  operationError,
  busy,
  exporting,
  exportCount,
  cancelExport,
  deleteIds,
  confirmOpen,
  remove,
  bulkActions,
  rowActions,
  moreActions,
  toolbarActions
} = useResourceTableActions<T>({
  source: () => props.source,
  title: () => props.title,
  settingsKey: () => props.settingsKey,
  rowKey: () => props.rowKey,
  readOnly: () => props.readOnly,
  rowMenuItems: props.rowMenuItems,
  bulkMenuItems: props.bulkMenuItems,
  items,
  page,
  loading,
  request: state.request,
  selection,
  expanded,
  configurable,
  visibility,
  activeFilterCount,
  sort,
  overflowed,
  settingsOpen,
  columnsOpen,
  can,
  canColumn,
  refresh,
  clearFilters,
  requestToolbarOverlay,
  onCreate: () => emit('create'),
  onEdit: row => emit('edit', row),
  onDetail: row => emit('detail', row)
})

const viewportWidth = ref(0)
const {
  actionColumnWidth,
  defaultColumn,
  columns,
  tableWidth,
  settingsColumnWidths,
  setColumnWidth,
  fitColumnWidth,
  resetColumnWidth,
  tableRows
} = useResourceTableColumns<T>({
  baseColumns,
  items,
  metadata,
  sort,
  loading,
  visibility,
  sizing,
  viewportWidth,
  tableRef: (): HTMLTableElement | null | undefined => table.value?.tableRef,
  can,
  canColumn,
  rowIdOf,
  refreshFirstPage,
  openFilterField,
  resizable: () => displaySettings.value.resizable,
  expandable: () => props.expandable,
  tree: () => props.tree,
  treeColumn: () => props.treeColumn,
  parentKey: () => props.parentKey,
  defaultColumnWidth: () => props.defaultColumnWidth,
  expandIconSize: () => props.expandIconSize,
  effectiveButtonSize,
  effectiveIconSize,
  tableTextClass
})

const { viewportWidth: measuredViewportWidth, pinnedShadowClasses } = useTableScrollEdges({
  container: tableContainer,
  tableEl: (): HTMLElement | null | undefined => table.value?.tableRef,
  stickyExpanded: () => displaySettings.value.sticky,
  watchSources: [tableWidth, items, expanded, displaySettings]
})
watch(measuredViewportWidth, (w) => {
  viewportWidth.value = w
}, { immediate: true })

const filterLabels = computed<Record<string, string>>(() => ({
  version: text('版本', 'Version'),
  description: text('描述', 'Description'),
  createdAt: text('创建日期', 'Created at'),
  updatedAt: text('更新时间', 'Updated at'),
  ...fieldLabels.value
}))
const filterMetadata = computed(() => {
  if (!metadata.value) return undefined
  const columnOrder = new Map(Object.keys(fieldLabels.value).map((key, index) => [key, index]))
  const position = (key: string) => columnOrder.get(key) ?? Number.MAX_SAFE_INTEGER
  const fields = metadata.value.fields.filter(field => field.filterable && canColumn(field.key, 'filter'))
    .toSorted((a, b) => position(a.key) - position(b.key))
  return { ...metadata.value, fields }
})
function openFilterField(key: string) {
  const field = filterMetadata.value?.fields.find(field => field.key === key)
  if (!field) return
  filterSaveOpen.value = false
  if (!rules.value.some(rule => 'field' in rule && rule.field === key)) {
    const hasChoices = !!props.filterChoices?.[key]?.length || field.type === 'boolean'
    rules.value = [...rules.value, initialFilterCondition(field, hasChoices)]
  }
  if (filterOpen.value) {
    void nextTick(() => filterGroup.value?.focusField(key))
  } else {
    pendingFilterFocus.value = { field: key }
    filterOpen.value = true
  }
  filterPickerOpen.value = false
  orderOpen.value = false
}
const savedFilterNames = computed(() => savedFilterGroups.value.map(group => group.name))
const initialFilterItems = computed<DropdownMenuItem[]>(() => {
  const fields = filterFieldItems(filterMetadata.value?.fields ?? [], filterLabels.value, props.filterChoices)
  if (!fields.length) return [{ label: text('没有可查询的字段', 'No filterable fields'), disabled: true }]
  return fields.map(field => ({
    ...field,
    onSelect: (event: Event) => {
      event.preventDefault()
      openFilterField(field.value)
    }
  }))
})
const showFilterEditor = computed(() =>
  filterOpen.value || rules.value.length > 0 || !!search.value.trim() || activeFilterCount.value > 0
)
const clearsActiveFilter = computed(() => !rules.value.length && !search.value.trim() && activeFilterCount.value > 0)
const canApplyFilter = computed(() => draftFilterCount.value > 0 || !!search.value.trim() || clearsActiveFilter.value)
function openFilterPanelFromMenu(event: Event) {
  event.preventDefault()
  filterOpen.value = true
  filterPickerOpen.value = false
}
function openNewFilterGroup(event: Event) {
  pendingFilterFocus.value = 'group'
  openFilterPanelFromMenu(event)
}
const filterMenuActions = computed(() => [
  ...(filterMetadata.value?.fields.length
    ? [{
        label: text('添加条件组', 'Add condition group'),
        icon: 'i-lucide-copy-plus',
        onSelect: openNewFilterGroup
      }]
    : []),
  ...(savedFilterNames.value.length
    ? [{
        label: text('已保存的条件组', 'Saved queries'),
        icon: 'i-lucide-bookmark',
        onSelect: openFilterPanelFromMenu
      }]
    : [])
])
function loadNamedFilterGroup(name: string) {
  const group = savedFilterGroups.value.find(group => group.name === name)
  if (!group) return
  loadFilterGroup(group)
  filterSaveOpen.value = false
}
function saveNamedQuery(name: string) {
  saveFilterGroup(name)
  filterSaveOpen.value = false
  toast.add({ title: text('查询已保存', 'Query saved'), icon: 'i-lucide-check' })
}

function clearFilters() {
  resetFilterDraft()
  applyFilters()
}
function applyFiltersOnEnter(event: KeyboardEvent) {
  if (canApplyFilter.value && !event.isComposing && !event.defaultPrevented && event.target instanceof HTMLInputElement && event.target.hasAttribute('data-filter-value'))
    applyFilters()
}
function applyFilters() {
  applyFilterDraft()
  filterOpen.value = false
  refreshFirstPage()
}
watch([page, pageSize], () => {
  selection.value = {}
  expanded.value = {}
  void refresh()
})
watch(permission, (value) => {
  if (value) emit('loaded', value)
})
onMounted(() => {
  void refresh()
})

const orderOptions = computed(() => (metadata.value?.fields ?? [])
  .filter(field => field.sortable && Object.hasOwn(fieldLabels.value, field.key) && canColumn(field.key, 'sort'))
  .map(field => ({ value: field.key, label: fieldLabels.value[field.key] ?? field.key, icon: queryFieldIcon(field) })))
watch(() => props.paginationMode, (mode) => {
  if (!mode || props.tree) return
  activePaginationMode.value = mode
  resetCursor()
  page.value = 1
  void refresh()
})
function refreshFirstPage(): Promise<void> {
  selection.value = {}
  resetCursor()
  if (activePaginationMode.value === 'offset' && page.value !== 1) {
    page.value = 1
    return Promise.resolve()
  }
  return refresh()
}
function onPrevCursor() {
  if (prevCursorPage()) {
    selection.value = {}
    expanded.value = {}
    void refresh()
  }
}
function onNextCursor() {
  if (nextCursorPage()) {
    selection.value = {}
    expanded.value = {}
    void refresh()
  }
}
function openToolbarOverlay(action: 'filter' | 'sort') {
  if (action === 'sort') {
    filterOpen.value = false
    filterPickerOpen.value = false
    orderOpen.value = true
  } else {
    orderOpen.value = false
    if (showFilterEditor.value) filterOpen.value = true
    else filterPickerOpen.value = true
  }
}
function requestToolbarOverlay(action: 'filter' | 'sort') {
  if (toolbarMenuOpen.value) pendingToolbarOverlay = action
  else openToolbarOverlay(action)
}
function onToolbarMenuClose(event: Event) {
  if (!pendingToolbarOverlay) return
  const action = pendingToolbarOverlay
  pendingToolbarOverlay = undefined
  event.preventDefault()
  openToolbarOverlay(action)
}
defineExpose({ refresh, state, table, selectedIds })
</script>

<template>
  <section
    class="resource-table @container flex min-h-0 flex-col overflow-hidden divide-y divide-default bg-default"
    :class="{
      'flex-1': fill,
      'resource-striped': displaySettings.striped,
      'resource-no-hover': !displaySettings.hover,
      'resource-no-row-lines': !displaySettings.rowLines,
      'resource-vertical-lines': displaySettings.verticalLines,
      'resource-wrap': displaySettings.wrap
    }"
    :style="{
      '--resource-action-column-width': `${actionColumnWidth}px`,
      '--resource-toolbar-control-height': `${tableControlHeight}px`,
      '--resource-toolbar-inset': 'max(0px, calc((var(--resource-action-column-width) - var(--resource-toolbar-control-height)) / 2))',
      '--resource-row-height': `${displaySettings.rowHeight}px`,
      '--ui-table-header-height': `${tableAppearance.headerHeight}px`,
      '--ui-table-cell-inset': `${tableAppearance.cellInset}px`
    }"
  >
    <div
      ref="toolbar"
      class="resource-toolbar relative flex min-h-(--ui-header-height) shrink-0 items-center gap-1 border-b border-default px-4 pe-(--resource-toolbar-inset)"
    >
      <div class="flex min-w-0 flex-1 items-center">
        <div v-if="$slots['toolbar-start']" ref="toolbarStart" class="flex shrink-0 items-center">
          <slot name="toolbar-start" />
        </div>
        <h2
          v-if="title"
          ref="toolbarTitle"
          class="w-max min-w-0 truncate text-sm font-semibold text-highlighted"
          :class="{ 'ms-3': $slots['toolbar-start'] }"
        >
          {{ title }}
        </h2>
      </div>
      <div
        v-if="showQuickSearch && searchFields?.length"
        ref="toolbarSearch"
        class="hidden sm:flex w-44 lg:w-56 shrink-0"
      >
        <UInput
          v-model="search"
          icon="i-lucide-search"
          size="sm"
          class="w-full"
          :placeholder="text('快捷搜索...', 'Quick search...')"
          @keydown.enter.prevent="applyFilters"
        >
          <template v-if="search" #trailing>
            <UButton
              color="neutral"
              variant="link"
              size="xs"
              icon="i-lucide-x"
              :aria-label="text('清空搜索', 'Clear search')"
              @click="() => { search = ''; applyFilters() }"
            />
          </template>
        </UInput>
      </div>
      <div
        v-if="can('create') && !readOnly"
        ref="toolbarCreate"
        class="flex w-max shrink-0"
        v-bind="actionAttrs('create')"
      >
        <UButton
          icon="i-lucide-plus"
          size="sm"
          :label="text('新建', 'Create')"
          variant="soft"
          @click="emit('create')"
        />
      </div>
      <div ref="toolbarRefresh" class="flex w-max shrink-0" v-bind="actionAttrs('refresh')">
        <UButton
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="ghost"
          size="sm"
          :loading="loading"
          :label="text('刷新', 'Refresh')"
          :aria-label="text('刷新数据', 'Refresh data')"
          @click="refresh(true)"
        />
      </div>
      <div ref="toolbarFilter" class="flex w-max shrink-0" v-bind="actionAttrs('filter')">
        <DefineFilterTrigger>
          <UButton
            icon="i-lucide-list-filter"
            size="sm"
            :color="activeFilterCount ? 'primary' : 'neutral'"
            variant="ghost"
            :label="text('查询', 'Filters')"
            :aria-label="text('查询', 'Filters')"
          >
            <template #trailing>
              <UBadge
                v-if="activeFilterCount"
                :label="String(activeFilterCount)"
                size="xs"
                variant="outline"
                class="pointer-events-none"
              />
            </template>
          </UButton>
        </DefineFilterTrigger>
        <QueryAdd
          v-if="!showFilterEditor"
          v-model:open="filterPickerOpen"
          :items="initialFilterItems"
          :footer-actions="filterMenuActions"
          :modal="false"
          :content="{ align: 'end', onCloseAutoFocus: undefined }"
          @update:open="value => { if (value) orderOpen = false }"
        >
          <ReuseFilterTrigger />
        </QueryAdd>
        <QueryPanel
          v-else
          v-model:open="filterOpen"
          :width="filterWidth"
          :title="text('查询', 'Filters')"
          :close-label="text('关闭查询', 'Close filters')"
          :apply-label="clearsActiveFilter ? text('清除查询', 'Clear filters') : text('查询', 'Apply filters')"
          :apply-icon="clearsActiveFilter ? undefined : 'i-lucide-search'"
          :loading="loading"
          :clear-disabled="!rules.length && !search"
          :apply-disabled="!canApplyFilter"
          :empty-state="!rules.length && !search.trim() ? {
            icon: 'i-lucide-list-filter',
            title: text('暂无查询条件', 'No filter rules'),
            description: clearsActiveFilter
              ? text('清除查询后将显示全部记录。', 'Clear the applied filters to see all records.')
              : undefined
          } : undefined"
          @focus="onFilterAutoFocus"
          @apply="applyFilters"
          @clear="resetFilterDraft"
          @update:open="value => { if (value) orderOpen = false }"
        >
          <template #trigger>
            <ReuseFilterTrigger />
          </template>
          <template #above-footer>
            <SavedGroupBadges
              v-if="savedFilterNames.length"
              :names="savedFilterNames"
              @load="loadNamedFilterGroup"
              @remove="removeSavedFilterGroup"
            />
          </template>
          <template #footer-actions>
            <UButton
              v-if="draftFilterCount"
              :size="effectiveButtonSize"
              color="neutral"
              variant="ghost"
              icon="i-lucide-bookmark-plus"
              :label="text('保存查询', 'Save query')"
              :aria-expanded="filterSaveOpen"
              @click="filterSaveOpen = !filterSaveOpen"
            />
          </template>
          <template #default="{ addTarget }">
            <FilterGroup
              v-if="filterMetadata"
              ref="filterGroup"
              v-model="rules"
              v-model:logic="ruleLogic"
              :metadata="filterMetadata"
              :add-target="addTarget"
              :field-labels="filterLabels"
              :field-choices="filterChoices"
              @keydown.enter="applyFiltersOnEnter"
            />
            <SaveQueryForm
              v-if="filterSaveOpen"
              class="ms-auto mt-3 w-full max-w-xs"
              :names="savedFilterNames"
              @save="saveNamedQuery"
              @cancel="filterSaveOpen = false"
            />
          </template>
        </QueryPanel>
      </div>
      <div ref="toolbarSort" class="flex w-max shrink-0" v-bind="actionAttrs('sort')">
        <SortEditor
          v-model:open="orderOpen"
          :model-value="sort"
          :fields="orderOptions"
          :loading="loading"
          @update:open="value => { if (value) { filterOpen = false; filterPickerOpen = false } }"
          @update:model-value="value => { sort = value; refreshFirstPage() }"
        />
      </div>
      <div ref="toolbarEnd" class="flex shrink-0 items-center gap-1">
        <UDropdownMenu
          v-if="selectedIds.length"
          :items="bulkActions"
          :size="effectiveButtonSize"
          :content="{ align: 'end' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="soft"
            icon="i-lucide-list-checks"
            :label="`${text('批量操作', 'Bulk actions')} · ${selectedIds.length}`"
            class="whitespace-nowrap"
          />
        </UDropdownMenu>
        <TableSettingsPanel
          v-model:open="settingsOpen"
          :title="text('表格设置', 'Table settings')"
          :description="text('应用于所有表格，修改自动保存。', 'Applies to all tables. Changes save automatically.')"
          :reset-label="text('重置设置', 'Reset settings')"
          @reset="displaySettings = { ...defaultTableDisplaySettings }"
        >
          <ScrollArea class="min-h-0 flex-1" :enable-horizontal="false">
            <TableDisplaySettings v-model="displaySettings" class="min-h-full bg-muted/40 p-5" />
          </ScrollArea>
        </TableSettingsPanel>
        <TableColumnSettings
          v-model:open="columnsOpen"
          :columns="baseColumns"
          :settings="settingsColumns"
          :widths="settingsColumnWidths"
          :denied="deniedColumns"
          @reset="resetColumnSettings"
          @group="updateColumnGroup"
          @pin="fixColumn"
          @visibility="toggleColumn"
          @width="setColumnWidth"
          @fit-width="fitColumnWidth"
          @reset-width="resetColumnWidth"
        />
        <slot
          name="toolbar-end"
          :actions="toolbarActions"
          :action-groups="moreActions"
          size="sm"
        >
          <UDropdownMenu
            v-model:open="toolbarMenuOpen"
            :size="effectiveButtonSize"
            :items="moreActions"
            :content="{ align: 'end', onCloseAutoFocus: onToolbarMenuClose }"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              class="w-(--resource-toolbar-control-height) justify-center"
              :aria-label="text('更多操作', 'More actions')"
            />
          </UDropdownMenu>
        </slot>
      </div>
    </div>
    <div
      v-if="exporting"
      class="flex items-center justify-between gap-3 bg-elevated/60 px-4 py-2 text-xs text-muted"
      role="status"
    >
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-loader-circle" class="size-3.5 animate-spin text-primary" />
        <span>{{ text(`正在流式导出数据（已读取 ${exportCount} 条）...`, `Streaming export (${exportCount} rows fetched)...`) }}</span>
      </div>
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        :label="text('取消导出', 'Cancel export')"
        @click="cancelExport"
      />
    </div>
    <UAlert
      v-if="operationError && !confirmOpen"
      color="error"
      variant="soft"
      :title="operationError"
      class="m-4"
    />
    <div
      v-if="error"
      class="flex min-h-64 flex-col items-center justify-center gap-3 p-8"
      role="alert"
    >
      <UIcon name="i-lucide-circle-alert" class="size-8 text-error" />
      <h3 class="font-medium">
        {{ text("无法加载数据", "Unable to load data") }}
      </h3>
      <p class="text-sm text-muted">
        {{ error.message }}
      </p>
      <UButton
        color="neutral"
        variant="outline"
        :label="text('重试', 'Try again')"
        @click="refresh(true)"
      />
    </div>
    <div
      v-else
      ref="tableContainer"
      class="relative min-h-0 overflow-hidden"
      :class="fill ? 'flex flex-1 flex-col' : ''"
    >
      <ScrollArea :viewport-class="fill ? undefined : 'max-h-[640px]'" class="min-h-0">
        <UTable
          ref="table"
          v-model:row-selection="selection"
          v-model:expanded="expanded"
          v-model:column-visibility="visibility"
          v-model:column-pinning="pinning"
          v-model:column-order="order"
          v-model:column-sizing="sizing"
          role="region"
          tabindex="0"
          :aria-label="title ?? text('数据表', 'Data table')"
          :column-sizing-options="{ enableColumnResizing: displaySettings.resizable, columnResizeMode: 'onChange' }"
          :data="tableRows"
          :get-sub-rows="tree ? row => row.subRows : undefined"
          :columns="columns"
          :default-column="defaultColumn"
          :get-row-id="(row) => String(rowIdOf(row))"
          :loading="loading"
          :sorting-options="{ manualSorting: true }"
          :sticky="displaySettings.sticky"
          :ui="{
            root: 'relative overflow-clip focus-visible:outline-none',
            base: 'table-fixed !min-w-0 w-(--resource-table-width)',
            thead: '!bg-default !backdrop-blur-none',
            tbody: 'divide-y-0',
            tr: 'transition-none',
            th: `bg-default border-b py-0 h-(--ui-table-header-height) ${tableAppearance.text}`,
            td: `px-(--ui-table-cell-inset) transition-colors group-data-[selected=true]:bg-muted group-data-[selected=true]:transition-none h-(--resource-row-height) [&:not([data-pinned=left]):not([data-pinned=right])]:overflow-hidden text-ellipsis py-0 ${tableAppearance.text} group-has-[td:not(:empty)]:border-b`
          }"
          :style="{ '--resource-table-width': `${tableWidth}px` }"
          :class="pinnedShadowClasses"
        >
          <template v-for="name in Object.keys($slots).filter(name => !['expanded', 'toolbar-start', 'toolbar-end'].includes(name))" :key="name" #[name]="slotProps">
            <slot :name="name" v-bind="slotProps || {}" />
          </template>
          <template v-if="expandable && !tree" #expanded="{ row }">
            <div
              class="resource-table-expansion sticky left-0 min-w-0 bg-default p-4"
              :style="{ width: `${viewportWidth}px` }"
            >
              <div data-expand-row>
                <slot name="expanded" :row="row" />
              </div>
            </div>
          </template>
          <template #actions-cell="{ row }">
            <div class="flex w-full justify-center">
              <UDropdownMenu
                :size="effectiveButtonSize"
                :items="rowActions(row.original)"
                :content="{ align: 'end' }"
              >
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="max-h-[calc(var(--resource-row-height)-1px)] justify-center"
                  :aria-label="text('行操作', 'Row actions')"
                />
              </UDropdownMenu>
            </div>
          </template>
          <template #empty>
            <span class="sr-only">{{ text('没有匹配的记录', 'No matching records') }}</span>
          </template>
        </UTable>
      </ScrollArea>
      <div v-if="!loading && !items.length" class="absolute inset-x-0 bottom-0 top-(--ui-table-header-height) flex items-center justify-center pointer-events-none">
        <div class="flex max-w-sm flex-col items-center gap-3 px-6 py-8 text-center pointer-events-auto">
          <UIcon name="i-lucide-search-x" class="size-8 text-dimmed" />
          <h3 class="text-sm font-medium">
            {{ text('没有匹配的记录', 'No matching records') }}
          </h3>
          <p class="text-xs text-muted">
            {{ text('试着调整查询条件，或清除条件查看全部记录', 'Adjust filters or clear them to see all records') }}
          </p>
          <UButton
            v-if="activeFilterCount"
            :size="effectiveButtonSize"
            color="neutral"
            variant="outline"
            :label="text('清除查询', 'Clear filters')"
            @click="clearFilters"
          />
        </div>
      </div>
    </div>
    <TablePagination
      :hide-pagination="tree"
      :icon-size="iconSize"
      :size="effectivePaginationSize"
      :data="items"
      :selected-ids="selectedIds"
      :page-num="page"
      :page-size="pageSize"
      :total="total ?? 0"
      :fetching="loading"
      :mode="activePaginationMode"
      :has-prev-cursor="cursorStack.length > 0"
      :has-next-cursor="Boolean(pageInfo?.hasMore && pageInfo?.nextCursor)"
      :on-prev-cursor="onPrevCursor"
      :on-next-cursor="onNextCursor"
      :on-update-page="value => { page = value }"
      :page-size-dropdown-menu-items="[10, 20, 50, 100].filter(value => value <= (metadata?.maxPageSize ?? 500)).map(value => ({ label: `${value} / ${text('页', 'page')}`, type: 'checkbox' as const, checked: pageSize === value, onSelect: () => { resetCursor(); page = 1; pageSize = value } }))"
      class="shrink-0"
    />
    <ResourceTableDeleteModal
      v-model:open="confirmOpen"
      :count="deleteIds.length"
      :busy="busy"
      :error="operationError"
      @confirm="remove"
    />
  </section>
</template>

<style scoped>
.resource-overflow-anchor {
  position: absolute;
  inset-inline-end: var(--resource-toolbar-inset);
  top: 50%;
  transform: translateY(-50%);
  visibility: hidden;
  pointer-events: none;
}

.resource-table :deep(td:has(> .resource-table-expansion)) {
  padding: 0;
  vertical-align: top;
  overflow: visible;
  transition: none;
}

.resource-table :deep(tbody > tr > td[colspan]:empty) { display: none; }
.resource-table :deep(thead) { z-index: 30; }
.resource-table :deep(tr[data-expanded=true]), .resource-table :deep(tr[data-expanded=true] > td) { transition: none !important; animation: none !important; }
.resource-table :deep(.resource-sticky-expanded tr[data-expanded=true]) { position: sticky; top: var(--expanded-row-top, var(--ui-table-header-height)); z-index: 20; }
.resource-table :deep(.resource-sticky-expanded tr[data-expanded=true] > td) { background-color: var(--ui-bg); border-bottom-width: var(--expanded-row-border-width, 1px); }
/* Expanded detail spans the visible table width without an extra cell inset. */
.resource-table :deep(tbody > tr > td[colspan]:has(.resource-table-expansion)) { overflow: visible; padding: 0; }

.resource-no-hover :deep(tbody > tr:not([data-selected=true]):hover > td:not([colspan])) {
  background-color: var(--ui-bg);
}
.resource-striped :deep(tbody > tr:nth-child(even of :not(:has(> td[colspan]))):not([data-selected=true]) > td:not([colspan])) {
  background-color: var(--ui-bg-muted);
}
.resource-no-row-lines :deep(tbody > tr > td) { border-bottom-width: 0; }
.resource-vertical-lines :deep(th:not(:last-child)),
.resource-vertical-lines :deep(td:not(:last-child)) { border-inline-end: 1px solid var(--ui-border); }
.resource-wrap :deep(tbody > tr > td),
.resource-wrap :deep(td [data-table-text]) { white-space: normal; overflow-wrap: anywhere; }
</style>
