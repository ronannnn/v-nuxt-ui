import {
  computed,
  h,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import type { TableColumn } from '@nuxt/ui'
import type { CellContext } from '@tanstack/table-core'
import UCheckbox from '@nuxt/ui/components/Checkbox.vue'
import UIcon from '@nuxt/ui/components/Icon.vue'
import type {
  QueryMetadata,
  Sort
} from '#v/infra/contracts'
import type { Size } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import TableCellText from '#v/components/table/CellText.vue'
import TableColumnActionHeader from '#v/components/table/column/ActionHeader.vue'
import { getColumnKey } from '#v/utils/columns'
import { measureTableColumn } from '#v/utils/measureTableColumn'
import { buildRowTree, type TreeRow } from '#v/utils/tree'

export const ACTION_COLUMN_WIDTH = 52

export interface UseResourceTableColumnsOptions<T extends Record<string, any>> {
  baseColumns: ComputedRef<TableColumn<T>[]>
  items: Ref<T[]>
  metadata: Ref<QueryMetadata | undefined>
  sort: Ref<Sort[]>
  loading: Ref<boolean>
  visibility: Ref<Record<string, boolean>>
  sizing: Ref<Record<string, number>>
  viewportWidth: Ref<number>
  tableRef: MaybeRefOrGetter<HTMLTableElement | null | undefined>
  can: (action: string) => boolean
  canColumn: (field: string, action: 'view' | 'edit' | 'create' | 'export' | 'filter' | 'sort') => boolean
  rowIdOf: (row: T) => string | number
  refreshFirstPage: () => Promise<void>
  openFilterField: (key: string) => void
  resizable: MaybeRefOrGetter<boolean>
  expandable: MaybeRefOrGetter<boolean | undefined>
  tree: MaybeRefOrGetter<boolean | undefined>
  treeColumn: MaybeRefOrGetter<string | undefined>
  parentKey: MaybeRefOrGetter<string | undefined>
  defaultColumnWidth: MaybeRefOrGetter<number | undefined>
  expandIconSize: MaybeRefOrGetter<number | undefined>
  effectiveButtonSize: ComputedRef<Size>
  effectiveIconSize: ComputedRef<number>
  tableTextClass: ComputedRef<string>
}

export function useResourceTableColumns<T extends Record<string, any>>(
  options: UseResourceTableColumnsOptions<T>
) {
  const { text } = useLibraryLocale()

  const defaultColumn = {
    cell: ({ getValue }: CellContext<T, unknown>) => {
      const value = getValue()
      return value == null || value === ''
        ? '\u00a0'
        : h(TableCellText, { text: String(value) })
    }
  }

  function defaultWidth(key: string) {
    return toValue(options.defaultColumnWidth)
      ?? ({ id: 110, email: 280, status: 130, createdAt: 200, updatedAt: 200 }[key] ?? 200)
  }

  function resolvedWidth(column: TableColumn<T>) {
    const width = options.sizing.value[getColumnKey(column)] ?? column.size ?? 200
    return Math.min(column.maxSize ?? Number.MAX_SAFE_INTEGER, Math.max(column.minSize ?? 20, width))
  }

  const columns = computed<TableColumn<T>[]>(() => {
    const result: TableColumn<T>[] = []
    const isResizable = toValue(options.resizable)
    const isExpandable = Boolean(toValue(options.expandable))
    const isTree = Boolean(toValue(options.tree))
    const treeColKey = toValue(options.treeColumn) ?? 'name'
    const iconSize = toValue(options.expandIconSize) ?? options.effectiveIconSize.value

    if (options.can('view')) {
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
    }

    if (isExpandable && !isTree) {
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
        }, [
          h(UIcon, {
            name: table.getIsAllRowsExpanded() ? 'i-lucide-fold-vertical' : 'i-lucide-unfold-vertical',
            style: {
              width: `${Math.max(16, options.effectiveIconSize.value + 2)}px`,
              height: `${Math.max(16, options.effectiveIconSize.value + 2)}px`
            }
          })
        ]),
        size: 48,
        minSize: 48,
        maxSize: 48,
        enableResizing: false,
        meta: { class: { th: 'w-12 min-w-12 max-w-12 px-0 text-center', td: 'w-12 min-w-12 max-w-12 px-0 text-center' } },
        cell: ({ row }) =>
          h('button', {
            'type': 'button',
            'class': 'mx-auto flex size-6 items-center justify-center rounded cursor-pointer transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-2 focus-visible:outline-primary',
            'aria-label': row.getIsExpanded() ? text('收起详情', 'Collapse details') : text('展开详情', 'Expand details'),
            'aria-expanded': row.getIsExpanded(),
            'onClick': () => row.toggleExpanded()
          }, [
            h(UIcon, {
              'name': 'i-lucide-chevron-left',
              'data-expand-col': '',
              'class': `${row.getIsExpanded() ? '-rotate-90' : ''} text-dimmed transition-transform duration-200 motion-reduce:transition-none`,
              'style': { width: `${iconSize}px`, height: `${iconSize}px` }
            })
          ])
      })
    }

    result.push(
      ...options.baseColumns.value.map((column) => {
        const key = getColumnKey(column)
        if (!key || typeof column.header !== 'string') {
          return {
            ...column,
            enableResizing: isResizable && column.enableResizing !== false,
            size: column.size ?? defaultWidth(key ?? '')
          }
        }
        return {
          ...column,
          enableResizing: isResizable && column.enableResizing !== false,
          size: column.size ?? defaultWidth(key),
          minSize: column.minSize ?? 60,
          maxSize: column.maxSize ?? 600,
          cell: isTree && key === treeColKey
            ? context => h('div', { class: 'flex min-w-0 items-center gap-2', style: { paddingLeft: `${context.row.depth * 20}px` } }, [
              context.row.getCanExpand()
                ? h('button', {
                    'type': 'button',
                    'class': 'flex size-5 shrink-0 cursor-pointer items-center justify-center',
                    'aria-label': `${context.row.getIsExpanded() ? text('折叠子项', 'Collapse children') : text('展开子项', 'Expand children')} ${context.row.original[key]}`,
                    'aria-expanded': context.row.getIsExpanded(),
                    'onClick': () => context.row.toggleExpanded()
                  }, [
                    h(UIcon, {
                      name: 'i-lucide-chevron-right',
                      class: context.row.getIsExpanded() ? 'rotate-90 transition-transform' : 'transition-transform',
                      style: { width: `${iconSize}px`, height: `${iconSize}px` }
                    })
                  ])
                : h('span', { class: 'inline-block size-5 shrink-0' }),
              h(TableCellText, { text: String(context.getValue() ?? '—') })
            ])
            : column.cell,
          header: ({ column: tableColumn, header }) => h('div', { class: 'relative isolate flex min-w-0 items-center' }, [
            h(TableColumnActionHeader, {
              label: column.header as string,
              class: 'min-w-0 flex-1',
              size: options.effectiveButtonSize.value,
              resizing: tableColumn.getIsResizing(),
              accessorKey: key,
              disabled: options.loading.value,
              fetchList: async () => {
                await options.refreshFirstPage()
              },
              enableOrder: options.metadata.value?.fields.find(f => f.key === key)?.sortable === true && options.canColumn(key, 'sort'),
              isOrdered: options.sort.value.some(s => s.field === key),
              orderIndex: options.sort.value.length > 1 ? options.sort.value.findIndex(item => item.field === key) + 1 : undefined,
              orderOpr: options.sort.value.find(s => s.field === key)?.direction,
              onUpdateOrderOpr: (direction) => {
                if (direction !== 'asc' && direction !== 'desc') {
                  options.sort.value = options.sort.value.filter(item => item.field !== key)
                } else if (options.sort.value.some(item => item.field === key)) {
                  options.sort.value = options.sort.value.map(item => item.field === key ? { field: key, direction } : item)
                } else {
                  options.sort.value = [...options.sort.value, { field: key, direction }]
                }
              },
              isPinned: tableColumn.getIsPinned(),
              onUpdatePinned: position => tableColumn.pin(position === 'unfixed' ? false : position),
              enableFilter: options.metadata.value?.fields.find(field => field.key === key)?.filterable === true && options.canColumn(key, 'filter'),
              onFilterClick: (field) => {
                options.openFilterField(field)
              },
              onHideColumn: (field) => {
                options.visibility.value = { ...options.visibility.value, [field]: false }
              },
              onFitWidth: column.enableResizing !== false ? () => fitColumnWidth(key) : undefined,
              onResetWidth: () => resetColumnWidth(key)
            }),
            tableColumn.getCanResize()
              ? h('div', {
                  'role': 'separator',
                  'tabindex': 0,
                  'aria-orientation': 'vertical',
                  'aria-label': `${text('调整列宽', 'Resize column')} ${column.header}`,
                  'aria-valuenow': tableColumn.getSize(),
                  'class': 'absolute right-0 inset-y-0 z-10 w-2 cursor-col-resize touch-none select-none border-r-2 border-transparent hover:border-primary focus-visible:border-primary',
                  'title': text('双击适应内容宽度', 'Double-click to fit contents'),
                  'onMousedown': header.getResizeHandler(),
                  'onTouchstart': header.getResizeHandler(),
                  'onDblclick': () => fitColumnWidth(key),
                  'onKeydown': (event: KeyboardEvent) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                    event.preventDefault()
                    setColumnWidth(key, tableColumn.getSize() + (event.key === 'ArrowLeft' ? -10 : 10))
                  }
                })
              : null
          ])
        } as TableColumn<T>
      })
    )

    result.push({
      id: 'resource-spacer',
      header: '',
      cell: () => null,
      size: 0,
      minSize: 0,
      maxSize: 0,
      enableHiding: false,
      enableResizing: false,
      meta: { class: { th: 'p-0', td: 'p-0' } }
    })

    result.push({
      id: 'actions',
      enableHiding: false,
      header: () => h('span', { class: `block truncate text-center font-medium ${options.tableTextClass.value}` }, text('操作', 'Actions')),
      size: ACTION_COLUMN_WIDTH,
      minSize: ACTION_COLUMN_WIDTH,
      maxSize: ACTION_COLUMN_WIDTH,
      enableResizing: false,
      meta: { class: { th: 'px-0', td: 'px-0' } }
    })

    return result.map((column, index): TableColumn<T> => {
      const marker = `resource-width-column-${index}`
      const cellClass = column.meta?.class
      if (column.id === 'resource-spacer') {
        const spacerStyle = (): Record<string, string> => {
          const w = spacerWidth.value
          return w > 0
            ? { width: `${w}px`, minWidth: `${w}px`, maxWidth: `${w}px` }
            : { width: '0px', minWidth: '0px', maxWidth: '0px', padding: '0', border: '0', overflow: 'hidden' }
        }
        return {
          ...column,
          meta: {
            ...column.meta,
            class: {
              ...cellClass,
              th: context => `${typeof cellClass?.th === 'function' ? cellClass.th(context) : cellClass?.th ?? ''} ${marker}`,
              td: context => `${typeof cellClass?.td === 'function' ? cellClass.td(context) : cellClass?.td ?? ''} ${marker}`
            },
            style: {
              ...column.meta?.style,
              th: spacerStyle,
              td: spacerStyle
            }
          }
        }
      }
      return {
        ...column,
        meta: {
          ...column.meta,
          class: {
            ...cellClass,
            th: context => `${typeof cellClass?.th === 'function' ? cellClass.th(context) : cellClass?.th ?? ''} ${marker}`,
            td: context => `${typeof cellClass?.td === 'function' ? cellClass.td(context) : cellClass?.td ?? ''} ${marker}`
          },
          style: {
            ...column.meta?.style,
            th: context => ({
              ...((typeof column.meta?.style?.th === 'function' ? column.meta.style.th(context) : column.meta?.style?.th) as Record<string, string> | undefined),
              width: `${context.column.getSize()}px`,
              minWidth: `${context.column.getSize()}px`,
              maxWidth: `${context.column.getSize()}px`
            }),
            td: context => ({
              ...((typeof column.meta?.style?.td === 'function' ? column.meta.style.td(context) : column.meta?.style?.td) as Record<string, string> | undefined),
              width: `${context.column.getSize()}px`,
              minWidth: `${context.column.getSize()}px`,
              maxWidth: `${context.column.getSize()}px`
            })
          }
        }
      }
    })
  })

  const visibleContentWidth = computed<number>(() =>
    columns.value
      .filter(column => getColumnKey(column) !== 'resource-spacer' && options.visibility.value[getColumnKey(column)] !== false)
      .reduce((sum, column) => sum + resolvedWidth(column), 0)
  )

  const spacerWidth = computed<number>(() => Math.max(0, options.viewportWidth.value - visibleContentWidth.value))
  const tableWidth = computed<number>(() => visibleContentWidth.value + spacerWidth.value)
  const columnsByKey = computed(() => new Map(columns.value.map(column => [getColumnKey(column), column])))

  const settingsColumnWidths = computed(() => Object.fromEntries(options.baseColumns.value.map((column) => {
    const key = getColumnKey(column)
    const rendered = columnsByKey.value.get(key)
    return [key, rendered ? resolvedWidth(rendered) : defaultWidth(key)]
  })))

  function setColumnWidth(key: string, value: number) {
    const column = columnsByKey.value.get(key)
    if (!column || !Number.isFinite(value)) return
    options.sizing.value = {
      ...options.sizing.value,
      [key]: Math.min(column.maxSize ?? 600, Math.max(column.minSize ?? 60, Math.round(value)))
    }
  }

  function fitColumnWidth(key: string) {
    const element = toValue(options.tableRef)
    const index = columns.value.findIndex(column => getColumnKey(column) === key)
    if (!element || index < 0) return
    const width = measureTableColumn(element, `resource-width-column-${index}`)
    if (width) setColumnWidth(key, width)
  }

  function resetColumnWidth(key: string) {
    if (!Object.hasOwn(options.sizing.value, key)) return
    options.sizing.value = Object.fromEntries(Object.entries(options.sizing.value).filter(([column]) => column !== key))
  }

  const tableRows = computed<TreeRow<T>[]>(() => {
    if (!toValue(options.tree)) return options.items.value
    const parentKey = toValue(options.parentKey) ?? 'parentId'
    return buildRowTree(options.items.value, row => Number(options.rowIdOf(row)), row => row[parentKey])
  })

  return {
    actionColumnWidth: ACTION_COLUMN_WIDTH,
    defaultColumn,
    columns,
    visibleContentWidth,
    spacerWidth,
    tableWidth,
    settingsColumnWidths,
    setColumnWidth,
    fitColumnWidth,
    resetColumnWidth,
    tableRows
  }
}
