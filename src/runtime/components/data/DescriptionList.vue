<script setup lang="ts" generic="T extends Record<string, any>">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface DescriptionItem<Row = Record<string, any>> {
  key: string
  label: string
  span?: 1 | 2
  format?: (value: unknown, row: Row) => string
}

const props = defineProps<{
  data?: T | null
  items: DescriptionItem<T>[]
  columns?: 1 | 2
  loading?: boolean
}>()

const { text } = useLibraryLocale()

function formatCell(item: DescriptionItem<T>, row: T) {
  const raw = row[item.key]
  if (item.format) return item.format(raw, row)
  if (raw === null || raw === undefined || raw === '') return '—'
  if (typeof raw === 'boolean') return raw ? text('是', 'Yes') : text('否', 'No')
  if (typeof raw === 'object') return JSON.stringify(raw)
  return String(raw)
}
</script>

<template>
  <div v-if="loading" class="space-y-4">
    <USkeleton v-for="i in 5" :key="i" class="h-10" />
  </div>
  <dl
    v-else-if="data"
    class="grid divide-y divide-default"
    :class="props.columns === 2 ? 'sm:grid-cols-2 sm:gap-x-6' : 'grid-cols-1'"
  >
    <div
      v-for="item in items"
      :key="item.key"
      class="grid grid-cols-[120px_1fr] gap-4 py-3.5"
      :class="props.columns === 2 && item.span === 2 ? 'sm:col-span-2' : ''"
    >
      <dt class="text-sm text-muted">
        {{ item.label }}
      </dt>
      <dd class="min-w-0 break-words text-sm text-default">
        <slot :name="item.key" :value="data[item.key]" :row="data">
          {{ formatCell(item, data) }}
        </slot>
      </dd>
    </div>
  </dl>
</template>
