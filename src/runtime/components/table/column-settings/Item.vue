<script setup lang="ts" generic="T">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getColumnKey } from '#v/utils/columns'
import type { Column, VColumn } from '#v/types'
import FieldSettingsItem from '../field-settings/FieldSettingsItem.vue'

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
const label = computed(() => typeof column.value?.header === 'string' ? column.value.header : props.stgCol.accessorKey)
const checked = defineModel<boolean | undefined>('checked', { required: true })
const visibilityLabel = computed(() => {
  if (props.disableHide) return text('至少保留一列显示', 'Keep at least one column visible')
  return checked.value === false ? text('显示该列', 'Show column') : text('隐藏该列', 'Hide column')
})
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
  <FieldSettingsItem
    v-if="stgCol.accessorKey"
    :field-key="stgCol.accessorKey"
    :data-column-key="stgCol.accessorKey"
    :label="label"
    :visible="checked !== false"
    :visibility-label="visibilityLabel"
    :visibility-disabled="disableHide"
    visibility-tooltip
    @toggle="handleToggleChecked"
  >
    <template v-if="width != null" #details>
      <span
        class="shrink-0 text-[11px] tabular-nums text-dimmed"
        :class="checked === false && 'opacity-60'"
      >
        {{ width }}px
      </span>
    </template>
    <template #actions>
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
    </template>
  </FieldSettingsItem>
</template>
