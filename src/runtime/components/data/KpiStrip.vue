<script setup lang="ts">
import Sparkline from './Sparkline.vue'

export interface KpiStripItem {
  key: string
  label: string
  value: string | number
  delta?: string
  trend?: 'up' | 'down' | 'flat'
  hint?: string
  icon?: string
  sparkline?: number[]
  sparklineColor?: 'primary' | 'success' | 'warning' | 'error' | 'neutral'
}

withDefaults(defineProps<{
  items: KpiStripItem[]
  columns?: 1 | 2 | 3 | 4 | 5
  loading?: boolean
  interactive?: boolean
}>(), {
  columns: 4,
  loading: false,
  interactive: false
})

const emit = defineEmits<{
  select: [item: KpiStripItem]
}>()

function gridColsClass(cols: 1 | 2 | 3 | 4 | 5): string {
  if (cols === 1) return 'divide-y'
  const responsive = cols === 2
    ? 'sm:grid-cols-2'
    : cols === 3
      ? 'sm:grid-cols-3'
      : cols === 5
        ? 'sm:grid-cols-2 xl:grid-cols-5'
        : 'sm:grid-cols-2 xl:grid-cols-4'
  return `divide-y sm:divide-x sm:divide-y-0 ${responsive}`
}
</script>

<template>
  <div
    class="grid grid-cols-1 divide-default overflow-hidden rounded-xl border border-default bg-default"
    :class="gridColsClass(columns)"
  >
    <template v-if="loading">
      <div
        v-for="idx in columns"
        :key="idx"
        class="space-y-2.5 p-4"
      >
        <USkeleton class="h-3 w-20" />
        <USkeleton class="h-7 w-28" />
        <USkeleton class="h-3 w-32" />
      </div>
    </template>

    <template v-else>
      <div
        v-for="item in items"
        :key="item.key"
        class="flex items-end justify-between gap-3 p-4 transition-colors"
        :class="interactive ? 'cursor-pointer hover:bg-muted/25' : ''"
        @click="interactive && emit('select', item)"
      >
        <div class="min-w-0 space-y-1.5">
          <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
            <UIcon v-if="item.icon" :name="item.icon" class="size-3.5 text-dimmed" />
            <span class="truncate">{{ item.label }}</span>
          </div>

          <div class="flex items-baseline gap-2">
            <span class="font-mono text-2xl font-semibold tracking-tight tabular-nums text-highlighted">
              {{ item.value }}
            </span>
            <UBadge
              v-if="item.delta"
              :label="item.delta"
              :color="item.trend === 'up' ? 'success' : item.trend === 'down' ? 'error' : 'neutral'"
              variant="subtle"
              size="xs"
              class="tabular-nums"
            />
          </div>

          <p v-if="item.hint" class="truncate text-[11px] text-dimmed">
            {{ item.hint }}
          </p>
        </div>

        <Sparkline
          v-if="item.sparkline?.length"
          :data="item.sparkline"
          :color="item.sparklineColor ?? (item.trend === 'up' ? 'success' : item.trend === 'down' ? 'error' : 'primary')"
          :width="84"
          :height="32"
          class="shrink-0"
        />
      </div>
    </template>
  </div>
</template>
