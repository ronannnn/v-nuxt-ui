<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { rowsToCSV } from '#v/infra/query'
import type { DemoRow } from '../../shared/resources'

definePageMeta({ layout: 'examples' })

const { text } = useLibraryLocale()
const source = useWorkspace().resource('orders')
const users = useWorkspace().resource('users')
const { importOrders } = useFreightOrders()
const toast = useToast()

const dashboardMode = ref<'analytics' | 'workbench'>('analytics')
const modeNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: text('经营分析', 'Analytics'),
    icon: 'i-lucide-chart-spline',
    active: dashboardMode.value === 'analytics',
    onSelect: () => {
      dashboardMode.value = 'analytics'
    }
  },
  {
    label: text('个人工作台', 'Workbench'),
    icon: 'i-lucide-layout-list',
    active: dashboardMode.value === 'workbench',
    onSelect: () => {
      dashboardMode.value = 'workbench'
    }
  }
])

const period = ref<'7' | '14' | '30' | 'year'>('30')
const selectedRegion = ref<'all' | 'east' | 'south' | 'north' | 'west'>('all')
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
  void load()
})
onMounted(load)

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
    { id: 't-1', title: ['跟进进口箱5海关查验移箱放行', 'Follow up import container #5 customs inspection'], meta: ['IM-2612-0188 · 宁波北仑二期港区', 'IM-2612-0188 · Ningbo Beilun Terminal'], priority: 'high', done: false, to: '/examples/components?tab=table' },
    { id: 't-2', title: ['审批研发中心新增导出权限申请', 'Approve engineering member export grant'], meta: ['策略：研发中心导出成员按钮', 'Policy: Engineering export'], priority: 'high', done: false, to: '/examples/manage/grants' },
    { id: 't-3', title: ['核对进口设备报关净重差异', 'Verify import declaration net weight'], meta: ['预录入号：DEC-20261206-009', 'Pre-entry: DEC-20261206-009'], priority: 'medium', done: false, to: '/examples/components?tab=forms' }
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

const shortcuts = computed(() => [
  { label: text('复杂表格（进口货代）', 'Complex table (Import freight)'), desc: text('进口货代订单、多标签展开与流程轨', 'Import freight orders, expansion & flow'), icon: 'i-lucide-table-2', to: '/examples/components?tab=table' },
  { label: text('复杂表单（海关报关单）', 'Complex forms (Customs)'), desc: text('大型进出口申报表单与分步向导', 'Enterprise declaration & step wizard'), icon: 'i-lucide-file-spreadsheet', to: '/examples/components?tab=forms' },
  { label: text('复杂设置控制台', 'Settings console'), desc: text('个人偏好、邮件通知与安全令牌', 'Profile, workspace mail & security'), icon: 'i-lucide-sliders-horizontal', to: '/examples/components?tab=settings' },
  { label: text('异常状态页', 'Status pages'), desc: text('403 / 404 / 500 及空状态规范', '403 / 404 / 500 templates'), icon: 'i-lucide-triangle-alert', to: '/examples/components?tab=status' },
  { label: text('登录页面', 'Login page'), desc: text('Nuxt UI 居中企业卡片与 SSO 登录', 'Enterprise centered card & SSO auth'), icon: 'i-lucide-log-in', to: '/examples/components?tab=login' },
  { label: text('组织与成员', 'Organization & members'), desc: text('部门架构与人员台账', 'Departments & roster'), icon: 'i-lucide-building-2', to: '/examples/manage/organization' },
  { label: text('权限策略', 'Policies'), desc: text('7 层访问控制与规则树', '7-layer RBAC engine'), icon: 'i-lucide-shield-check', to: '/examples/manage/policies' }
])
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <ProPageToolbar :items="modeNavItems" wrap>
      <template #right>
        <template v-if="dashboardMode === 'analytics'">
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

          <div class="hidden h-4 w-px bg-default sm:block" />

          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            :label="text('导出 CSV', 'Export CSV')"
            @click="exportAnalyticsCsv"
          />
        </template>

        <UButton
          v-else
          to="/examples/freight/import/new"
          size="xs"
          color="primary"
          icon="i-lucide-file-plus-2"
          :label="text('新建进口货代单', 'New import order')"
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

    <ProScrollArea
      class="min-h-0 flex-1"
      viewport-class="bg-muted/25 [&>div]:!flex [&>div]:min-h-full [&>div]:flex-col"
      :enable-horizontal="false"
    >
      <DashboardWorkbenchView
        v-if="dashboardMode === 'workbench'"
        :todo-items="todoItems"
        :import-orders="importOrders"
        :live-order-count="overview.orders"
        :shortcuts="shortcuts"
        @complete-todo="completeTodo"
      />

      <DashboardAnalyticsView
        v-else
        v-model:selected-region="selectedRegion"
        :period="period"
        :pending="pending"
        :error="error"
        :overview="overview"
        :recent="recent"
        :distribution="distribution"
        :series-dataset="seriesDataset"
        :region-meta="regionMeta"
        :shortcuts="shortcuts"
        @retry="load"
      />
    </ProScrollArea>
  </div>
</template>
