<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  items: { label: string, value: number, color?: string }[]
  format?: (value: number) => string
  label: string
}>()
const total = computed(() => props.items.reduce((sum, item) => sum + Math.max(0, item.value), 0))
const rows = computed(() => props.items.map(item => ({ ...item, share: total.value ? Math.max(0, item.value) / total.value * 100 : 0 })))
</script>

<template>
  <ul :aria-label="label" class="space-y-4">
    <li v-for="item in rows" :key="item.label">
      <div class="mb-2 flex items-center justify-between gap-4 text-xs">
        <span class="flex min-w-0 items-center gap-2 text-default"><span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: item.color ?? 'var(--ui-primary)' }" /><span class="truncate">{{ item.label }}</span></span>
        <span class="flex shrink-0 gap-3 tabular-nums"><span class="font-medium text-highlighted">{{ format ? format(item.value) : item.value }}</span><span class="w-10 text-end text-muted">{{ item.share.toFixed(1) }}%</span></span>
      </div>
      <div
        class="h-1 overflow-hidden rounded-full bg-elevated"
        role="meter"
        :aria-label="item.label"
        :aria-valuenow="item.share"
        :aria-valuemin="0"
        :aria-valuemax="100"
      >
        <div class="h-full rounded-full" :style="{ width: `${item.share}%`, backgroundColor: item.color ?? 'var(--ui-primary)' }" />
      </div>
    </li>
  </ul>
</template>
