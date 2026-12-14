<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, onMounted, ref, watch } from 'vue'
import type { AggregateSource } from '#v/infra/useResourceAggregate'
import { useResourceAggregate } from '#v/infra/useResourceAggregate'
import type { Filter, Metric, Sort, TimeBucket } from '#v/infra/contracts'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import AnalyticsPanel from '#v/components/dashboard/AnalyticsPanel.vue'

const props = withDefaults(defineProps<{
  source: AggregateSource<T>
  title: string
  description?: string
  index: string
  metrics: Metric[]
  categories: { key: string, label: string, color?: string }[]
  groupBy?: string[]
  buckets?: TimeBucket[]
  filter?: Filter
  sort?: Sort[]
  defaultType?: 'bar' | 'area' | 'line'
  height?: number
  allowTypeSwitch?: boolean
  format?: (value: number) => string
}>(), {
  defaultType: 'bar',
  height: 300,
  allowTypeSwitch: true
})

const { text } = useLibraryLocale()
const chartType = ref<'bar' | 'area' | 'line'>(props.defaultType)

const state = useResourceAggregate<T>(() => props.source, {
  filter: props.filter,
  groupBy: props.groupBy,
  buckets: props.buckets,
  metrics: props.metrics,
  sort: props.sort
})

onMounted(() => {
  void state.refresh()
})

watch(
  () => [props.filter, props.groupBy, props.buckets, props.metrics, props.sort] as const,
  ([nextFilter, nextGroupBy, nextBuckets, nextMetrics, nextSort]) => {
    state.filter.value = nextFilter
    state.groupBy.value = nextGroupBy
    state.buckets.value = nextBuckets
    state.metrics.value = nextMetrics
    state.sort.value = nextSort
    void state.refresh()
  },
  { deep: true }
)

const chartViews = computed(() => [
  { 'value': 'bar', 'icon': 'i-lucide-chart-column', 'aria-label': text('柱状图', 'Bar chart'), 'title': text('柱状图', 'Bar chart') },
  { 'value': 'area', 'icon': 'i-lucide-chart-area', 'aria-label': text('面积图', 'Area chart'), 'title': text('面积图', 'Area chart') },
  { 'value': 'line', 'icon': 'i-lucide-chart-line', 'aria-label': text('折线图', 'Line chart'), 'title': text('折线图', 'Line chart') }
])

function selectChartType(value: unknown) {
  if (value === 'bar' || value === 'area' || value === 'line') chartType.value = value
}

defineExpose({
  refresh: state.refresh,
  state
})
</script>

<template>
  <AnalyticsPanel :title="title" :description="description">
    <template #actions>
      <slot name="actions" />
      <UToggleGroup
        v-if="allowTypeSwitch"
        :model-value="chartType"
        :items="chartViews"
        size="xs"
        variant="outline"
        :aria-label="text('切换图表视图', 'Switch chart view')"
        @update:model-value="selectChartType"
      />
    </template>
    <div class="px-5 pb-5 sm:px-6">
      <div v-if="state.loading.value" class="flex items-center justify-center" :style="{ height: `${height}px` }">
        <USkeleton class="size-full rounded-lg" />
      </div>
      <UAlert
        v-else-if="state.error.value"
        color="error"
        variant="soft"
        :title="state.error.value.message"
      />
      <UChart
        v-else
        :type="chartType"
        :data="state.items.value"
        :index="index"
        :categories="categories"
        :height="height"
        :format="format"
        curve="monotone"
        :aria-label="title"
      />
    </div>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </AnalyticsPanel>
</template>
