<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { OrderQueryOpr } from '#v/types'

defineProps<{
  label: string
  active?: boolean
  disabled?: boolean
  ordered?: boolean
  direction?: OrderQueryOpr
  orderIndex?: number
}>()
const tableAppearance = useTableAppearance()
</script>

<template>
  <UButton
    :label="label"
    :size="tableAppearance.size"
    color="neutral"
    :variant="active ? 'soft' : 'ghost'"
    :disabled="disabled"
    class="group/header transition-none px-[var(--ui-table-cell-inset,1rem)] py-0 font-bold rounded-none h-[calc(var(--ui-table-header-height)-1px)] w-full min-w-0"
  >
    <template #default>
      <span class="truncate" :class="tableAppearance.text">{{ label }}</span>
      <UIcon
        v-if="ordered"
        :name="direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'"
        class="shrink-0 text-muted"
        :style="{ width: `${tableAppearance.icon}px`, height: `${tableAppearance.icon}px` }"
      />
      <span v-if="ordered && orderIndex !== undefined" class="text-xs text-muted">{{ orderIndex }}</span>
      <UIcon
        name="i-lucide-chevron-down"
        class="ms-auto size-4 shrink-0 text-muted"
        :class="active ? 'opacity-100' : 'opacity-0 group-hover/header:opacity-100 group-focus-visible/header:opacity-100'"
      />
    </template>
  </UButton>
</template>
