<script setup lang="ts" generic="T">
import { computed, ref, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getColumnKey } from '#v/utils/columns'
import type { FixType } from './index.vue'
import type { Column, VColumn } from '#v/types'

const props = defineProps<{
  columns: VColumn<T>[]
  stgCol: Column
  onFixCol: (col: Column, fixType: FixType) => void
  onToggleChecked?: (col: Column) => void
  width?: number
  onUpdateWidth?: (key: string, width: number) => void
}>()
const { text } = useLibraryLocale()
const editingWidth = ref(false)
const widthDraft = ref('')
watch(() => props.width, (value) => {
  if (!editingWidth.value) widthDraft.value = String(value ?? '')
}, { immediate: true })
function updateWidth(value: string | number) {
  widthDraft.value = String(value)
  const width = Number(value)
  if (value !== '' && Number.isFinite(width) && width >= 60 && width <= 600) props.onUpdateWidth?.(props.stgCol.accessorKey, width)
}
function finishWidth() {
  editingWidth.value = false
  widthDraft.value = String(props.width ?? '')
}
const pinActions = computed(() => [
  { label: text('固定在左侧', 'Pin left'), icon: 'i-lucide-arrow-left-to-line', disabled: props.stgCol.fixed === 'left', onSelect: () => props.onFixCol(props.stgCol, 'left') },
  { label: text('固定在右侧', 'Pin right'), icon: 'i-lucide-arrow-right-to-line', disabled: props.stgCol.fixed === 'right', onSelect: () => props.onFixCol(props.stgCol, 'right') },
  { label: text('取消固定', 'Unpin'), icon: 'i-lucide-pin-off', disabled: props.stgCol.fixed === 'unfixed', onSelect: () => props.onFixCol(props.stgCol, 'unfixed') }
])
const checked = defineModel<boolean | undefined>('checked', { required: true })

function handleToggleChecked() {
  props.onToggleChecked?.(props.stgCol)
}
</script>

<template>
  <div
    v-if="stgCol.accessorKey"
    :data-column-key="stgCol.accessorKey"
    class="flex items-center border border-default bg-default rounded-md p-2 group transition-colors"
    :class="!(checked ?? true) && 'text-neutral-400 dark:text-neutral-500'"
  >
    <UIcon name="i-lucide-grip-vertical" class="col-settings-handle cursor-move flex items-center justify-center" />
    <span class="text-sm font-semibold" :class="onUpdateWidth ? 'min-w-0 flex-1 truncate mx-2' : 'ml-2 mr-12'">
      {{ columns.find(col => getColumnKey(col) === stgCol.accessorKey)?.header ?? '未知列名' }}
    </span>
    <UInput
      v-if="onUpdateWidth"
      :model-value="widthDraft"
      type="number"
      size="xs"
      variant="soft"
      class="w-20 shrink-0"
      :min="60"
      :max="600"
      :step="10"
      :aria-label="`${columns.find(col => getColumnKey(col) === stgCol.accessorKey)?.header ?? stgCol.accessorKey} ${text('列宽', 'column width')}`"
      :ui="{ base: 'pe-6 tabular-nums', trailing: 'pe-2' }"
      @focus="editingWidth = true"
      @update:model-value="updateWidth"
      @blur="finishWidth"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
    >
      <template #trailing>
        <span class="text-[10px] text-dimmed">px</span>
      </template>
    </UInput>
    <div class="ml-1 flex shrink-0 items-center gap-0.5">
      <UTooltip :text="(checked ?? true) ? '隐藏该列' : '显示该列'">
        <UButton
          :icon="(checked ?? true) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
          :aria-label="(checked ?? true) ? '隐藏该列' : '显示该列'"
          variant="ghost"
          size="xs"
          color="neutral"
          @click="handleToggleChecked"
        />
      </UTooltip>
      <UDropdownMenu :items="pinActions" :content="{ align: 'end' }">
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
