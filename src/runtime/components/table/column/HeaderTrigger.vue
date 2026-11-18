<script setup lang="ts">
import type { OrderQueryOpr } from '#v/types'

defineProps<{
  label: string
  active?: boolean
  disabled?: boolean
  ordered?: boolean
  direction?: OrderQueryOpr
  orderIndex?: number
}>()
</script>

<template>
  <UButton
    :label="label"
    size="sm"
    color="neutral"
    :variant="active ? 'soft' : 'ghost'"
    :disabled="disabled"
    trailing-icon="i-lucide-chevron-down"
    class="group/header transition-none px-4 font-bold rounded-none h-[calc(var(--ui-table-header-height)-1px)] w-full min-w-0"
    :ui="{
      label: 'truncate',
      leadingIcon: 'text-muted size-3.5',
      trailingIcon: `ms-auto shrink-0 size-3.5 transition-none text-muted ${active ? 'opacity-100' : 'opacity-0 group-hover/header:opacity-100 group-focus-visible/header:opacity-100'}`
    }"
  >
    <template #default>
      <span class="truncate">{{ label }}</span>
      <UIcon v-if="ordered" :name="direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'" class="size-3.5 shrink-0 text-muted" />
      <span v-if="ordered && orderIndex !== undefined" class="text-xs text-muted">{{ orderIndex }}</span>
    </template>
  </UButton>
</template>
