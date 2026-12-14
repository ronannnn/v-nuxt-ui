import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { QueryRequest, Sort } from '#v/infra/contracts'
import { rowsToCSV } from '#v/infra/query'
import { triggerFileDownload } from '#v/utils/download'
import { writeClipboardText } from '#v/utils/clipboard'
import { exportResourceExcel } from '#v-resource-excel'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const exportSubmenuUi = {
  content: 'min-w-0 w-32',
  item: 'items-center',
  itemWrapper: 'flex-row items-baseline justify-between gap-2',
  itemLabel: 'shrink-0'
}
type ExportFormat = 'xlsx' | 'csv'
type ExportScope = 'query' | 'all'

export interface ResourceActionSource<T> {
  delete?: (id: number) => Promise<void>
  batchDelete?: (ids: number[]) => Promise<void>
  exportAll?: (query: QueryRequest, onItem: (item: T) => void, signal?: AbortSignal) => Promise<number>
}

export interface UseResourceTableActionsOptions<T extends Record<string, any>> {
  source: MaybeRefOrGetter<ResourceActionSource<T>>
  title: MaybeRefOrGetter<string | undefined>
  settingsKey: MaybeRefOrGetter<string>
  rowKey: MaybeRefOrGetter<string | undefined>
  readOnly: MaybeRefOrGetter<boolean | undefined>
  rowMenuItems?: (row: T) => DropdownMenuItem[] | DropdownMenuItem[][]
  bulkMenuItems?: (rows: T[]) => DropdownMenuItem[] | DropdownMenuItem[][]
  items: Ref<T[]>
  total?: Ref<number | undefined>
  page: Ref<number>
  expandable?: MaybeRefOrGetter<boolean | undefined>
  bulkExpand?: MaybeRefOrGetter<boolean | undefined>
  tree?: MaybeRefOrGetter<boolean | undefined>
  accordion?: MaybeRefOrGetter<boolean | undefined>
  loading: Ref<boolean>
  request: ComputedRef<QueryRequest>
  selection: Ref<Record<string, boolean>>
  expanded: Ref<true | Record<string, boolean>>
  configurable: ComputedRef<{ key: string, label: string }[]>
  visibility: Ref<Record<string, boolean>>
  /** @deprecated The more menu no longer controls applied filters or sorting. */
  activeFilterCount?: ComputedRef<number>
  /** @deprecated The more menu no longer controls applied filters or sorting. */
  sort?: Ref<Sort[]>
  overflowed: Ref<Set<string>>
  /** @deprecated Manage settings in the host toolbar. */
  settingsOpen?: Ref<boolean>
  /** @deprecated Manage settings in the host toolbar. */
  columnsOpen?: Ref<boolean>
  can: (action: string) => boolean
  canColumn: (field: string, action: 'view' | 'edit' | 'create' | 'export' | 'filter' | 'sort') => boolean
  refresh: (force?: boolean) => Promise<void>
  /** @deprecated The more menu no longer clears filters. */
  clearFilters?: () => void
  /** @deprecated Manage settings in the host toolbar. */
  showAllColumns?: () => void
  /** @deprecated Manage settings in the host toolbar. */
  fitAllColumnWidths?: () => void
  /** @deprecated Manage settings in the host toolbar. */
  canFitColumnWidths?: () => boolean
  viewActions?: () => DropdownMenuItem[]
  requestToolbarOverlay: (action: 'filter' | 'sort') => void
  onCreate: () => void
  onEdit: (row: T) => void
  onDetail: (row: T) => void
  onHistory?: (row: T) => void
}

export function useResourceTableActions<T extends Record<string, any>>(
  options: UseResourceTableActionsOptions<T>
) {
  const { text } = useLibraryLocale()

  const operationError = ref('')
  const busy = ref(false)
  const exporting = ref(false)
  const exportingQuery = ref(false)
  const copied = ref(false)
  const { start: resetCopyFeedback } = useTimeoutFn(() => {
    copied.value = false
  }, 1200, { immediate: false })
  const exportCount = ref(0)
  const deleteIds = ref<number[]>([])
  const confirmOpen = ref(false)
  let exportController: AbortController | undefined

  function cancelExport() {
    exportController?.abort()
    exportingQuery.value = false
  }

  onBeforeUnmount(() => {
    cancelExport()
  })

  const rowIdOf = (row: T): string | number => (row as Record<string, any>)[toValue(options.rowKey) ?? 'id']
  const selectedRowCache = shallowRef<Map<string, T>>(new Map())

  watch(() => toValue(options.settingsKey), () => {
    selectedRowCache.value = new Map()
  })

  watch([() => options.items.value, () => options.selection.value], ([pageItems, currentSelection]) => {
    const next = new Map(selectedRowCache.value)
    let changed = false
    for (const key of next.keys()) {
      if (!currentSelection[key]) {
        next.delete(key)
        changed = true
      }
    }
    for (const row of pageItems) {
      const key = String(rowIdOf(row))
      if (currentSelection[key] && next.get(key) !== row) {
        next.set(key, row)
        changed = true
      }
    }
    if (changed) selectedRowCache.value = next
  }, { immediate: true, flush: 'sync' })

  const selectedKeys = computed(() =>
    Object.keys(options.selection.value).filter(key => options.selection.value[key])
  )
  const pageSelectedRows = computed(() =>
    options.items.value.filter(row => options.selection.value[String(rowIdOf(row))])
  )
  const pageSelectedCount = computed(() => pageSelectedRows.value.length)
  const selectedRows = computed<T[]>(() => {
    const currentByKey = new Map(options.items.value.map(row => [String(rowIdOf(row)), row]))
    return selectedKeys.value
      .map(key => currentByKey.get(key) ?? selectedRowCache.value.get(key))
      .filter((row): row is T => row !== undefined)
  })
  const selectedIds = computed(() => selectedKeys.value.map(Number).filter(Number.isFinite))
  const canBulkDelete = computed(() => {
    const source = toValue(options.source)
    return options.can('delete') && !toValue(options.readOnly) && Boolean(source.delete || source.batchDelete)
  })

  function askDelete(ids: number[]) {
    if (busy.value || confirmOpen.value || !canBulkDelete.value) return
    const pending = [...new Set(ids.filter(Number.isFinite))]
    if (!pending.length) return
    deleteIds.value = pending
    operationError.value = ''
    confirmOpen.value = true
  }

  async function remove() {
    if (busy.value || !deleteIds.value.length || !canBulkDelete.value) return
    const source = toValue(options.source)
    const ids = [...deleteIds.value]
    busy.value = true
    operationError.value = ''
    let deleted = 0
    try {
      if (source.batchDelete && (ids.length > 1 || !source.delete)) {
        await source.batchDelete(ids)
      } else if (source.delete) {
        for (const id of ids) {
          await source.delete(id)
          deleted += 1
        }
      }
      const pageRows = options.items.value
      const deletedSet = new Set(ids.map(String))
      const deletedAllOnPage = options.page.value > 1 && pageRows.length > 0
        && pageRows.every(row => deletedSet.has(String(rowIdOf(row))))
      options.selection.value = Object.fromEntries(
        Object.entries(options.selection.value).filter(([id, checked]) => checked && !deletedSet.has(id))
      )
      confirmOpen.value = false
      if (deletedAllOnPage) options.page.value -= 1
      else await options.refresh()
    } catch (e) {
      operationError.value = (e as Error).message
      if (deleted > 0 && deleted < ids.length) {
        // Retry only records the source has not deleted yet.
        deleteIds.value = ids.slice(deleted)
        const completed = new Set(ids.slice(0, deleted).map(String))
        options.selection.value = Object.fromEntries(
          Object.entries(options.selection.value).filter(([id]) => !completed.has(id))
        )
        await options.refresh().catch(() => undefined)
      }
    } finally {
      busy.value = false
    }
  }

  const exportColumns = computed(() => options.configurable.value.filter(({ key }) =>
    options.canColumn(key, 'export') && options.visibility.value[key] !== false
  ))

  const copyColumns = computed(() => options.configurable.value.filter(({ key }) =>
    options.canColumn(key, 'view') && options.visibility.value[key] !== false
  ))

  async function copyBulkText(value: string) {
    operationError.value = ''
    copied.value = false
    if (await writeClipboardText(value)) {
      copied.value = true
      resetCopyFeedback()
    } else {
      operationError.value = text('无法复制到剪贴板', 'Could not copy to clipboard')
    }
  }

  function copySelectedRows() {
    if (!selectedRows.value.length || !copyColumns.value.length) return
    const csv = rowsToCSV(selectedRows.value, copyColumns.value.map(({ key }) => key))
    return copyBulkText(csv.replace(/^\uFEFF/, ''))
  }

  function copySelectedIds() {
    if (selectedIds.value.length) return copyBulkText(selectedIds.value.join('\n'))
  }

  function copySelectedJson() {
    if (!selectedRows.value.length) return
    const keys = copyColumns.value.map(({ key }) => key)
    const projected = selectedRows.value.map(row =>
      Object.fromEntries(keys.map(key => [key, (row as Record<string, unknown>)[key]]))
    )
    return copyBulkText(JSON.stringify(projected, null, 2))
  }

  function selectAllOnPage() {
    const next = { ...options.selection.value }
    for (const row of options.items.value) next[String(rowIdOf(row))] = true
    options.selection.value = next
  }

  function clearPageSelection() {
    const pageKeys = new Set(options.items.value.map(row => String(rowIdOf(row))))
    options.selection.value = Object.fromEntries(
      Object.entries(options.selection.value).filter(([id, checked]) => checked && !pageKeys.has(id))
    )
  }

  function invertSelectionOnPage() {
    const pageKeys = new Set(options.items.value.map(row => String(rowIdOf(row))))
    const next = Object.fromEntries(
      Object.entries(options.selection.value).filter(([id, checked]) => checked && !pageKeys.has(id))
    )
    for (const id of pageKeys) {
      if (!options.selection.value[id]) next[id] = true
    }
    options.selection.value = next
  }

  function keepOnlyCurrentPageSelection() {
    const pageKeys = new Set(options.items.value.map(row => String(rowIdOf(row))))
    options.selection.value = Object.fromEntries(
      Object.entries(options.selection.value).filter(([id, checked]) => checked && pageKeys.has(id))
    )
  }

  function setSelectedExpanded(expand: boolean) {
    const base: Record<string, boolean> = typeof options.expanded.value === 'object' && options.expanded.value !== null
      ? { ...options.expanded.value }
      : {}
    for (const row of selectedRows.value) base[String(rowIdOf(row))] = expand
    options.expanded.value = base
  }

  async function exportData(format: ExportFormat, target: T[] | ExportScope = 'query') {
    const selected = Array.isArray(target) ? target : undefined
    const source = toValue(options.source)
    const title = toValue(options.title)
    const settingsKey = toValue(options.settingsKey)
    const columns = exportColumns.value
    if (busy.value || !options.can('export') || !columns.length || (selected ? !selected.length : !source.exportAll)) return
    const controller = new AbortController()
    exportController = controller
    busy.value = true
    exporting.value = true
    exportingQuery.value = !selected
    exportCount.value = selected?.length ?? 0
    operationError.value = ''
    try {
      const rows = selected ? [...selected] : []
      if (!selected) {
        await source.exportAll?.(target === 'all' ? {} : options.request.value, (row) => {
          rows.push(row)
          exportCount.value = rows.length
        }, controller.signal)
      }
      if (controller.signal.aborted) return
      const suffix = selected
        ? text(' - 所选记录', ' - Selected rows')
        : target === 'all' ? text(' - 全部记录', ' - All records') : ''
      const filename = ((title?.trim() || settingsKey) + suffix).replace(/[\\/:*?"<>|]/g, '-')
      if (format === 'xlsx') await exportResourceExcel?.(columns, rows, filename, controller.signal)
      else {
        triggerFileDownload(
          new Blob([rowsToCSV(rows, columns.map(({ key }) => key), columns.map(({ label }) => label))], { type: 'text/csv;charset=utf-8' }),
          `${filename}.csv`
        )
      }
    } catch (e) {
      if (controller.signal.aborted) return
      operationError.value = (e as Error).message
    } finally {
      exportController = undefined
      exporting.value = false
      exportingQuery.value = false
      busy.value = false
    }
  }

  function menuGroups(items: DropdownMenuItem[] | DropdownMenuItem[][] | undefined): DropdownMenuItem[][] {
    if (!items?.length) return []
    return Array.isArray(items[0]) ? (items as DropdownMenuItem[][]).filter(group => group.length) : [items as DropdownMenuItem[]]
  }

  const canCopySelected = computed(() => copyColumns.value.length > 0)
  const canExportSelected = computed(() => options.can('export') && exportColumns.value.length > 0)
  const exportDisabled = computed(() => busy.value || !canExportSelected.value)
  function exportFormatItems(target: T[] | ExportScope): DropdownMenuItem[] {
    const selected = Array.isArray(target)
    const item = (format: ExportFormat, label: string, icon: string): DropdownMenuItem => ({
      label: selected ? text(`所选记录 · ${label}`, `Selected rows · ${label}`) : label,
      icon,
      disabled: exportDisabled.value,
      onSelect: () => exportData(format, target)
    })
    return [
      ...(typeof exportResourceExcel === 'function' ? [item('xlsx', 'Excel', 'i-lucide-file-spreadsheet')] : []),
      item('csv', 'CSV', 'i-lucide-file-text')
    ]
  }
  const exportSelectedMenuItems = computed<DropdownMenuItem[][]>(() => selectedRows.value.length
    ? [[
        { type: 'label', label: text(`导出所选（${selectedRows.value.length} 条）`, `Export selected (${selectedRows.value.length})`) },
        ...exportFormatItems(selectedRows.value)
      ]]
    : [])
  const customBulkActions = computed<DropdownMenuItem[][]>(() =>
    selectedRows.value.length ? menuGroups(options.bulkMenuItems?.([...selectedRows.value])) : []
  )

  const bulkSelectionMenuItems = computed<DropdownMenuItem[][]>(() => {
    const hasCurrentPageItems = options.items.value.length > 0
    const otherPagesCount = Math.max(0, selectedIds.value.length - pageSelectedCount.value)
    const currentPageGroup: DropdownMenuItem[] = [
      { type: 'label', label: text('当前页', 'Current page') },
      {
        label: text('全选本页', 'Select all on page'),
        icon: 'i-lucide-check-check',
        disabled: !hasCurrentPageItems || pageSelectedCount.value >= options.items.value.length,
        onSelect: selectAllOnPage
      },
      {
        label: text('反选本页', 'Invert selection on page'),
        icon: 'i-lucide-arrow-left-right',
        disabled: !hasCurrentPageItems,
        onSelect: invertSelectionOnPage
      },
      {
        label: text('取消本页选择', 'Deselect current page'),
        icon: 'i-lucide-square-minus',
        disabled: pageSelectedCount.value === 0,
        onSelect: clearPageSelection
      }
    ]
    const crossPageGroup: DropdownMenuItem[] = [
      { type: 'label', label: text('跨页与全局', 'Across pages') },
      ...(otherPagesCount > 0
        ? [{
            label: pageSelectedCount.value > 0
              ? text('仅保留本页', 'Keep only current page')
              : text('取消其他页', 'Clear other pages'),
            icon: 'i-lucide-list-filter-plus',
            slot: 'clear-other' as const,
            onSelect: keepOnlyCurrentPageSelection
          }]
        : []),
      {
        label: text('清除全部已选', 'Clear all selected'),
        icon: 'i-lucide-square-dashed',
        color: 'error',
        slot: 'clear-all' as const,
        onSelect: () => {
          options.selection.value = {}
        }
      }
    ]
    return [currentPageGroup, crossPageGroup]
  })
  const bulkMoreMenuItems = computed<DropdownMenuItem[][]>(() => {
    if (!selectedRows.value.length) return []
    const utilityGroup: DropdownMenuItem[] = [
      { label: text('复制所选 ID', 'Copy selected IDs'), icon: 'i-lucide-hash', onSelect: copySelectedIds },
      ...(copyColumns.value.length
        ? [{ label: text('复制为 JSON', 'Copy as JSON'), icon: 'i-lucide-braces', onSelect: copySelectedJson }]
        : [])
    ]
    if (toValue(options.bulkExpand) !== false && toValue(options.expandable) && !toValue(options.tree) && !toValue(options.accordion)) {
      utilityGroup.push(
        { label: text('展开所选详情', 'Expand selected'), icon: 'i-lucide-chevrons-up-down', onSelect: () => setSelectedExpanded(true) },
        { label: text('收起所选详情', 'Collapse selected'), icon: 'i-lucide-chevrons-down-up', onSelect: () => setSelectedExpanded(false) }
      )
    }
    return [utilityGroup, ...customBulkActions.value]
  })

  const bulkActions = computed<DropdownMenuItem[][]>(() => {
    const rows = selectedRows.value
    if (!rows.length) return []
    const common: DropdownMenuItem[] = [
      { label: text('复制所选', 'Copy selected'), icon: 'i-lucide-copy', disabled: !canCopySelected.value, onSelect: copySelectedRows },
      {
        label: text('取消选择', 'Clear selection'),
        icon: 'i-lucide-square-dashed',
        onSelect: () => {
          options.selection.value = {}
        }
      }
    ]
    if (options.can('export')) {
      common.splice(1, 0, {
        label: text('导出所选', 'Export selected'),
        icon: 'i-lucide-download',
        disabled: exportDisabled.value,
        children: exportFormatItems(rows)
      })
    }
    const groups = [common, ...customBulkActions.value]
    if (canBulkDelete.value) {
      groups.push([{
        label: text('删除所选', 'Delete selected'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        disabled: busy.value,
        onSelect: () => askDelete(rows.map(row => Number(rowIdOf(row))))
      }])
    }
    return groups
  })

  function rowActions(row: T): DropdownMenuItem[][] {
    const isReadOnly = Boolean(toValue(options.readOnly))
    const basic: DropdownMenuItem[] = []
    if (options.can('edit') && !isReadOnly) {
      basic.push({ label: text('编辑记录', 'Edit record'), icon: 'i-lucide-clipboard-pen-line', onSelect: () => options.onEdit(row) })
    }
    basic.push({ label: text('查看详情', 'View details'), icon: 'i-lucide-eye', onSelect: () => options.onDetail(row) })
    if (options.onHistory) {
      basic.push({ label: text('变更历史', 'Change history'), icon: 'i-lucide-history', onSelect: () => options.onHistory?.(row) })
    }
    const actions = [basic, ...menuGroups(options.rowMenuItems?.(row))]
    if (canBulkDelete.value) {
      actions.push([
        { label: text('删除记录', 'Delete record'), icon: 'i-lucide-trash-2', color: 'error', disabled: busy.value, onSelect: () => askDelete([Number(rowIdOf(row))]) }
      ])
    }
    return actions
  }

  const overflowActions = computed<DropdownMenuItem[]>(() => {
    const hidden = options.overflowed.value
    const isReadOnly = Boolean(toValue(options.readOnly))
    return [
      ...(hidden.has('create') && options.can('create') && !isReadOnly
        ? [{ label: text('新建', 'Create'), icon: 'i-lucide-plus', onSelect: () => options.onCreate() }]
        : []),
      ...(hidden.has('refresh')
        ? [{ label: text('刷新', 'Refresh'), icon: 'i-lucide-refresh-cw', disabled: options.loading.value, onSelect: () => options.refresh(true) }]
        : []),
      ...(hidden.has('filter')
        ? [{ label: text('查询', 'Filters'), icon: 'i-lucide-list-filter', onSelect: () => options.requestToolbarOverlay('filter') }]
        : []),
      ...(hidden.has('sort')
        ? [{ label: text('排序', 'Sort'), icon: 'i-lucide-arrow-up-down', onSelect: () => options.requestToolbarOverlay('sort') }]
        : [])
    ]
  })

  const hiddenColumnCount = computed(() => options.configurable.value.filter(({ key }) => options.visibility.value[key] === false).length)

  function legacySettingsActions(): DropdownMenuItem[] {
    const { settingsOpen, columnsOpen, fitAllColumnWidths, canFitColumnWidths } = options
    const actions: DropdownMenuItem[] = []
    if (settingsOpen) {
      actions.push({
        label: text('表格设置', 'Table settings'),
        icon: 'i-lucide-settings-2',
        onSelect: () => {
          if (columnsOpen) columnsOpen.value = false
          settingsOpen.value = true
        }
      })
    }
    if (columnsOpen) {
      actions.push({
        label: text('列设置', 'Columns'),
        icon: 'i-lucide-columns-3',
        slot: 'columns',
        onSelect: () => {
          if (settingsOpen) settingsOpen.value = false
          columnsOpen.value = true
        }
      })
    }
    if (fitAllColumnWidths && canFitColumnWidths?.() !== false) {
      actions.push({ label: text('全部适应宽度', 'Fit all column widths'), icon: 'i-lucide-columns-2', onSelect: () => fitAllColumnWidths() })
    }
    return actions
  }

  const exportAllMenuItems = computed<DropdownMenuItem[]>(() => {
    if (!options.can('export') || !toValue(options.source).exportAll) return []
    return [
      {
        label: text('当前结果', 'Current results'),
        description: text('沿用查询和排序', 'Filters and sort'),
        icon: 'i-lucide-list-filter',
        disabled: exportDisabled.value,
        ui: exportSubmenuUi,
        children: exportFormatItems('query')
      },
      {
        label: text('全部记录', 'All records'),
        description: text('忽略查询和排序', 'No filters or sort'),
        icon: 'i-lucide-database',
        disabled: exportDisabled.value,
        ui: exportSubmenuUi,
        children: exportFormatItems('all')
      }
    ]
  })

  const moreActions = computed<DropdownMenuItem[][]>(() => {
    const groups: DropdownMenuItem[][] = []
    function addGroup(label: string, actions: DropdownMenuItem[]) {
      if (actions.length) groups.push([{ type: 'label', label }, ...actions])
    }

    addGroup(text('快捷操作', 'Quick actions'), overflowActions.value)
    addGroup(text('视图', 'Views'), options.viewActions?.() ?? [])
    addGroup(text('表格布局', 'Table layout'), legacySettingsActions())

    const recordActions: DropdownMenuItem[] = []
    if (selectedIds.value.length) {
      recordActions.push({
        label: text('清除选择', 'Clear selection'),
        icon: 'i-lucide-square-dashed',
        onSelect: () => {
          options.selection.value = {}
        }
      })
    }
    if (options.expanded.value === true || Object.values(options.expanded.value).some(Boolean)) {
      recordActions.push({
        label: text('收起全部详情', 'Collapse all details'),
        icon: 'i-lucide-chevrons-down-up',
        onSelect: () => {
          options.expanded.value = {}
        }
      })
    }
    addGroup(text('记录操作', 'Record actions'), recordActions)
    if (exportAllMenuItems.value.length) {
      addGroup(text('数据导出', 'Export data'), exportAllMenuItems.value)
    }
    return groups
  })
  const toolbarActions = computed(() => moreActions.value.flat().filter(item => item.type !== 'label'))

  return {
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
    exportData,
    copySelectedRows,
    canCopySelected,
    canExportSelected,
    canBulkDelete,
    exportSelectedMenuItems,
    customBulkActions,
    bulkMoreMenuItems,
    bulkSelectionMenuItems,
    selectAllOnPage,
    keepOnlyCurrentPageSelection,
    bulkActions,
    rowActions,
    moreActions,
    hiddenColumnCount,
    toolbarActions
  }
}
