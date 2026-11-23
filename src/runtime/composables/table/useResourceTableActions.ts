import {
  computed,
  onBeforeUnmount,
  ref,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import { useToast } from '#imports'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { QueryRequest, Sort } from '#v/infra/contracts'
import { rowsToCSV } from '#v/infra/query'
import { triggerFileDownload } from '#v/utils/download/tagA'
import { exportResourceExcel } from '#v-resource-excel'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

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
  page: Ref<number>
  loading: Ref<boolean>
  request: ComputedRef<QueryRequest>
  selection: Ref<Record<string, boolean>>
  expanded: Ref<true | Record<string, boolean>>
  configurable: ComputedRef<{ key: string, label: string }[]>
  visibility: Ref<Record<string, boolean>>
  activeFilterCount: ComputedRef<number>
  sort: Ref<Sort[]>
  overflowed: Ref<Set<string>>
  settingsOpen: Ref<boolean>
  columnsOpen: Ref<boolean>
  can: (action: string) => boolean
  canColumn: (field: string, action: 'view' | 'edit' | 'create' | 'export' | 'filter' | 'sort') => boolean
  refresh: (force?: boolean) => Promise<void>
  clearFilters: () => void
  requestToolbarOverlay: (action: 'filter' | 'sort') => void
  onCreate: () => void
  onEdit: (row: T) => void
  onDetail: (row: T) => void
}

export function useResourceTableActions<T extends Record<string, any>>(
  options: UseResourceTableActionsOptions<T>
) {
  const { text } = useLibraryLocale()
  const toast = useToast()

  const operationError = ref('')
  const busy = ref(false)
  const exporting = ref(false)
  const exportCount = ref(0)
  const deleteIds = ref<number[]>([])
  const confirmOpen = ref(false)
  let exportController: AbortController | undefined

  function cancelExport() {
    exportController?.abort()
    exportController = undefined
    exporting.value = false
    busy.value = false
  }

  onBeforeUnmount(() => {
    cancelExport()
  })

  const rowIdOf = (row: T): string | number => (row as Record<string, any>)[toValue(options.rowKey) ?? 'id']
  const selectedRows = computed(() => options.items.value.filter(row => options.selection.value[String(rowIdOf(row))]))
  const selectedIds = computed(() => selectedRows.value.map(row => Number(rowIdOf(row))))

  function askDelete(ids: number[]) {
    deleteIds.value = ids
    operationError.value = ''
    confirmOpen.value = true
  }

  async function remove() {
    const source = toValue(options.source)
    busy.value = true
    operationError.value = ''
    try {
      if (source.batchDelete && (deleteIds.value.length > 1 || !source.delete)) {
        await source.batchDelete(deleteIds.value)
      } else if (source.delete) {
        for (const id of deleteIds.value) await source.delete(id)
      }
      const deletedAllOnPage = options.page.value > 1 && deleteIds.value.length >= options.items.value.length
      options.selection.value = {}
      confirmOpen.value = false
      if (deletedAllOnPage) options.page.value -= 1
      else await options.refresh()
    } catch (e) {
      operationError.value = (e as Error).message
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

  async function copySelectedRows() {
    try {
      const csv = rowsToCSV(selectedRows.value, copyColumns.value.map(({ key }) => key))
      await navigator.clipboard.writeText(csv.replace(/^\uFEFF/, ''))
      toast.add({ title: text('已复制所选记录', 'Selected rows copied'), color: 'success' })
    } catch {
      toast.add({ title: text('无法复制到剪贴板', 'Could not copy to clipboard'), color: 'error' })
    }
  }

  async function exportData(format: 'xlsx' | 'csv', selected?: T[]) {
    const source = toValue(options.source)
    const title = toValue(options.title)
    const settingsKey = toValue(options.settingsKey)
    const columns = exportColumns.value
    if (busy.value || !options.can('export') || !columns.length || (selected ? !selected.length : !source.exportAll)) return
    exportController?.abort()
    const controller = new AbortController()
    exportController = controller
    busy.value = true
    exporting.value = true
    exportCount.value = selected?.length ?? 0
    operationError.value = ''
    try {
      const rows = selected ? [...selected] : []
      if (!selected) {
        await source.exportAll?.(options.request.value, (row) => {
          rows.push(row)
          exportCount.value = rows.length
        }, controller.signal)
      }
      if (controller.signal.aborted) return
      const suffix = selected ? text(' - 所选记录', ' - Selected rows') : ''
      const filename = ((title?.trim() || settingsKey) + suffix).replace(/[\\/:*?"<>|]/g, '-')
      if (format === 'xlsx') await exportResourceExcel?.(columns, rows, filename)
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
      if (exportController === controller) exportController = undefined
      exporting.value = false
      busy.value = false
    }
  }

  function menuGroups(items: DropdownMenuItem[] | DropdownMenuItem[][] | undefined): DropdownMenuItem[][] {
    if (!items?.length) return []
    return Array.isArray(items[0]) ? (items as DropdownMenuItem[][]).filter(group => group.length) : [items as DropdownMenuItem[]]
  }

  const bulkActions = computed<DropdownMenuItem[][]>(() => {
    const rows = selectedRows.value
    if (!rows.length) return []
    const source = toValue(options.source)
    const isReadOnly = Boolean(toValue(options.readOnly))
    const common: DropdownMenuItem[] = [
      { label: text('复制所选', 'Copy selected'), icon: 'i-lucide-copy', disabled: !copyColumns.value.length, onSelect: copySelectedRows },
      {
        label: text('取消选择', 'Clear selection'),
        icon: 'i-lucide-square-dashed',
        onSelect: () => {
          options.selection.value = {}
        }
      }
    ]
    if (options.can('export')) {
      const disabled = busy.value || !exportColumns.value.length
      common.splice(1, 0, {
        label: text('导出所选', 'Export selected'),
        icon: 'i-lucide-download',
        disabled,
        children: [
          ...(typeof exportResourceExcel === 'function'
            ? [{ label: text('导出 Excel', 'Export Excel'), icon: 'i-lucide-file-spreadsheet', onSelect: () => exportData('xlsx', rows) }]
            : []),
          { label: text('导出 CSV', 'Export CSV'), icon: 'i-lucide-file-text', onSelect: () => exportData('csv', rows) }
        ]
      })
    }
    const groups = [common, ...menuGroups(options.bulkMenuItems?.([...rows]))]
    if (options.can('delete') && !isReadOnly && (source.delete || source.batchDelete)) {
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
    const source = toValue(options.source)
    const isReadOnly = Boolean(toValue(options.readOnly))
    const basic: DropdownMenuItem[] = [
      { label: text('查看详情', 'View details'), icon: 'i-lucide-eye', onSelect: () => options.onDetail(row) }
    ]
    if (options.can('edit') && !isReadOnly) {
      basic.push({ label: text('编辑记录', 'Edit record'), icon: 'i-lucide-clipboard-pen-line', onSelect: () => options.onEdit(row) })
    }
    const actions = [basic, ...menuGroups(options.rowMenuItems?.(row))]
    if (options.can('delete') && source.delete && !isReadOnly) {
      actions.push([
        { label: text('删除记录', 'Delete record'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => askDelete([Number(rowIdOf(row))]) }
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

  const moreActions = computed<DropdownMenuItem[][]>(() => {
    const source = toValue(options.source)
    const groups: DropdownMenuItem[][] = [
      [
        { type: 'label', label: text('视图', 'View') },
        {
          label: text('表格设置', 'Table settings'),
          icon: 'i-lucide-settings-2',
          onSelect: () => {
            options.columnsOpen.value = false
            options.settingsOpen.value = true
          }
        },
        {
          label: text('列设置', 'Columns'),
          icon: 'i-lucide-columns-3',
          onSelect: () => {
            options.settingsOpen.value = false
            options.columnsOpen.value = true
          }
        }
      ],
      [
        { type: 'label', label: text('查询与选择', 'Query and selection') },
        {
          label: text('清除查询与排序', 'Clear filters and sorting'),
          icon: 'i-lucide-list-x',
          disabled: !options.activeFilterCount.value && !options.sort.value.length,
          onSelect: () => {
            options.sort.value = []
            options.clearFilters()
          }
        },
        ...(selectedIds.value.length
          ? [{
              label: text('清除选择', 'Clear selection'),
              icon: 'i-lucide-square-dashed',
              onSelect: () => {
                options.selection.value = {}
              }
            }]
          : []),
        ...(options.expanded.value === true || Object.values(options.expanded.value).some(Boolean)
          ? [{
              label: text('收起全部详情', 'Collapse all details'),
              icon: 'i-lucide-chevrons-down-up',
              onSelect: () => {
                options.expanded.value = {}
              }
            }]
          : [])
      ]
    ]
    if (options.can('export') && source.exportAll) {
      const disabled = busy.value || !exportColumns.value.length
      groups.push([
        { type: 'label', label: text('导出查询结果', 'Export results') },
        ...(typeof exportResourceExcel === 'function'
          ? [{ label: text('导出 Excel', 'Export Excel'), icon: 'i-lucide-file-spreadsheet', disabled, onSelect: () => exportData('xlsx') }]
          : []),
        { label: text('导出 CSV', 'Export CSV'), icon: 'i-lucide-file-text', disabled, onSelect: () => exportData('csv') }
      ])
    }
    return overflowActions.value.length ? [overflowActions.value, ...groups] : groups
  })

  const toolbarActions = computed(() => moreActions.value.flat().filter(item => item.type !== 'label'))

  return {
    rowIdOf,
    selectedRows,
    selectedIds,
    operationError,
    busy,
    exporting,
    exportCount,
    cancelExport,
    deleteIds,
    confirmOpen,
    askDelete,
    remove,
    exportData,
    copySelectedRows,
    bulkActions,
    rowActions,
    moreActions,
    toolbarActions
  }
}
