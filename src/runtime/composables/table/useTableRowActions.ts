import { useTableAppearance } from './useTableAppearance'
import { ref, h } from 'vue'
import type { RowActionProps, VColumn } from '#v/types'
import type { DropdownMenuItem, TableRow } from '@nuxt/ui'
import { useOverlay } from '@nuxt/ui/composables'
import DeleteModal from '#v/components/DeleteModal.vue'
import UpdateDiffModal from '#v/components/table/UpdateDiffModal.vue'
import UDropdownMenu from '@nuxt/ui/components/DropdownMenu.vue'
import UButton from '@nuxt/ui/components/Button.vue'

export function useTableRowActions<T>(props: {
  rowKey: keyof T
  tableName?: string
  bizColumns?: VColumn<T>[]
  disableRowActions?: boolean
  disableRowUpdate?: boolean
  disableRowCopy?: boolean
  disableRowDeletion?: boolean
  disableRowDiff?: boolean
  onEditRowFromModal?: (...args: any[]) => any
  extraRowActions?: any[]
  useApiGroup?: (...args: any[]) => any
  customRowCopyFn?: (...args: any[]) => any
  displayFnInDeleteModal?: (model: T) => string | undefined
  fetchList: () => Promise<void>
}) {
  const tableAppearance = useTableAppearance()
  const {
    rowKey,
    tableName,
    bizColumns,
    disableRowActions: _disableRowActions,
    disableRowUpdate,
    disableRowCopy,
    disableRowDeletion,
    disableRowDiff,
    onEditRowFromModal,
    extraRowActions,
    useApiGroup,
    customRowCopyFn,
    displayFnInDeleteModal,
    fetchList
  } = props

  const overlay = useOverlay()
  const deleteModal = overlay.create(DeleteModal)
  const updateDiffModal = overlay.create(UpdateDiffModal)
  const apiGroup = useApiGroup?.()
  const actionLoadingRowIdxSet = ref<Set<number>>(new Set())
  const deletingRowKey = ref<number | null>(null)
  const editingRowKey = ref<number | null>(null)
  const activeActionRowKey = ref<number | null>(null)

  function updateActiveActionRow(row: TableRow<T>, open: boolean) {
    const key = row.original[rowKey] as number
    if (open) {
      activeActionRowKey.value = key
      return
    }
    if (activeActionRowKey.value === key) {
      activeActionRowKey.value = null
    }
  }

  function getRowActions(row: TableRow<T>) {
    const actionItems: DropdownMenuItem[] = []

    if (!disableRowUpdate && onEditRowFromModal) {
      actionItems.push({
        label: '编辑',
        icon: 'i-lucide-clipboard-pen-line',
        onClick: async () => {
          editingRowKey.value = row.original[rowKey] as number
          try {
            const result = await onEditRowFromModal(row.original)
            if (result) {
              await fetchList()
            }
          } finally {
            editingRowKey.value = null
          }
        }
      })
    }

    if (!disableRowCopy && onEditRowFromModal) {
      const copyFn = customRowCopyFn ?? apiGroup?.copy
      actionItems.push({
        label: '复制',
        icon: 'i-lucide-clipboard-plus',
        onClick: async () => {
          const result = await onEditRowFromModal(copyFn!(row.original))
          if (result) {
            await fetchList()
          }
        }
      })
    }

    // 支持递归的 extraRowActions -> DropdownMenuItem 转换
    const buildActionItem = (action: RowActionProps<T>): DropdownMenuItem => {
      const item: DropdownMenuItem = {
        label: action.label,
        icon: action.icon,
        type: action.type,
        color: action.color
      }

      if (action.children && action.children.length > 0) {
        item.children = action.children.map(buildActionItem)
        return item
      }

      item.onClick = async () => {
        if (action.fn) {
          try {
            action.fn(row.original)
          } catch (e) {
            // ignore sync errors here
            console.error('Error in row action fn:', e)
          }
          if (action.refetchAfterFn) {
            await fetchList()
          }
        }

        if (action.asyncFn) {
          actionLoadingRowIdxSet.value.add(row.index)
          try {
            await action.asyncFn(row.original)
          } finally {
            actionLoadingRowIdxSet.value.delete(row.index)
          }
        }

        if (action.fnWithModal) {
          const result = await action.fnWithModal(row.original)
          if (result) {
            await fetchList()
          }
        }
      }

      return item
    }

    extraRowActions?.forEach((action) => {
      actionItems.push(buildActionItem(action))
    })

    // 变更记录
    if (tableName && !disableRowDiff) {
      if (actionItems.length > 0 && !disableRowDeletion) {
        actionItems.push({ type: 'separator' })
      }
      actionItems.push({
        label: '变更记录',
        icon: 'i-lucide-history',
        onClick: () => {
          updateDiffModal.open({
            tableName,
            rowId: row.original[rowKey] as number,
            columns: bizColumns || [],
            title: '变更记录'
          })
        }
      })
    }

    if (!disableRowDeletion) {
      if (actionItems.length > 0) {
        actionItems.push({ type: 'separator' })
      }
      actionItems.push({
        label: '删除',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: async () => {
          deletingRowKey.value = row.original[rowKey] as number
          try {
            const result = await deleteModal.open({
              ids: [row.original[rowKey] as number],
              models: [row.original],
              displayFn: displayFnInDeleteModal,
              onDelete: (ids: number[]) => apiGroup?.batchDelete({ ids })
            }).result
            if (result) {
              await fetchList()
            }
          } finally {
            deletingRowKey.value = null
          }
        }
      })
    }

    actionItems.unshift({
      type: 'label',
      label: '操作'
    })

    return actionItems
  }

  function generateActionColumn(): VColumn<T> {
    return {
      id: 'actions',
      accessorKey: 'actions',
      header: '操作',
      meta: {
        class: {
          th: 'w-15 min-w-15 px-4'
        }
      },
      cell: ({ row }) => {
        return h(
          'div',
          { class: 'text-center' },
          h(
            UDropdownMenu,
            {
              'size': tableAppearance.value.size,
              'content': {
                align: 'end'
              },
              'items': getRowActions(row),
              'onUpdate:open': (open: boolean) => updateActiveActionRow(row, open)
            },
            {
              'default': () => h(UButton, {
                icon: 'i-lucide-ellipsis',
                color: 'neutral',
                variant: 'ghost',
                size: 'sm',
                loading: actionLoadingRowIdxSet.value.has(row.index),
                class: 'ml-auto'
              }),
              'item': () => null,
              'item-leading': () => null,
              'item-label': () => null,
              'item-description': () => null,
              'item-trailing': () => null,
              'content-top': () => null,
              'content-bottom': () => null
            }
          )
        )
      }
    }
  }

  return {
    getRowActions,
    generateActionColumn,
    actionLoadingRowIdxSet,
    deletingRowKey,
    editingRowKey,
    activeActionRowKey
  }
}
