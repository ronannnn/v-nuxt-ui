<script setup lang="ts">
import type { NavigationMenuItem, TableColumn } from '@nuxt/ui'
import type { ShallowRef } from 'vue'
import { rowsToCSV } from '#v/infra/query'
import type { DemoRow } from '../../shared/resources'

definePageMeta({ layout: 'examples' })

const headerActionsEl = inject<ShallowRef<HTMLElement | null>>('v-demo-header-actions-el', shallowRef(null))

const { text, number } = useLibraryLocale()
const source = useWorkspace().resource('orders')
const users = useWorkspace().resource('users')
const inbound = useInboundOrders()
const toast = useToast()

const dashboardMode = ref<'analytics' | 'workbench'>('analytics')
const modeNavItems = computed<NavigationMenuItem[]>(() => [
  { label: text('经营分析', 'Analytics'), icon: 'i-lucide-chart-spline', active: dashboardMode.value === 'analytics', onSelect: () => {
    dashboardMode.value = 'analytics'
  } },
  { label: text('个人工作台', 'Workbench'), icon: 'i-lucide-layout-list', active: dashboardMode.value === 'workbench', onSelect: () => {
    dashboardMode.value = 'workbench'
  } }
])

const period = ref<'7' | '14' | '30' | 'year'>('30')
const selectedRegion = ref<'all' | 'east' | 'south' | 'north' | 'west'>('all')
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

const pending = ref(true)
const error = ref('')
const overview = ref({ revenue: 0, orders: 0, users: 0, regions: 4 })
const recent = ref<DemoRow[]>([])
const distribution = ref<Record<string, any>[]>([])

const regionMeta: Record<'east' | 'south' | 'north' | 'west', [string, string]> = {
  east: ['华东', 'East'],
  south: ['华南', 'South'],
  north: ['华北', 'North'],
  west: ['西部', 'West']
}

const regionPills = computed(() => [
  { label: text('全部区域', 'All regions'), value: 'all' },
  { label: text('华东', 'East'), value: 'east' },
  { label: text('华南', 'South'), value: 'south' },
  { label: text('华北', 'North'), value: 'north' },
  { label: text('西部', 'West'), value: 'west' }
])

function buildBaseFilter() {
  const start = period.value === '7'
    ? '2026-11-05'
    : period.value === '14'
      ? '2026-11-03'
      : '2026-11-01'
  const dateFilter = { field: 'createdAt', op: 'gte' as const, value: start }
  if (selectedRegion.value === 'all') return dateFilter
  return {
    and: [
      dateFilter,
      { field: 'region', op: 'eq' as const, value: selectedRegion.value }
    ]
  }
}

async function load() {
  pending.value = true
  error.value = ''
  try {
    const filter = buildBaseFilter()
    const [summary, members, orders, regions] = await Promise.all([
      source.aggregate({
        filter,
        metrics: [
          { name: 'revenue', op: 'sum', field: 'amount' },
          { name: 'orders', op: 'count' }
        ]
      }),
      users.query({ page: { size: 1 }, includeTotal: true }),
      source.query({
        filter,
        sort: [{ field: 'createdAt', direction: 'desc' }],
        page: { size: 6 },
        includeTotal: true
      }),
      source.aggregate({
        filter,
        groupBy: ['region'],
        metrics: [{ name: 'amount', op: 'sum', field: 'amount' }]
      })
    ])
    overview.value = {
      revenue: Number(summary.items[0]?.revenue ?? 0),
      orders: Number(summary.items[0]?.orders ?? 0),
      users: members.total ?? 0,
      regions: regions.items.length
    }
    recent.value = orders.items
    distribution.value = regions.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pending.value = false
  }
}

watch([period, selectedRegion], () => {
  selectedPointKey.value = null
  void load()
})
onMounted(load)

const currency = (value: number) => number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
const compactCurrency = (value: number) => number(value, { notation: 'compact' })

const seriesDataset = computed(() => {
  if (period.value === 'year') {
    const scale = selectedRegion.value === 'all' ? 1 : 0.28
    const baseRev = [42, 58, 51, 76, 68, 93, 87, 112, 104, 138, 126, 152]
    const baseCost = [28, 34, 32, 41, 38, 49, 48, 56, 54, 65, 60, 69]
    return baseRev.map((rev, i) => {
      const revenue = Math.round(rev * 1000 * scale)
      const cost = Math.round(baseCost[i]! * 1000 * scale)
      const profit = Math.max(0, revenue - cost)
      const margin = revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0
      return {
        label: text(
          `${i + 1}月`,
          new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(2026, i, 1))
        ),
        revenue,
        cost,
        profit,
        margin,
        orders: Math.max(1, Math.round((overview.value.orders || 48) * (0.06 + (i % 4) * 0.015)))
      }
    })
  }

  const days = Number(period.value)
  const baseTotal = overview.value.revenue > 0 ? overview.value.revenue : (selectedRegion.value === 'all' ? 6095232 : 1520000)
  const totalOrders = overview.value.orders > 0 ? overview.value.orders : 128
  return Array.from({ length: days }, (_, i) => {
    const wave = 0.72 + (i / Math.max(1, days)) * 0.36 + Math.sin(i * 0.65) * 0.16
    const revenue = Math.round((baseTotal / days) * wave)
    const costRatio = 0.44 + Math.cos(i * 0.5) * 0.05
    const cost = Math.round(revenue * costRatio)
    const profit = Math.max(0, revenue - cost)
    const margin = revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0
    const ordersCount = Math.max(1, Math.round((totalOrders / days) * (0.75 + Math.sin(i * 0.8) * 0.25)))
    return {
      label: text(`第${i + 1}天`, `D${i + 1}`),
      revenue,
      cost,
      profit,
      margin,
      orders: ordersCount
    }
  })
})

const totalSimulatedRevenue = computed(() => seriesDataset.value.reduce((sum, r) => sum + r.revenue, 0))
const totalSimulatedCost = computed(() => seriesDataset.value.reduce((sum, r) => sum + r.cost, 0))
const totalSimulatedProfit = computed(() => Math.max(0, totalSimulatedRevenue.value - totalSimulatedCost.value))
const avgMargin = computed(() =>
  totalSimulatedRevenue.value > 0
    ? ((totalSimulatedProfit.value / totalSimulatedRevenue.value) * 100).toFixed(1)
    : '0.0'
)
const avgOrderValue = computed(() =>
  overview.value.orders > 0 ? Math.round(overview.value.revenue / overview.value.orders) : 0
)

const sparklineTail = computed(() => seriesDataset.value.slice(-12))
const kpiSparkRevenue = computed(() => [{ key: 'revenue' as const, label: text('收入', 'Revenue'), color: 'primary' }])
const kpiSparkProfit = computed(() => [{ key: 'profit' as const, label: text('净利', 'Profit'), color: 'success' }])
const kpiSparkOrders = computed(() => [{ key: 'orders' as const, label: text('订单', 'Orders'), color: 'info' }])

const teamGrowthSpark = computed(() => [
  { idx: '1', members: Math.max(8, Math.round(overview.value.users * 0.65)) },
  { idx: '2', members: Math.max(12, Math.round(overview.value.users * 0.72)) },
  { idx: '3', members: Math.max(16, Math.round(overview.value.users * 0.81)) },
  { idx: '4', members: Math.max(20, Math.round(overview.value.users * 0.88)) },
  { idx: '5', members: Math.max(24, Math.round(overview.value.users * 0.94)) },
  { idx: '6', members: Math.max(28, overview.value.users) }
])
const kpiSparkTeam = computed(() => [{ key: 'members' as const, label: text('成员', 'Members'), color: 'warning' }])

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
    ? seriesDataset.value.find(row => row.label === selectedPointKey.value) ?? null
    : null
)

function handleMainChartSelect(point: { datum?: Record<string, any> } | null) {
  const key = point?.datum?.x ? String(point.datum.x) : null
  selectedPointKey.value = key && key === selectedPointKey.value ? null : key
}

function resolveRowMargin(label?: string) {
  if (!label) return null
  const found = seriesDataset.value.find(item => item.label === label)
  return found ? `${found.margin}%` : null
}

const regionDonutData = computed(() =>
  distribution.value
    .map((row) => {
      const code = row.region as keyof typeof regionMeta
      const pair = regionMeta[code]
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
  if (distributionMode.value === 'region' && sliceCode && sliceCode in regionMeta) {
    const regionKey = sliceCode as Exclude<typeof selectedRegion.value, 'all'>
    selectedRegion.value = selectedRegion.value === regionKey ? 'all' : regionKey
  }
}

function exportAnalyticsCsv() {
  if (!seriesDataset.value.length) return
  const csv = rowsToCSV(
    seriesDataset.value.map(row => ({
      period: row.label,
      revenue: row.revenue,
      cost: row.cost,
      profit: row.profit,
      marginPct: `${row.margin}%`
    })),
    ['period', 'revenue', 'cost', 'profit', 'marginPct'],
    [
      text('周期', 'Period'),
      text('业务收入', 'Revenue'),
      text('成本', 'Cost'),
      text('净利', 'Profit'),
      text('毛利率', 'Margin')
    ]
  )
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `analytics-${period.value}-${selectedRegion.value}.csv`
  link.click()
  URL.revokeObjectURL(url)
  toast.add({ title: text('经营趋势报表已导出 CSV', 'Analytics exported to CSV'), color: 'success' })
}

const todoItems = useState<Array<{ id: string, title: [string, string], meta: [string, string], priority: 'high' | 'medium', done: boolean, to?: string }>>(
  'v-demo-workbench-todos',
  () => [
    { id: 't-1', title: ['复核冷链入库质检放行单', 'Review cold-chain QC putaway'], meta: ['INB-20261206-002 · 上海嘉定仓', 'INB-20261206-002 · Shanghai Cold Dock'], priority: 'high', done: false, to: '/examples/inbound' },
    { id: 't-2', title: ['审批研发中心新增导出权限申请', 'Approve engineering member export grant'], meta: ['策略：研发中心导出成员按钮', 'Policy: Engineering export'], priority: 'high', done: false, to: '/examples/manage/grants' },
    { id: 't-3', title: ['核对进口设备报关净重差异', 'Verify import declaration net weight'], meta: ['预录入号：DEC-20261206-009', 'Pre-entry: DEC-20261206-009'], priority: 'medium', done: false, to: '/examples/components?tab=customs' }
  ]
)

function completeTodo(item: typeof todoItems.value[number], action: 'approve' | 'reject') {
  item.done = true
  toast.add({
    title: action === 'approve' ? text('已审批通过', 'Approved') : text('已退回处理', 'Returned'),
    description: text(...item.title),
    color: action === 'approve' ? 'success' : 'neutral'
  })
}

const quarterlyData = computed(() => {
  const scale = selectedRegion.value === 'all' ? 1 : 0.28
  const rows = [
    { quarter: text('Q1 第一季度', 'Q1'), revenue: 151000, cost: 94000 },
    { quarter: text('Q2 第二季度', 'Q2'), revenue: 237000, cost: 128000 },
    { quarter: text('Q3 第三季度', 'Q3'), revenue: 303000, cost: 157000 },
    { quarter: text('Q4 第四季(预估)', 'Q4 (Est.)'), revenue: 416000, cost: 189000 }
  ]
  return rows.map((row) => {
    const revenue = Math.round(row.revenue * scale)
    const cost = Math.round(row.cost * scale)
    return {
      quarter: row.quarter,
      revenue,
      cost,
      profit: Math.max(0, revenue - cost)
    }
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

const dataTableColumns = computed<TableColumn<typeof seriesDataset.value[number]>[]>(() => [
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

const shortcuts = computed(() => [
  { label: text('国际货代订单', 'Freight orders'), desc: text('进出口复杂表格、泳道图与大单据', 'Import/export tables, flows & forms'), icon: 'i-lucide-ship', to: '/examples/freight/import' },
  { label: text('组织与成员', 'Organization & members'), desc: text('部门架构与人员台账', 'Departments & roster'), icon: 'i-lucide-building-2', to: '/examples/manage/organization' },
  { label: text('权限策略', 'Policies'), desc: text('7 层访问控制与规则树', '7-layer RBAC engine'), icon: 'i-lucide-shield-check', to: '/examples/manage/policies' },
  { label: text('异常状态页', 'Status pages'), desc: text('403 / 404 / 500 及空状态规范', '403 / 404 / 500 templates'), icon: 'i-lucide-triangle-alert', to: '/examples/status' },
  { label: text('海关报关单', 'Customs declaration'), desc: text('大型进出口申报表单', 'Enterprise declaration form'), icon: 'i-lucide-ship', to: '/examples/components?tab=customs' },
  { label: text('入库订单', 'Inbound orders'), desc: text('独立新页新建与编辑', 'Full-page create & edit'), icon: 'i-lucide-warehouse', to: '/examples/inbound' }
])

const pageActive = ref(true)
onActivated(() => {
  pageActive.value = true
})
onDeactivated(() => {
  pageActive.value = false
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <ProPageToolbar :items="modeNavItems" wrap>
      <template v-if="dashboardMode === 'analytics'">
        <div class="hidden h-4 w-px bg-default sm:block" />

        <USelect
          v-model="period"
          size="sm"
          color="neutral"
          variant="soft"
          :ui="{ base: 'ps-8', leading: 'ps-2', leadingIcon: 'size-4 text-primary' }"
          :items="[
            { label: text('最近 7 天', 'Last 7 days'), value: '7' },
            { label: text('最近 14 天', 'Last 14 days'), value: '14' },
            { label: text('最近 30 天', 'Last 30 days'), value: '30' },
            { label: text('全年 12 个月', 'Full year (12M)'), value: 'year' }
          ]"
          icon="i-lucide-calendar-days"
          :aria-label="text('统计范围', 'Reporting period')"
        />

        <div class="hidden h-4 w-px bg-default sm:block" />

        <div class="flex flex-wrap items-center gap-1" role="group" :aria-label="text('区域筛选', 'Region filter')">
          <UButton
            v-for="pill in regionPills"
            :key="pill.value"
            size="xs"
            :color="selectedRegion === pill.value ? 'primary' : 'neutral'"
            :variant="selectedRegion === pill.value ? 'soft' : 'ghost'"
            :label="pill.label"
            @click="selectedRegion = pill.value as typeof selectedRegion"
          />
        </div>
      </template>

      <template #right>
        <UButton
          v-if="dashboardMode === 'analytics'"
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-download"
          :label="text('导出 CSV', 'Export CSV')"
          @click="exportAnalyticsCsv"
        />
        <UButton
          v-else
          to="/examples/inbound/new"
          size="xs"
          color="primary"
          icon="i-lucide-file-plus-2"
          :label="text('新建入库单', 'New inbound')"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          :label="text('刷新数据', 'Refresh')"
          @click="load"
        />
      </template>
    </ProPageToolbar>

    <Teleport v-if="pageActive && headerActionsEl" :to="headerActionsEl">
      <UButton
        to="/examples/freight/import"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-up-right"
        :label="text('查看货代订单', 'Explore freight orders')"
      />
    </Teleport>

    <ProScrollArea
      class="min-h-0 flex-1"
      viewport-class="bg-muted/25 [&>div]:!flex [&>div]:min-h-full [&>div]:flex-col"
      :enable-horizontal="false"
    >
      <!-- Workbench View -->
      <div
        v-if="dashboardMode === 'workbench'"
        class="dashboard-page flex-1 bg-muted/25"
      >
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-default bg-default px-5 py-4 sm:px-6">
          <div class="flex items-center gap-3.5">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <UIcon name="i-lucide-sparkles" class="size-5" />
            </span>
            <div>
              <h2 class="text-sm font-semibold text-highlighted sm:text-base">
                {{ text('下午好，欢迎回到运营与权限工作台', 'Good afternoon, welcome to your operations workbench') }}
              </h2>
              <p class="mt-0.5 text-xs text-muted">
                {{ text(`当前待办 ${todoItems.filter(t => !t.done).length} 项 · 入库作业 ${inbound.orders.value.length} 单 · 实时订单 ${overview.orders} 笔`, `${todoItems.filter(t => !t.done).length} pending tasks · ${inbound.orders.value.length} inbound orders · ${overview.orders} live orders`) }}
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              to="/examples/inbound/new"
              size="xs"
              color="primary"
              icon="i-lucide-file-plus-2"
              :label="text('新建入库单', 'New inbound')"
            />
            <UButton
              to="/examples/manage/grants"
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-shield-check"
              :label="text('授权管理', 'Access grants')"
            />
          </div>
        </div>

        <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div class="space-y-5">
            <ProAnalyticsPanel
              :title="text('我的待办审批', 'Pending approvals')"
              :description="text('支持直接审批通过或退回，实时更新待办计数。', 'Approve or return items inline.')"
            >
              <div class="divide-y divide-default border-t border-default">
                <div
                  v-for="item in todoItems"
                  :key="item.id"
                  class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6"
                  :class="item.done && 'opacity-50'"
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <UBadge
                        :label="item.done ? text('已处理', 'Done') : (item.priority === 'high' ? text('紧急', 'Urgent') : text('常规', 'Normal'))"
                        :color="item.done ? 'neutral' : (item.priority === 'high' ? 'warning' : 'info')"
                        variant="subtle"
                        size="xs"
                      />
                      <NuxtLink
                        v-if="item.to"
                        :to="item.to"
                        class="truncate text-sm font-medium text-highlighted hover:text-primary hover:underline"
                      >
                        {{ text(...item.title) }}
                      </NuxtLink>
                      <span v-else class="truncate text-sm font-medium text-highlighted">{{ text(...item.title) }}</span>
                    </div>
                    <p class="mt-0.5 text-xs text-muted">
                      {{ text(...item.meta) }}
                    </p>
                  </div>
                  <div
                    v-if="!item.done"
                    class="flex shrink-0 items-center gap-1.5"
                  >
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="outline"
                      :label="text('退回', 'Return')"
                      @click="completeTodo(item, 'reject')"
                    />
                    <UButton
                      size="xs"
                      color="primary"
                      :label="text('通过', 'Approve')"
                      @click="completeTodo(item, 'approve')"
                    />
                  </div>
                </div>
              </div>
            </ProAnalyticsPanel>

            <ProAnalyticsPanel
              :title="text('最近入库作业单', 'Recent inbound orders')"
              :description="text('点击单号直接在独立新页签中打开编辑。', 'Click any order to edit in a dedicated tab.')"
            >
              <template #actions>
                <UButton
                  to="/examples/inbound"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  trailing-icon="i-lucide-arrow-up-right"
                  :label="text('全部入库单', 'All inbound')"
                />
              </template>
              <div class="divide-y divide-default border-t border-default">
                <NuxtLink
                  v-for="ord in inbound.orders.value.slice(0, 4)"
                  :key="ord.id"
                  :to="`/examples/inbound/${ord.id}`"
                  class="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 sm:px-6"
                >
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs font-semibold text-primary">{{ ord.inboundNo }}</span>
                      <UBadge
                        :label="ord.dockCode"
                        color="neutral"
                        variant="outline"
                        size="xs"
                      />
                    </div>
                    <p class="mt-0.5 truncate text-xs text-muted">
                      {{ ord.warehouse }} · {{ ord.supplierName }}
                    </p>
                  </div>
                  <div class="text-end text-xs tabular-nums">
                    <span class="font-semibold text-highlighted">{{ ord.receivedQty }}/{{ ord.expectedQty }}</span>
                    <span class="block text-[11px] text-dimmed">{{ ord.updatedAt }}</span>
                  </div>
                </NuxtLink>
              </div>
            </ProAnalyticsPanel>
          </div>

          <ProAnalyticsPanel :title="text('工作区快捷入口', 'Quick navigation')">
            <nav :aria-label="text('工作区快捷入口', 'Workspace shortcuts')" class="divide-y divide-default border-t border-default">
              <NuxtLink
                v-for="item in shortcuts"
                :key="item.to"
                :to="item.to"
                class="group flex items-center gap-3 px-5 py-3 hover:bg-muted/50 sm:px-6"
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

      <div v-else class="dashboard-page flex-1 bg-muted/25">
        <UAlert
          v-if="error"
          color="error"
          :title="error"
          :actions="[{ label: text('重试', 'Retry'), onClick: load }]"
        />

        <!-- Row 1: Integrated 4-column KPI strip with UChart sparklines -->
        <div class="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-default bg-(--ui-border) sm:grid-cols-2 xl:grid-cols-4 [&>section]:bg-default">
          <section class="flex flex-col justify-between gap-3 px-5 py-4 sm:px-6">
            <div class="flex items-center justify-between gap-2 text-xs text-muted">
              <span class="font-medium">{{ text('业务总收入', 'Total revenue') }}</span>
              <UIcon name="i-lucide-wallet" class="size-4 text-primary" />
            </div>
            <div class="flex items-end justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-xl font-semibold tracking-tight text-highlighted tabular-nums">
                  {{ pending ? '—' : currency(overview.revenue) }}
                </p>
                <p class="mt-1 text-xs text-muted tabular-nums">
                  {{ selectedRegion === 'all' ? text('全区域实绩汇总', 'All regions live total') : `${text(...regionMeta[selectedRegion])} · ${text('实时筛选', 'Filtered')}` }}
                </p>
              </div>
              <div class="w-18 shrink-0">
                <UChart
                  v-if="!pending && sparklineTail.length"
                  type="area"
                  curve="monotone"
                  :data="sparklineTail"
                  index="label"
                  :categories="kpiSparkRevenue"
                  :height="44"
                  :grid="false"
                  :x-axis="false"
                  :y-axis="false"
                  :legend="false"
                  :tooltip="false"
                />
              </div>
            </div>
          </section>

          <section class="flex flex-col justify-between gap-3 px-5 py-4 sm:px-6">
            <div class="flex items-center justify-between gap-2 text-xs text-muted">
              <span class="font-medium">{{ text('模拟净毛利', 'Simulated net profit') }}</span>
              <UBadge
                color="success"
                variant="soft"
                size="xs"
                class="tabular-nums"
              >
                {{ text('毛利率', 'Margin') }} {{ avgMargin }}%
              </UBadge>
            </div>
            <div class="flex items-end justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-xl font-semibold tracking-tight text-highlighted tabular-nums">
                  {{ pending ? '—' : currency(totalSimulatedProfit) }}
                </p>
                <p class="mt-1 text-xs text-muted tabular-nums">
                  {{ text('模拟成本模型估算', 'Simulated cost model') }}
                </p>
              </div>
              <div class="w-18 shrink-0">
                <UChart
                  v-if="!pending && sparklineTail.length"
                  type="area"
                  curve="monotone"
                  :data="sparklineTail"
                  index="label"
                  :categories="kpiSparkProfit"
                  :height="44"
                  :grid="false"
                  :x-axis="false"
                  :y-axis="false"
                  :legend="false"
                  :tooltip="false"
                />
              </div>
            </div>
          </section>

          <section class="flex flex-col justify-between gap-3 px-5 py-4 sm:px-6">
            <div class="flex items-center justify-between gap-2 text-xs text-muted">
              <span class="font-medium">{{ text('业务订单量', 'Business orders') }}</span>
              <UIcon name="i-lucide-shopping-bag" class="size-4 text-info" />
            </div>
            <div class="flex items-end justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-xl font-semibold tracking-tight text-highlighted tabular-nums">
                  {{ pending ? '—' : number(overview.orders) }}
                </p>
                <p class="mt-1 text-xs text-muted tabular-nums">
                  {{ text('客单均额', 'Avg') }} {{ pending ? '—' : currency(avgOrderValue) }}
                </p>
              </div>
              <div class="w-18 shrink-0">
                <UChart
                  v-if="!pending && sparklineTail.length"
                  type="bar"
                  :data="sparklineTail"
                  index="label"
                  :categories="kpiSparkOrders"
                  :height="44"
                  :grid="false"
                  :x-axis="false"
                  :y-axis="false"
                  :legend="false"
                  :tooltip="false"
                />
              </div>
            </div>
          </section>

          <section class="flex flex-col justify-between gap-3 px-5 py-4 sm:px-6">
            <div class="flex items-center justify-between gap-2 text-xs text-muted">
              <span class="font-medium">{{ text('团队成员与区域', 'Members & regions') }}</span>
              <UBadge
                color="neutral"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              >
                {{ overview.regions }} {{ text('区域活跃', 'regions') }}
              </UBadge>
            </div>
            <div class="flex items-end justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-xl font-semibold tracking-tight text-highlighted tabular-nums">
                  {{ pending ? '—' : number(overview.users) }}
                </p>
                <p class="mt-1 text-xs text-muted">
                  {{ text('组织台账在册人员', 'Registered members') }}
                </p>
              </div>
              <div class="w-24 shrink-0">
                <UChart
                  v-if="!pending"
                  type="bar"
                  :data="teamGrowthSpark"
                  index="idx"
                  :categories="kpiSparkTeam"
                  :height="44"
                  :grid="false"
                  :x-axis="false"
                  :y-axis="false"
                  :legend="false"
                  :tooltip="false"
                />
              </div>
            </div>
          </section>
        </div>

        <!-- Row 2: Hero Multi-Series Chart + Donut Distribution -->
        <div class="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <ProAnalyticsPanel
            :title="text('收入、成本与净利分析（模拟演示）', 'Revenue, cost & net profit (simulated)')"
            :description="text('支持多系列过滤、图表形态与曲线切换、键盘方向键探索及点击锁点下钻。', 'Interactive series toggles, chart modes, curve types, keyboard navigation and point inspection.')"
          >
            <template #actions>
              <div class="flex flex-wrap items-center gap-2">
                <UToggleGroup
                  :model-value="chartType"
                  :items="chartTypeItems"
                  size="xs"
                  color="neutral"
                  active-color="neutral"
                  active-variant="outline"
                  class="gap-0.5 rounded-md bg-muted p-0.5"
                  :aria-label="text('图表类型', 'Chart type')"
                  @update:model-value="setChartType"
                />

                <UToggleGroup
                  v-if="chartType !== 'bar'"
                  :model-value="curve"
                  :items="curveItems"
                  size="xs"
                  color="neutral"
                  active-color="neutral"
                  active-variant="outline"
                  class="hidden gap-0.5 rounded-md bg-muted p-0.5 sm:inline-flex"
                  :aria-label="text('曲线插值', 'Curve interpolation')"
                  @update:model-value="setCurve"
                />

                <USwitch
                  v-if="chartType !== 'line'"
                  v-model="stacked"
                  :label="text('堆叠', 'Stacked')"
                  size="xs"
                />
                <USwitch
                  v-else
                  v-model="points"
                  :label="text('节点', 'Points')"
                  size="xs"
                />
              </div>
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
            <template #actions>
              <UButton
                to="/examples/freight/import"
                color="neutral"
                variant="ghost"
                size="xs"
                trailing-icon="i-lucide-arrow-up-right"
                :label="text('查看货代订单', 'Freight orders')"
              />
            </template>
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
    </ProScrollArea>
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
