<script setup lang="ts" generic="T extends Record<string, any>">
import {
  computed,
  useId,
  h,
  onMounted,
  onDeactivated,
  nextTick,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { createReusableTemplate, useEventListener, useResizeObserver } from '@vueuse/core'
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import type { CellContext } from '@tanstack/table-core'
import UCheckbox from '@nuxt/ui/components/Checkbox.vue'
import UButton from '@nuxt/ui/components/Button.vue'
import UIcon from '@nuxt/ui/components/Icon.vue'
import type {
  QueryRequest,
  ResourcePermission
} from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useResourceQuery } from '#v/infra/useResourceQuery'
import { rowsToCSV } from '#v/infra/query'
import { triggerFileDownload } from '#v/utils/download/tagA'
import { exportResourceExcel } from '#v-resource-excel'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import FilterGroup from './query/filter/FilterGroup.vue'
import { filterFieldItems, initialFilterCondition, type FilterChoice } from './query/filter/filterConditions'
import QueryAdd from './query/QueryAdd.vue'
import QueryPanel from './query/QueryPanel.vue'
import type { Size } from '#v/types'
import { queryFieldIcon } from '#v/constants/table'
import { useResourceTableFilters } from '#v/composables/table/useResourceTableFilters'
import { buildRowTree, type TreeRow } from '#v/utils/tree'
import TableColumnActionHeader from './column/ActionHeader.vue'
import TablePagination from './Pagination.vue'
import SortEditor from './query/sort/Editor.vue'
import { tableControlHeight, type TableDensity } from '#v/constants/tableSizes'
import TableColumnSettings from './ColumnSettings.vue'
import TableCellText from './CellText.vue'
import { describeColumn, useResourceColumnSettings } from '#v/composables/table/useResourceColumnSettings'
import { getColumnKey } from '#v/utils/columns'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { defaultTableDisplaySettings, useTableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import TableSettingsPanel from './SettingsPanel.vue'
import TableDisplaySettings from './DisplaySettings.vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import ScrollArea from '#v/components/ScrollArea.vue'
import { PINNED_SHADOW_CLASSES, findTableScrollContainer, TABLE_HIDE_LAST_ROW_BORDER_CLASS } from '#v/utils/tableStyle'

const props = defineProps<{
  source: QuerySource<T> & {
    delete?: (id: number) => Promise<void>
    batchDelete?: (ids: number[]) => Promise<void>
    exportAll?: (query: QueryRequest, onItem: (item: T) => void) => Promise<number>
  }
  columns: TableColumn<T>[]
  /** Include identity in this key when preferences are user-specific. */
  settingsKey: string
  searchFields?: string[]
  filterChoices?: Record<string, FilterChoice[]>
  title?: string
  expandable?: boolean
  rowMenuItems?: (row: T) => DropdownMenuItem[] | DropdownMenuItem[][]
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
const state = useResourceQuery<T>(props.source, props.tree ? { page: { mode: 'offset', number: 1, size: 500 } } : {})
const {
  items,
  total,
  loading,
  error,
  metadata,
  permission,
  page,
  size: pageSize,
  filter,
  sort,
  can,
  canColumn,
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
const pendingFilterField = ref<string>()
const filterGroup = useTemplateRef('filterGroup')
function onFilterAutoFocus() {
  const field = pendingFilterField.value
  pendingFilterField.value = undefined
  if (field) filterGroup.value?.focusField(field)
}
const filterSaveOpen = ref(false)
const settingsOpen = ref(false)
const columnsOpen = ref(false)
const orderOpen = ref(false)
const filterGroupNameId = useId()
const filterGroupName = ref('')
function useFilterGroup(view: typeof savedFilterGroups.value[number]) {
  loadFilterGroup(view)
  applyFilters()
}
const operationError = ref('')
const busy = ref(false)
const deleteIds = ref<number[]>([])
const confirmOpen = ref(false)
const table = useTemplateRef('table')
const tableContainer = useTemplateRef<HTMLElement>('tableContainer')
const scrollElement = ref<HTMLElement>()
const viewportWidth = ref(0)
const displaySettings = useTableDisplaySettings()
const tableAppearance = useTableAppearance()
const effectiveButtonSize = computed(() => tableAppearance.value.size)
const effectivePaginationSize = computed(() => props.paginationSize ?? 'xs')
const effectiveIconSize = computed(() => tableAppearance.value.icon)
const route = useRoute()
function closePanels() {
  settingsOpen.value = false
  columnsOpen.value = false
  filterOpen.value = false
  filterPickerOpen.value = false
  orderOpen.value = false
  filterSaveOpen.value = false
}
watch(() => route.fullPath, closePanels)
watch(() => props.settingsKey, closePanels)
onBeforeRouteLeave(closePanels)
onDeactivated(closePanels)
const selectedIds = computed(() =>
  Object.keys(selection.value)
    .filter(id => selection.value[id])
    .map(Number)
)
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
  ...(can('delete') && !props.readOnly ? ['select'] : []),
  ...(props.expandable && !props.tree ? ['expand'] : [])
])
const defaultColumn = {
  cell: ({ getValue }: CellContext<T, unknown>) => {
    const value = getValue()
    return value == null || value === ''
      ? '\u00a0'
      : h(TableCellText, { text: String(value) })
  }
}
const actionColumnWidth = 52
const columns = computed<TableColumn<T>[]>(() => {
  const result: TableColumn<T>[] = []
  if (can('delete') && !props.readOnly)
    result.push({
      id: 'select',
      enableHiding: false,
      size: 48,
      minSize: 48,
      maxSize: 48,
      enableResizing: false,
      meta: { class: { th: 'w-12 min-w-12 max-w-12 px-4', td: 'w-12 min-w-12 max-w-12 px-4' } },
      header: ({ table }) =>
        h(UCheckbox, {
          'size': 'md',
          'modelValue': table.getIsSomePageRowsSelected()
            ? 'indeterminate'
            : table.getIsAllPageRowsSelected(),
          'onUpdate:modelValue': (v: unknown) =>
            table.toggleAllPageRowsSelected(!!v),
          'aria-label': text('全选当前页', 'Select page')
        }),
      cell: ({ row }) =>
        h(UCheckbox, {
          'size': 'md',
          'modelValue': row.getIsSelected(),
          'onUpdate:modelValue': (v: unknown) => row.toggleSelected(!!v),
          'aria-label': text('选择行', 'Select row')
        })
    })
  if (props.expandable && !props.tree)
    result.push({
      id: 'expand',
      enableHiding: false,
      header: ({ table }) => h('button', {
        'type': 'button',
        'class': 'mx-auto flex size-6 items-center justify-center rounded cursor-pointer text-dimmed transition-colors hover:bg-elevated hover:text-default',
        'aria-label': table.getIsAllRowsExpanded() ? text('收起全部详情', 'Collapse all details') : text('展开全部详情', 'Expand all details'),
        'aria-expanded': table.getIsAllRowsExpanded(),
        'aria-pressed': table.getIsAllRowsExpanded() ? true : table.getIsSomeRowsExpanded() ? 'mixed' : false,
        'data-state': table.getIsAllRowsExpanded() ? 'all' : table.getIsSomeRowsExpanded() ? 'indeterminate' : 'none',
        'onClick': () => table.toggleAllRowsExpanded()
      }, [h(UIcon, { name: table.getIsAllRowsExpanded() ? 'i-lucide-fold-vertical' : 'i-lucide-unfold-vertical', style: { width: `${Math.max(16, effectiveIconSize.value + 2)}px`, height: `${Math.max(16, effectiveIconSize.value + 2)}px` } })]),
      size: 48,
      minSize: 48,
      maxSize: 48,
      enableResizing: false,
      meta: { class: { th: 'w-12 min-w-12 max-w-12 px-0 text-center', td: 'w-12 min-w-12 max-w-12 px-0 text-center' } },
      cell: ({ row }) =>
        h('button', {
          'type': 'button',
          'class': 'mx-auto flex size-6 items-center justify-center rounded cursor-pointer transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-2 focus-visible:outline-primary',
          'aria-label': text('展开详情', 'Expand details'),
          'aria-expanded': row.getIsExpanded(),
          'onClick': () => row.toggleExpanded()
        }, [h(UIcon, {
          name: 'i-lucide-chevron-left',
          role: 'expand-col',
          class: `${row.getIsExpanded() ? '-rotate-90' : ''} text-dimmed transition-transform duration-200 motion-reduce:transition-none`,
          style: { width: `${props.expandIconSize ?? effectiveIconSize.value}px`, height: `${props.expandIconSize ?? effectiveIconSize.value}px` }
        })])
    })
  result.push(
    ...baseColumns.value.map((column) => {
      const key = getColumnKey(column)
      if (!key || typeof column.header !== 'string') return { ...column, enableResizing: displaySettings.value.resizable && column.enableResizing !== false, size: column.size ?? defaultWidth(key ?? '') }
      return {
        ...column,
        enableResizing: displaySettings.value.resizable && column.enableResizing !== false,
        size: column.size ?? defaultWidth(key),
        minSize: column.minSize ?? 60,
        maxSize: column.maxSize ?? 600,
        cell: props.tree && key === (props.treeColumn ?? 'name')
          ? context => h('div', { class: 'flex min-w-0 items-center gap-2', style: { paddingLeft: `${context.row.depth * 20}px` } }, [
            h('button', { 'type': 'button', 'class': 'flex size-5 shrink-0 items-center justify-center', 'disabled': !context.row.getCanExpand(), 'aria-label': `${text('展开子项', 'Expand children')} ${context.row.original[key]}`, 'aria-expanded': context.row.getIsExpanded(), 'onClick': () => context.row.toggleExpanded() }, [context.row.getCanExpand() ? h(UIcon, { name: 'i-lucide-chevron-right', class: context.row.getIsExpanded() ? 'rotate-90 transition-transform' : 'transition-transform', style: { width: `${props.expandIconSize ?? effectiveIconSize.value}px`, height: `${props.expandIconSize ?? effectiveIconSize.value}px` } }) : null]),
            h(TableCellText, { text: String(context.getValue() ?? '—') })
          ])
          : column.cell,
        header: ({ column: tableColumn, header }) => h('div', { class: 'relative isolate flex min-w-0 items-center' }, [h(TableColumnActionHeader, {
          label: column.header as string,
          class: 'min-w-0 flex-1',
          size: effectiveButtonSize.value,
          resizing: tableColumn.getIsResizing(),
          accessorKey: key,
          disabled: loading.value,
          fetchList: async () => {
            page.value = 1
            await refresh()
          },
          enableOrder: metadata.value?.fields.find(f => f.key === key)?.sortable === true && canColumn(key, 'sort'),
          isOrdered: sort.value.some(s => s.field === key),
          orderIndex: sort.value.length > 1 ? sort.value.findIndex(item => item.field === key) + 1 : undefined,
          orderOpr: sort.value.find(s => s.field === key)?.direction,
          onUpdateOrderOpr: (direction) => {
            if (direction !== 'asc' && direction !== 'desc') sort.value = sort.value.filter(item => item.field !== key)
            else if (sort.value.some(item => item.field === key)) sort.value = sort.value.map(item => item.field === key ? { field: key, direction } : item)
            else sort.value = [...sort.value, { field: key, direction }]
          },
          isPinned: tableColumn.getIsPinned(),
          onUpdatePinned: position => tableColumn.pin(position === 'unfixed' ? false : position),
          enableFilter: metadata.value?.fields.find(field => field.key === key)?.filterable === true && canColumn(key, 'filter'),
          onFilterClick: (field) => {
            openFilterField(field)
          },
          onHideColumn: (field) => {
            visibility.value = { ...visibility.value, [field]: false }
          }
        }), tableColumn.getCanResize()
          ? h('div', {
              'role': 'separator', 'tabindex': 0, 'aria-orientation': 'vertical', 'aria-label': `${text('调整列宽', 'Resize column')} ${column.header}`, 'aria-valuenow': tableColumn.getSize(),
              'class': 'absolute right-0 inset-y-0 z-10 w-2 cursor-col-resize touch-none select-none border-r-2 border-transparent hover:border-primary focus-visible:border-primary',
              'onMousedown': header.getResizeHandler(), 'onTouchstart': header.getResizeHandler(), 'onDblclick': () => tableColumn.resetSize(),
              'onKeydown': (event: KeyboardEvent) => {
                if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                event.preventDefault()
                sizing.value = { ...sizing.value, [key]: Math.min(600, Math.max(60, tableColumn.getSize() + (event.key === 'ArrowLeft' ? -10 : 10))) }
              }
            })
          : null])
      } as TableColumn<T>
    })
  )
  const businessWidth = result.filter(column => visibility.value[getColumnKey(column)] !== false).reduce((sum, column) => sum + resolvedWidth(column), 0)
  const remainingWidth = viewportWidth.value - businessWidth - actionColumnWidth
  if (remainingWidth > 0) result.push({
    id: 'resource-spacer', header: '', cell: () => null,
    size: remainingWidth, minSize: remainingWidth, maxSize: remainingWidth,
    enableHiding: false, enableResizing: false,
    meta: { class: { th: 'p-0', td: 'p-0' } }
  })
  result.push({
    id: 'actions',
    enableHiding: false,
    header: () => h('span', { class: `block truncate text-center font-medium ${tableAppearance.value.text}` }, text('操作', 'Actions')),
    size: actionColumnWidth, minSize: actionColumnWidth, maxSize: actionColumnWidth, enableResizing: false,
    meta: { class: { th: 'px-0', td: 'px-0' } }
  })
  return result.map(column => ({ ...column, meta: { ...column.meta, style: {
    ...column.meta?.style,
    th: context => ({ ...((typeof column.meta?.style?.th === 'function' ? column.meta.style.th(context) : column.meta?.style?.th) as Record<string, string> | undefined), width: `${context.column.getSize()}px`, minWidth: `${context.column.getSize()}px`, maxWidth: `${context.column.getSize()}px` }),
    td: context => ({ ...((typeof column.meta?.style?.td === 'function' ? column.meta.style.td(context) : column.meta?.style?.td) as Record<string, string> | undefined), width: `${context.column.getSize()}px`, minWidth: `${context.column.getSize()}px`, maxWidth: `${context.column.getSize()}px` })
  } } }))
})
function resolvedWidth(column: TableColumn<T>) {
  const width = sizing.value[getColumnKey(column)] ?? column.size ?? 200
  return Math.min(column.maxSize ?? Number.MAX_SAFE_INTEGER, Math.max(column.minSize ?? 20, width))
}
function defaultWidth(key: string) {
  return props.defaultColumnWidth ?? ({ id: 110, email: 280, status: 130, createdAt: 200, updatedAt: 200 }[key] ?? 200)
}
const tableWidth = computed(() => {
  const current = columns.value.filter(column => visibility.value[getColumnKey(column)] !== false)
  return current.reduce((sum, column) => sum + resolvedWidth(column), 0)
})
const columnsByKey = computed(() => new Map(columns.value.map(column => [getColumnKey(column), column])))
const settingsColumnWidths = computed(() => Object.fromEntries(baseColumns.value.map((column) => {
  const key = getColumnKey(column)
  const rendered = columnsByKey.value.get(key)
  return [key, rendered ? resolvedWidth(rendered) : defaultWidth(key)]
})))
function setColumnWidth(key: string, value: number) {
  const column = columnsByKey.value.get(key)
  if (!column || !Number.isFinite(value)) return
  sizing.value = { ...sizing.value, [key]: Math.min(column.maxSize ?? 600, Math.max(column.minSize ?? 60, Math.round(value))) }
}
const tableRows = computed<TreeRow<T>[]>(() => {
  if (!props.tree) return items.value
  const parentKey = props.parentKey ?? 'parentId'
  return buildRowTree(items.value, row => row.id, row => row[parentKey])
})
const hiddenLeft = ref(false)
const hiddenRight = ref(false)
const verticalOverflow = ref(false)
function updateEdges() {
  const el = scrollElement.value
  viewportWidth.value = el?.clientWidth ?? 0
  verticalOverflow.value = !!el && el.scrollHeight > el.clientHeight + 1
  hiddenLeft.value = !!el && el.scrollLeft > 1
  hiddenRight.value = !!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 1
  if (el && displaySettings.value.sticky) {
    const headerHeight = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
    const viewportTop = el.getBoundingClientRect().top
    for (const detail of el.querySelectorAll<HTMLElement>('.resource-table-expansion')) {
      const parent = detail.closest('tr')?.previousElementSibling as HTMLElement | null
      if (!parent) continue
      const detailBottom = detail.getBoundingClientRect().bottom
      const rowHeight = parent.getBoundingClientRect().height
      const top = headerHeight + Math.min(0, detailBottom - viewportTop - headerHeight - rowHeight)
      const value = `${top}px`
      // Synchronous style updates avoid a Vue render between scrolling and push-off.
      if (parent.style.getPropertyValue('--expanded-row-top') !== value) parent.style.setProperty('--expanded-row-top', value)
      const borderWidth = top < headerHeight ? '0px' : '1px'
      if (parent.style.getPropertyValue('--expanded-row-border-width') !== borderWidth) parent.style.setProperty('--expanded-row-border-width', borderWidth)
    }
  }
}
watch(tableContainer, async (root) => {
  await nextTick()
  scrollElement.value = root ? findTableScrollContainer(root) ?? undefined : undefined
  updateEdges()
})
const pinnedShadowClasses = computed(() => [
  PINNED_SHADOW_CLASSES.left.base,
  PINNED_SHADOW_CLASSES.right.base,
  hiddenLeft.value ? PINNED_SHADOW_CLASSES.left.show : PINNED_SHADOW_CLASSES.left.hide,
  hiddenRight.value ? PINNED_SHADOW_CLASSES.right.show : PINNED_SHADOW_CLASSES.right.hide,
  verticalOverflow.value ? TABLE_HIDE_LAST_ROW_BORDER_CLASS : '',
  displaySettings.value.sticky ? 'resource-sticky-expanded' : ''
])
useEventListener(scrollElement, 'scroll', updateEdges, { passive: true })
useResizeObserver(scrollElement, updateEdges)
useResizeObserver(() => table.value?.tableRef, updateEdges)
watch([tableWidth, items, expanded, displaySettings], async () => {
  await nextTick()
  updateEdges()
})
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
const filterFields = computed(() => filterFieldItems(filterMetadata.value?.fields ?? [], filterLabels.value, props.filterChoices))
function openFilterField(key: string) {
  const field = filterMetadata.value?.fields.find(field => field.key === key)
  if (!field) return
  if (!rules.value.some(rule => 'field' in rule && rule.field === key)) {
    const hasChoices = !!props.filterChoices?.[key]?.length || field.type === 'boolean'
    rules.value = [...rules.value, initialFilterCondition(field, hasChoices)]
  }
  if (filterOpen.value) {
    void nextTick(() => filterGroup.value?.focusField(key))
  } else {
    pendingFilterField.value = key
    filterOpen.value = true
  }
  filterPickerOpen.value = false
  orderOpen.value = false
}
const savedFilterItems = computed<DropdownMenuItem[]>(() => savedFilterGroups.value.map(view => ({
  label: view.name,
  icon: 'i-lucide-bookmark',
  children: [
    {
      label: text('载入条件', 'Load filters'),
      icon: 'i-lucide-corner-down-left',
      onSelect: (event: Event) => {
        if (!filterOpen.value) event.preventDefault()
        loadFilterGroup(view)
        filterOpen.value = true
        filterPickerOpen.value = false
      }
    },
    {
      label: text('删除保存的条件组', 'Remove saved group'),
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => removeSavedFilterGroup(view.name)
    }
  ]
})))
const initialFilterItems = computed<DropdownMenuItem[]>(() => [
  ...(filterFields.value.length
    ? filterFields.value.map(field => ({
        ...field,
        onSelect: (event: Event) => {
          event.preventDefault()
          openFilterField(field.value)
        }
      }))
    : [{ label: text('没有可查询的字段', 'No filterable fields'), disabled: true }]),
  ...(savedFilterItems.value.length
    ? [
        { type: 'separator' as const },
        { label: text('已保存的条件组', 'Saved filter groups'), icon: 'i-lucide-folder-open', children: savedFilterItems.value }
      ]
    : [])
])
const showFilterEditor = computed(() => filterOpen.value || rules.value.length > 0 || activeFilterCount.value > 0)
function saveNamedFilterGroup() {
  const name = filterGroupName.value.trim()
  if (!name) return
  saveFilterGroup(name)
  filterGroupName.value = ''
  filterSaveOpen.value = false
}

function clearFilters() {
  resetFilterDraft()
  applyFilters()
}
function applyFiltersOnEnter(event: KeyboardEvent) {
  if (!event.isComposing && !event.defaultPrevented && event.target instanceof HTMLInputElement && event.target.hasAttribute('data-filter-value'))
    applyFilters()
}
function applyFilters() {
  applyFilterDraft()
  filterOpen.value = false
  selection.value = {}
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

async function remove() {
  busy.value = true
  operationError.value = ''
  try {
    if (deleteIds.value.length > 1 && props.source.batchDelete)
      await props.source.batchDelete(deleteIds.value)
    else if (props.source.delete)
      for (const id of deleteIds.value) await props.source.delete(id)
    selection.value = {}
    confirmOpen.value = false
    await refresh()
  } catch (e) {
    operationError.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
const exportColumns = computed(() => configurable.value.filter(({ key }) =>
  canColumn(key, 'export') && visibility.value[key] !== false
))
async function exportData(format: 'xlsx' | 'csv') {
  const { source, title, settingsKey } = props
  const columns = exportColumns.value
  if (busy.value || !can('export') || !source.exportAll || !columns.length) return
  busy.value = true
  operationError.value = ''
  try {
    const rows: T[] = []
    await source.exportAll(state.request.value, row => rows.push(row))
    const filename = (title?.trim() || settingsKey).replace(/[\\/:*?"<>|]/g, '-')
    if (format === 'xlsx') await exportResourceExcel?.(columns, rows, filename)
    else triggerFileDownload(
      new Blob([rowsToCSV(rows, columns.map(({ key }) => key))], { type: 'text/csv;charset=utf-8' }),
      `${filename}.csv`
    )
  } catch (e) {
    operationError.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function rowActions(row: T): DropdownMenuItem[][] {
  const basic: DropdownMenuItem[] = [{ label: text('查看详情', 'View details'), icon: 'i-lucide-eye', onSelect: () => emit('detail', row) }]
  if (can('edit') && !props.readOnly) basic.push({ label: text('编辑记录', 'Edit record'), icon: 'i-lucide-clipboard-pen-line', onSelect: () => emit('edit', row) })
  const actions = [basic]
  const custom = props.rowMenuItems?.(row)
  if (custom?.length) {
    if (Array.isArray(custom[0])) actions.push(...(custom as DropdownMenuItem[][]).filter(group => group.length))
    else actions.push(custom as DropdownMenuItem[])
  }
  if (can('delete') && props.source.delete && !props.readOnly) actions.push([
    { label: text('删除记录', 'Delete record'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => askDelete([row.id]) }
  ])
  return actions
}
function askDelete(ids: number[]) {
  deleteIds.value = ids
  operationError.value = ''
  confirmOpen.value = true
}
const orderOptions = computed(() => (metadata.value?.fields ?? [])
  .filter(field => field.sortable && Object.hasOwn(fieldLabels.value, field.key) && canColumn(field.key, 'sort'))
  .map(field => ({ value: field.key, label: fieldLabels.value[field.key] ?? field.key, icon: queryFieldIcon(field) })))
function refreshFirstPage() {
  if (page.value !== 1) page.value = 1
  else void refresh()
}
const moreActions = computed<DropdownMenuItem[][]>(() => {
  const groups: DropdownMenuItem[][] = [
    [
      { type: 'label', label: text('视图', 'View') },
      { label: text('表格设置', 'Table settings'), icon: 'i-lucide-settings-2', onSelect: () => {
        columnsOpen.value = false
        settingsOpen.value = true
      } },
      { label: text('列设置', 'Columns'), icon: 'i-lucide-columns-3', onSelect: () => {
        settingsOpen.value = false
        columnsOpen.value = true
      } }
    ],
    [
      { type: 'label', label: text('查询与选择', 'Query and selection') },
      { label: text('清除查询与排序', 'Clear filters and sorting'), icon: 'i-lucide-list-x', disabled: !activeFilterCount.value && !sort.value.length, onSelect: () => {
        sort.value = []
        clearFilters()
      } },
      ...(selectedIds.value.length
        ? [{ label: text('清除选择', 'Clear selection'), icon: 'i-lucide-square-dashed', onSelect: () => {
            selection.value = {}
          } }]
        : []),
      ...(expanded.value === true || Object.values(expanded.value).some(Boolean)
        ? [{ label: text('收起全部详情', 'Collapse all details'), icon: 'i-lucide-chevrons-down-up', onSelect: () => {
            expanded.value = {}
          } }]
        : [])
    ]
  ]
  if (can('export') && props.source.exportAll) {
    const disabled = busy.value || !exportColumns.value.length
    groups.push([
      { type: 'label', label: text('导出查询结果', 'Export results') },
      ...(typeof exportResourceExcel === 'function'
        ? [{ label: text('导出 Excel', 'Export Excel'), icon: 'i-lucide-file-spreadsheet', disabled, onSelect: () => exportData('xlsx') }]
        : []),
      { label: text('导出 CSV', 'Export CSV'), icon: 'i-lucide-file-text', disabled, onSelect: () => exportData('csv') }
    ])
  }
  return groups
})
const toolbarActions = computed(() => moreActions.value.flat().filter(item => item.type !== 'label'))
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
      '--resource-row-height': `${displaySettings.rowHeight}px`,
      '--ui-table-header-height': `${tableAppearance.headerHeight}px`,
      '--ui-table-cell-inset': `${tableAppearance.cellInset}px`
    }"
  >
    <div :style="{ paddingInlineEnd: 'max(0px, calc((var(--resource-action-column-width) - var(--resource-toolbar-control-height)) / 2))' }" class="resource-toolbar relative flex min-h-(--ui-header-height) shrink-0 flex-wrap sm:h-(--ui-header-height) sm:flex-nowrap items-center gap-x-1 gap-y-2 border-b border-default px-4 py-1 sm:py-0">
      <slot name="toolbar-start" />
      <h2 v-if="title" class="min-w-0 flex-1 basis-28 truncate text-sm font-semibold text-highlighted" :class="{ 'ms-3': $slots['toolbar-start'] }">
        {{ title }}
      </h2>
      <div v-else class="min-w-0 flex-1" />
      <UButton
        v-if="can('create') && !readOnly"
        icon="i-lucide-plus"
        size="sm"
        :label="text('新建', 'Create')"
        variant="soft"
        @click="emit('create')"
      />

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
        :apply-label="text('查询', 'Apply')"
        apply-icon="i-lucide-search"
        :count="draftFilterCount"
        :loading="loading"
        :clear-disabled="!rules.length && !search"
        @focus="onFilterAutoFocus"
        @apply="applyFilters"
        @clear="resetFilterDraft"
        @update:open="value => { if (value) orderOpen = false }"
      >
        <template #trigger>
          <ReuseFilterTrigger />
        </template>
        <template #default="{ addTarget }">
          <div class="space-y-3">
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
            <form v-if="filterSaveOpen" class="space-y-2 rounded-md border border-default p-3" @submit.prevent="saveNamedFilterGroup">
              <label class="text-xs font-medium" :for="filterGroupNameId">{{ text('条件组名称', 'Filter group name') }}</label>
              <div class="flex gap-2">
                <UInput
                  :id="filterGroupNameId"
                  v-model="filterGroupName"
                  autofocus
                  :size="effectiveButtonSize"
                  class="min-w-0 flex-1"
                  :placeholder="text('例如：研发中心的正常用户', 'e.g. Active engineering members')"
                />
                <UButton
                  :size="effectiveButtonSize"
                  type="submit"
                  :disabled="!filterGroupName.trim()"
                  :label="text('保存', 'Save')"
                />
                <UButton
                  :size="effectiveButtonSize"
                  color="neutral"
                  variant="ghost"
                  :label="text('取消', 'Cancel')"
                  @click="filterSaveOpen = false"
                />
              </div>
              <p class="text-xs text-muted">
                {{ text('保存在当前浏览器；同名保存会更新原条件组。', 'Saved in this browser. Saving an existing name replaces that group.') }}
              </p>
            </form>
          </div>
        </template>
        <template #footer>
          <UButton
            :size="effectiveButtonSize"
            color="neutral"
            variant="ghost"
            icon="i-lucide-bookmark-plus"
            :disabled="!draftFilterCount"
            :label="text('保存条件组', 'Save filter group')"
            @click="filterSaveOpen = !filterSaveOpen"
          />
          <UDropdownMenu
            v-if="savedFilterGroups.length"
            :size="effectiveButtonSize"
            :items="savedFilterItems"
          >
            <UButton
              :size="effectiveButtonSize"
              color="neutral"
              variant="ghost"
              icon="i-lucide-folder-open"
              :label="`${text('已保存', 'Saved')} (${savedFilterGroups.length})`"
            />
          </UDropdownMenu>
        </template>
      </QueryPanel>
      <SortEditor
        v-model:open="orderOpen"
        :model-value="sort"
        :fields="orderOptions"
        :loading="loading"
        @update:open="value => { if (value) { filterOpen = false; filterPickerOpen = false } }"
        @update:model-value="value => { sort = value; refreshFirstPage() }"
      />
      <UButton
        v-if="selectedIds.length && can('delete') && !readOnly"
        size="sm"
        color="error"
        variant="subtle"
        icon="i-lucide-trash-2"
        :label="text('删除所选', 'Delete selected')"
        @click="askDelete(selectedIds)"
      >
        <template #trailing>
          <UBadge
            :label="String(selectedIds.length)"
            size="xs"
            color="error"
            variant="outline"
            class="pointer-events-none"
          />
        </template>
      </UButton>
      <div class="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2 sm:shrink-0 sm:flex-nowrap">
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
        />
        <slot
          name="toolbar-end"
          :actions="toolbarActions"
          :action-groups="moreActions"
          size="sm"
        >
          <UDropdownMenu
            :size="effectiveButtonSize"
            :items="moreActions"
            :content="{ align: 'end' }"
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
      v-if="savedFilterGroups.length"
      class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default px-4 py-2.5"
    >
      <UIcon name="i-lucide-bookmark" class="size-4 text-muted" />
      <span class="text-xs text-muted">{{
        text("条件组", "Filter groups")
      }}</span>
      <UFieldGroup v-for="view in savedFilterGroups" :key="view.name">
        <UButton
          size="xs"
          color="neutral"
          variant="soft"
          :label="view.name"
          @click="useFilterGroup(view)"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="soft"
          icon="i-lucide-x"
          :aria-label="`${text('移除视图', 'Remove view')} ${view.name}`"
          @click="removeSavedFilterGroup(view.name)"
        />
      </UFieldGroup>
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
          :get-row-id="(row) => String(row.id)"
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
              <div role="expand-row">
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
      :on-update-page="value => { page = value }"
      :page-size-dropdown-menu-items="[10, 20, 50, 100].map(value => ({ label: `${value} / ${text('页', 'page')}`, type: 'checkbox' as const, checked: pageSize === value, onSelect: () => { page = 1; pageSize = value } }))"
      class="shrink-0"
    />
    <UModal
      v-model:open="confirmOpen"
      :title="text('确认删除', 'Confirm deletion')"
      :description="
        text(
          '删除后无法恢复，请确认所选记录。',
          'This action cannot be undone. Review the selected records.'
        )
      "
    >
      <template #body>
        <p>
          {{ text("将删除", "Delete") }} {{ deleteIds.length }}
          {{ text("条记录。", "records.") }}
        </p>
        <UAlert
          v-if="operationError"
          color="error"
          :title="operationError"
          class="mt-4"
        />
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :label="text('取消', 'Cancel')"
          @click="confirmOpen = false"
        /><UButton
          color="error"
          :loading="busy"
          :label="text('确认删除', 'Delete records')"
          @click="remove"
        />
      </template>
    </UModal>
  </section>
</template>

<style scoped>
.resource-table :deep(td:has(> .resource-table-expansion)) {
  padding: 0;
  vertical-align: top;
  overflow: visible;
  transition: none;
}
</style>

<style scoped>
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
