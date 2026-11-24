<script setup lang="ts">
import { computed } from 'vue'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { OrderQueryOpr } from '#v/types'
import type { ColumnPinningPosition } from '@tanstack/table-core'

const props = defineProps<{
  label: string
  active?: boolean
  disabled?: boolean
  ordered?: boolean
  direction?: OrderQueryOpr
  orderIndex?: number
  filtered?: boolean
  pinned?: ColumnPinningPosition
  canSort?: boolean
  align?: 'left' | 'center' | 'right'
  dragging?: boolean
}>()

const emit = defineEmits<{
  filterClick: []
  sortClick: []
}>()

const tableAppearance = useTableAppearance()
const { text } = useLibraryLocale()

const sortTooltip = computed(() =>
  props.direction === 'asc'
    ? text(`查看排序：${props.label}（升序）`, `View sort: ${props.label} (ascending)`)
    : text(`查看排序：${props.label}（降序）`, `View sort: ${props.label} (descending)`)
)

const triggerClass = computed(() => [
  'flex h-full min-w-0 cursor-pointer items-center font-bold focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
  'after:absolute after:inset-0 after:z-0 after:content-[\'\'] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary',
  props.align === 'right' ? 'text-right' : props.align === 'center' ? 'text-center' : 'text-left'
])
</script>

<template>
  <div
    class="group/header relative flex h-[calc(var(--ui-table-header-height)-1px)] w-full min-w-0 items-center gap-1 ps-[var(--ui-table-cell-inset,1rem)] pe-2.5 transition-none"
    :class="[
      align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : '',
      active ? 'bg-elevated' : (pinned === 'left' || pinned === 'right') ? 'bg-muted/35' : '',
      !disabled ? 'hover:bg-elevated/75' : '',
      dragging ? 'opacity-50' : ''
    ]"
  >
    <slot
      name="menu"
      :trigger-class="triggerClass"
      :text-class="tableAppearance.text"
    >
      <span class="min-w-0 truncate font-bold" :class="tableAppearance.text">{{ label }}</span>
    </slot>

    <div v-if="filtered || ordered" class="flex shrink-0 items-center">
      <UTooltip v-if="filtered" :text="text('已启用查询，点击查看或修改条件', 'Filtered, click to view or edit')">
        <button
          type="button"
          data-header-action
          :disabled="disabled"
          class="relative z-10 inline-flex h-6 w-4.5 shrink-0 cursor-pointer items-center justify-center rounded text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50"
          :aria-label="text('查看列筛选条件', 'View column filter')"
          @pointerdown.stop
          @mousedown.stop
          @click.stop="emit('filterClick')"
        >
          <UIcon name="i-lucide-list-filter" class="size-3.5 shrink-0" />
        </button>
      </UTooltip>

      <UTooltip v-if="ordered" :text="canSort ? sortTooltip : undefined" :disabled="!canSort">
        <button
          v-if="canSort"
          type="button"
          data-column-sort
          data-header-action
          :disabled="disabled"
          class="relative z-10 inline-flex h-6 min-w-4.5 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded px-0.5 text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50"
          :aria-label="sortTooltip"
          @pointerdown.stop
          @mousedown.stop
          @click.stop="emit('sortClick')"
        >
          <UIcon
            :name="direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'"
            class="size-3.5 shrink-0"
          />
          <span v-if="orderIndex !== undefined" class="text-[11px] font-semibold tabular-nums">{{ orderIndex }}</span>
        </button>
        <span v-else class="relative z-10 inline-flex h-6 shrink-0 items-center gap-0.5 text-primary">
          <UIcon
            :name="direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'"
            class="size-3.5 shrink-0"
          />
          <span v-if="orderIndex !== undefined" class="text-[11px] font-semibold tabular-nums">{{ orderIndex }}</span>
        </span>
      </UTooltip>
    </div>

    <span
      class="pointer-events-none ms-auto flex shrink-0 items-center transition-opacity"
      :class="active ? 'opacity-100' : 'opacity-0 group-hover/header:opacity-100'"
    >
      <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 text-muted" />
    </span>
  </div>
</template>
