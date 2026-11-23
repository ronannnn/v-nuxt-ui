<script setup lang="ts" generic="T">
import { computed, useTemplateRef, h } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useTableScrollEdges } from '#v/composables/table/useTableScrollEdges'
import type { VColumn, RowActionProps } from '#v/types'
import type { DropdownMenuItem } from '@nuxt/ui'
import UButton from '@nuxt/ui/components/Button.vue'
import UBadge from '@nuxt/ui/components/Badge.vue'
import UDropdownMenu from '@nuxt/ui/components/DropdownMenu.vue'

export interface SimpleTableProps<T> {
  data: T[]
  bizColumns: VColumn<T>[]
  singleRow?: boolean
  singleColumn?: boolean
  hideLastRowBorder?: boolean
  extraRowActions?: RowActionProps<T>[]
  disableRowActions?: boolean
}

const props = withDefaults(defineProps<SimpleTableProps<T>>(), {
  singleRow: true,
  singleColumn: false
})

const { text } = useLibraryLocale()

const thClass = computed(() => {
  const classList: string[] = []
  if (!props.singleRow) {
    classList.push('[&:has([role=checkbox])]:pe-2')
  }
  if (!props.singleColumn) {
    classList.push('border-b')
  }
  return classList.join(' ')
})

const tdClass = computed(() => {
  const classList: string[] = ['py-1.5']
  if (!props.singleRow) {
    classList.push('border-l first:border-l-0 [&:has([role=checkbox])]:pe-2')
  }
  if (!props.singleColumn) {
    classList.push('group-has-[td:not(:empty)]:border-b')
    if (props.hideLastRowBorder) {
      classList.push('[tr:last-child_td]:border-b-0')
    }
  }
  return classList.join(' ')
})

const tableDiv = useTemplateRef<HTMLElement>('table')
const { pinnedShadowClasses, scheduleEdgesUpdate } = useTableScrollEdges({
  container: tableDiv,
  hideLastRowBorderOnOverflow: false,
  watchSources: [() => props.data]
})

const columnsWithHeader = computed(() => props.bizColumns.map(col => ({
  ...col,
  header: () => {
    return h(UButton, {
      label: col.header as string,
      color: 'neutral',
      variant: 'link',
      class: 'px-4 font-bold w-full text-highlighted'
    })
  }
} as VColumn<T>)) || [])

function buildActionItem(action: RowActionProps<T>, rowData: T): DropdownMenuItem {
  const item: DropdownMenuItem = {
    label: action.label,
    icon: action.icon,
    type: action.type,
    color: action.color
  }
  if (action.children && action.children.length > 0) {
    item.children = action.children.map(child => buildActionItem(child, rowData))
    return item
  }
  item.onSelect = async () => {
    action.fn?.(rowData)
    if (action.asyncFn) {
      await action.asyncFn(rowData)
    }
    if (action.fnWithModal) {
      await action.fnWithModal(rowData)
    }
  }
  return item
}

function getActionColumn(): VColumn<T> {
  return {
    id: 'actions',
    accessorKey: 'actions',
    header: text('操作', 'Actions'),
    meta: {
      class: {
        th: 'w-15 min-w-15 px-4'
      }
    },
    cell: ({ row }) => {
      const items = (props.extraRowActions || []).map(action => buildActionItem(action, row.original))
      return h(
        'div',
        { class: 'text-center' },
        h(
          UDropdownMenu,
          { content: { align: 'end' }, items },
          {
            'default': () => h(UButton, { icon: 'i-lucide-ellipsis', color: 'neutral', variant: 'ghost', size: 'sm', class: 'ml-auto' }),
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

const columnsWithFilterOptions = computed<VColumn<T>[]>(() => {
  const cols = columnsWithHeader.value.map((col) => {
    if (!col.filterOption) {
      return col
    }
    switch (col.filterOption.type) {
      case 'select':
        if (col.cell) return col
        return {
          ...col,
          cell: ({ cell }) => {
            const item = (col.filterOption as any)?.['items'].find((item: any) => item.value === cell.getValue())
            return item ? h(UBadge, { color: item?.color ?? 'neutral', variant: (col.filterOption as any)?.['variant'] ?? 'outline' }, () => item?.label ?? text('未知值', 'Unknown')) : ''
          }
        }
      default:
        return col
    }
  }) as VColumn<T>[]

  if (!props.disableRowActions && props.extraRowActions?.length) {
    cols.push(getActionColumn())
  }

  return cols
})
</script>

<template>
  <div ref="table" class="flex flex-col h-full">
    <UTable
      class="flex-1"
      :data="data"
      :columns="columnsWithFilterOptions"
      :class="pinnedShadowClasses"
      :ui="{
        th: thClass,
        td: tdClass
      }"
      @resize="scheduleEdgesUpdate"
    />
  </div>
</template>
