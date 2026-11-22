<script setup lang="ts">
definePageMeta({ layout: 'examples' })
const { text, number } = useLibraryLocale()
const chartType = ref<'line' | 'area' | 'bar'>('area')
const stacked = ref(false)
const points = ref(false)
const selected = ref('')
const data = computed(() =>
  Array.from({ length: 12 }, (_, i) => ({
    month: text(
      `${i + 1}月`,
      new Intl.DateTimeFormat('en', { month: 'short' }).format(
        new Date(2026, i, 1)
      )
    ),
    revenue: [42, 58, 51, 76, 68, 93, 87, 112, 104, 138, 126, 152][i]! * 1000,
    cost: [28, 31, 34, 37, 36, 43, 48, 51, 53, 62, 58, 67][i]! * 1000
  }))
)
const quarterlyData = computed(() =>
  Array.from({ length: 4 }, (_, index) => {
    const months = data.value.slice(index * 3, index * 3 + 3)
    return {
      quarter: text(`第 ${index + 1} 季度`, `Q${index + 1}`),
      revenue: months.reduce((sum, month) => sum + month.revenue, 0),
      cost: months.reduce((sum, month) => sum + month.cost, 0)
    }
  })
)
const categories = computed(() => [
  { key: 'revenue' as const, label: text('收入', 'Revenue'), color: 'primary' },
  { key: 'cost' as const, label: text('成本', 'Cost'), color: 'info' }
])
const donut = computed(() => [
  { name: text('企业订阅', 'Enterprise'), value: 48 },
  { name: text('团队协作', 'Team'), value: 28 },
  { name: text('专业服务', 'Services'), value: 16 },
  { name: text('其他', 'Other'), value: 8 }
])
const chartTypes = computed(() => [
  { label: text('面积图', 'Area'), value: 'area' },
  { label: text('折线图', 'Line'), value: 'line' },
  { label: text('柱状图', 'Bar'), value: 'bar' }
])
</script>

<template>
  <div class="dashboard-page">
    <UPageHeader
      :title="text('数据图表', 'Charts')"
      :description="
        text(
          '基于 Nuxt UI 原生 UChart，跟随主题、支持键盘访问与交互提示。以下均为演示数据。',
          'Built with native Nuxt UI UChart: theme-aware, keyboard-accessible and interactive. All values are illustrative.'
        )
      "
    >
      <template #links>
        <UBadge variant="subtle">
          UChart · Nuxt UI 4.13
        </UBadge>
      </template>
    </UPageHeader>
    <ProAnalyticsPanel
      :title="text('收入与成本', 'Revenue & costs')"
      :description="text('切换图表类型，体验相同数据的不同表达。', 'Explore the same dataset across different chart types.')"
    >
      <template #actions>
        <div class="flex flex-wrap items-center gap-3">
          <USwitch
            v-if="chartType !== 'line'"
            v-model="stacked"
            :label="text('堆叠', 'Stacked')"
            size="sm"
          /><USwitch
            v-else
            v-model="points"
            :label="text('数据点', 'Points')"
            size="sm"
          /><USelect
            v-model="chartType"
            :items="chartTypes"
            :aria-label="text('图表类型', 'Chart type')"
          />
        </div>
      </template>
      <div class="px-5 pb-5">
        <UChart
          :type="chartType"
          :data="data"
          index="month"
          :categories="categories"
          :stacked="stacked"
          :points="points"
          curve="monotone"
          :height="360"
          :format="(value) => number(value, { notation: 'compact' })"
          :aria-label="
            text(
              '月度收入与成本，Mock 数据',
              'Monthly revenue and costs, Mock data'
            )
          "
          @select="
            (point) =>
              (selected = point
                ? text(
                  '已选择数据点，可使用键盘方向键探索。',
                  'Point selected. Use the arrow keys to explore.'
                )
                : '')
          "
        />
        <p v-if="selected" class="mt-3 text-sm text-muted" aria-live="polite">
          {{ selected }}
        </p>
      </div>
    </ProAnalyticsPanel>
    <div class="grid gap-6 lg:grid-cols-2">
      <ProAnalyticsPanel
        :title="text('收入构成', 'Revenue mix')"
        :description="text('环形图 · 按业务类型', 'Donut · By business type')"
      >
        <div class="px-5 pb-5">
          <UChart
            type="donut"
            :data="donut"
            index="name"
            :categories="['value']"
            :height="320"
            :colors="['primary', 'info', 'warning', 'neutral']"
            :format="(v) => `${v}%`"
            :aria-label="text('业务收入构成百分比', 'Revenue mix percentages')"
          >
            <template #center>
              <div class="text-center">
                <p class="text-xs text-muted">
                  {{ text("总占比", "Total") }}
                </p>
                <p class="mt-1 text-2xl font-semibold tabular-nums">
                  100%
                </p>
              </div>
            </template>
          </UChart>
        </div>
      </ProAnalyticsPanel>
      <ProAnalyticsPanel
        :title="text('季度业务对比', 'Quarterly comparison')"
        :description="text('分组柱状图 · 收入与成本', 'Grouped bars · Revenue and costs')"
      >
        <div class="px-5 pb-5">
          <UChart
            type="bar"
            :data="quarterlyData"
            index="quarter"
            :categories="categories"
            :height="320"
            :format="(v) => number(v, { notation: 'compact' })"
            :aria-label="
              text(
                '季度收入与成本对比',
                'Quarterly revenue and cost comparison'
              )
            "
          />
        </div>
      </ProAnalyticsPanel>
    </div>
    <ProAnalyticsPanel
      :title="text('数据明细', 'Source data')"
      :description="text('图表与表格共用同一份数据。', 'The chart and table share the same dataset.')"
    >
      <UTable
        :data="data"
        :columns="[
          { accessorKey: 'month', header: text('月份', 'Month') },
          { accessorKey: 'revenue', header: text('收入', 'Revenue') },
          { accessorKey: 'cost', header: text('成本', 'Cost') }
        ]"
        class="max-h-72"
        sticky
        :ui="{ th: 'px-4 font-bold h-(--ui-table-header-height) bg-default border-b', td: 'group-has-[td:not(:empty)]:border-b' }"
      />
    </ProAnalyticsPanel>
  </div>
</template>
