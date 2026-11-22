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
  onUpdateOrderOpr: (opr: OrderQueryOpr) => void

  // pin
  isPinned: ColumnPinningPosition
  onUpdatePinned: (position: 'left' | 'right' | 'unfixed') => void

  // filter
  enableFilter?: boolean
  onFilterClick?: (field: string) => void

  // hide
  onHideColumn?: (accessorKey: string) => void
  onFitWidth?: () => void
  onResetWidth?: () => void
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
  const isOrderedAsc = computed(() => props.isOrdered && props.orderOpr === 'asc')
  const isOrderedDesc = computed(() => props.isOrdered && props.orderOpr === 'desc')
  const isPinnedLeft = computed(() => props.isPinned === 'left')
  const isPinnedRight = computed(() => props.isPinned === 'right')
  const isUnpinned = computed(() => !props.isPinned)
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

  const filterItems = computed<DropdownMenuItem[]>(() => {
    if (!props.enableFilter || !props.onFilterClick) return []
    return [
      createActionItem({
        label: text('查询此列', 'Filter column'),
        icon: 'i-lucide-list-filter',
        onSelect: () => {
          pendingFilterField = props.accessorKey
        }
      })
    ]
  })

  const sortItems = computed<DropdownMenuItem[]>(() => {
    if (!props.enableOrder) return []
    return [
      createActionItem({
        label: text('升序', 'Sort ascending'),
        icon: 'i-lucide-arrow-up-narrow-wide',
        type: 'checkbox',
        checked: isOrderedAsc.value,
        onSelect: () => applyOrderOpr(isOrderedAsc.value ? null : 'asc')
      }),
      createActionItem({
        label: text('降序', 'Sort descending'),
        icon: 'i-lucide-arrow-down-wide-narrow',
        type: 'checkbox',
        checked: isOrderedDesc.value,
        onSelect: () => applyOrderOpr(isOrderedDesc.value ? null : 'desc')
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
  })

  const pinItems = computed<DropdownMenuItem[]>(() => [
    createActionItem({
      label: text('固定在左侧', 'Pin left'),
      icon: 'i-lucide-arrow-left-to-line',
      type: 'checkbox',
      checked: isPinnedLeft.value,
      onSelect: () => props.onUpdatePinned(isPinnedLeft.value ? 'unfixed' : 'left')
    }),
    createActionItem({
      label: text('固定在右侧', 'Pin right'),
      icon: 'i-lucide-arrow-right-to-line',
      type: 'checkbox',
      checked: isPinnedRight.value,
      onSelect: () => props.onUpdatePinned(isPinnedRight.value ? 'unfixed' : 'right')
    }),
    createActionItem({
      label: text('不固定', 'Unpin'),
      icon: 'i-lucide-pin-off',
      type: 'checkbox',
      checked: isUnpinned.value,
      disabled: props.disabled || isUnpinned.value,
      onSelect: () => props.onUpdatePinned('unfixed')
    })
  ])

  const visibilityItems = computed<DropdownMenuItem[]>(() => {
    if (!props.onHideColumn) return []
    return [
      createActionItem({
        label: text('隐藏列', 'Hide column'),
        icon: 'i-lucide-eye-off',
        onSelect: () => props.onHideColumn?.(props.accessorKey)
      })
    ]
  })

  // Direct sorting and grouped field actions keep frequent operations one click away.
  const dropdownItems = computed<DropdownMenuItem[][]>(() => [
    filterItems.value,
    sortItems.value,
    pinItems.value,
    [
      ...(props.onFitWidth ? [createActionItem({ label: text('适应内容宽度', 'Fit to content'), icon: 'i-lucide-columns-2', onSelect: props.onFitWidth })] : []),
      ...(props.onResetWidth ? [createActionItem({ label: text('重置此列宽度', 'Reset column width'), icon: 'i-lucide-rotate-ccw', onSelect: props.onResetWidth })] : [])
    ],
    visibilityItems.value
  ].filter(group => group.length > 0))

  return { dropdownItems, onCloseAutoFocus }
}
