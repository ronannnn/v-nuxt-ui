<script setup lang="ts" generic="T">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getColumnKey } from '#v/utils/columns'
import type { Column, VColumn } from '#v/types'

const props = defineProps<{
  columns: VColumn<T>[]
  stgCol: Column
  onFixCol: (col: Column, fixType: Column['fixed']) => void
  onToggleChecked?: (col: Column) => void
  width?: number
  disableHide?: boolean
  onFitWidth?: (key: string) => void
  onResetWidth?: (key: string) => void
}>()
const { text } = useLibraryLocale()
const column = computed(() => props.columns.find(col => getColumnKey(col) === props.stgCol.accessorKey))
const label = computed(() => column.value?.header ?? props.stgCol.accessorKey)
const checked = defineModel<boolean | undefined>('checked', { required: true })
const menuItems = computed(() => [
  [
    { label: text('固定在左侧', 'Pin left'), icon: 'i-lucide-arrow-left-to-line', disabled: props.stgCol.fixed === 'left', onSelect: () => props.onFixCol(props.stgCol, 'left') },
    { label: text('固定在右侧', 'Pin right'), icon: 'i-lucide-arrow-right-to-line', disabled: props.stgCol.fixed === 'right', onSelect: () => props.onFixCol(props.stgCol, 'right') },
    { label: text('取消固定', 'Unpin'), icon: 'i-lucide-pin-off', disabled: props.stgCol.fixed === 'unfixed', onSelect: () => props.onFixCol(props.stgCol, 'unfixed') }
  ],
  [
    ...(props.onFitWidth
      ? [{
          label: text('适应内容宽度', 'Fit to content'),
          icon: 'i-lucide-columns-2',
          disabled: checked.value === false || column.value?.enableResizing === false,
          onSelect: () => props.onFitWidth?.(props.stgCol.accessorKey)
        }]
      : []),
    ...(props.onResetWidth
      ? [{
          label: text('重置此列宽度', 'Reset column width'),
          icon: 'i-lucide-rotate-ccw',
          onSelect: () => props.onResetWidth?.(props.stgCol.accessorKey)
        }]
      : [])
  ]
].filter(group => group.length))

function handleToggleChecked() {
  props.onToggleChecked?.(props.stgCol)
}
</script>

<template>
  <div
    v-if="stgCol.accessorKey"
    :data-column-key="stgCol.accessorKey"
    class="group flex min-h-8 items-center gap-2 rounded-md py-0.5 pe-1.5 ps-2.5 transition-colors hover:bg-elevated/70"
    :class="!(checked ?? true) && 'text-neutral-400 dark:text-neutral-500'"
  >
    <UIcon name="i-lucide-grip-vertical" class="col-settings-handle size-3.5 shrink-0 cursor-move text-dimmed hover:text-highlighted" />
    <span class="min-w-0 flex-1 truncate text-xs font-medium">
      {{ label }}
    </span>
    <span
      v-if="width != null"
      class="shrink-0 text-[11px] tabular-nums text-dimmed"
      :class="checked === false && 'opacity-60'"
    >
      {{ width }}px
    </span>
    <div class="flex shrink-0 items-center gap-0.5">
      <UTooltip :text="disableHide ? text('至少保留一列显示', 'Keep at least one column visible') : (checked ?? true) ? text('隐藏该列', 'Hide column') : text('显示该列', 'Show column')">
        <UButton
          :icon="(checked ?? true) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
          :aria-label="disableHide ? text('至少保留一列显示', 'Keep at least one column visible') : (checked ?? true) ? text('隐藏该列', 'Hide column') : text('显示该列', 'Show column')"
          :disabled="disableHide"
          variant="ghost"
          size="xs"
          color="neutral"
          @click="handleToggleChecked"
        />
      </UTooltip>
      <UDropdownMenu
        size="xs"
        :items="menuItems"
        :content="{ align: 'end' }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          :aria-label="text('列操作', 'Column actions')"
          variant="ghost"
          size="xs"
          color="neutral"
        />
      </UDropdownMenu>
    </div>
  </div>
</template>
