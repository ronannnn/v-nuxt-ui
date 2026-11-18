<script setup lang="ts" generic="T extends Record<string, any>">
import {
  computed,
  provide,
  useId,
  h,
  onMounted,
  nextTick,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import { useLocalStorage, watchDebounced, useEventListener, useResizeObserver } from '@vueuse/core'
import type { TableColumn, DropdownMenuItem } from '@nuxt/ui'
import UCheckbox from '@nuxt/ui/components/Checkbox.vue'
import UButton from '@nuxt/ui/components/Button.vue'
import UIcon from '@nuxt/ui/components/Icon.vue'
import UTooltip from '@nuxt/ui/components/Tooltip.vue'
import type {
  Filter,
  ResourcePermission
} from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useResourceQuery } from '#v/infra/useResourceQuery'
import { rowsToCSV } from '#v/infra/query'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import FilterGroup from './FilterGroup.vue'
import FieldFilters from './FieldFilters.vue'
import QueryAdd from './QueryAdd.vue'
import type { WhereQuery, WhereQueryOption, Size, OrderQueryOption, Column } from '#v/types'
import { resourceWhereFilters, combineResourceFilters } from '#v/utils/resourceWhere'
import TableColumnActionHeader from './column/ActionHeader.vue'
import TablePagination from './Pagination.vue'
import SortEditor from './SortEditor.vue'
import { tableSizePresets, type TableDensity } from '#v/constants/tableSizes'
import TableColumnDndList from './header/settings/columns/DndList.vue'
import { resourceTableAppearanceKey } from '#v/composables/table/useTableAppearance'
import ScrollArea from '#v/components/ScrollArea.vue'
import { PINNED_SHADOW_CLASSES, findTableScrollContainer, TABLE_HIDE_LAST_ROW_BORDER_CLASS } from '#v/utils/tableStyle'

const props = defineProps<{
  source: QuerySource<T> & {
    delete?: (id: number) => Promise<void>
    batchDelete?: (ids: number[]) => Promise<void>
    exportAll?: (query: any, onItem: (item: T) => void) => Promise<number>
  }
  columns: TableColumn<T>[]
  /** Include identity in this key when preferences are user-specific. */
  settingsKey: string
  searchFields?: string[]
  filterChoices?: Record<string, { label: string, value: string | number | boolean }[]>
  title?: string
  expandable?: boolean
  rowMenuItems?: (row: T) => DropdownMenuItem[]
  readOnly?: boolean
  fill?: boolean
  tree?: boolean
  treeColumn?: string
  parentKey?: string
  size?: Size
  paginationSize?: Size
  toolbarSize?: Size
  rowActionSize?: Size
  iconSize?: number
  expandIconSize?: number
  defaultColumnWidth?: number
  density?: TableDensity
  rowHeight?: number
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
const search = ref('')
const selection = ref<Record<string, boolean>>({})
const expanded = ref<true | Record<string, boolean>>({})
const rules = shallowRef<Filter[]>([])
const ruleLogic = ref<'and' | 'or'>('and')
const filterMode = ref<'simple' | 'advanced'>('simple')
const simpleQuery = ref<WhereQuery<T>>()
const filterOpen = ref(false)
const pendingFilterField = ref<string>()
const fieldFiltersRef = useTemplateRef('fieldFilters')
function onFilterAutoFocus(event: Event) {
  if (!pendingFilterField.value) return
  event.preventDefault()
  const field = pendingFilterField.value
  pendingFilterField.value = undefined
  void nextTick(async () => {
    await fieldFiltersRef.value?.focusField(field)
  })
}
const filterSaveOpen = ref(false)
const columnsOpen = ref(false)
const settingsTab = ref('appearance')
const orderOpen = ref(false)
const columnDragGroup = `resource-columns-${useId()}`
const viewName = ref('')
const viewSaveOpen = ref(false)
const savedViews = useLocalStorage<
  { name: string, rules: Filter[], search: string, logic?: 'and' | 'or', mode?: 'simple' | 'advanced', combined?: boolean, simpleQuery?: WhereQuery<T> }[]
>(`v:resource-views:${props.settingsKey}`, [])
function saveView() {
  if (!viewName.value.trim()) return
  savedViews.value = [
    ...savedViews.value.filter(v => v.name !== viewName.value.trim()),
    {
      name: viewName.value.trim(),
      rules: JSON.parse(JSON.stringify(rules.value)),
      logic: ruleLogic.value,
      mode: filterMode.value,
      combined: true,
      simpleQuery: JSON.parse(JSON.stringify(simpleQuery.value ?? {})),
      search: search.value
    }
  ]
  viewName.value = ''
  viewSaveOpen.value = false
}
function useView(view: typeof savedViews.value[number]) {
  loadFilterGroup(view)
  applyFilters()
}
const operationError = ref('')
const busy = ref(false)
const deleteIds = ref<number[]>([])
const confirmOpen = ref(false)
const table = useTemplateRef('table')
const tableContainer = useTemplateRef<HTMLElement>('tableContainer')
const toolbarElement = useTemplateRef<HTMLElement>('toolbarElement')
const scrollElement = ref<HTMLElement>()
const viewportWidth = ref(0)
const preferences = useLocalStorage<{
  visibility: Record<string, boolean>
  pinning: { left: string[], right: string[] }
  order: string[]
  sizing: Record<string, number>
  density: string
  appearance?: { preset: TableDensity, rowHeight?: number, buttonSize?: Size, paginationSize?: Size, striped?: boolean, verticalLines?: boolean, rowLines?: boolean, hover?: boolean, sticky?: boolean, resizable?: boolean, wrap?: boolean }
}>(`v:resource-table:${props.settingsKey}`, {
  visibility: {},
  pinning: { left: [], right: [] },
  order: [],
  sizing: {},
  density: 'standard'
})
const density = computed<TableDensity>({
  get: () => preferences.value.appearance?.preset ?? props.density ?? (preferences.value.density === 'compact' ? 'compact' : 'standard'),
  set: (value) => {
    preferences.value.appearance = { ...preferences.value.appearance, preset: value, rowHeight: undefined, buttonSize: undefined, paginationSize: undefined }
  }
})
const appearance = computed(() => tableSizePresets[density.value])
const effectiveButtonSize = computed(() => props.size ?? preferences.value.appearance?.buttonSize ?? appearance.value.button)
const effectivePaginationSize = computed(() => props.paginationSize ?? 'xs')
const customRowHeight = computed(() => props.rowHeight ?? preferences.value.appearance?.rowHeight)
const effectiveRowHeight = computed(() => Math.min(72, Math.max(32, customRowHeight.value ?? appearance.value.rowHeight)))
const cellAppearance = computed(() => customRowHeight.value === undefined ? appearance.value.cell : appearance.value.cell.replace(/py-\S+/, 'py-0'))
const effectiveIconSize = computed(() => props.iconSize ?? appearance.value.icon)
const effectiveToolbarSize = computed(() => props.toolbarSize ?? 'xs')
const toolbarIconSize = computed(() => ({ xs: 16, sm: 18, md: 20, lg: 22, xl: 24 }[effectiveToolbarSize.value]))
const toolbarControlHeight = computed(() => ({ xs: 28, sm: 32, md: 36, lg: 40, xl: 44 }[effectiveToolbarSize.value]))
provide(resourceTableAppearanceKey, computed(() => ({ badgeSize: effectiveButtonSize.value ?? 'sm' })))
const densityOptions = computed(() => [
  { label: text('紧凑', 'Short'), icon: 'i-lucide-list', value: 'compact' as const },
  { label: text('标准', 'Medium'), icon: 'i-lucide-rows-3', value: 'standard' as const },
  { label: text('宽松', 'Tall'), icon: 'i-lucide-rows-2', value: 'comfortable' as const },
  { label: text('超宽松', 'Extra tall'), icon: 'i-lucide-square', value: 'spacious' as const }
])
const controlSizes = computed(() => [{ label: text('小', 'Small'), value: 'xs' }, { label: text('中', 'Medium'), value: 'sm' }, { label: text('大', 'Large'), value: 'md' }])
function setAppearance<K extends keyof NonNullable<typeof preferences.value.appearance>>(key: K, value: NonNullable<typeof preferences.value.appearance>[K]) {
  preferences.value.appearance = { ...preferences.value.appearance, preset: density.value, [key]: value }
}
const displayOptions = computed(() => ({ striped: false, verticalLines: false, rowLines: true, hover: true, sticky: true, resizable: true, wrap: false, ...preferences.value.appearance }))
const displayControls = computed(() => [
  { key: 'striped' as const, label: text('斑马纹', 'Striped rows'), description: text('交替区分相邻数据行', 'Alternate row backgrounds') },
  { key: 'hover' as const, label: text('行悬停高亮', 'Highlight on hover'), description: text('鼠标经过时突出整行', 'Highlight the row under the pointer') },
  { key: 'rowLines' as const, label: text('行分隔线', 'Row separators'), description: text('显示每行之间的横线', 'Show horizontal row dividers') },
  { key: 'verticalLines' as const, label: text('列分隔线', 'Column separators'), description: text('显示单元格之间的竖线', 'Show vertical cell dividers') },
  { key: 'sticky' as const, label: text('固定表头', 'Sticky header'), description: text('纵向滚动时保留表头', 'Keep the header visible while scrolling') },
  { key: 'resizable' as const, label: text('拖拽调整列宽', 'Resizable columns'), description: text('拖动列边缘调整宽度', 'Resize columns from their edges') },
  { key: 'wrap' as const, label: text('单元格自动换行', 'Wrap cell text'), description: text('长内容换行，行高按内容扩展', 'Wrap long content and grow rows as needed') }
])
const visibility = computed({
  get: () => preferences.value.visibility,
  set: (value) => {
    preferences.value.visibility = value
  }
})
const pinning = computed({
  get: () => ({
    left: [...(can('delete') && !props.readOnly ? ['select'] : []), ...(props.expandable && !props.tree ? ['expand'] : []), ...preferences.value.pinning.left.filter(key => !['select', 'expand', 'actions'].includes(key))],
    right: [...preferences.value.pinning.right.filter(key => !['select', 'expand', 'actions'].includes(key)), 'actions']
  }),
  set: (value) => {
    preferences.value.pinning = value
  }
})
const sizing = computed({
  get: () => preferences.value.sizing ?? {},
  set: (value) => {
    preferences.value.sizing = value
  }
})
const order = computed({
  get: () => preferences.value.order,
  set: (value) => {
    preferences.value.order = value
  }
})
const selectedIds = computed(() =>
  Object.keys(selection.value)
    .filter(id => selection.value[id])
    .map(Number)
)
const baseColumns = computed(() =>
  props.columns.filter(
    col =>
      !('accessorKey' in col) || canColumn(String(col.accessorKey), 'view')
  )
)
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
          'size': effectiveButtonSize.value,
          'modelValue': table.getIsSomePageRowsSelected()
            ? 'indeterminate'
            : table.getIsAllPageRowsSelected(),
          'onUpdate:modelValue': (v: unknown) =>
            table.toggleAllPageRowsSelected(!!v),
          'aria-label': text('全选当前页', 'Select page')
        }),
      cell: ({ row }) =>
        h(UCheckbox, {
          'size': effectiveButtonSize.value,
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
      const key
        = 'accessorKey' in column ? String(column.accessorKey) : column.id
      if (!key || typeof column.header !== 'string') return { ...column, enableResizing: displayOptions.value.resizable && column.enableResizing !== false, size: column.size ?? defaultWidth(key ?? '') }
      return {
        ...column,
        enableResizing: displayOptions.value.resizable && column.enableResizing !== false,
        size: column.size ?? defaultWidth(key),
        minSize: column.minSize ?? 60,
        maxSize: column.maxSize ?? 600,
        cell: props.tree && key === (props.treeColumn ?? 'name')
          ? context => h('div', { class: 'flex min-w-0 items-center gap-2', style: { paddingLeft: `${context.row.depth * 20}px` } }, [
            h('button', { 'type': 'button', 'class': 'flex size-5 shrink-0 items-center justify-center', 'disabled': !context.row.getCanExpand(), 'aria-label': `${text('展开子项', 'Expand children')} ${context.row.original[key]}`, 'aria-expanded': context.row.getIsExpanded(), 'onClick': () => context.row.toggleExpanded() }, [context.row.getCanExpand() ? h(UIcon, { name: 'i-lucide-chevron-right', class: context.row.getIsExpanded() ? 'rotate-90 transition-transform' : 'transition-transform', style: { width: `${props.expandIconSize ?? effectiveIconSize.value}px`, height: `${props.expandIconSize ?? effectiveIconSize.value}px` } }) : null]),
            h('span', { class: 'truncate' }, String(context.getValue() ?? '—'))
          ])
          : column.cell,
        header: ({ column: tableColumn, header }) => h('div', { class: 'relative flex min-w-0 items-center' }, [h(TableColumnActionHeader, {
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
            pendingFilterField.value = field
            filterOpen.value = true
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
  const actionWidth = 40
  const businessWidth = result.filter(column => visibility.value[columnKey(column)] !== false).reduce((sum, column) => sum + resolvedWidth(column), 0)
  const remainingWidth = viewportWidth.value - businessWidth - actionWidth
  if (remainingWidth > 0) result.push({
    id: 'resource-spacer', header: '', cell: () => null,
    size: remainingWidth, minSize: remainingWidth, maxSize: remainingWidth,
    enableHiding: false, enableResizing: false,
    meta: { class: { th: 'p-0', td: 'p-0' } }
  })
  result.push({
    id: 'actions',
    enableHiding: false,
    header: () => h(UTooltip, { text: text('行操作', 'Row actions') }, {
      default: () => h('span', { 'class': 'flex h-full w-full items-center justify-center text-muted', 'tabindex': 0, 'aria-label': text('行操作', 'Row actions') }, [
        h(UIcon, { name: 'i-lucide-list-end', class: 'size-4' })
      ])
    }),
    size: actionWidth, minSize: actionWidth, maxSize: actionWidth, enableResizing: false,
    meta: { class: { th: 'px-0', td: 'px-0' } }
  })
  return result.map(column => ({ ...column, meta: { ...column.meta, style: {
    ...column.meta?.style,
    th: context => ({ ...((typeof column.meta?.style?.th === 'function' ? column.meta.style.th(context) : column.meta?.style?.th) as Record<string, string> | undefined), width: `${context.column.getSize()}px`, minWidth: `${context.column.getSize()}px`, maxWidth: `${context.column.getSize()}px` }),
    td: context => ({ ...((typeof column.meta?.style?.td === 'function' ? column.meta.style.td(context) : column.meta?.style?.td) as Record<string, string> | undefined), width: `${context.column.getSize()}px`, minWidth: `${context.column.getSize()}px`, maxWidth: `${context.column.getSize()}px` })
  } } }))
})
function columnKey(column: TableColumn<T>) {
  return 'accessorKey' in column ? String(column.accessorKey) : column.id!
}
function resolvedWidth(column: TableColumn<T>) {
  const width = sizing.value[columnKey(column)] ?? column.size ?? 200
  return Math.min(column.maxSize ?? Number.MAX_SAFE_INTEGER, Math.max(column.minSize ?? 20, width))
}
function defaultWidth(key: string) {
  return props.defaultColumnWidth ?? ({ id: 110, email: 280, status: 130, createdAt: 200, updatedAt: 200 }[key] ?? 200)
}
const tableWidth = computed(() => {
  const current = columns.value.filter(column => visibility.value['accessorKey' in column ? String(column.accessorKey) : column.id!] !== false)
  return current.reduce((sum, column) => sum + resolvedWidth(column), 0)
})
const settingsColumnWidths = computed(() => Object.fromEntries(baseColumns.value.map((column) => {
  const key = columnKey(column)
  const rendered = columns.value.find(item => columnKey(item) === key)
  return [key, rendered ? resolvedWidth(rendered) : defaultWidth(key)]
})))
function setColumnWidth(key: string, value: number) {
  const column = columns.value.find(item => columnKey(item) === key)
  if (!column || !Number.isFinite(value)) return
  sizing.value = { ...sizing.value, [key]: Math.min(column.maxSize ?? 600, Math.max(column.minSize ?? 60, Math.round(value))) }
}
type TreeRow = T & { subRows?: TreeRow[] }
const tableRows = computed<TreeRow[]>(() => {
  if (!props.tree) return items.value
  const ids = new Set(items.value.map(row => row.id))
  const build = (row: T, path: Set<unknown>): TreeRow => {
    const next = new Set([...path, row.id])
    return { ...row, subRows: items.value.filter(child => child[props.parentKey ?? 'parentId'] === row.id && !next.has(child.id)).map(child => build(child, next)) }
  }
  return items.value.filter(row => !ids.has(row[props.parentKey ?? 'parentId'])).map(row => build(row, new Set()))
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
  if (el) {
    const headerHeight = displayOptions.value.sticky ? el.querySelector('thead')?.getBoundingClientRect().height ?? 0 : 0
    const viewportTop = el.getBoundingClientRect().top
    for (const detail of el.querySelectorAll<HTMLElement>('.resource-table-expansion')) {
      const parent = detail.closest('tr')?.previousElementSibling as HTMLElement | null
      if (!parent) continue
      if (!displayOptions.value.sticky) {
        parent.style.removeProperty('--expanded-row-top')
        parent.style.removeProperty('--expanded-row-border-width')
        continue
      }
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
  displayOptions.value.sticky ? 'resource-sticky-expanded' : ''
])
useEventListener(scrollElement, 'scroll', updateEdges, { passive: true })
useResizeObserver(scrollElement, updateEdges)
useResizeObserver(() => table.value?.tableRef, updateEdges)
watch([tableWidth, items, expanded, () => displayOptions.value.sticky], async () => {
  await nextTick()
  updateEdges()
})
const fieldLabels = computed(() => Object.fromEntries(baseColumns.value.map(c => ['accessorKey' in c ? String(c.accessorKey) : c.id!, typeof c.header === 'string' ? c.header : 'accessorKey' in c ? String(c.accessorKey) : c.id!])))
const configurable = computed({
  get: () => baseColumns.value.map(c => ({ key: 'accessorKey' in c ? String(c.accessorKey) : c.id!, label: typeof c.header === 'string' ? c.header : 'accessorKey' in c ? String(c.accessorKey) : c.id! })).sort((a, b) => {
    const rank = (key: string) => order.value.includes(key) ? order.value.indexOf(key) : 1000 + baseColumns.value.findIndex(c => ('accessorKey' in c ? String(c.accessorKey) : c.id) === key)
    return rank(a.key) - rank(b.key)
  }),
  set: (value) => {
    order.value = ['select', 'expand', ...value.map(c => c.key), 'actions']
  }
})

const settingsColumns = computed<Column[]>(() => configurable.value.map(column => ({
  accessorKey: column.key,
  checked: visibility.value[column.key] !== false,
  fixed: pinning.value.left.includes(column.key) ? 'left' : pinning.value.right.includes(column.key) ? 'right' : 'unfixed'
})))
function commitColumnSettings(settings: Column[]) {
  const ordered = ['left', 'unfixed', 'right'].flatMap(type => settings.filter(column => column.fixed === type))
  preferences.value = {
    ...preferences.value,
    order: ['select', 'expand', ...ordered.map(column => column.accessorKey), 'actions'],
    pinning: { left: ordered.filter(column => column.fixed === 'left').map(column => column.accessorKey), right: ordered.filter(column => column.fixed === 'right').map(column => column.accessorKey) },
    visibility: Object.fromEntries(ordered.map(column => [column.accessorKey, column.checked !== false]))
  }
}
function updateColumnGroup(list: Column[], type: Column['fixed']) {
  const keys = new Set(list.map(column => column.accessorKey))
  commitColumnSettings([...list.map(column => ({ ...column, fixed: type })), ...settingsColumns.value.filter(column => column.fixed !== type && !keys.has(column.accessorKey))])
}
const leftColumns = computed({ get: () => settingsColumns.value.filter(column => column.fixed === 'left'), set: list => updateColumnGroup(list, 'left') })
const middleColumns = computed({ get: () => settingsColumns.value.filter(column => column.fixed === 'unfixed'), set: list => updateColumnGroup(list, 'unfixed') })
const rightColumns = computed({ get: () => settingsColumns.value.filter(column => column.fixed === 'right'), set: list => updateColumnGroup(list, 'right') })
function fixColumn(column: Column, type: Column['fixed']) {
  commitColumnSettings(settingsColumns.value.map(item => item.accessorKey === column.accessorKey ? { ...item, fixed: type } : item))
}
function toggleColumn(column: Column) {
  visibility.value = { ...visibility.value, [column.accessorKey]: visibility.value[column.accessorKey] === false }
}
function resetColumnSettings() {
  preferences.value = { ...preferences.value, visibility: {}, pinning: { left: [], right: [] }, order: [], sizing: {} }
}

const simpleOptions = computed<WhereQueryOption<T>[]>(() => (metadata.value?.fields ?? [])
  .filter(field => field.filterable && canColumn(field.key, 'filter'))
  .map((field) => {
    const label = fieldLabels.value[field.key] ?? field.key
    const preferred = Object.hasOwn(fieldLabels.value, field.key) && !['id', 'createdAt', 'updatedAt'].includes(field.key)
    const base = { field: field.key, label, preferred, initHide: !preferred }
    const choices = props.filterChoices?.[field.key] ?? field.enum?.map(value => ({ label: value, value }))
    if (choices?.length) return { ...base, type: 'select' as const, items: choices, multiple: true }
    if (field.type === 'boolean') return { ...base, type: 'select' as const, items: [{ label: text('是', 'Yes'), value: true }, { label: text('否', 'No'), value: false }], multiple: true }
    if (['datetime', 'date'].includes(field.type)) return { ...base, type: 'date-picker' as const }
    if (['integer', 'unsigned', 'number', 'decimal'].includes(field.type)) return { ...base, type: 'input-number' as const }
    return { ...base, type: 'input' as const }
  }))
const defaultSimpleQuery = computed<WhereQuery<T>>(() => ({ items: simpleOptions.value.filter(option => !option.initHide).map(option => ({
  field: option.field,
  opr: option.type === 'select' ? 'in' : option.type === 'date-picker' ? 'range_gte_lte' : option.type === 'input-number' ? 'eq' : 'like',
  value: null
})) }))
watch(defaultSimpleQuery, (query) => {
  if (!simpleQuery.value && query.items?.length) simpleQuery.value = JSON.parse(JSON.stringify(query))
}, { immediate: true })
const simpleConditions = computed(() => resourceWhereFilters(simpleQuery.value))
function countConditions(value?: Filter): number {
  if (!value) return 0
  if ('and' in value) return value.and.reduce((sum, item) => sum + countConditions(item), 0)
  if ('or' in value) return value.or.reduce((sum, item) => sum + countConditions(item), 0)
  if ('not' in value) return countConditions(value.not)
  return 1
}
const activeFilterCount = computed(() => countConditions(filter.value))
const advancedFilterCount = computed(() => rules.value.reduce((sum, item) => sum + countConditions(item), 0))
const draftFilterCount = computed(() => simpleConditions.value.length + advancedFilterCount.value)
const advancedEnabled = ref(false)
const hasAdvanced = computed(() => advancedEnabled.value || rules.value.length > 0)
const advancedOpen = computed({ get: () => filterMode.value === 'advanced', set: (open: boolean) => {
  filterMode.value = open ? 'advanced' : 'simple'
} })
const filterMetadata = computed(() => metadata.value ? { ...metadata.value, fields: metadata.value.fields.filter(field => canColumn(field.key, 'filter')) } : undefined)
function resetFilterDraft() {
  advancedEnabled.value = false
  advancedOpen.value = false
  search.value = ''
  rules.value = []
  simpleQuery.value = JSON.parse(JSON.stringify(defaultSimpleQuery.value))
}
function saveFilterGroup() {
  saveView()
  filterSaveOpen.value = false
}
function loadFilterGroup(view: typeof savedViews.value[number]) {
  rules.value = JSON.parse(JSON.stringify(!view.combined && view.mode === 'simple' ? [] : view.rules))
  search.value = view.search
  ruleLogic.value = view.logic ?? 'and'
  filterMode.value = view.mode ?? 'advanced'
  simpleQuery.value = JSON.parse(JSON.stringify(!view.combined && view.mode !== 'simple' ? defaultSimpleQuery.value : view.simpleQuery ?? defaultSimpleQuery.value))
}

async function triggerSimpleQuery() {
  applyFilters()
}
function clearFilters() {
  search.value = ''
  rules.value = []
  simpleQuery.value = JSON.parse(JSON.stringify(defaultSimpleQuery.value))
  applyFilters()
}
function buildFilter() {
  const combined = combineResourceFilters(simpleQuery.value, rules.value, ruleLogic.value)
  const conditions: Filter[] = combined && 'and' in combined ? [...combined.and] : []
  if (search.value.trim() && props.searchFields?.length)
    conditions.push({
      or: props.searchFields.map(field => ({
        field,
        op: 'contains',
        value: search.value.trim()
      }))
    })
  return conditions.length ? ({ and: conditions } as Filter) : undefined
}
function applyFilters() {
  filter.value = buildFilter()
  filterOpen.value = false
  page.value = 1
  selection.value = {}
  void refresh()
}
watchDebounced(search, applyFilters, { debounce: 300 })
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
async function exportCSV() {
  busy.value = true
  operationError.value = ''
  try {
    const rows: T[] = []
    if (!props.source.exportAll) return
    await props.source.exportAll(state.request.value, row => rows.push(row))
    const fields = configurable.value
      .map(c => c.key)
      .filter(
        key => canColumn(key, 'export') && visibility.value[key] !== false
      )
    const href = URL.createObjectURL(
      new Blob([rowsToCSV(rows, fields)], { type: 'text/csv;charset=utf-8' })
    )
    const link = document.createElement('a')
    link.href = href
    link.download = `${props.settingsKey}.csv`
    link.click()
    URL.revokeObjectURL(href)
  } catch (e) {
    operationError.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function rowActions(row: T): DropdownMenuItem[] {
  const actions: DropdownMenuItem[] = [{ label: text('查看详情', 'View details'), icon: 'i-lucide-eye', onSelect: () => emit('detail', row) }]
  if (can('edit') && !props.readOnly) actions.push({ label: text('编辑记录', 'Edit record'), icon: 'i-lucide-clipboard-pen-line', onSelect: () => emit('edit', row) })
  actions.push(...(props.rowMenuItems?.(row) ?? []))
  if (can('delete') && props.source.delete && !props.readOnly) actions.push({ label: text('删除记录', 'Delete record'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => askDelete([row.id]) })
  return actions
}
function askDelete(ids: number[]) {
  deleteIds.value = ids
  operationError.value = ''
  confirmOpen.value = true
}
const orderOptions = computed<OrderQueryOption<T>[]>(() => (metadata.value?.fields ?? []).filter(field => field.sortable && Object.hasOwn(fieldLabels.value, field.key) && canColumn(field.key, 'sort')).map(field => ({ field: field.key as string & keyof T, label: fieldLabels.value[field.key] ?? field.key })))
async function refreshOrder() {
  page.value = 1
  await refresh()
}
const moreActions = computed<DropdownMenuItem[]>(() => [
  { label: text('清除筛选与排序', 'Clear filters and sorting'), icon: 'i-lucide-list-x', disabled: !activeFilterCount.value && !sort.value.length, onSelect: () => {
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
    : []),
  { label: text('表格设置', 'Table settings'), icon: 'i-lucide-settings-2', onSelect: () => {
    settingsTab.value = 'appearance'
    columnsOpen.value = true
  } },
  { label: text('列设置', 'Column settings'), icon: 'i-lucide-columns-3', onSelect: () => {
    settingsTab.value = 'columns'
    columnsOpen.value = true
  } },
  {
    label: text('保存当前视图', 'Save current view'),
    icon: 'i-lucide-bookmark-plus',
    onSelect: () => {
      viewSaveOpen.value = true
    }
  },
  ...(can('export') && props.source.exportAll
    ? [{
        label: text('导出', 'Export'),
        icon: 'i-lucide-download',
        disabled: busy.value,
        onSelect: () => exportCSV()
      }]
    : [])
])
defineExpose({ refresh, state, table, selectedIds })
</script>

<template>
  <section :style="{ '--resource-icon-size': `${effectiveIconSize}px`, '--resource-toolbar-control-height': `${toolbarControlHeight}px`, '--resource-toolbar-icon-size': `${toolbarIconSize}px`, '--resource-row-height': `${effectiveRowHeight}px`, '--ui-table-header-height': `${appearance.headerHeight}px` }" class="resource-table @container flex min-h-0 flex-col overflow-hidden divide-y divide-default bg-default" :class="[fill ? 'flex-1' : '', 'resource-custom-icons', { 'resource-striped': displayOptions.striped, 'resource-vertical-lines': displayOptions.verticalLines, 'resource-no-row-lines': !displayOptions.rowLines, 'resource-no-hover': !displayOptions.hover, 'resource-wrap': displayOptions.wrap }]">
    <div ref="toolbarElement" :style="{ paddingInlineEnd: 'max(0px, calc((40px - var(--resource-toolbar-control-height)) / 2))' }" class="resource-toolbar flex min-h-(--ui-header-height) shrink-0 flex-wrap sm:h-(--ui-header-height) sm:flex-nowrap items-center gap-2 border-b border-default px-4 py-1 sm:py-0">
      <slot name="toolbar-start" />
      <div class="min-w-0 flex-1" />
      <UButton
        v-if="can('create') && !readOnly"
        icon="i-lucide-plus"
        :size="effectiveToolbarSize"
        :label="text('新建', 'Create')"
        variant="soft"
        @click="emit('create')"
      />

      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        :size="effectiveToolbarSize"
        :loading="loading"
        :label="text('刷新', 'Refresh')"
        :aria-label="text('刷新数据', 'Refresh data')"
        @click="refresh(true)"
      />
      <UPopover
        v-model:open="filterOpen"
        :reference="toolbarElement ?? undefined"
        :content="{ align: 'start', sideOffset: 8, collisionPadding: 0, onOpenAutoFocus: onFilterAutoFocus }"
        :ui="{ content: 'max-w-screen overflow-hidden' }"
        @update:open="value => { if (value) orderOpen = false }"
      >
        <UButton
          icon="i-lucide-list-filter"
          :size="effectiveToolbarSize"
          :color="activeFilterCount ? 'primary' : 'neutral'"
          variant="ghost"
          :label="text('筛选', 'Filters')"
          :aria-label="text('筛选', 'Filters')"
          :class="{ 'resource-counted-action': activeFilterCount > 0 }"
        >
          <template #trailing>
            <UChip
              v-if="activeFilterCount > 0"
              standalone
              inset
              :text="activeFilterCount"
              size="3xl"
              class="pointer-events-none"
              :ui="{ base: 'h-3.5 min-w-3.5 bg-transparent px-1 text-[10px] leading-none text-primary ring ring-inset ring-primary/25' }"
            />
          </template>
        </UButton>
        <template #content>
          <ScrollArea :style="{ width: `${viewportWidth}px`, maxWidth: '100vw' }" viewport-class="max-h-[min(70vh,600px)]">
            <div class="space-y-4 p-4">
              <div class="sticky top-0 z-10 -mx-4 -mt-4 flex items-center justify-between gap-3 border-b border-default bg-default px-4 py-3">
                <h3 class="text-sm font-medium">
                  {{ text('筛选条件', 'Filters') }}
                </h3>
                <div class="flex items-center gap-2">
                  <span class="text-xs text-muted">{{ draftFilterCount }} {{ text('条条件', 'conditions') }}</span>
                  <UBadge
                    size="sm"
                    color="neutral"
                    variant="soft"
                    icon="i-lucide-search"
                    :label="text('查询后生效', 'Apply on query')"
                  />
                  <UButton
                    icon="i-lucide-x"
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    :aria-label="text('关闭筛选', 'Close filters')"
                    @click="filterOpen = false"
                  />
                </div>
              </div>
              <!-- @vue-generic {T} -->
              <FieldFilters
                ref="fieldFilters"
                v-model="simpleQuery"
                :options="simpleOptions"
                :columns="queryColumns"
                :submit="triggerSimpleQuery"
                :advanced-available="!hasAdvanced"
                :has-advanced="hasAdvanced"
                external-add
                @add-advanced="advancedEnabled = true; advancedOpen = true"
              />
              <section v-if="hasAdvanced" class="space-y-3 border-t border-default pt-4">
                <div class="flex items-center justify-between gap-3">
                  <h4 class="text-sm font-medium">
                    {{ text('高级条件', 'Advanced filters') }}
                  </h4>
                  <span class="text-xs text-muted">{{ text('与字段条件同时满足', 'Combined with field filters') }}</span>
                </div>
                <FilterGroup
                  v-if="filterMetadata"
                  v-model="rules"
                  v-model:logic="ruleLogic"
                  :metadata="filterMetadata"
                  :field-labels="fieldLabels"
                  :field-choices="filterChoices"
                  @remove="rules = []; advancedEnabled = false; advancedOpen = false"
                />
              </section>
              <form v-if="filterSaveOpen" class="space-y-2 rounded-md border border-default p-3" @submit.prevent="saveFilterGroup">
                <label class="text-xs font-medium" :for="`${columnDragGroup}-filter-name`">{{ text('条件组名称', 'Filter group name') }}</label>
                <div class="flex gap-2">
                  <UInput
                    :id="`${columnDragGroup}-filter-name`"
                    v-model="viewName"
                    autofocus
                    size="sm"
                    class="min-w-0 flex-1"
                    :placeholder="text('例如：研发中心的正常用户', 'e.g. Active engineering members')"
                  />
                  <UButton
                    size="sm"
                    type="submit"
                    :disabled="!viewName.trim()"
                    :label="text('保存', 'Save')"
                  />
                  <UButton
                    size="sm"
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
              <div class="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-2 border-t border-default bg-default px-4 py-3">
                <UButton
                  size="sm"
                  icon="i-lucide-search"
                  :loading="loading"
                  :label="draftFilterCount ? `${text('查询', 'Apply')} · ${draftFilterCount}` : text('查询', 'Apply')"
                  @click="applyFilters"
                />
                <QueryAdd
                  v-if="(simpleQuery?.items?.length || hasAdvanced) && (fieldFiltersRef?.addItems?.length || !hasAdvanced)"
                  :items="fieldFiltersRef?.addItems ?? []"
                  :label="text('添加条件', 'Add condition')"
                  :actions="!hasAdvanced ? [{ label: text('高级查询', 'Advanced filter'), icon: 'i-lucide-list-filter', onSelect: () => { advancedEnabled = true; advancedOpen = true } }] : []"
                />
                <UButton
                  size="sm"
                  color="neutral"
                  variant="outline"
                  :label="text('清空条件', 'Clear conditions')"
                  @click="resetFilterDraft"
                />
                <UButton
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-bookmark-plus"
                  :disabled="!draftFilterCount"
                  :label="text('保存条件组', 'Save filter group')"
                  @click="filterSaveOpen = !filterSaveOpen"
                />
                <UDropdownMenu v-if="savedViews.length" :items="savedViews.map(view => ({ label: view.name, icon: 'i-lucide-bookmark', children: [{ label: text('载入条件', 'Load filters'), icon: 'i-lucide-corner-down-left', onSelect: () => loadFilterGroup(view) }, { label: text('删除条件组', 'Remove group'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => savedViews = savedViews.filter(v => v.name !== view.name) }] }))" :ui="{ content: 'w-48' }">
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-folder-open"
                    :label="`${text('已保存', 'Saved')} (${savedViews.length})`"
                  />
                </UDropdownMenu>
              </div>
            </div>
          </ScrollArea>
        </template>
      </UPopover>
      <UPopover
        v-model:open="orderOpen"
        :content="{ align: 'end', sideOffset: 8, collisionPadding: 12 }"
        :ui="{ content: 'w-[min(460px,calc(100vw-24px))] overflow-hidden' }"
        @update:open="value => { if (value) filterOpen = false }"
      >
        <UButton
          icon="i-lucide-arrow-up-down"
          :color="sort.length ? 'primary' : 'neutral'"
          variant="ghost"
          :size="effectiveToolbarSize"
          :label="text('排序', 'Sort')"
          :aria-label="text('排序', 'Sort')"
          :class="{ 'resource-counted-action': sort.length > 0 }"
        >
          <template #trailing>
            <UChip
              v-if="sort.length > 0"
              standalone
              inset
              :text="sort.length"
              size="3xl"
              class="pointer-events-none"
              :ui="{ base: 'h-3.5 min-w-3.5 bg-transparent px-1 text-[10px] leading-none text-primary ring ring-inset ring-primary/25' }"
            />
          </template>
        </UButton>
        <template #content>
          <ScrollArea viewport-class="max-h-[min(65vh,480px)]">
            <SortEditor
              class="p-4"
              :model-value="sort"
              :fields="orderOptions.map(option => ({ label: option.label ?? String(option.field), value: String(option.field) }))"
              :loading="loading"
              @update:model-value="value => { sort = value; refreshOrder() }"
              @close="orderOpen = false"
            />
          </ScrollArea>
        </template>
      </UPopover>
      <UButton
        v-if="selectedIds.length && can('delete') && !readOnly"
        :size="effectiveToolbarSize"
        color="error"
        variant="subtle"
        icon="i-lucide-trash-2"
        :label="text('删除所选', 'Delete selected')"
        class="resource-counted-action"
        @click="askDelete(selectedIds)"
      >
        <template #trailing>
          <UChip
            standalone
            inset
            color="error"
            :text="selectedIds.length"
            size="3xl"
            class="pointer-events-none"
            :ui="{ base: 'h-3.5 min-w-3.5 bg-transparent px-1 text-[10px] leading-none text-error ring ring-inset ring-error/25' }"
          />
        </template>
      </UButton>
      <div class="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
        <USlideover
          v-model:open="columnsOpen"
          :overlay="false"
          :modal="false"
          :content="{ onInteractOutside: (event: Event) => event.preventDefault() }"
          inset
          side="right"
          :title="settingsTab === 'columns' ? text('列设置', 'Column settings') : text('表格设置', 'Table settings')"
          :description="settingsTab === 'columns' ? text('拖动调整顺序与固定位置，独立设置列宽。', 'Drag columns to reorder or pin, and adjust their widths.') : text('调整表格尺寸、外观与交互。', 'Adjust table sizing, appearance and interaction.')"
          :ui="{ content: 'sm:max-w-xl', body: 'p-0 sm:p-0 flex min-h-0 flex-col overflow-hidden' }"
        >
          <template #body>
            <ScrollArea :key="settingsTab" class="min-h-0 flex-1" :enable-horizontal="false">
              <div class="space-y-5 p-5">
                <section v-if="settingsTab === 'appearance'" class="space-y-4">
                  <h3 class="text-xs font-medium text-muted">
                    {{ text('尺寸与间距', 'Sizing and spacing') }}
                  </h3>
                  <div class="divide-y divide-default">
                    <div class="flex items-center justify-between gap-4 py-3">
                      <span class="text-sm">{{ text('布局密度', 'Layout density') }}</span>
                      <UDropdownMenu
                        :items="densityOptions.map(option => ({ label: option.label, icon: option.icon, type: 'checkbox' as const, checked: density === option.value, onSelect: () => { density = option.value } }))"
                        :content="{ align: 'end' }"
                        :ui="{ content: 'w-48' }"
                      >
                        <UButton
                          :label="densityOptions.find(option => option.value === density)?.label"
                          :icon="densityOptions.find(option => option.value === density)?.icon"
                          trailing-icon="i-lucide-chevron-down"
                          color="neutral"
                          variant="ghost"
                          size="sm"
                          :aria-label="text('行紧凑度', 'Row height preset')"
                        />
                      </UDropdownMenu>
                    </div>
                    <div class="flex items-center justify-between gap-4 py-3">
                      <label :for="`${columnDragGroup}-row-height`" class="text-sm">{{ text('行高', 'Row height') }}</label>
                      <UInput
                        :id="`${columnDragGroup}-row-height`"
                        class="w-32"
                        type="number"
                        size="sm"
                        :model-value="effectiveRowHeight"
                        :min="32"
                        :max="72"
                        :step="4"
                        :disabled="props.rowHeight !== undefined"
                        :aria-label="text('行高', 'Row height')"
                        :ui="{ base: 'pe-9' }"
                        @update:model-value="setAppearance('rowHeight', Math.min(72, Math.max(32, Number($event) || appearance.rowHeight)))"
                      >
                        <template #trailing>
                          <span class="text-xs text-dimmed">px</span>
                        </template>
                      </UInput>
                    </div>
                    <div class="flex items-center justify-between gap-4 py-3">
                      <UTooltip :text="text('勾选框、展开与行操作按钮的大小，不改变列宽', 'Sizes checkboxes and row actions; does not change column widths')">
                        <span class="text-sm cursor-help">{{ text('行内控件尺寸', 'Row control size') }}</span>
                      </UTooltip>
                      <USelect
                        size="sm"
                        class="w-32"
                        :model-value="effectiveButtonSize"
                        :items="controlSizes"
                        :disabled="props.size !== undefined"
                        :aria-label="text('行内控件尺寸', 'Row control size')"
                        @update:model-value="setAppearance('buttonSize', $event as Size)"
                      />
                    </div>
                  </div>
                  <USeparator :label="text('行与单元格', 'Rows and cells')" />
                  <div class="divide-y divide-default">
                    <div v-for="control in displayControls.filter(item => !['sticky', 'resizable'].includes(item.key))" :key="control.key" class="flex items-center justify-between gap-4 py-3">
                      <div class="space-y-1">
                        <label :for="`${columnDragGroup}-${control.key}`" class="text-sm font-medium">{{ control.label }}</label>
                        <p class="text-xs text-muted">
                          {{ control.description }}
                        </p>
                      </div>
                      <USwitch
                        :id="`${columnDragGroup}-${control.key}`"
                        :model-value="displayOptions[control.key]"
                        size="sm"
                        :aria-label="control.label"
                        @update:model-value="setAppearance(control.key, $event)"
                      />
                    </div>
                  </div>
                  <USeparator :label="text('滚动与调整', 'Scrolling and resizing')" />
                  <div class="divide-y divide-default">
                    <div v-for="control in displayControls.filter(item => ['sticky', 'resizable'].includes(item.key))" :key="control.key" class="flex items-center justify-between gap-4 py-3">
                      <label :for="`${columnDragGroup}-${control.key}`" class="text-sm">{{ control.label }}</label>
                      <USwitch
                        :id="`${columnDragGroup}-${control.key}`"
                        :model-value="displayOptions[control.key]"
                        size="sm"
                        :aria-label="control.label"
                        @update:model-value="setAppearance(control.key, $event)"
                      />
                    </div>
                  </div>
                </section>
                <section v-else class="space-y-4">
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TableColumnDndList
                      :key="`left-${leftColumns.length}`"
                      v-model:list="leftColumns"
                      data-pinned-region="left"
                      :name="text('固定在左侧', 'Pinned left')"
                      :empty-description="text('拖拽列到这里，固定在左侧', 'Drop columns here to pin left')"
                      :raw-biz-columns="baseColumns"
                      :column-widths="settingsColumnWidths"
                      :on-update-width="setColumnWidth"
                      :group="columnDragGroup"
                      handle=".col-settings-handle"
                      :on-fix-col="fixColumn"
                      :on-toggle-checked="toggleColumn"
                    />
                    <TableColumnDndList
                      :key="`right-${rightColumns.length}`"
                      v-model:list="rightColumns"
                      data-pinned-region="right"
                      :name="text('固定在右侧', 'Pinned right')"
                      :empty-description="text('拖拽列到这里，固定在右侧', 'Drop columns here to pin right')"
                      :raw-biz-columns="baseColumns"
                      :column-widths="settingsColumnWidths"
                      :on-update-width="setColumnWidth"
                      :group="columnDragGroup"
                      handle=".col-settings-handle"
                      :on-fix-col="fixColumn"
                      :on-toggle-checked="toggleColumn"
                    />
                  </div>
                  <TableColumnDndList
                    :key="`unfixed-${middleColumns.length}`"
                    v-model:list="middleColumns"
                    data-pinned-region="unfixed"
                    :name="text('未固定', 'Unpinned')"
                    :empty-description="text('拖拽列到这里，取消固定', 'Drop columns here to unpin')"
                    :raw-biz-columns="baseColumns"
                    :column-widths="settingsColumnWidths"
                    :on-update-width="setColumnWidth"
                    :group="columnDragGroup"
                    handle=".col-settings-handle"
                    :on-fix-col="fixColumn"
                    :on-toggle-checked="toggleColumn"
                  />
                </section>
              </div>
            </ScrollArea>
          </template>
          <template #footer>
            <div class="flex w-full items-center justify-between gap-3">
              <UButton
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-rotate-ccw"
                :label="settingsTab === 'columns' ? text('重置列', 'Reset columns') : text('重置外观', 'Reset appearance')"
                @click="settingsTab === 'columns' ? resetColumnSettings() : (preferences.appearance = undefined, density = 'standard')"
              />
              <UButton
                size="sm"
                color="neutral"
                variant="subtle"
                icon="i-lucide-panel-right-close"
                :label="text('收起', 'Close panel')"
                @click="columnsOpen = false"
              />
            </div>
          </template>
        </USlideover>
        <UModal v-model:open="viewSaveOpen" :title="text('保存当前视图', 'Save current view')">
          <template #body>
            <div class="space-y-4">
              <UInput
                v-model="viewName"
                :placeholder="text('视图名称', 'View name')"
                :aria-label="text('视图名称', 'View name')"
                @keydown.enter="saveView"
              /><UButton
                :disabled="!viewName.trim()"
                :label="text('保存视图', 'Save view')"
                @click="saveView"
              />
              <p class="text-xs text-muted">
                {{
                  text(
                    "视图保存在浏览器，不改变数据权限。",
                    "Views are stored locally and do not grant data access."
                  )
                }}
              </p>
            </div>
          </template>
        </UModal>
        <slot name="toolbar-end" :actions="moreActions" :size="effectiveToolbarSize">
          <UDropdownMenu :items="moreActions">
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              :size="effectiveToolbarSize"
              :aria-label="text('更多操作', 'More actions')"
            />
          </UDropdownMenu>
        </slot>
      </div>
    </div>
    <div
      v-if="savedViews.length"
      class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default px-4 py-2.5"
    >
      <UIcon name="i-lucide-bookmark" class="size-4 text-muted" />
      <span class="text-xs text-muted">{{
        text("条件组", "Filter groups")
      }}</span>
      <UFieldGroup v-for="view in savedViews" :key="view.name">
        <UButton
          size="xs"
          color="neutral"
          variant="soft"
          :label="view.name"
          @click="useView(view)"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="soft"
          icon="i-lucide-x"
          :aria-label="`${text('移除视图', 'Remove view')} ${view.name}`"
          @click="savedViews = savedViews.filter(v => v.name !== view.name)"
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
          :column-sizing-options="{ enableColumnResizing: true, columnResizeMode: 'onChange' }"
          :data="tableRows"
          :get-sub-rows="tree ? row => row.subRows : undefined"
          :columns="columns"
          :get-row-id="(row) => String(row.id)"
          :loading="loading"
          :sorting-options="{ manualSorting: true }"
          :sticky="displayOptions.sticky"
          :ui="{
            root: 'relative overflow-clip focus-visible:outline-none',
            base: 'table-fixed !min-w-0 w-(--resource-table-width)',
            thead: '!bg-default !backdrop-blur-none',
            tbody: 'divide-y-0',
            tr: 'transition-none',
            th: 'bg-default border-b h-(--ui-table-header-height) text-sm',
            td: `px-4 transition-colors group-data-[selected=true]:bg-muted group-data-[selected=true]:transition-none h-(--resource-row-height) [&:not([data-pinned=left]):not([data-pinned=right])]:overflow-hidden text-ellipsis ${cellAppearance} group-has-[td:not(:empty)]:border-b`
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
              <UDropdownMenu :items="rowActions(row.original)" :content="{ align: 'end' }">
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  :size="rowActionSize ?? effectiveButtonSize"
                  class="justify-center"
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
            {{ text('试着调整筛选条件，或清除条件查看全部记录', 'Adjust filters or clear them to see all records') }}
          </p>
          <UButton
            v-if="activeFilterCount"
            size="sm"
            color="neutral"
            variant="outline"
            :label="text('清除筛选', 'Clear filters')"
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
.resource-custom-icons :deep([data-slot="leadingIcon"]:not(.table-pagination *)), .resource-custom-icons :deep([data-slot="trailingIcon"]:not(.table-pagination *)) {
  width: var(--resource-icon-size); height: var(--resource-icon-size);
}
</style>

<style scoped>
.resource-toolbar :deep(button[data-slot="base"]) { height: var(--resource-toolbar-control-height); }
.resource-toolbar :deep(button[data-slot="base"]:has(> [data-slot="leadingIcon"]:only-child)) { width: var(--resource-toolbar-control-height); justify-content: center; }
</style>

<style scoped>
.resource-toolbar :deep([data-slot="leadingIcon"]), .resource-toolbar :deep([data-slot="trailingIcon"]) {
  width: var(--resource-toolbar-icon-size); height: var(--resource-toolbar-icon-size);
}
.resource-toolbar :deep(.resource-counted-action [data-slot="leadingIcon"]) {
  width: max(12px, calc(var(--resource-toolbar-icon-size) - 2px));
  height: max(12px, calc(var(--resource-toolbar-icon-size) - 2px));
}
</style>

<style scoped>
.resource-striped :deep(tbody > tr:nth-child(even):not([data-selected=true]) > td:not([colspan])) { background-color: var(--ui-bg-muted); }
.resource-vertical-lines :deep(th:not(:last-child)), .resource-vertical-lines :deep(td:not(:last-child)) { border-inline-end: 1px solid var(--ui-border); }
.resource-no-row-lines :deep(tbody > tr > td) { border-bottom-width: 0; }
.resource-no-hover :deep(tbody > tr:not([data-selected=true]):hover > td:not([colspan])) { background-color: var(--ui-bg); }
.resource-no-hover.resource-striped :deep(tbody > tr:nth-child(even):not([data-selected=true]):hover > td:not([colspan])) { background-color: var(--ui-bg-muted); }
.resource-wrap :deep(tbody > tr > td) { white-space: normal; overflow-wrap: anywhere; }
.resource-toolbar :deep(button[data-slot="base"][aria-label="Toggle sidebar"]) { width: 32px; min-width: 32px; max-width: 32px; height: 32px; }
.resource-toolbar :deep(button[aria-label="Toggle sidebar"] [data-slot="leadingIcon"]) { width: 18px; height: 18px; }
</style>
