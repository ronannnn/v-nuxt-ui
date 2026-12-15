<script setup lang="ts" generic="T extends Record<string, any>">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  onDeactivated,
  nextTick,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import { createReusableTemplate, useElementSize, useLocalStorage, useTimeoutFn } from '@vueuse/core'
import { useToast } from '#imports'
import type { ContextMenuItem, DropdownMenuItem, TableColumn, TableRow } from '@nuxt/ui'
import type {
  QueryRequest,
  ResourcePermission
} from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useResourceQuery } from '#v/infra/useResourceQuery'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ActiveFilterBar from './query/ActiveFilterBar.vue'
import FilterGroup from './query/filter/FilterGroup.vue'
import SaveQueryForm from './query/filter/SaveQueryForm.vue'
import SavedGroupBadges from './query/filter/SavedGroupBadges.vue'
import SavedViewsModal, { type PendingSavedView } from './query/SavedViewsModal.vue'
import { filterFieldItems, initialFilterCondition, type FilterChoice } from './query/filter/filterConditions'
import QueryAdd from './query/QueryAdd.vue'
import QueryPanel from './query/QueryPanel.vue'
import type { ResourceCardField, ResourceCardSlots, ResourceCardView, ResourceTableLayout, Size } from '#v/types'
import { isResourceTableLayout, useResourceCardView } from '#v/composables/table/useResourceCardView'
import CardList from './card-list/CardList.vue'
import CardSettings from './card-list/CardSettings.vue'
import LayoutTabs from './card-list/LayoutTabs.vue'
import { queryFieldIcon, resourceCardLayouts, resourceTableMenuUi } from '#v/constants/table'
import { hasFilterField, type ActiveFilterChip } from '#v/utils/tableFilterMeta'
import { useResourceTableFilters, type ResourceFilterSnapshot } from '#v/composables/table/useResourceTableFilters'
import { useResourceTableQueryPreferences, type SavedTableView } from '#v/composables/table/useResourceTableQueryPreferences'
import { useResourceTableColumns } from '#v/composables/table/useResourceTableColumns'
import { useResourceTableActions } from '#v/composables/table/useResourceTableActions'
import { useTableScrollEdges } from '#v/composables/table/useTableScrollEdges'
import TablePagination from './pagination/Pagination.vue'
import SortEditor from './query/sort/Editor.vue'
import { tableControlHeight, type TableDensity } from '#v/constants/tableSizes'
import TableSettings from './TableSettings.vue'
import { describeColumn, useResourceColumnSettings } from '#v/composables/table/useResourceColumnSettings'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useTableToolbarOverflow } from '#v/composables/table/useTableToolbarOverflow'
import { defaultTableDisplaySettings, useTableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import BulkActionBar from './BulkActionBar.vue'
import ResourceTableDeleteModal from './ResourceTableDeleteModal.vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import ScrollArea from '#v/components/common/ScrollArea.vue'

defineSlots<ResourceCardSlots<T>>()

const props = withDefaults(defineProps<{
  source: QuerySource<T> & {
    delete?: (id: number) => Promise<void>
    batchDelete?: (ids: number[]) => Promise<void>
    exportAll?: (query: QueryRequest, onItem: (item: T) => void, signal?: AbortSignal) => Promise<number>
  }
  columns: TableColumn<T>[]
  /** Include identity in this key when preferences are user-specific. */
  settingsKey: string
  rowKey?: string
  layout?: ResourceTableLayout
  cardView?: ResourceCardView
  searchFields?: string[]
  filterChoices?: Record<string, FilterChoice[]>
  title?: string
  expandable?: boolean
  bulkExpand?: boolean
  accordion?: boolean
  rowMenuItems?: (row: T) => DropdownMenuItem[] | DropdownMenuItem[][]
  bulkMenuItems?: (rows: T[]) => DropdownMenuItem[] | DropdownMenuItem[][]
  displayFnInDeleteModal?: (row: T) => string | undefined
  readOnly?: boolean
  selectable?: boolean
  hideActions?: boolean
  hideViews?: boolean
  defaultPageSize?: number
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
  rowClickAction?: 'detail' | 'edit' | 'expand' | 'select'
  rowDblclickAction?: 'detail' | 'edit' | 'expand'
  showRowQuickActions?: boolean
  showHistory?: boolean
  /** @deprecated Filters now use one list of rule rows. */
  queryColumns?: 1 | 2 | 3 | 4
}>(), {
  selectable: true,
  hideActions: false,
  hideViews: true,
  showRowQuickActions: false,
  showHistory: false
})
const emit = defineEmits<{
  create: []
  edit: [row: T]
  detail: [row: T]
  history: [row: T]
  loaded: [permission: ResourcePermission]
}>()
const tableControlStyle = { fixed: true, ui: { base: 'text-xs' } }
const tableTheme = {
  input: tableControlStyle,
  inputDate: tableControlStyle,
  inputMenu: tableControlStyle,
  inputNumber: tableControlStyle,
  inputTags: tableControlStyle,
  inputTime: tableControlStyle,
  pinInput: tableControlStyle,
  select: tableControlStyle,
  selectMenu: tableControlStyle,
  textarea: tableControlStyle
}
const { text } = useLibraryLocale()
const toast = useToast()
const state = useResourceQuery<T>(
  () => props.source,
  props.tree
    ? { page: { mode: 'offset', number: 1, size: 500 } }
    : props.paginationMode === 'cursor'
      ? { page: { mode: 'cursor', size: props.defaultPageSize ?? 10 }, includeTotal: false }
      : props.defaultPageSize
        ? { page: { mode: 'offset', number: 1, size: props.defaultPageSize } }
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
const tableFilters = useResourceTableFilters<T>({
  settingsKey: () => props.settingsKey,
  fields: () => filterMetadata.value?.fields,
  searchFields: () => eligibleSearchFields.value,
  fieldLabels: () => filterLabels.value,
  fieldChoices: () => props.filterChoices,
  searchLabel: () => text('关键词', 'Keyword'),
  filter
})
const {
  rules,
  ruleLogic,
  filterWidth,
  savedFilterGroups,
  activeFilterCount,
  draftFilterCount,
  isDraftDirty,
  activeFilterFields,
  activeFilterChips,
  activeRuleLogic,
  appliedSnapshot,
  restoreAppliedFilters,
  activeSavedName,
  resetFilterDraft,
  saveFilterGroup,
  loadFilterGroup,
  removeSavedFilterGroup,
  applyFilterDraft,
  removeActiveFilterChip
} = tableFilters
const selection = ref<Record<string, boolean>>({})
const expanded = ref<true | Record<string, boolean>>({})
const filterOpen = ref(false)
const filterPickerOpen = ref(false)
const [DefineFilterTrigger, ReuseFilterTrigger] = createReusableTemplate()
const [DefineCardGrid, ReuseCardGrid] = createReusableTemplate<{ items: T[], preview?: boolean }>()
const pendingFilterFocus = ref<{ field: string, mode?: 'focus' | 'highlight' } | 'group'>()
const filterGroup = useTemplateRef('filterGroup')
function consumePendingFilterFocus() {
  const target = pendingFilterFocus.value
  if (!target || !filterGroup.value) return
  pendingFilterFocus.value = undefined
  if (target === 'group') filterGroup.value.startGroup()
  else if (target.mode === 'highlight') filterGroup.value.highlightField(target.field)
  else filterGroup.value.focusField(target.field)
}
function onFilterAutoFocus() {
  consumePendingFilterFocus()
}
watch([filterOpen, filterGroup], ([open, group]) => {
  if (open && group && pendingFilterFocus.value) consumePendingFilterFocus()
}, { flush: 'post' })
const filterSaveOpen = ref(false)
const viewManagerOpen = ref(false)
const viewManagerMode = ref<'create' | 'manage'>('create')
const settingsOpen = ref(false)
const cardSettingsOpen = ref(false)
const layoutMenuControl = useTemplateRef<HTMLElement>('layoutMenuControl')
const layoutKeyboardOpen = ref(false)
const orderOpen = ref(false)
const pendingSortHighlight = ref<string>()
const sortEditor = useTemplateRef('sortEditor')
function consumePendingSortHighlight() {
  const field = pendingSortHighlight.value
  if (!field || !sortEditor.value) return
  pendingSortHighlight.value = undefined
  sortEditor.value.highlightField(field)
}
function onSortAutoFocus() {
  consumePendingSortHighlight()
}
watch([orderOpen, sortEditor], ([open, editor]) => {
  if (!open) pendingSortHighlight.value = undefined
  else if (editor && pendingSortHighlight.value) consumePendingSortHighlight()
}, { flush: 'post' })
const toolbarMenuOpen = ref(false)
const { overflowed, actionAttrs } = useTableToolbarOverflow()
let pendingToolbarOverlay: 'filter' | 'sort' | undefined
const table = useTemplateRef<{
  tableRef?: HTMLTableElement | null
  tableApi?: {
    getState: () => { columnSizingInfo?: { isResizingColumn?: string | false } }
    getColumn: (id: string) => {
      getSize: () => number
      getIsPinned: () => 'left' | 'right' | false
      pin: (position: 'left' | 'right' | false) => void
      getIsResizing: () => boolean
    } | undefined
    getRowModel: () => { rows: Array<{ original: T, toggleExpanded: () => void, toggleSelected: () => void }> }
  }
}>('table')
const tableRoot = useTemplateRef<HTMLElement>('tableRoot')
const tableContainer = useTemplateRef<HTMLElement>('tableContainer')
const cardContainer = useTemplateRef<HTMLElement>('cardContainer')
const { width: containerWidth } = useElementSize(tableRoot)
const displaySettings = useTableDisplaySettings()
const tableAppearance = useTableAppearance()
const effectiveButtonSize = computed(() => tableAppearance.value.size)
const effectivePaginationSize = computed(() => props.paginationSize ?? 'xs')
const pageSizeOptions = computed(() => [10, 20, 50, 100].filter(value => value <= (metadata.value?.maxPageSize ?? 500)))
const effectiveIconSize = computed(() => tableAppearance.value.icon)
const tableTextClass = computed(() => tableAppearance.value.text)
const route = useRoute()
function closePanels() {
  settingsOpen.value = false
  cardSettingsOpen.value = false
  filterOpen.value = false
  filterPickerOpen.value = false
  orderOpen.value = false
  pendingToolbarOverlay = undefined
  toolbarMenuOpen.value = false
  filterSaveOpen.value = false
  viewManagerOpen.value = false
  confirmOpen.value = false
}
watch(filterOpen, (open) => {
  if (!open) filterSaveOpen.value = false
})
watch(draftFilterCount, (count) => {
  if (!count) filterSaveOpen.value = false
})
watch(() => route.fullPath, closePanels)
onBeforeRouteLeave(closePanels)
onDeactivated(closePanels)
const allowedColumn = (column: TableColumn<T>) => !('accessorKey' in column) || canColumn(String(column.accessorKey), 'view')
const baseColumns = computed(() => props.columns.filter(allowedColumn))
const cardFields = computed<ResourceCardField[]>(() => {
  const fields = new Map<string, ResourceCardField>()
  for (const column of baseColumns.value) {
    if (!('accessorKey' in column) || typeof column.accessorKey !== 'string') continue
    const key = column.accessorKey
    fields.set(key, { key, label: typeof column.header === 'string' ? column.header : key })
  }
  return [...fields.values()]
})
const cardViews = useResourceCardView({
  settingsKey: () => props.settingsKey,
  tree: () => props.tree,
  layout: () => props.layout,
  cardView: () => props.cardView,
  width: containerWidth,
  fields: cardFields
})
const { activeLayout, layout: layoutMode, settings: cardSettings } = cardViews
const isCards = computed(() => activeLayout.value === 'cards')
const showLayoutMenu = computed(() => cardViews.switchable.value && can('view'))
const showCardSettings = computed(() => cardViews.enabled.value && props.layout !== 'table' && can('view'))
const tableSettingsDisabled = computed(() => layoutMode.value === 'cards')
const cardSettingsDisabled = computed(() => layoutMode.value === 'table')

function openTableSettings() {
  if (tableSettingsDisabled.value) return
  cardSettingsOpen.value = false
  settingsOpen.value = true
}

function openCardSettings() {
  if (!showCardSettings.value || cardSettingsDisabled.value) return
  settingsOpen.value = false
  cardSettingsOpen.value = true
}

watch(layoutMode, (mode) => {
  if (mode === 'cards') settingsOpen.value = false
  if (mode === 'table') cardSettingsOpen.value = false
})

function layoutLabel(value?: ResourceTableLayout) {
  const [zh, en] = resourceCardLayouts[isResourceTableLayout(value) ? value : 'table'].label
  return text(zh, en)
}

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
  isDefaultColumnSettings,
  updateColumnGroup,
  fixColumn,
  reorderColumn,
  toggleColumn,
  resetColumnSettings,
  viewColumnSettings,
  restoreColumnSettings
} = useResourceColumnSettings(
  () => props.settingsKey,
  () => baseColumns.value,
  () => [
    ...(can('view') && props.selectable ? ['select'] : []),
    ...(props.expandable && !props.tree ? ['expand'] : [])
  ],
  () => props.hideActions ? [] : ['actions']
)

const {
  rowIdOf,
  selectedRows,
  selectedIds,
  pageSelectedCount,
  operationError,
  busy,
  exporting,
  exportingQuery,
  copied,
  exportCount,
  cancelExport,
  deleteIds,
  confirmOpen,
  askDelete,
  remove,
  copySelectedRows,
  canCopySelected,
  canExportSelected,
  canBulkDelete,
  exportSelectedMenuItems,
  bulkMoreMenuItems,
  bulkSelectionMenuItems,
  rowActions,
  moreActions,
  hiddenColumnCount
} = useResourceTableActions<T>({
  source: () => props.source,
  title: () => props.title,
  settingsKey: () => props.settingsKey,
  rowKey: () => props.rowKey,
  readOnly: () => props.readOnly,
  rowMenuItems: props.rowMenuItems,
  bulkMenuItems: rows => props.bulkMenuItems?.(rows) ?? [],
  items,
  total,
  page,
  expandable: () => props.expandable,
  bulkExpand: () => props.bulkExpand === true,
  tree: () => props.tree,
  accordion: () => props.accordion,
  loading,
  request: state.request,
  selection,
  expanded,
  configurable,
  visibility,
  overflowed,
  can,
  canColumn,
  refresh,
  viewActions: () => props.hideViews ? [] : viewActions.value,
  requestToolbarOverlay,
  onCreate: () => emit('create'),
  onEdit: row => emit('edit', row),
  onDetail: row => emit('detail', row),
  ...(props.showHistory ? { onHistory: (row: T) => emit('history', row) } : {})
})

function fallbackRowLabel(row: T) {
  const candidates = [cardSettings.value.titleField, 'name', 'title', 'displayName', 'username', 'email', 'label']
  const record = row as Record<string, unknown>
  for (const key of candidates) {
    if (!key) continue
    const val = record[key]
    if (typeof val === 'string' && val.trim()) return val.trim()
    if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  }
  return undefined
}

const pendingDeleteIds = computed(() => new Set(confirmOpen.value ? deleteIds.value : []))
const deleteTableMeta = { class: { tr: (row: TableRow<T>) => pendingDeleteIds.value.has(Number(row.id)) ? 'resource-pending-delete' : '' } }
const deleteRecords = computed(() => {
  const ids = deleteIds.value
  const display = props.displayFnInDeleteModal
  if (!ids.length) return []
  const rows = new Map<number, T>()
  for (const row of selectedRows.value) rows.set(Number(rowIdOf(row)), row)
  for (const row of items.value) rows.set(Number(rowIdOf(row)), row)
  return ids.map((id) => {
    const row = rows.get(id)
    const customLabel = row && display?.(row)?.trim()
    return { id, label: customLabel || (row && fallbackRowLabel(row)) }
  })
})

const showQueryExportProgress = ref(false)
const { start: scheduleQueryExportProgress, stop: cancelQueryExportProgress } = useTimeoutFn(() => {
  showQueryExportProgress.value = true
}, 200, { immediate: false })
watch(exportingQuery, (active) => {
  if (active) {
    scheduleQueryExportProgress()
  } else {
    cancelQueryExportProgress()
    showQueryExportProgress.value = false
  }
}, { flush: 'sync' })

const hasQuickEdit = computed(() => props.showRowQuickActions && can('edit') && !props.readOnly)
const effectiveActionColumnWidth = computed(() => props.showRowQuickActions
  ? (hasQuickEdit.value ? 88 : 68)
  : undefined)

const viewportWidth = ref(0)
const draggingColId = ref<string | null>(null)
const {
  actionColumnWidth,
  defaultColumn,
  columns,
  tableWidth,
  settingsColumnWidths,
  fitColumnWidth,
  fitAllColumnWidths,
  resetColumnWidth,
  getColumnMenuItems,
  tableRows
} = useResourceTableColumns<T>({
  baseColumns,
  items,
  metadata,
  sort,
  activeFilterFields,
  draggingColId,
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
  openSortField,
  resizable: () => displaySettings.value.resizable,
  selectable: () => props.selectable,
  hideActions: () => props.hideActions,
  expandable: () => props.expandable,
  tree: () => props.tree,
  treeColumn: () => props.treeColumn,
  parentKey: () => props.parentKey,
  defaultColumnWidth: () => props.defaultColumnWidth,
  actionColumnWidth: () => effectiveActionColumnWidth.value,
  expandIconSize: () => props.expandIconSize,
  effectiveButtonSize,
  effectiveIconSize,
  tableTextClass
})

const { viewportWidth: measuredViewportWidth, tableHeight, verticalOverflow, pinnedShadowClasses } = useTableScrollEdges({
  container: tableContainer,
  tableEl: (): HTMLElement | null | undefined => isCards.value ? cardContainer.value : table.value?.tableRef,
  stickyExpanded: () => displaySettings.value.sticky,
  hideLastRowBorder: () => !props.fill && selectedIds.value.length === 0,
  watchSources: [tableWidth, items, expanded, displaySettings, isCards]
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
const eligibleSearchFields = computed(() => {
  const supported = new Set(filterMetadata.value?.fields
    .filter(field => field.type === 'string' && !field.enum?.length && field.operators?.includes('contains'))
    .map(field => field.key))
  return [...new Set(props.searchFields)].filter(field => supported.has(field))
})
function editActiveFilter(chip: ActiveFilterChip) {
  if (chip.field && chip.kind !== 'search' && chip.kind !== 'quick') {
    openFilterField(chip.field)
    return
  }
  filterOpen.value = true
}
function clearBulkSelection() {
  selection.value = {}
  tableContainer.value?.querySelector<HTMLElement>('thead [role="checkbox"]')?.focus()
}
function openFilterField(key: string) {
  const existsInDraft = hasFilterField(rules.value, key)
  const field = filterMetadata.value?.fields.find(field => field.key === key)
  if (!existsInDraft && !field) return
  filterSaveOpen.value = false
  if (!existsInDraft && field) {
    const hasChoices = !!props.filterChoices?.[key]?.length || field.type === 'boolean'
    rules.value = [...rules.value, initialFilterCondition(field, hasChoices)]
  }
  const mode = existsInDraft ? 'highlight' as const : 'focus' as const
  if (filterOpen.value) {
    void nextTick(() => {
      if (mode === 'highlight') filterGroup.value?.highlightField(key)
      else filterGroup.value?.focusField(key)
    })
  } else {
    pendingFilterFocus.value = { field: key, mode }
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
  filterOpen.value || rules.value.length > 0 || activeFilterCount.value > 0
)
const hasDraftFilter = computed(() => draftFilterCount.value > 0)
const clearsActiveFilter = computed(() => !rules.value.length && !hasDraftFilter.value && activeFilterCount.value > 0)
const canApplyFilter = computed(() => hasDraftFilter.value || clearsActiveFilter.value)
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
        label: text('已保存查询', 'Saved queries'),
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
  if (!saveFilterGroup(name)) return
  filterSaveOpen.value = false
}

function clearFilters() {
  selection.value = {}
  resetFilterDraft()
  applyFilters()
}
function applyFiltersOnEnter(event: KeyboardEvent) {
  if (canApplyFilter.value && !event.isComposing && !event.defaultPrevented && event.target instanceof HTMLInputElement && event.target.hasAttribute('data-filter-value'))
    applyFilters()
}
function applyFilters() {
  selection.value = {}
  applyFilterDraft()
  filterOpen.value = false
  refreshFirstPage()
}
function updatePageSize(size: number) {
  if (pageSize.value === size) return
  resetCursor()
  page.value = 1
  pageSize.value = size
}
watch([page, pageSize], () => {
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
const { allowsFilter, allowsSort } = useResourceTableQueryPreferences(
  () => props.settingsKey,
  state,
  tableFilters,
  () => eligibleSearchFields.value.length > 0
)
watch(() => props.settingsKey, () => {
  closePanels()
  selection.value = {}
  expanded.value = {}
  appliedViewName.value = undefined
  resetFilterDraft()
  applyFilterDraft()
  sort.value = []
  const wasFirstPage = page.value === 1
  state.invalidate()
  if (wasFirstPage) void refresh()
})
const savedViews = useLocalStorage<SavedTableView[]>(() => `v:resource-table-layouts:${props.settingsKey}`, [])
const appliedViewName = ref<string>()
const pendingView = shallowRef<PendingSavedView>()

function capturePendingView(): PendingSavedView {
  const layout = layoutMode.value
  return {
    snapshot: {
      filters: JSON.parse(JSON.stringify(appliedSnapshot.value)) as ResourceFilterSnapshot,
      sort: sort.value.map(rule => ({ ...rule })),
      columns: layout === 'cards' ? undefined : viewColumnSettings(),
      displaySettings: layout === 'cards' ? undefined : { ...displaySettings.value },
      layout: cardViews.enabled.value ? layout : undefined,
      cardSettings: layout === 'table' ? undefined : cardSettings.value
    },
    labels: [...configurable.value],
    widths: { ...settingsColumnWidths.value }
  }
}

function openViewModal(mode: 'create' | 'manage') {
  pendingView.value = capturePendingView()
  viewManagerMode.value = mode
  viewManagerOpen.value = true
}

const activeViewName = computed(() => {
  const serialized = JSON.stringify(capturePendingView().snapshot)
  return savedViews.value.find((view) => {
    const { name: _name, ...snapshot } = view
    return JSON.stringify(snapshot) === serialized
  })?.name
})

const currentActiveView = computed(() =>
  activeViewName.value
  ?? (appliedViewName.value && savedViews.value.some(view => view.name === appliedViewName.value) ? appliedViewName.value : undefined)
)

const isActiveViewModified = computed(() =>
  Boolean(currentActiveView.value && currentActiveView.value !== activeViewName.value)
)

const activeViewMenuItems = computed<DropdownMenuItem[][]>(() => {
  const activeName = currentActiveView.value
  const activeSaved = activeName ? savedViews.value.find(view => view.name === activeName) : undefined
  const viewsGroup: DropdownMenuItem[] = [
    { type: 'label', label: text('切换视图', 'Switch view') },
    {
      label: text('默认视图（初始状态）', 'Default view'),
      type: 'checkbox' as const,
      checked: !currentActiveView.value,
      onSelect: resetToDefaultView
    },
    ...savedViews.value.map(view => ({
      label: view.name,
      type: 'checkbox' as const,
      checked: view.name === currentActiveView.value,
      onSelect: () => applyView(view)
    }))
  ]
  const manageGroup: DropdownMenuItem[] = [
    ...(isActiveViewModified.value && activeSaved
      ? [
          {
            label: text('用当前配置更新此视图', 'Update view with current'),
            icon: 'i-lucide-refresh-cw',
            onSelect: () => saveView({ name: activeSaved.name, snapshot: capturePendingView().snapshot })
          },
          {
            label: text('还原为此视图配置', 'Revert to saved view'),
            icon: 'i-lucide-rotate-ccw',
            onSelect: () => applyView(activeSaved)
          }
        ]
      : []),
    ...(!currentActiveView.value
      ? [{
          label: text('恢复初始状态', 'Reset to default'),
          icon: 'i-lucide-rotate-ccw',
          onSelect: resetToDefaultView
        }]
      : []),
    {
      label: text('保存为新视图', 'Save as new view'),
      icon: 'i-lucide-bookmark-plus',
      onSelect: () => openViewModal('create')
    },
    {
      label: text('管理全部视图', 'Manage views'),
      icon: 'i-lucide-layout-list',
      onSelect: () => openViewModal('manage')
    }
  ]
  return [viewsGroup, manageGroup]
})

const viewActions = computed<DropdownMenuItem[]>(() => can('view')
  ? [
      {
        label: text('保存当前视图', 'Save current view'),
        icon: 'i-lucide-bookmark-plus',
        disabled: loading.value,
        onSelect: () => openViewModal('create')
      },
      ...(savedViews.value.length
        ? [{
            label: text('已保存视图', 'Saved views'),
            icon: 'i-lucide-layout-list',
            onSelect: () => openViewModal('manage')
          }]
        : [])
    ]
  : [])
const settingsGroup = computed<DropdownMenuItem[]>(() => {
  const actions: DropdownMenuItem[] = [
    { type: 'label', label: text('布局', 'Layout') },
    {
      label: text('表格设置', 'Table settings'),
      icon: 'i-lucide-settings-2',
      slot: 'table-settings',
      disabled: tableSettingsDisabled.value,
      onSelect: openTableSettings
    }
  ]
  if (showCardSettings.value) {
    actions.push({
      label: text('卡片设置', 'Card settings'),
      icon: 'i-lucide-settings-2',
      disabled: cardSettingsDisabled.value,
      onSelect: openCardSettings
    })
  }
  return actions
})
const toolbarActionGroups = computed(() => [settingsGroup.value, ...moreActions.value])
const toolbarActions = computed(() => toolbarActionGroups.value.flat().filter(item => item.type !== 'label'))
const menuItems = computed<DropdownMenuItem[][]>(() => {
  if (!showLayoutMenu.value) return toolbarActionGroups.value
  const layoutGroup = [...settingsGroup.value]
  // A structural label lets the tabs switch layouts without closing the menu.
  layoutGroup.splice(1, 0, { type: 'label' as const, slot: 'view-layout' })
  return [layoutGroup, ...moreActions.value]
})

function onToolbarMenuAutoFocus(event: Event) {
  if (!layoutKeyboardOpen.value || !showLayoutMenu.value) return
  event.preventDefault()
  nextTick(() => layoutMenuControl.value?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus())
}

function focusFirstMenuAction(event: KeyboardEvent) {
  if (!(event.target instanceof HTMLElement)) return
  event.target.closest('[role="menu"]')
    ?.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')?.focus()
}

function saveView(payload: { name: string, snapshot: Omit<SavedTableView, 'name'>, previousName?: string }) {
  const { name, snapshot, previousName } = payload
  const nextItem: SavedTableView = { name, ...snapshot }
  const replaceKey = previousName ?? name
  const replaceIndex = savedViews.value.findIndex(item => item.name === replaceKey)
  const filtered = savedViews.value.filter(item => item.name !== name && item.name !== previousName)
  if (replaceIndex >= 0) {
    filtered.splice(Math.min(replaceIndex, filtered.length), 0, nextItem)
    savedViews.value = filtered
  } else {
    savedViews.value = [...filtered, nextItem]
  }
  appliedViewName.value = name
}
function removeView(name: string) {
  savedViews.value = savedViews.value.filter(view => view.name !== name)
  if (appliedViewName.value === name) appliedViewName.value = undefined
}
function applyView(view: SavedTableView) {
  if (!metadata.value || loading.value) return
  if (!allowsFilter(view.filters) || !view.sort.every(allowsSort)) {
    toast.add({
      title: text('无法应用视图', 'Unable to apply view'),
      description: text('视图中的筛选或排序已不可用。', 'A saved filter or sort is no longer available.'),
      color: 'warning'
    })
    return
  }
  closePanels()
  selection.value = {}
  cardViews.setLayout(view.layout ?? 'table')
  if (view.columns && layoutMode.value !== 'cards') restoreColumnSettings(view.columns)
  if (view.displaySettings && layoutMode.value !== 'cards') displaySettings.value = { ...defaultTableDisplaySettings, ...view.displaySettings }
  if (view.cardSettings && layoutMode.value !== 'table') cardSettings.value = view.cardSettings
  restoreAppliedFilters(view.filters)
  sort.value = [...view.sort]
  appliedViewName.value = view.name
  void refreshFirstPage()
}
function resetToDefaultView() {
  if (loading.value) return
  closePanels()
  selection.value = {}
  cardViews.reset()
  resetColumnSettings()
  displaySettings.value = { ...defaultTableDisplaySettings }
  resetFilterDraft()
  applyFilterDraft()
  sort.value = []
  appliedViewName.value = undefined
  void refreshFirstPage()
}
watch(() => props.paginationMode, (mode) => {
  if (!mode || props.tree) return
  activePaginationMode.value = mode
  resetCursor()
  page.value = 1
  void refresh()
})
function refreshFirstPage(): Promise<void> {
  resetCursor()
  if (activePaginationMode.value === 'offset' && page.value !== 1) {
    page.value = 1
    return Promise.resolve()
  }
  return refresh()
}
function onPrevCursor() {
  if (prevCursorPage()) {
    expanded.value = {}
    void refresh()
  }
}
function onNextCursor() {
  if (nextCursorPage()) {
    expanded.value = {}
    void refresh()
  }
}
function openSortField(field: string) {
  if (orderOpen.value) {
    void nextTick(() => sortEditor.value?.highlightField(field))
    return
  }
  pendingSortHighlight.value = field
  openToolbarOverlay('sort')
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

watch(expanded, (next, prev) => {
  if (!props.accordion || typeof next !== 'object' || next === null) return
  const activeKeys = Object.keys(next).filter(key => next[key])
  if (activeKeys.length <= 1) return
  const prevObj = typeof prev === 'object' && prev !== null ? prev : {}
  const newlyExpanded = activeKeys.find(key => !prevObj[key])
  if (newlyExpanded) expanded.value = { [newlyExpanded]: true }
})

function isInteractiveTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('button, a, input, textarea, select, [role="checkbox"], [role="menuitem"], [data-no-row-click]'))
}

function triggerRowAction(action: 'detail' | 'edit' | 'expand' | 'select', row: { original: T, toggleExpanded: () => void, toggleSelected: () => void }) {
  if (action === 'detail') emit('detail', row.original)
  else if (action === 'edit' && can('edit') && !props.readOnly) emit('edit', row.original)
  else if (action === 'expand' && props.expandable) row.toggleExpanded()
  else if (action === 'select' && can('view') && props.selectable) row.toggleSelected()
}

function handleRowSelect(event: Event, row: TableRow<T>, action = props.rowClickAction) {
  if (!action || isInteractiveTarget(event.target) || window.getSelection()?.toString()) return
  triggerRowAction(action, row)
}

function handleTableDblclick(event: MouseEvent) {
  if (!props.rowDblclickAction || isInteractiveTarget(event.target)) return
  if (!(event.target instanceof Element)) return
  const tr = event.target.closest('tbody > tr')
  if (!tr || tr.querySelector('td[colspan]')) return
  const tbody = tr.parentElement
  if (!tbody) return
  const dataRows = Array.from(tbody.children).filter(el => !el.querySelector('td[colspan]'))
  const rowIndex = dataRows.indexOf(tr)
  const row = rowIndex >= 0 ? table.value?.tableApi?.getRowModel().rows[rowIndex] : undefined
  if (row) triggerRowAction(props.rowDblclickAction, row)
}

function handleCardDblclick(event: MouseEvent, row: TableRow<T>) {
  if (props.rowDblclickAction && !isInteractiveTarget(event.target) && !window.getSelection()?.toString()) {
    triggerRowAction(props.rowDblclickAction, row)
  }
}

const contextMenuItems = ref<ContextMenuItem[][]>([])
function buildRowContextMenu(row: TableRow<T>): ContextMenuItem[][] {
  const groups = rowActions(row.original).map(group =>
    group.map(item => item as ContextMenuItem)
  )
  const toggles: ContextMenuItem[] = []
  if (props.expandable && !props.tree) {
    toggles.push({
      label: row.getIsExpanded() ? text('收起详情', 'Collapse details') : text('展开详情', 'Expand details'),
      icon: row.getIsExpanded() ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down',
      onSelect: () => row.toggleExpanded()
    })
  }
  if (can('view')) {
    toggles.push({
      label: row.getIsSelected() ? text('取消选择此行', 'Deselect row') : text('选择此行', 'Select row'),
      icon: row.getIsSelected() ? 'i-lucide-square' : 'i-lucide-square-check',
      onSelect: () => row.toggleSelected()
    })
  }
  if (toggles.length) groups.splice(1, 0, toggles)
  return groups
}
function onRowContextmenu(_event: Event, row: TableRow<T>) {
  contextMenuItems.value = buildRowContextMenu(row)
}
function handleNonRowContextmenu(event: MouseEvent) {
  if (!(event.target instanceof Element)) {
    event.stopPropagation()
    return
  }
  if (event.target.closest('[data-card-row], tbody > tr:not(:has(> td[colspan]))')) return
  const headerEl = event.target.closest('thead th [data-header-col]')
  if (headerEl) {
    const key = headerEl.getAttribute('data-header-col')
    const tableColumn = key ? table.value?.tableApi?.getColumn(key) : undefined
    const menuGroups = key ? getColumnMenuItems(key, tableColumn) : []
    if (menuGroups.length) {
      contextMenuItems.value = menuGroups as unknown as ContextMenuItem[][]
      return
    }
  }
  event.stopPropagation()
}

const headerDragGuide = ref<{ left: number, label: string } | null>(null)
let cleanupHeaderDrag: (() => void) | undefined

function suppressNextClickOnce() {
  const handler = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', handler, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', handler, { capture: true }), 80)
}

function onHeaderPointerDown(event: PointerEvent) {
  if (event.button !== 0 || loading.value || !(event.target instanceof Element)) return
  if (event.target.closest('[data-resize-col], [data-header-action]')) return
  const headerEl = event.target.closest<HTMLElement>('thead th [data-header-col]')
  const container = tableContainer.value
  if (!headerEl || !container) return

  const sourceKey = headerEl.getAttribute('data-header-col')
  const sourceLabel = headerEl.getAttribute('data-header-label') ?? sourceKey ?? ''
  const region = headerEl.getAttribute('data-header-region') ?? 'unfixed'
  if (!sourceKey) return

  const peers = Array.from(container.querySelectorAll<HTMLElement>(`thead th [data-header-col][data-header-region="${region}"]`))
    .map(el => ({
      key: el.getAttribute('data-header-col') ?? '',
      th: el.closest('th')
    }))
    .filter((entry): entry is { key: string, th: HTMLTableCellElement } => Boolean(entry.key && entry.th))
  if (peers.length <= 1) return

  const startX = event.clientX
  let started = false
  let targetDrop: { key: string, position: 'before' | 'after' } | null = null

  const updateDropTarget = (clientX: number) => {
    const containerRect = container.getBoundingClientRect()
    let bestDist = Number.POSITIVE_INFINITY
    let best: { key: string, position: 'before' | 'after', edgeX: number } | null = null
    for (const peer of peers) {
      const rect = peer.th.getBoundingClientRect()
      const leftDist = Math.abs(clientX - rect.left)
      if (leftDist < bestDist) {
        bestDist = leftDist
        best = { key: peer.key, position: 'before', edgeX: rect.left }
      }
      const rightDist = Math.abs(clientX - rect.right)
      if (rightDist < bestDist) {
        bestDist = rightDist
        best = { key: peer.key, position: 'after', edgeX: rect.right }
      }
    }
    if (!best) return
    targetDrop = { key: best.key, position: best.position }
    headerDragGuide.value = {
      left: Math.min(containerRect.width, Math.max(0, best.edgeX - containerRect.left)),
      label: sourceLabel
    }
  }

  const onMove = (moveEvent: PointerEvent) => {
    if (!started) {
      if (Math.abs(moveEvent.clientX - startX) < 6) return
      started = true
      draggingColId.value = sourceKey
      document.body.style.cursor = 'grabbing'
      document.body.classList.add('select-none')
    }
    updateDropTarget(moveEvent.clientX)
  }

  const finish = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
    window.removeEventListener('blur', finish)
    cleanupHeaderDrag = undefined
    if (started) {
      document.body.style.cursor = ''
      document.body.classList.remove('select-none')
      draggingColId.value = null
      headerDragGuide.value = null
      suppressNextClickOnce()
      if (targetDrop && targetDrop.key !== sourceKey) {
        reorderColumn(sourceKey, targetDrop.key, targetDrop.position)
      }
    }
  }

  cleanupHeaderDrag?.()
  cleanupHeaderDrag = finish
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', finish)
  window.addEventListener('pointercancel', finish)
  window.addEventListener('blur', finish)
}

const resizeGuide = ref<{ left: number, pillLeft: number, width: number } | null>(null)
const activeResizingColId = computed(() => table.value?.tableApi?.getState().columnSizingInfo?.isResizingColumn || undefined)

function updateResizeGuideFromPointer(clientX?: number) {
  const colId = activeResizingColId.value
  const container = tableContainer.value
  if (!colId || !container) {
    resizeGuide.value = null
    return
  }
  const rect = container.getBoundingClientRect()
  const handleEl = container.querySelector(`[data-resize-col="${colId}"]`)
  const edgeX = handleEl instanceof HTMLElement ? handleEl.getBoundingClientRect().right : clientX
  if (edgeX === undefined) return
  const left = Math.min(rect.width, Math.max(0, edgeX - rect.left))
  const pillLeft = Math.min(Math.max(28, rect.width - 28), Math.max(28, left))
  const width = Math.round(table.value?.tableApi?.getColumn(colId)?.getSize() ?? 0)
  resizeGuide.value = { left, pillLeft, width }
}
function onResizePointerMove(event: PointerEvent) {
  updateResizeGuideFromPointer(event.clientX)
}
function stopResizeGuide() {
  resizeGuide.value = null
  window.removeEventListener('pointermove', onResizePointerMove)
  window.removeEventListener('pointerup', stopResizeGuide)
  window.removeEventListener('pointercancel', stopResizeGuide)
  window.removeEventListener('blur', stopResizeGuide)
}
watch(activeResizingColId, (colId) => {
  if (colId) {
    updateResizeGuideFromPointer()
    window.addEventListener('pointermove', onResizePointerMove)
    window.addEventListener('pointerup', stopResizeGuide)
    window.addEventListener('pointercancel', stopResizeGuide)
    window.addEventListener('blur', stopResizeGuide)
  } else {
    stopResizeGuide()
  }
}, { flush: 'post' })

const focusedRowIndex = ref(-1)

function focusRowByOffset(delta: number) {
  const rows = table.value?.tableApi?.getRowModel().rows ?? []
  if (!rows.length) return
  const next = focusedRowIndex.value < 0
    ? (delta >= 0 ? 0 : rows.length - 1)
    : Math.min(rows.length - 1, Math.max(0, focusedRowIndex.value + delta))
  focusedRowIndex.value = next
  const trList = Array.from(tableContainer.value?.querySelectorAll('tbody > tr:not(:has(> td[colspan]))') ?? [])
  const tr = trList[next]
  if (tr instanceof HTMLElement) {
    tr.scrollIntoView({ block: 'nearest' })
  }
}

function handleTableKeydown(event: KeyboardEvent) {
  if (isCards.value) return
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"], button, [role="menuitem"]')) return
  if (event.key === 'j' || event.key === 'ArrowDown') {
    event.preventDefault()
    focusRowByOffset(1)
  } else if (event.key === 'k' || event.key === 'ArrowUp') {
    event.preventDefault()
    focusRowByOffset(-1)
  } else if (event.key === 'Enter' && focusedRowIndex.value >= 0) {
    const row = table.value?.tableApi?.getRowModel().rows[focusedRowIndex.value]
    if (row) {
      event.preventDefault()
      triggerRowAction(props.rowDblclickAction ?? props.rowClickAction ?? 'detail', row)
    }
  }
}

watch(items, () => {
  focusedRowIndex.value = -1
})

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.composedPath().some(target => target instanceof Element && target.matches('[role="menu"], [role="listbox"], [role="dialog"]'))) return
  if (event.key === 'Escape' && selectedIds.value.length && !confirmOpen.value && !settingsOpen.value && !cardSettingsOpen.value && !filterOpen.value && !orderOpen.value && !viewManagerOpen.value) {
    clearBulkSelection()
  }
}
onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
})
onBeforeUnmount(() => {
  stopResizeGuide()
  cleanupHeaderDrag?.()
  window.removeEventListener('keydown', onGlobalKeydown)
})
defineExpose({ refresh, state, table, selectedIds, selectedRows, clearSelection: clearBulkSelection })
</script>

<template>
  <section
    ref="tableRoot"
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
      '--resource-toolbar-inset': hideActions ? '1rem' : 'max(0px, calc((var(--resource-action-column-width) - var(--resource-toolbar-control-height)) / 2))',
      '--resource-row-height': `${displaySettings.rowHeight}px`,
      '--ui-table-header-height': `${tableAppearance.headerHeight}px`,
      '--ui-table-cell-inset': `${tableAppearance.cellInset}px`
    }"
  >
    <UTheme :props="tableTheme">
      <DefineCardGrid v-slot="{ items: cardItems, preview }">
        <CardList
          :selection="preview ? undefined : selection"
          :expanded="preview ? undefined : expanded"
          :items="cardItems"
          :columns="columns"
          :fields="cardFields"
          :settings="cardSettings"
          :title="title ?? text('卡片列表', 'Card list')"
          :loading="!preview && loading"
          :preview="preview"
          :selectable="!preview && selectable && can('view')"
          :click-to-select="selectable && (!rowClickAction || rowClickAction === 'select')"
          :expandable="!preview && expandable"
          :hide-actions="hideActions"
          :clickable="!preview && (can('view') || !!rowClickAction || !!rowDblclickAction)"
          :row-id-of="rowIdOf"
          :row-actions="rowActions"
          :pending-delete-ids="preview ? undefined : pendingDeleteIds"
          :filter-choices="filterChoices"
          :status-color="cardView?.statusColor"
          @update:selection="value => { if (!preview) selection = value }"
          @update:expanded="value => { if (!preview) expanded = value }"
          @select="(event, row) => handleRowSelect(event, row, rowClickAction ?? 'select')"
          @activate="handleCardDblclick"
          @contextmenu="onRowContextmenu"
        >
          <template v-if="$slots.card" #card="slotProps">
            <slot name="card" v-bind="slotProps" />
          </template>
          <template v-if="$slots['card-field']" #card-field="slotProps">
            <slot name="card-field" v-bind="slotProps" />
          </template>
          <template v-if="$slots.expanded" #expanded="slotProps">
            <slot name="expanded" v-bind="slotProps" />
          </template>
        </CardList>
      </DefineCardGrid>
      <div
        ref="toolbar"
        class="resource-toolbar relative flex min-h-(--ui-header-height) shrink-0 items-center gap-1 border-b border-default px-4 pe-(--resource-toolbar-inset)"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <div v-if="$slots['toolbar-start']" ref="toolbarStart" class="flex shrink-0 items-center">
            <slot name="toolbar-start" />
          </div>
          <h2
            v-if="title"
            ref="toolbarTitle"
            class="w-max max-w-48 shrink-0 truncate text-sm font-semibold text-highlighted"
            :class="$slots['toolbar-start'] && 'ms-2'"
          >
            {{ title }}
          </h2>
          <UDropdownMenu
            v-if="can('view') && !hideViews"
            :items="activeViewMenuItems"
            :size="effectiveButtonSize"
            :content="{ align: 'start' }"
            :ui="{
              ...resourceTableMenuUi,
              item: 'items-center',
              content: 'min-w-44 w-max max-w-[calc(100vw-1rem)]'
            }"
          >
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-bookmark"
              trailing-icon="i-lucide-chevron-down"
              :label="currentActiveView || text('默认视图', 'Default view')"
              class="me-4 min-w-0 max-w-44 shrink"
              :class="currentActiveView ? 'text-highlighted' : 'text-muted hover:text-highlighted'"
              :ui="{
                label: 'truncate',
                leadingIcon: currentActiveView && !isActiveViewModified ? 'text-primary' : 'text-dimmed',
                trailingIcon: 'text-dimmed'
              }"
              :title="isActiveViewModified ? text('当前视图配置已修改', 'View modified') : undefined"
              :aria-label="currentActiveView
                ? text(`当前视图：${currentActiveView}`, `Current view: ${currentActiveView}`)
                : text('默认视图', 'Default view')"
            />
          </UDropdownMenu>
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
            :dirty="isDraftDirty"
            show-apply-shortcut
            :clear-disabled="!rules.length && !hasDraftFilter"
            :apply-disabled="!canApplyFilter || !isDraftDirty"
            :empty-state="!rules.length && !hasDraftFilter ? {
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
            <template v-if="savedFilterNames.length" #sidebar>
              <SavedGroupBadges
                :names="savedFilterNames"
                :active-name="activeSavedName"
                @load="loadNamedFilterGroup"
                @remove="removeSavedFilterGroup"
              />
            </template>
            <template #footer-actions>
              <UPopover
                v-if="hasDraftFilter"
                v-model:open="filterSaveOpen"
                :content="{ side: 'bottom', align: 'end', sideOffset: 8 }"
              >
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-bookmark-plus"
                  :label="text('保存查询', 'Save query')"
                  :aria-expanded="filterSaveOpen"
                />
                <template #content>
                  <SaveQueryForm
                    :names="savedFilterNames"
                    :duplicate-name="activeSavedName"
                    @save="saveNamedQuery"
                    @cancel="filterSaveOpen = false"
                  />
                </template>
              </UPopover>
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
            </template>
          </QueryPanel>
        </div>
        <div ref="toolbarSort" class="flex w-max shrink-0" v-bind="actionAttrs('sort')">
          <SortEditor
            ref="sortEditor"
            v-model:open="orderOpen"
            :model-value="sort"
            :fields="orderOptions"
            :loading="loading"
            @focus="onSortAutoFocus"
            @update:open="value => { if (value) { filterOpen = false; filterPickerOpen = false } }"
            @update:model-value="value => { sort = value; refreshFirstPage() }"
          />
        </div>
        <div ref="toolbarEnd" class="flex shrink-0 items-center gap-1">
          <TableSettings
            v-model:open="settingsOpen"
            v-model:appearance="displaySettings"
            :columns="baseColumns"
            :settings="settingsColumns"
            :widths="settingsColumnWidths"
            :denied="deniedColumns"
            :reset-columns-disabled="isDefaultColumnSettings"
            :disable-fit-width="isCards"
            :fit-all-disabled="loading || !items.length"
            @reset-columns="resetColumnSettings"
            @group="updateColumnGroup"
            @pin="fixColumn"
            @visibility="toggleColumn"
            @fit-width="fitColumnWidth"
            @fit-all-widths="fitAllColumnWidths"
            @reset-width="resetColumnWidth"
          />
          <CardSettings
            v-if="showCardSettings"
            v-model:open="cardSettingsOpen"
            v-model="cardSettings"
            :fields="cardFields"
            :items="items"
            @reset="cardViews.resetSettings"
          >
            <template #preview="{ items: previewItems }">
              <ReuseCardGrid :items="previewItems" :preview="true" />
            </template>
          </CardSettings>
          <slot
            name="toolbar-end"
            :actions="toolbarActions"
            :action-groups="toolbarActionGroups"
            size="sm"
          >
            <UDropdownMenu
              v-model:open="toolbarMenuOpen"
              :size="effectiveButtonSize"
              :items="menuItems"
              :content="{ align: 'end', onOpenAutoFocus: onToolbarMenuAutoFocus, onCloseAutoFocus: onToolbarMenuClose }"
              :ui="{
                ...resourceTableMenuUi,
                item: 'items-center',
                content: showLayoutMenu ? 'w-64 max-w-[calc(100vw-1rem)]' : 'min-w-44 w-max max-w-[calc(100vw-1rem)]'
              }"
            >
              <UButton
                icon="i-lucide-settings"
                color="neutral"
                variant="ghost"
                size="sm"
                class="w-(--resource-toolbar-control-height) justify-center"
                :aria-label="hiddenColumnCount > 0 ? text(`更多操作（已隐藏 ${hiddenColumnCount} 列）`, `More actions (${hiddenColumnCount} columns hidden)`) : text('更多操作', 'More actions')"
                :title="hiddenColumnCount > 0 ? text(`已隐藏 ${hiddenColumnCount} 列`, `${hiddenColumnCount} columns hidden`) : undefined"
                @keydown="layoutKeyboardOpen = ['Enter', ' ', 'ArrowUp', 'ArrowDown'].includes($event.key)"
                @pointerdown="layoutKeyboardOpen = false"
              />
              <template #view-layout>
                <div ref="layoutMenuControl" class="w-full" @keydown.down.stop.prevent="focusFirstMenuAction">
                  <LayoutTabs :model-value="layoutMode" @update:model-value="cardViews.setLayout" />
                </div>
              </template>
              <template #table-settings-trailing>
                <UBadge
                  v-if="hiddenColumnCount > 0"
                  :label="text(`${hiddenColumnCount} 隐藏`, `${hiddenColumnCount} hidden`)"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  class="self-center"
                />
              </template>
            </UDropdownMenu>
          </slot>
        </div>
      </div>
      <div
        v-if="$slots['quick-filters']"
        class="shrink-0 bg-default px-4 py-2"
      >
        <slot name="quick-filters" />
      </div>
      <ActiveFilterBar
        :rule-logic="activeRuleLogic"
        :chips="activeFilterChips"
        :sort="sort"
        :field-labels="filterLabels"
        :disabled="loading"
        @remove-chip="chip => { if (removeActiveFilterChip(chip)) { selection = {}; void refreshFirstPage() } }"
        @edit-filter="editActiveFilter"
        @remove-sort="field => { sort = sort.filter(item => item.field !== field); refreshFirstPage() }"
        @edit-sort="openSortField"
        @clear-all="() => { sort = []; clearFilters() }"
      />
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
        :class="fill && 'flex-1'"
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
        :class="fill ? 'flex flex-1 flex-col' : ((loading || isCards) && !items.length ? 'min-h-64' : '')"
        @pointerdown="!isCards && onHeaderPointerDown($event)"
        @dblclick="!isCards && handleTableDblclick($event)"
      >
        <UContextMenu v-if="activeLayout" :items="contextMenuItems" :size="effectiveButtonSize">
          <ScrollArea
            :viewport-class="fill ? undefined : 'max-h-[640px]'"
            class="min-h-0"
            :enable-horizontal="!isCards"
            @contextmenu.capture="handleNonRowContextmenu"
          >
            <div v-if="isCards" ref="cardContainer">
              <ReuseCardGrid :items="items" />
            </div>
            <UTable
              v-else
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
              :meta="deleteTableMeta"
              :get-row-id="(row) => String(rowIdOf(row))"
              :loading="loading"
              :sorting-options="{ manualSorting: true }"
              :sticky="displaySettings.sticky"
              :on-select="rowClickAction ? handleRowSelect : undefined"
              :on-contextmenu="onRowContextmenu"
              :ui="{
                root: 'relative overflow-clip focus-visible:outline-none',
                base: 'table-fixed !min-w-0 w-(--resource-table-width)',
                thead: '!bg-default !backdrop-blur-none',
                tbody: 'divide-y-0',
                tr: 'group transition-none',
                th: `bg-default border-b px-0 py-0 h-(--ui-table-header-height) ${tableAppearance.text}`,
                td: `px-(--ui-table-cell-inset) transition-colors group-data-[selected=true]:bg-muted group-data-[selected=true]:transition-none h-(--resource-row-height) [&:not([data-pinned=left]):not([data-pinned=right])]:overflow-hidden text-ellipsis py-0 ${tableAppearance.text} group-has-[td:not(:empty)]:border-b`
              }"
              :style="{ '--resource-table-width': `${tableWidth}px` }"
              :class="pinnedShadowClasses"
              @keydown="handleTableKeydown"
            >
              <template v-for="name in Object.keys($slots).filter(name => !['expanded', 'toolbar-start', 'toolbar-end', 'quick-filters', 'footer-summary', 'card', 'card-field'].includes(name))" :key="name" #[name]="slotProps">
                <slot :name="name" v-bind="slotProps || {}" />
              </template>
              <template v-if="expandable && !tree" #expanded="{ row }">
                <div
                  class="resource-table-expansion sticky left-0 min-w-0 bg-default p-4"
                  :style="viewportWidth ? { width: `${viewportWidth}px` } : { width: '100%' }"
                >
                  <div data-expand-row>
                    <slot name="expanded" :row="row" />
                  </div>
                </div>
              </template>
              <template #actions-cell="{ row }">
                <div class="flex w-full items-center gap-0.5" :class="showRowQuickActions ? 'justify-end pe-1.5' : 'justify-center'">
                  <template v-if="showRowQuickActions">
                    <UTooltip :text="text('查看详情', 'View details')">
                      <UButton
                        icon="i-lucide-eye"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        data-row-quick-action
                        class="opacity-0 transition-opacity group-focus-within:opacity-100 focus-visible:opacity-100"
                        :aria-label="text('查看详情', 'View details')"
                        @click.stop="emit('detail', row.original)"
                      />
                    </UTooltip>
                    <UTooltip v-if="hasQuickEdit" :text="text('编辑记录', 'Edit record')">
                      <UButton
                        icon="i-lucide-pencil"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        data-row-quick-action
                        class="opacity-0 transition-opacity group-focus-within:opacity-100 focus-visible:opacity-100"
                        :aria-label="text('编辑记录', 'Edit record')"
                        @click.stop="emit('edit', row.original)"
                      />
                    </UTooltip>
                  </template>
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
                <span class="sr-only">{{ activeFilterCount ? text('没有匹配的记录', 'No matching records') : text('暂无数据', 'No data yet') }}</span>
              </template>
            </UTable>
          </ScrollArea>
        </UContextMenu>
        <template v-if="!isCards && resizeGuide">
          <div
            class="pointer-events-none absolute inset-y-0 z-30 w-0.5 -translate-x-full bg-primary"
            :style="{ left: `${resizeGuide.left}px` }"
          />
          <span
            class="pointer-events-none absolute top-1.5 z-30 -translate-x-1/2 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-inverted shadow-xs"
            :style="{ left: `${resizeGuide.pillLeft}px` }"
          >
            {{ resizeGuide.width }}px
          </span>
        </template>
        <template v-if="!isCards && headerDragGuide">
          <div
            class="pointer-events-none absolute inset-y-0 z-30 w-0.5 -translate-x-1/2 bg-primary"
            :style="{ left: `${headerDragGuide.left}px` }"
          />
          <span
            class="pointer-events-none absolute top-1.5 z-30 -translate-x-1/2 whitespace-nowrap rounded bg-primary px-2 py-0.5 text-[11px] font-medium text-inverted shadow-xs"
            :style="{ left: `${Math.min(Math.max(headerDragGuide.left, 48), (viewportWidth || 240) - 48)}px` }"
          >
            {{ headerDragGuide.label }}
          </span>
        </template>
        <div
          v-if="activeLayout === 'table' && loading && !items.length"
          class="pointer-events-none absolute inset-x-0 bottom-0 top-(--ui-table-header-height) z-10 overflow-hidden bg-default/80"
          aria-hidden="true"
        >
          <div
            v-for="rowIndex in 6"
            :key="rowIndex"
            class="flex h-(--resource-row-height) items-center gap-4 border-b border-default/60 px-4"
          >
            <USkeleton class="h-3.5 w-8 shrink-0" />
            <USkeleton class="h-3.5 w-1/4" />
            <USkeleton class="h-3.5 w-1/3" />
            <USkeleton class="ms-auto h-3.5 w-20" />
          </div>
        </div>
        <div v-else-if="activeLayout && !loading && !items.length" class="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center" :class="isCards ? 'top-0' : 'top-(--ui-table-header-height)'">
          <div class="flex max-w-sm flex-col items-center gap-3 px-6 py-8 text-center pointer-events-auto">
            <UIcon :name="activeFilterCount ? 'i-lucide-search-x' : 'i-lucide-inbox'" class="size-8 text-dimmed" />
            <h3 class="text-sm font-medium">
              {{ activeFilterCount ? text('没有匹配的记录', 'No matching records') : text('暂无数据', 'No data yet') }}
            </h3>
            <p class="text-xs text-muted">
              {{
                activeFilterCount
                  ? text('试着调整查询条件，或清除条件查看全部记录', 'Adjust filters or clear them to see all records')
                  : can('create') && !readOnly
                    ? text('当前列表还没有记录，点击下方按钮新建第一条。', 'No records yet. Create your first record to get started.')
                    : text('当前列表还没有可展示的记录。', 'There are no records to display yet.')
              }}
            </p>
            <UButton
              v-if="activeFilterCount"
              :size="effectiveButtonSize"
              color="neutral"
              variant="outline"
              :label="text('清除查询', 'Clear filters')"
              @click="clearFilters"
            />
            <UButton
              v-else-if="can('create') && !readOnly"
              :size="effectiveButtonSize"
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              :label="text('新建', 'Create')"
              @click="emit('create')"
            />
          </div>
        </div>
        <BulkActionBar
          v-if="selectable"
          :selected="items.length || loading ? selectedIds.length : 0"
          :page-selected="pageSelectedCount"
          :total="items.length"
          :table-height="tableHeight"
          :in-flow="!fill && !verticalOverflow"
          :loading="loading"
          :busy="busy"
          :copied="copied"
          :exporting="exporting && !exportingQuery"
          :can-copy="canCopySelected"
          :can-export="canExportSelected"
          :can-delete="canBulkDelete"
          :selection-items="bulkSelectionMenuItems"
          :export-items="exportSelectedMenuItems"
          :more-items="bulkMoreMenuItems"
          @copy="copySelectedRows"
          @delete="askDelete(selectedIds)"
          @clear="clearBulkSelection"
        />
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
        :filtered="activeFilterCount > 0"
        :mode="activePaginationMode"
        :has-prev-cursor="cursorStack.length > 0"
        :has-next-cursor="Boolean(pageInfo?.hasMore && pageInfo?.nextCursor)"
        :on-prev-cursor="onPrevCursor"
        :on-next-cursor="onNextCursor"
        :on-update-page="value => { page = value }"
        :page-size-options="pageSizeOptions"
        :on-update-page-size="updatePageSize"
        class="shrink-0"
      >
        <template v-if="$slots['footer-summary']" #summary="summary">
          <slot name="footer-summary" v-bind="summary" />
        </template>
        <template v-if="exportingQuery && showQueryExportProgress" #status>
          <div class="flex min-w-0 items-center gap-0.5 @min-[22rem]:gap-1 @min-[30rem]:gap-2">
            <div class="flex min-w-0 items-center gap-1.5 text-muted" role="status">
              <UIcon name="i-lucide-loader-circle" class="hidden size-3.5 shrink-0 text-primary @min-[22rem]:inline-block motion-safe:animate-spin" />
              <span class="truncate" :title="text(`正在导出 · 已读取 ${exportCount} 条`, `Exporting · ${exportCount} rows read`)">
                {{ text('导出中', 'Exporting') }}<span class="sr-only @min-[30rem]:not-sr-only">{{ text(` · 已读取 ${exportCount} 条`, ` · ${exportCount} rows read`) }}</span>
              </span>
            </div>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="text('取消', 'Cancel')"
              :aria-label="text('取消导出', 'Cancel export')"
              class="shrink-0 px-1 @min-[22rem]:px-1.5 @min-[30rem]:px-2"
              @click="cancelExport"
            />
          </div>
        </template>
      </TablePagination>
      <SavedViewsModal
        v-model:open="viewManagerOpen"
        :views="savedViews"
        :initial-mode="viewManagerMode"
        :initial-view-name="activeViewName"
        :pending-view="pendingView"
        :field-labels="filterLabels"
        :filter-choices="filterChoices"
        :layout-enabled="cardViews.enabled.value"
        :layout-label="layoutLabel"
        :loading="loading"
        @save="saveView"
        @apply="applyView"
        @remove="removeView"
      />
      <ResourceTableDeleteModal
        v-model:open="confirmOpen"
        :records="deleteRecords"
        :busy="busy"
        :error="operationError"
        @confirm="remove"
      />
    </UTheme>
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

.resource-table :deep(tbody > tr:has(> td[colspan]):hover),
.resource-table :deep(tbody > tr:has(> td[colspan]):hover > td) {
  background-color: var(--ui-bg);
}
.resource-table:not(.resource-no-hover) :deep(tbody > tr:not([data-selected=true]):not(:has(> td[colspan])):hover > td:not([colspan])) {
  background-color: var(--ui-bg-muted);
}
.resource-table.resource-no-hover :deep(tbody > tr:not([data-selected=true]):not(:has(> td[colspan])):hover > td:not([colspan])) {
  background-color: var(--ui-bg);
}
.resource-table :deep(tbody > tr:not(:has(> td[colspan])):hover > td [data-row-quick-action]) {
  opacity: 1;
}
.resource-striped :deep(tbody > tr:nth-child(even of :not(:has(> td[colspan]))):not([data-selected=true]) > td:not([colspan])) {
  background-color: var(--ui-bg-muted);
}
.resource-table :deep(tbody > tr.resource-pending-delete > td) {
  background-color: color-mix(in oklab, var(--ui-error) 6%, var(--ui-bg)) !important;
  transition: none;
}
.resource-no-row-lines :deep(tbody > tr > td) { border-bottom-width: 0; }
.resource-vertical-lines :deep(th:not(:last-child)),
.resource-vertical-lines :deep(td:not(:last-child)) { border-inline-end: 1px solid var(--ui-border); }
.resource-wrap :deep(tbody > tr > td),
.resource-wrap :deep(td [data-table-text]) { white-space: normal; overflow-wrap: anywhere; }
.resource-wrap :deep(td [data-table-cell-content]),
.resource-wrap :deep(td [data-table-cell-content] [data-table-text]) { display: inline; }
.resource-wrap :deep(td [data-table-cell-copy]) { margin-inline-start: 4px; vertical-align: middle; }
.resource-wrap :deep(td:hover [data-table-cell-copy]) { opacity: 1; pointer-events: auto; }
</style>
