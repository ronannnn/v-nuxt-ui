<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { Column } from '#v/types'
import FieldSettingsItem from '../field-settings/FieldSettingsItem.vue'

const props = defineProps<{
  stgCol: Column
  label: string
  resizable: boolean
  onFixCol: (col: Column, fixType: Column['fixed']) => void
  onToggleChecked?: (col: Column) => void
  width?: number
  disableHide?: boolean
  onFitWidth?: (key: string) => void
  onResetWidth?: (key: string) => void
}>()
const { text } = useLibraryLocale()
const checked = computed(() => props.stgCol.checked !== false)
const visibilityLabel = computed(() => {
  if (props.disableHide) return text('至少保留一列显示', 'Keep at least one column visible')
  return checked.value ? text('隐藏该列', 'Hide column') : text('显示该列', 'Show column')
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
          disabled: !checked.value || !props.resizable,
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
</script>

<template>
  <FieldSettingsItem
    v-if="stgCol.accessorKey"
    :field-key="stgCol.accessorKey"
    :data-column-key="stgCol.accessorKey"
    :label="label"
    :visible="checked"
    :visibility-label="visibilityLabel"
    :visibility-disabled="disableHide"
    visibility-tooltip
    @toggle="onToggleChecked?.(stgCol)"
  >
    <template v-if="width != null" #details>
      <span
        class="shrink-0 text-[11px] tabular-nums text-dimmed"
        :class="!checked && 'opacity-60'"
      >
        {{ width }}px
      </span>
    </template>
    <template #actions>
      <UDropdownMenu
        size="sm"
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
