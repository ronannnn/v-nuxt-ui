import type { OrderQueryOpr, Size } from '#v/types'
import type { ColumnPinningPosition } from '@tanstack/table-core'
import type { DropdownMenuItem } from '@nuxt/ui'
import { computed } from 'vue'

export interface ColumnActionProps {
  label: string
  accessorKey: string
  fetchList: () => Promise<void>
  resizing?: boolean
  disabled?: boolean
  size?: Size

  // order
  enableOrder?: boolean
  isOrdered?: boolean
  orderOpr?: OrderQueryOpr
  orderIndex?: number
  onSortClick?: (field: string) => void
  onUpdateOrderOpr: (opr: OrderQueryOpr) => void

  // pin
  isPinned: ColumnPinningPosition
  onUpdatePinned: (position: 'left' | 'right' | 'unfixed') => void

  // filter
  enableFilter?: boolean
  onFilterClick?: (field: string) => void

  // hide
  disableHide?: boolean
  onHideColumn?: (accessorKey: string) => void
  onFitWidth?: () => void
  onResetWidth?: () => void
  align?: 'left' | 'center' | 'right'
}

export function buildColumnMenuGroups(
  props: ColumnActionProps,
  text: (zh: string, en: string) => string = zh => zh,
  options: { onSelectFilter?: (field: string) => void } = {}
): DropdownMenuItem[][] {
  const isOrderedAsc = props.isOrdered && props.orderOpr === 'asc'
  const isOrderedDesc = props.isOrdered && props.orderOpr === 'desc'
  const isPinnedLeft = props.isPinned === 'left'
  const isPinnedRight = props.isPinned === 'right'
  const isUnpinned = !props.isPinned

  function createActionItem(item: DropdownMenuItem): DropdownMenuItem {
    return {
      ...item,
      disabled: props.disabled || item.disabled
    }
  }

  async function applyOrderOpr(opr: OrderQueryOpr) {
    props.onUpdateOrderOpr(opr)
    await props.fetchList()
  }

  const filterItems: DropdownMenuItem[] = props.enableFilter && props.onFilterClick
    ? [
        createActionItem({
          label: text('查询此列', 'Filter column'),
          icon: 'i-lucide-list-filter',
          onSelect: () => {
            if (options.onSelectFilter) options.onSelectFilter(props.accessorKey)
            else props.onFilterClick?.(props.accessorKey)
          }
        })
      ]
    : []

  const sortItems: DropdownMenuItem[] = props.enableOrder
    ? [
        createActionItem({
          label: text('升序', 'Sort ascending'),
          icon: 'i-lucide-arrow-up-narrow-wide',
          type: 'checkbox',
          checked: isOrderedAsc,
          onSelect: () => applyOrderOpr(isOrderedAsc ? null : 'asc')
        }),
        createActionItem({
          label: text('降序', 'Sort descending'),
          icon: 'i-lucide-arrow-down-wide-narrow',
          type: 'checkbox',
          checked: isOrderedDesc,
          onSelect: () => applyOrderOpr(isOrderedDesc ? null : 'desc')
        }),
        ...(props.isOrdered
          ? [createActionItem({
              label: text('取消排序', 'Clear sort'),
              icon: 'i-lucide-arrow-up-down',
              type: 'checkbox',
              checked: !props.isOrdered,
              disabled: props.disabled || !props.isOrdered,
              onSelect: () => applyOrderOpr(null)
            })]
          : [])
      ]
    : []

  const pinItems: DropdownMenuItem[] = [
    createActionItem({
      label: text('固定在左侧', 'Pin left'),
      icon: 'i-lucide-arrow-left-to-line',
      type: 'checkbox',
      checked: isPinnedLeft,
      onSelect: () => props.onUpdatePinned(isPinnedLeft ? 'unfixed' : 'left')
    }),
    createActionItem({
      label: text('固定在右侧', 'Pin right'),
      icon: 'i-lucide-arrow-right-to-line',
      type: 'checkbox',
      checked: isPinnedRight,
      onSelect: () => props.onUpdatePinned(isPinnedRight ? 'unfixed' : 'right')
    }),
    createActionItem({
      label: text('不固定', 'Unpin'),
      icon: 'i-lucide-pin-off',
      type: 'checkbox',
      checked: isUnpinned,
      disabled: props.disabled || isUnpinned,
      onSelect: () => props.onUpdatePinned('unfixed')
    })
  ]

  const widthItems: DropdownMenuItem[] = [
    ...(props.onFitWidth ? [createActionItem({ label: text('适应内容宽度', 'Fit to content'), icon: 'i-lucide-columns-2', onSelect: props.onFitWidth })] : []),
    ...(props.onResetWidth ? [createActionItem({ label: text('重置此列宽度', 'Reset column width'), icon: 'i-lucide-rotate-ccw', onSelect: props.onResetWidth })] : [])
  ]

  const visibilityItems: DropdownMenuItem[] = props.onHideColumn
    ? [
        createActionItem({
          label: text('隐藏列', 'Hide column'),
          icon: 'i-lucide-eye-off',
          disabled: props.disableHide,
          onSelect: () => props.onHideColumn?.(props.accessorKey)
        })
      ]
    : []

  return [filterItems, sortItems, pinItems, widthItems, visibilityItems].filter(group => group.length > 0)
}

export function useColumnActions(props: ColumnActionProps, text: (zh: string, en: string) => string = zh => zh) {
  let pendingFilterField: string | undefined
  function onCloseAutoFocus(event: Event) {
    if (pendingFilterField === undefined) return
    const field = pendingFilterField
    pendingFilterField = undefined
    event.preventDefault()
    props.onFilterClick?.(field)
  }

  const dropdownItems = computed<DropdownMenuItem[][]>(() =>
    buildColumnMenuGroups(props, text, {
      onSelectFilter: (field) => {
        pendingFilterField = field
      }
    })
  )

  return { dropdownItems, onCloseAutoFocus }
}
