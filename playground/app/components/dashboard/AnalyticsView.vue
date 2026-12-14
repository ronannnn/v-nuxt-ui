<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { KpiStripItem } from '#v/components/data/KpiStrip.vue'
import type { DemoRow } from '../../../shared/resources'

const props = defineProps<{
  period: '7' | '14' | '30' | 'year'
  selectedRegion: 'all' | 'east' | 'south' | 'north' | 'west'
  pending: boolean
  error: string
  overview: { revenue: number, orders: number, users: number, regions: number }
  recent: DemoRow[]
  distribution: Record<string, any>[]
  seriesDataset: Array<{ label: string, revenue: number, cost: number, profit: number, margin: number, orders: number }>
  regionMeta: Record<'east' | 'south' | 'north' | 'west', [string, string]>
  shortcuts: Array<{ label: string, desc: string, icon: string, to: string }>
}>()

const emit = defineEmits<{
  'retry': []
  'update:selectedRegion': [value: 'all' | 'east' | 'south' | 'north' | 'west']
}>()

const { text, number } = useLibraryLocale()

const chartType = ref<'area' | 'line' | 'bar'>('area')
const curve = ref<'monotone' | 'linear' | 'step'>('monotone')
const stacked = ref(false)
const points = ref(false)
const visibleSeries = ref<('revenue' | 'cost' | 'profit')[]>(['revenue', 'cost', 'profit'])
const selectedPointKey = ref<string | null>(null)
const distributionMode = ref<'region' | 'business'>('region')
const selectedSlice = ref<string | null>(null)
const quarterlyStacked = ref(false)
const secondaryMode = ref<'margin' | 'table'>('margin')

watch(() => [props.period, props.selectedRegion], () => {
  selectedPointKey.value = null
})

const currency = (value: number) => number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
const compactCurrency = (value: number) => number(value, { notation: 'compact' })

const totalSimulatedRevenue = computed(() => props.seriesDataset.reduce((sum, r) => sum + r.revenue, 0))
const totalSimulatedCost = computed(() => props.seriesDataset.reduce((sum, r) => sum + r.cost, 0))
const totalSimulatedProfit = computed(() => Math.max(0, totalSimulatedRevenue.value - totalSimulatedCost.value))
const avgMargin = computed(() =>
  totalSimulatedRevenue.value > 0
    ? ((totalSimulatedProfit.value / totalSimulatedRevenue.value) * 100).toFixed(1)
    : '0.0'
)
const avgOrderValue = computed(() =>
  props.overview.orders > 0 ? Math.round(props.overview.revenue / props.overview.orders) : 0
)

const kpiItems = computed<KpiStripItem[]>(() => {
  const tail = props.seriesDataset.slice(-12)
  return [
    {
      key: 'revenue',
      label: text('业务总收入', 'Total revenue'),
      icon: 'i-lucide-wallet',
      value: props.pending ? '—' : currency(props.overview.revenue),
      hint: props.selectedRegion === 'all'
        ? text('全区域实绩汇总', 'All regions live total')
        : `${text(...props.regionMeta[props.selectedRegion])} · ${text('实时筛选', 'Filtered')}`,
      sparkline: tail.map(r => r.revenue),
      sparklineColor: 'primary'
    },
    {
      key: 'profit',
      label: text('模拟净毛利', 'Simulated net profit'),
      icon: 'i-lucide-trending-up',
      value: props.pending ? '—' : currency(totalSimulatedProfit.value),
      delta: `${avgMargin.value}%`,
      trend: 'up',
      hint: text('模拟成本模型估算', 'Simulated cost model'),
      sparkline: tail.map(r => r.profit),
      sparklineColor: 'success'
    },
    {
      key: 'orders',
      label: text('业务订单量', 'Business orders'),
      icon: 'i-lucide-shopping-bag',
      value: props.pending ? '—' : number(props.overview.orders),
      hint: `${text('客单均额', 'Avg')} ${props.pending ? '—' : currency(avgOrderValue.value)}`,
      sparkline: tail.map(r => r.orders),
      sparklineColor: 'primary'
    },
    {
      key: 'members',
      label: text('团队成员与区域', 'Members & regions'),
      icon: 'i-lucide-users',
      value: props.pending ? '—' : number(props.overview.users),
      delta: text(`${props.overview.regions} 区域`, `${props.overview.regions} regions`),
      trend: 'flat',
      hint: text('组织台账在册人员', 'Registered members'),
      sparkline: [
        Math.max(8, Math.round(props.overview.users * 0.65)),
        Math.max(12, Math.round(props.overview.users * 0.72)),
        Math.max(16, Math.round(props.overview.users * 0.81)),
        Math.max(20, Math.round(props.overview.users * 0.88)),
        Math.max(24, Math.round(props.overview.users * 0.94)),
        Math.max(28, props.overview.users)
      ],
      sparklineColor: 'warning'
    }
  ]
})

const allSeriesMeta = computed(() => [
  { key: 'revenue' as const, label: text('业务收入', 'Revenue'), color: 'primary' },
  { key: 'cost' as const, label: text('模拟成本', 'Cost'), color: 'info' },
  { key: 'profit' as const, label: text('模拟净利', 'Net profit'), color: 'success' }
])

const activeCategories = computed(() =>
  allSeriesMeta.value.filter(item => visibleSeries.value.includes(item.key))
)

function toggleSeries(key: 'revenue' | 'cost' | 'profit') {
  const current = visibleSeries.value
  if (current.includes(key)) {
    if (current.length <= 1) return
    visibleSeries.value = current.filter(k => k !== key)
  } else {
    visibleSeries.value = [...current, key]
  }
}

const chartTypeItems = computed(() => [
  { value: 'area', icon: 'i-lucide-chart-area', label: text('面积', 'Area') },
  { value: 'line', icon: 'i-lucide-chart-line', label: text('折线', 'Line') },
  { value: 'bar', icon: 'i-lucide-chart-column', label: text('柱状', 'Bar') }
])

const curveItems = computed(() => [
  { value: 'monotone', label: text('平滑', 'Smooth') },
  { value: 'linear', label: text('折线', 'Linear') },
  { value: 'step', label: text('阶梯', 'Step') }
])

function setChartType(value: unknown) {
  if (value === 'area' || value === 'line' || value === 'bar') chartType.value = value
}

function setCurve(value: unknown) {
  if (value === 'monotone' || value === 'linear' || value === 'step') curve.value = value
}

const selectedRow = computed(() =>
  selectedPointKey.value
    ? props.seriesDataset.find(row => row.label === selectedPointKey.value) ?? null
    : null
)

function handleMainChartSelect(point: { datum?: Record<string, any> } | null) {
  const key = point?.datum?.x ? String(point.datum.x) : null
  selectedPointKey.value = key && key === selectedPointKey.value ? null : key
}

function resolveRowMargin(label?: string) {
  if (!label) return null
  const found = props.seriesDataset.find(item => item.label === label)
  return found ? `${found.margin}%` : null
}

const regionDonutData = computed(() =>
  props.distribution
    .map((row) => {
      const code = row.region as keyof typeof props.regionMeta
      const pair = props.regionMeta[code]
      return {
        code: row.region,
        name: pair ? text(...pair) : String(row.region),
        value: Number(row.amount ?? 0)
      }
    })
    .sort((a, b) => b.value - a.value)
)

const businessMixData = computed(() => [
  { code: 'enterprise', name: text('企业订阅', 'Enterprise'), value: 48 },
  { code: 'team', name: text('团队协作', 'Team collaboration'), value: 28 },
  { code: 'services', name: text('专业服务', 'Professional services'), value: 16 },
  { code: 'custom', name: text('定制交付', 'Custom delivery'), value: 8 }
])

const activeDonutData = computed(() =>
  distributionMode.value === 'region' ? regionDonutData.value : businessMixData.value
)

const donutColors = ['var(--ui-primary)', 'var(--ui-info)', 'var(--ui-warning)', 'var(--ui-text-highlighted)']

const activeBreakdownItems = computed(() =>
  activeDonutData.value.map((item, i) => ({
    label: item.name,
    value: item.value,
    color: donutColors[i % donutColors.length]
  }))
)

const focusedSliceItem = computed(() =>
  selectedSlice.value
    ? activeDonutData.value.find(item => item.name === selectedSlice.value) ?? null
    : null
)

function handleDonutSelect(point: { datum?: Record<string, any> } | null) {
  const sliceName = point?.datum?.name ? String(point.datum.name) : null
  const sliceCode = point?.datum?.code ? String(point.datum.code) : null
  selectedSlice.value = sliceName && sliceName === selectedSlice.value ? null : sliceName
  if (distributionMode.value === 'region' && sliceCode && sliceCode in props.regionMeta) {
    const regionKey = sliceCode as Exclude<typeof props.selectedRegion, 'all'>
    emit('update:selectedRegion', props.selectedRegion === regionKey ? 'all' : regionKey)
  }
}

const quarterlyData = computed(() => {
  const scale = props.selectedRegion === 'all' ? 1 : 0.28
  const rows = [
    { quarter: text('Q1 第一季度', 'Q1'), revenue: 151000, cost: 94000 },
    { quarter: text('Q2 第二季度', 'Q2'), revenue: 237000, cost: 128000 },
    { quarter: text('Q3 第三季度', 'Q3'), revenue: 303000, cost: 157000 },
    { quarter: text('Q4 第四季(预估)', 'Q4 (Est.)'), revenue: 416000, cost: 189000 }
  ]
  return rows.map((row) => {
    const revenue = Math.round(row.revenue * scale)
    const cost = Math.round(row.cost * scale)
    return { quarter: row.quarter, revenue, cost, profit: Math.max(0, revenue - cost) }
  })
})

const quarterlyCategories = computed(() => [
  { key: 'revenue' as const, label: text('收入', 'Revenue'), color: 'primary' },
  { key: 'cost' as const, label: text('成本', 'Cost'), color: 'info' },
  { key: 'profit' as const, label: text('净利', 'Profit'), color: 'success' }
])

const marginCategories = computed(() => [
  { key: 'margin' as const, label: text('毛利率 %', 'Gross margin %'), color: 'success' }
])

const dataTableColumns = computed<TableColumn<typeof props.seriesDataset[number]>[]>(() => [
  { accessorKey: 'label', header: text('周期', 'Period') },
  { accessorKey: 'revenue', header: text('收入', 'Revenue'), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { accessorKey: 'cost', header: text('成本', 'Cost'), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { accessorKey: 'profit', header: text('净利', 'Profit'), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
  { accessorKey: 'margin', header: text('毛利率', 'Margin'), meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } }
])

const recentColumns = computed<TableColumn<DemoRow>[]>(() => [
  { accessorKey: 'title', header: text('订单', 'Order') },
  { accessorKey: 'customer', header: text('客户', 'Customer') },
  { accessorKey: 'status', header: text('状态', 'Status') },
  { accessorKey: 'amount', header: text('金额', 'Amount'), meta: { class: { th: 'text-end', td: 'text-end' } } }
])
</script>

<template>
  <div class="dashboard-page flex-1 bg-muted/25">
    <UAlert
      v-if="error"
      color="error"
      :title="error"
      :actions="[{ label: text('重试', 'Retry'), onClick: () => emit('retry') }]"
    />

    <!-- Row 1: Unified Stripe/Vercel KPI Strip -->
    <ProKpiStrip
      :items="kpiItems"
      :columns="4"
      :loading="pending"
    />

    <!-- Row 2: Hero Multi-Series Chart + Donut Distribution -->
    <div class="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <ProAnalyticsPanel
        :title="text('收入、成本与净利分析（模拟演示）', 'Revenue, cost & net profit (simulated)')"
        :description="text('支持多系列过滤、图表形态与曲线切换、键盘方向键探索及点击锁点下钻。', 'Interactive series toggles, chart modes, curve types, keyboard navigation and point inspection.')"
      >
        <template #actions>
          <UPopover :content="{ align: 'end', sideOffset: 6 }">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-settings-2"
              :label="text('设置', 'Settings')"
            />

            <template #content>
              <div class="w-64 space-y-3.5 p-3.5">
                <div>
                  <p class="mb-1.5 text-xs font-medium text-muted">
                    {{ text('图表形态', 'Chart type') }}
                  </p>
                  <UToggleGroup
                    :model-value="chartType"
                    :items="chartTypeItems"
                    size="xs"
                    color="neutral"
                    active-color="neutral"
                    active-variant="outline"
                    class="w-full justify-between gap-0.5 rounded-md bg-muted p-0.5"
                    :aria-label="text('图表类型', 'Chart type')"
                    @update:model-value="setChartType"
                  />
                </div>

                <div v-if="chartType !== 'bar'">
                  <p class="mb-1.5 text-xs font-medium text-muted">
                    {{ text('曲线插值', 'Curve interpolation') }}
                  </p>
                  <UToggleGroup
                    :model-value="curve"
                    :items="curveItems"
                    size="xs"
                    color="neutral"
                    active-color="neutral"
                    active-variant="outline"
                    class="w-full justify-between gap-0.5 rounded-md bg-muted p-0.5"
                    :aria-label="text('曲线插值', 'Curve interpolation')"
                    @update:model-value="setCurve"
                  />
                </div>

                <div class="flex items-center justify-between border-t border-default pt-3">
                  <span class="text-xs font-medium text-highlighted">
                    {{ chartType !== 'line' ? text('堆叠显示', 'Stacked series') : text('显示数据节点', 'Show data points') }}
                  </span>
                  <USwitch
                    v-if="chartType !== 'line'"
                    v-model="stacked"
                    size="xs"
                    :aria-label="text('堆叠显示', 'Stacked series')"
                  />
                  <USwitch
                    v-else
                    v-model="points"
                    size="xs"
                    :aria-label="text('显示数据节点', 'Show data points')"
                  />
                </div>
              </div>
            </template>
          </UPopover>
        </template>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-default bg-muted/20 px-5 py-2 sm:px-6">
          <div class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="text('显示数据系列', 'Visible series')">
            <button
              v-for="item in allSeriesMeta"
              :key="item.key"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors"
              :class="visibleSeries.includes(item.key)
                ? 'border-default bg-default text-highlighted shadow-2xs'
                : 'border-transparent bg-transparent text-muted opacity-55 hover:opacity-85'"
              @click="toggleSeries(item.key)"
            >
              <span
                class="size-2 rounded-full"
                :class="item.color === 'primary' ? 'bg-primary' : item.color === 'info' ? 'bg-info' : 'bg-success'"
              />
              <span>{{ item.label }}</span>
            </button>
          </div>
          <span class="text-[11px] text-muted">
            {{ text('点击图表数据点可固定查看明细', 'Click a point to inspect') }}
          </span>
        </div>

        <div class="px-5 pt-4 pb-5 sm:px-6">
          <USkeleton v-if="pending" class="h-[320px]" />
          <UChart
            v-else
            :type="chartType"
            :data="seriesDataset"
            index="label"
            :categories="activeCategories"
            :stacked="stacked"
            :curve="curve"
            :points="points"
            :legend="false"
            :height="320"
            class="revenue-chart"
            :data-period="period"
            :format="compactCurrency"
            :aria-label="text('收入成本与净利分析图，模拟演示数据', 'Revenue, cost and net profit interactive chart')"
            @select="handleMainChartSelect"
          >
            <template #tooltip="{ title, rows }">
              <div class="min-w-44 rounded-lg border border-default bg-default px-3 py-2 text-xs shadow-md">
                <div class="mb-1.5 flex items-center justify-between gap-3 border-b border-default pb-1">
                  <span class="font-semibold text-highlighted">{{ title }}</span>
                  <span v-if="resolveRowMargin(title)" class="text-[11px] text-success tabular-nums">
                    {{ text('毛利', 'Margin') }} {{ resolveRowMargin(title) }}
                  </span>
                </div>
                <div class="space-y-1">
                  <div v-for="r in rows" :key="r.label" class="flex items-center justify-between gap-4">
                    <span class="flex items-center gap-1.5 text-muted">
                      <span class="size-2 rounded-full" :style="{ backgroundColor: r.color || 'var(--ui-primary)' }" />
                      <span>{{ r.label }}</span>
                    </span>
                    <span class="font-semibold text-highlighted tabular-nums">{{ r.value }}</span>
                  </div>
                </div>
              </div>
            </template>
          </UChart>
        </div>

        <template v-if="selectedRow" #footer>
          <div class="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
            <div class="flex flex-wrap items-center gap-4 tabular-nums">
              <span class="font-semibold text-highlighted">{{ text('已选节点', 'Selected') }} · {{ selectedRow.label }}</span>
              <span>{{ text('收入', 'Rev') }}: <strong class="text-highlighted">{{ currency(selectedRow.revenue) }}</strong></span>
              <span>{{ text('成本', 'Cost') }}: <strong class="text-highlighted">{{ currency(selectedRow.cost) }}</strong></span>
              <span>{{ text('净利', 'Profit') }}: <strong class="text-success">{{ currency(selectedRow.profit) }} ({{ selectedRow.margin }}%)</strong></span>
            </div>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :label="text('清除选中', 'Clear')"
              @click="selectedPointKey = null"
            />
          </div>
        </template>
      </ProAnalyticsPanel>

      <ProAnalyticsPanel
        :title="text('结构分布', 'Revenue breakdown')"
        :description="distributionMode === 'region' ? text('基于实时订单区域汇总', 'Live orders regional share') : text('按业务线占比分布（模拟）', 'By product line (simulated)')"
      >
        <template #actions>
          <UToggleGroup
            :model-value="distributionMode"
            :items="[
              { value: 'region', label: text('按区域', 'Region') },
              { value: 'business', label: text('按业务线', 'Line') }
            ]"
            size="xs"
            color="neutral"
            active-color="neutral"
            active-variant="outline"
            class="gap-0.5 rounded-md bg-muted p-0.5"
            @update:model-value="(v) => { if (v === 'region' || v === 'business') { distributionMode = v; selectedSlice = null } }"
          />
        </template>

        <USkeleton v-if="pending" class="mx-6 mb-6 h-80" />
        <template v-else>
          <div class="px-5 pt-2 sm:px-6">
            <UChart
              v-if="activeDonutData.length"
              type="donut"
              :data="activeDonutData"
              index="name"
              :categories="['value']"
              :height="200"
              :thickness="18"
              :legend="false"
              :colors="['primary', 'info', 'warning', 'neutral']"
              :format="(v) => distributionMode === 'region' ? currency(v) : `${v}%`"
              :aria-label="text('结构占比环图', 'Distribution donut chart')"
              @select="handleDonutSelect"
            >
              <template #center>
                <div class="text-center">
                  <template v-if="focusedSliceItem">
                    <p class="max-w-24 truncate text-xs font-medium text-muted">
                      {{ focusedSliceItem.name }}
                    </p>
                    <p class="mt-0.5 text-lg font-semibold text-highlighted tabular-nums">
                      {{ distributionMode === 'region' ? compactCurrency(focusedSliceItem.value) : `${focusedSliceItem.value}%` }}
                    </p>
                  </template>
                  <template v-else>
                    <p class="text-3xl font-semibold text-highlighted tabular-nums">
                      {{ distributionMode === 'region' ? activeDonutData.length : '100%' }}
                    </p>
                    <p class="mt-0.5 text-xs text-muted">
                      {{ distributionMode === 'region' ? text('业务区域', 'Regions') : text('业务线占比', 'Mix share') }}
                    </p>
                  </template>
                </div>
              </template>
            </UChart>
          </div>

          <ProBreakdownList
            v-if="activeBreakdownItems.length"
            class="px-5 pt-4 pb-5 sm:px-6"
            :items="activeBreakdownItems"
            :format="(v) => distributionMode === 'region' ? compactCurrency(v) : `${v}%`"
            :label="text('构成排行', 'Breakdown ranking')"
          />
          <p v-else class="px-6 py-16 text-center text-sm text-muted">
            {{ text('当前筛选范围暂无分布数据', 'No distribution data for current filter') }}
          </p>
        </template>
      </ProAnalyticsPanel>
    </div>

    <!-- Row 3: Quarterly Grouped/Stacked Comparison & Margin Step Trend / Sync Table -->
    <div class="grid items-stretch gap-5 lg:grid-cols-2">
      <ProAnalyticsPanel
        :title="text('季度经营对比（模拟）', 'Quarterly comparison (simulated)')"
        :description="text('按季度对照业务收入、运营成本与净利空间。', 'Compare revenue, cost and profit across quarters.')"
      >
        <template #actions>
          <USwitch
            v-model="quarterlyStacked"
            :label="text('堆叠对比', 'Stacked')"
            size="xs"
          />
        </template>

        <div class="px-5 pt-2 pb-5 sm:px-6">
          <UChart
            type="bar"
            :data="quarterlyData"
            index="quarter"
            :categories="quarterlyCategories"
            :stacked="quarterlyStacked"
            :height="260"
            :format="compactCurrency"
            :aria-label="text('季度收入成本净利对比柱图', 'Quarterly financial comparison chart')"
          >
            <template #tooltip="{ title, rows }">
              <div class="min-w-40 rounded-lg border border-default bg-default px-3 py-2 text-xs shadow-md">
                <p class="mb-1.5 border-b border-default pb-1 font-semibold text-highlighted">
                  {{ title }}
                </p>
                <div class="space-y-1">
                  <div v-for="r in rows" :key="r.label" class="flex items-center justify-between gap-4">
                    <span class="flex items-center gap-1.5 text-muted">
                      <span class="size-2 rounded-full" :style="{ backgroundColor: r.color || 'var(--ui-primary)' }" />
                      <span>{{ r.label }}</span>
                    </span>
                    <span class="font-semibold text-highlighted tabular-nums">{{ r.value }}</span>
                  </div>
                </div>
              </div>
            </template>
          </UChart>
        </div>
      </ProAnalyticsPanel>

      <ProAnalyticsPanel
        :title="text('毛利率趋势与明细联动', 'Margin trend & synchronized table')"
        :description="text('阶梯折线观察利润率波动，切换表格可与主图节点联动定位。', 'Inspect margin stability or switch to synchronized data table.')"
      >
        <template #actions>
          <UToggleGroup
            :model-value="secondaryMode"
            :items="[
              { value: 'margin', label: text('阶梯趋势', 'Step line') },
              { value: 'table', label: text('明细数据', 'Data table') }
            ]"
            size="xs"
            color="neutral"
            active-color="neutral"
            active-variant="outline"
            class="gap-0.5 rounded-md bg-muted p-0.5"
            @update:model-value="(v) => { if (v === 'margin' || v === 'table') secondaryMode = v }"
          />
        </template>

        <div v-if="secondaryMode === 'margin'" class="px-5 pt-2 pb-5 sm:px-6">
          <UChart
            type="line"
            curve="step"
            :points="true"
            :data="seriesDataset"
            index="label"
            :categories="marginCategories"
            :height="260"
            class="revenue-chart"
            :data-period="period"
            :format="(v) => `${v}%`"
            :aria-label="text('周期毛利率阶梯折线图', 'Periodic margin step line chart')"
          />
        </div>

        <UTable
          v-else
          :data="seriesDataset"
          :columns="dataTableColumns"
          sticky
          class="max-h-[288px]"
          :ui="{
            thead: 'divide-y-0',
            tbody: 'divide-y-0',
            th: 'px-4 h-9 bg-default border-y border-default text-xs font-medium text-muted whitespace-nowrap',
            td: 'px-4 py-2.5 border-b border-default text-xs tabular-nums',
            tr: 'cursor-pointer hover:bg-muted/50'
          }"
          @select="(_e, row) => { selectedPointKey = selectedPointKey === row.original.label ? null : row.original.label }"
        >
          <template #label-cell="{ row }">
            <span
              class="font-medium"
              :class="selectedPointKey === row.original.label ? 'text-primary' : 'text-highlighted'"
            >
              {{ row.original.label }}
            </span>
          </template>
          <template #revenue-cell="{ row }">
            {{ currency(row.original.revenue) }}
          </template>
          <template #cost-cell="{ row }">
            {{ currency(row.original.cost) }}
          </template>
          <template #profit-cell="{ row }">
            <span class="font-medium text-success">{{ currency(row.original.profit) }}</span>
          </template>
          <template #margin-cell="{ row }">
            <UBadge color="success" variant="soft" size="xs">
              {{ row.original.margin }}%
            </UBadge>
          </template>
        </UTable>
      </ProAnalyticsPanel>
    </div>

    <!-- Row 4: Live Recent Orders + Workspace Quick Links -->
    <div class="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <ProAnalyticsPanel :title="text('最新订单', 'Recent orders')">
        <UTable
          :data="recent"
          :columns="recentColumns"
          :loading="pending"
          :ui="{ thead: 'divide-y-0', tbody: 'divide-y-0', th: 'px-5 h-9 border-y border-default text-xs font-medium text-muted whitespace-nowrap sm:px-6', td: 'px-5 py-3 border-b border-default text-sm group-last:border-b-0 sm:px-6', tr: 'group hover:bg-muted/50' }"
        >
          <template #title-cell="{ row }">
            <p class="font-medium whitespace-nowrap text-highlighted">
              {{ row.original.title }}
            </p>
            <p class="mt-0.5 text-xs text-muted tabular-nums">
              #{{ String(row.original.id).padStart(4, '0') }}
            </p>
          </template>
          <template #status-cell="{ row }">
            <UBadge
              :color="
                row.original.status === 'active'
                  ? 'success'
                  : row.original.status === 'pending'
                    ? 'warning'
                    : 'neutral'
              "
              variant="soft"
              size="xs"
              class="whitespace-nowrap"
            >
              {{
                row.original.status === 'active'
                  ? text('已完成', 'Completed')
                  : row.original.status === 'pending'
                    ? text('处理中', 'In progress')
                    : text('已关闭', 'Closed')
              }}
            </UBadge>
          </template>
          <template #amount-cell="{ row }">
            <span class="font-medium whitespace-nowrap text-highlighted tabular-nums">{{
              currency(row.original.amount)
            }}</span>
          </template>
        </UTable>
      </ProAnalyticsPanel>

      <ProAnalyticsPanel :title="text('工作区入口', 'Workspace')">
        <nav :aria-label="text('工作区快捷入口', 'Workspace shortcuts')" class="divide-y divide-default border-t border-default">
          <NuxtLink
            v-for="item in shortcuts"
            :key="item.to"
            :to="item.to"
            class="group flex items-center gap-3 px-5 py-3 hover:bg-muted/50 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary sm:px-6"
          >
            <span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted transition-colors group-hover:bg-primary/10 group-hover:text-primary">
              <UIcon :name="item.icon" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-highlighted">
                {{ item.label }}
              </p>
              <p class="truncate text-xs text-muted">
                {{ item.desc }}
              </p>
            </div>
            <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-dimmed group-hover:text-default" />
          </NuxtLink>
        </nav>
      </ProAnalyticsPanel>
    </div>
  </div>
</template>

<style scoped>
.revenue-chart :deep(.ts-chart__grid) {
  stroke: var(--ui-border);
  stroke-dasharray: 3 4;
}

.revenue-chart :deep(.ts-chart__axes line),
.revenue-chart :deep(.ts-chart__rule-y) {
  visibility: hidden;
}

.revenue-chart :deep(.ts-chart__axes text) {
  fill: var(--ui-text-muted);
  opacity: 1;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.revenue-chart[data-period="30"] :deep(text[data-ts-key^="x-tick-label"]:not(:nth-child(5n + 1 of text[data-ts-key^="x-tick-label"])):not(:nth-last-child(1 of text[data-ts-key^="x-tick-label"]))),
.revenue-chart[data-period="14"] :deep(text[data-ts-key^="x-tick-label"]:not(:nth-child(3n + 1 of text[data-ts-key^="x-tick-label"])):not(:nth-last-child(1 of text[data-ts-key^="x-tick-label"]))) {
  visibility: hidden;
}
</style>
