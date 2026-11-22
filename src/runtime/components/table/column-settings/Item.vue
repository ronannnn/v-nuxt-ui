<script setup lang="ts" generic="T">
import { computed, ref, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getColumnKey } from '#v/utils/columns'
import type { Column, VColumn } from '#v/types'

const props = defineProps<{
  columns: VColumn<T>[]
  stgCol: Column
  onFixCol: (col: Column, fixType: Column['fixed']) => void
  onToggleChecked?: (col: Column) => void
  width?: number
  onUpdateWidth?: (key: string, width: number) => void
  onFitWidth?: (key: string) => void
  onResetWidth?: (key: string) => void
}>()
const { text } = useLibraryLocale()
const column = computed(() => props.columns.find(col => getColumnKey(col) === props.stgCol.accessorKey))
const label = computed(() => column.value?.header ?? props.stgCol.accessorKey)
const minWidth = computed(() => column.value?.minSize ?? 60)
const maxWidth = computed(() => column.value?.maxSize ?? 600)
const editingWidth = ref(false)
const widthDraft = ref('')
watch(() => props.width, (value) => {
  if (!editingWidth.value) widthDraft.value = String(value ?? '')
}, { immediate: true })
function updateWidth(value: string | number) {
  widthDraft.value = String(value)
  const width = Number(value)
  if (value !== '' && Number.isFinite(width) && width >= minWidth.value && width <= maxWidth.value) props.onUpdateWidth?.(props.stgCol.accessorKey, width)
}
function finishWidth() {
  editingWidth.value = false
  widthDraft.value = String(props.width ?? '')
}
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
    class="group flex min-h-11 items-center py-px transition-colors"
    :class="!(checked ?? true) && 'text-neutral-400 dark:text-neutral-500'"
  >
    <UIcon name="i-lucide-grip-vertical" class="col-settings-handle size-4 shrink-0 cursor-move" />
    <span class="text-sm font-medium" :class="onUpdateWidth ? 'min-w-0 flex-1 truncate mx-2' : 'ml-2 mr-12'">
      {{ label }}
    </span>
    <UInput
      v-if="onUpdateWidth"
      :model-value="widthDraft"
      type="number"
      size="sm"
      variant="soft"
      class="w-20 shrink-0 [&_input]:pe-7"
      :min="minWidth"
      :max="maxWidth"
      :step="10"
      :aria-label="`${label} ${text('列宽（像素）', 'column width in pixels')}`"
      @focus="editingWidth = true"
      @update:model-value="updateWidth"
      @blur="finishWidth"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
    >
      <template #trailing>
        <span class="text-xs text-dimmed">px</span>
      </template>
    </UInput>
    <div class="ml-1 flex shrink-0 items-center gap-0.5">
      <UTooltip :text="(checked ?? true) ? text('隐藏该列', 'Hide column') : text('显示该列', 'Show column')">
        <UButton
          :icon="(checked ?? true) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
          :aria-label="(checked ?? true) ? text('隐藏该列', 'Hide column') : text('显示该列', 'Show column')"
          variant="ghost"
          size="sm"
          color="neutral"
          @click="handleToggleChecked"
        />
      </UTooltip>
      <UDropdownMenu
        size="sm"
        :items="menuItems"
        :content="{ align: 'end' }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          :aria-label="text('列操作', 'Column actions')"
          variant="ghost"
          size="sm"
          color="neutral"
        />
      </UDropdownMenu>
    </div>
  </div>
</template>
