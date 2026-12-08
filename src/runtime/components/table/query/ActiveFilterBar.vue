<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { Sort } from '#v/infra/contracts'
import type { ActiveFilterChip } from '#v/utils/tableFilterMeta'

const props = defineProps<{
  chips: ActiveFilterChip[]
  ruleLogic: 'and' | 'or'
  sort: Sort[]
  fieldLabels?: Record<string, string>
  disabled?: boolean
  paddingClass?: string
}>()

const emit = defineEmits<{
  'remove-chip': [chip: ActiveFilterChip]
  'edit-filter': [chip: ActiveFilterChip]
  'remove-sort': [field: string]
  'edit-sort': [field: string]
  'clear-all': []
}>()

const { text } = useLibraryLocale()
const groupOr = computed(() => props.ruleLogic === 'or'
  && props.chips.some(item => item.ruleIndex === 1)
  && props.chips.some(item => item.ruleIndex === undefined))
</script>

<template>
  <div
    v-if="chips.length || sort.length"
    class="flex flex-wrap items-center gap-1.5 border-b border-default bg-muted/15 py-1.5 text-xs"
    :class="paddingClass ?? 'px-4'"
    role="region"
    :aria-label="text('当前筛选与排序', 'Active filters and sorts')"
  >
    <template v-for="(chip, index) in chips" :key="chip.id">
      <span v-if="chip.ruleIndex === 0 && groupOr" aria-hidden="true" class="text-muted">(</span>
      <span v-if="chip.ruleIndex && ruleLogic === 'or'" class="text-muted">{{ text('或', 'OR') }}</span>
      <span
        v-if="index > 0 && chip.ruleIndex === undefined && chips[index - 1]?.ruleIndex !== undefined && groupOr"
        aria-hidden="true"
        class="text-muted"
      >) {{ text('且', 'AND') }}</span>
      <div
        class="inline-flex h-6 max-w-full items-center gap-0.5 rounded-md border border-default bg-default pe-1 ps-2 text-xs transition-colors hover:border-accented"
      >
        <button
          type="button"
          data-active-filter-chip
          class="flex min-w-0 cursor-pointer items-center gap-1 rounded-xs py-0.5 pe-0.5 text-left transition-colors hover:text-highlighted focus-visible:outline focus-visible:outline-primary"
          :disabled="disabled"
          :title="chip.valueText ? `${chip.label} ${chip.opLabel ?? ''} ${chip.valueText}` : `${chip.label} ${chip.opLabel ?? ''}`"
          @click="emit('edit-filter', chip)"
        >
          <span class="shrink-0 text-muted">{{ chip.label }}</span>
          <span v-if="chip.opLabel" class="shrink-0 text-dimmed">{{ chip.opLabel }}</span>
          <span v-if="chip.valueText" class="max-w-60 truncate font-medium text-highlighted">{{ chip.valueText }}</span>
        </button>
        <button
          type="button"
          class="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-dimmed transition-colors hover:bg-muted hover:text-highlighted focus-visible:outline focus-visible:outline-error disabled:pointer-events-none disabled:opacity-40"
          :disabled="disabled"
          :aria-label="`${text('移除筛选', 'Remove filter')} ${chip.label}`"
          @click="emit('remove-chip', chip)"
        >
          <UIcon name="i-lucide-x" class="size-3" />
        </button>
      </div>
    </template>

    <span
      v-if="chips.length && sort.length"
      aria-hidden="true"
      class="mx-0.5 h-3.5 w-px bg-border"
    />

    <div
      v-for="(item, index) in sort"
      :key="`sort-${item.field}`"
      class="inline-flex h-6 max-w-full items-center gap-0.5 rounded-md border border-default bg-default pe-1 ps-2 text-xs transition-colors hover:border-accented"
    >
      <button
        type="button"
        data-active-sort-chip
        class="flex min-w-0 cursor-pointer items-center gap-1 rounded-xs py-0.5 pe-0.5 transition-colors hover:text-highlighted focus-visible:outline focus-visible:outline-primary"
        :disabled="disabled"
        @click="emit('edit-sort', item.field)"
      >
        <UIcon
          :name="item.direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'"
          class="size-3 shrink-0 text-muted"
        />
        <span v-if="sort.length > 1" class="text-[11px] font-medium tabular-nums text-dimmed">{{ index + 1 }}</span>
        <span class="truncate font-medium text-highlighted">{{ fieldLabels?.[item.field] ?? item.field }}</span>
      </button>
      <button
        type="button"
        class="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-dimmed transition-colors hover:bg-muted hover:text-highlighted focus-visible:outline focus-visible:outline-error disabled:pointer-events-none disabled:opacity-40"
        :disabled="disabled"
        :aria-label="`${text('取消排序', 'Remove sort')} ${fieldLabels?.[item.field] ?? item.field}`"
        @click="emit('remove-sort', item.field)"
      >
        <UIcon name="i-lucide-x" class="size-3" />
      </button>
    </div>

    <UButton
      size="xs"
      color="neutral"
      variant="ghost"
      icon="i-lucide-x"
      class="ms-auto text-muted hover:text-highlighted"
      :disabled="disabled"
      :label="text('清空', 'Clear')"
      @click="emit('clear-all')"
    />
  </div>
</template>
