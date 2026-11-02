<script setup lang="ts" generic="T">
import { getColumnKey } from '#v/utils/columns'
import type { FixType } from './index.vue'
import type { Column, VColumn } from '#v/types'

const props = defineProps<{
  columns: VColumn<T>[]
  stgCol: Column
  onFixCol: (col: Column, fixType: FixType) => void
  onToggleChecked?: (col: Column) => void
}>()
const checked = defineModel<boolean | undefined>('checked', { required: true })

function handleToggleChecked() {
  props.onToggleChecked?.(props.stgCol)
}
</script>

<template>
  <div
    v-if="stgCol.accessorKey"
    class="flex items-center border border-default bg-default rounded-md p-2 group transition-colors"
    :class="!(checked ?? true) && 'text-neutral-400 dark:text-neutral-500'"
  >
    <UIcon name="i-lucide-grip-vertical" class="col-settings-handle cursor-move flex items-center justify-center" />
    <span class="text-sm font-semibold ml-2 mr-12">
      {{ columns.find(col => getColumnKey(col) === stgCol.accessorKey)?.header ?? '未知列名' }}
    </span>
    <UTheme
      :props="{
        tooltip: {
          delayDuration: 0
        }
      }"
    >
      <div class="ml-auto flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <UTooltip v-if="stgCol.fixed !== 'left'" :content="{ side: 'top' }" text="固定列到左侧">
          <UButton
            icon="i-lucide-arrow-left-to-line"
            variant="ghost"
            size="xs"
            color="neutral"
            @click="() => onFixCol(stgCol, 'left')"
          />
        </UTooltip>
        <UTooltip v-if="stgCol.fixed !== 'right'" :content="{ side: 'top' }" text="固定列到右侧">
          <UButton
            icon="i-lucide-arrow-right-to-line"
            variant="ghost"
            size="xs"
            color="neutral"
            @click="() => onFixCol(stgCol, 'right')"
          />
        </UTooltip>
        <UTooltip v-if="stgCol.fixed !== 'unfixed'" :content="{ side: 'top' }" text="取消固定">
          <UButton
            icon="i-lucide-pin-off"
            variant="ghost"
            size="xs"
            color="neutral"
            @click="() => onFixCol(stgCol, 'unfixed')"
          />
        </UTooltip>
        <UTooltip :text="(checked ?? true) ? '隐藏该列' : '显示该列'" :content="{ side: 'top' }">
          <UButton
            :icon="(checked ?? true) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
            variant="ghost"
            size="xs"
            color="neutral"
            @click="handleToggleChecked"
          />
        </UTooltip>
      </div>
    </UTheme>
  </div>
</template>
