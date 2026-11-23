<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import AnalyticsPanel from '#v/components/dashboard/AnalyticsPanel.vue'
import BreakdownList from '#v/components/dashboard/BreakdownList.vue'
import type { DemoRow } from '../../shared/resources'

definePageMeta({ layout: 'examples' })
const { text, number } = useLibraryLocale()
const period = ref('30')
const source = useWorkspace().resource('orders')
const users = useWorkspace().resource('users')
const pending = ref(true)
const error = ref('')
const overview = ref({ revenue: 0, orders: 0, users: 0, active: 0 })
const recent = ref<DemoRow[]>([])
const distribution = ref<Record<string, any>[]>([])
async function load() {
  pending.value = true
  error.value = ''
  try {
    const start
      = period.value === '7'
        ? '2026-11-05'
        : period.value === '14'
          ? '2026-11-03'
          : '2026-11-01'
    const filter = { field: 'createdAt', op: 'gte' as const, value: start }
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
        page: { size: 5 },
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
      active: orders.items.filter(r => r.status === 'active').length
    }
    recent.value = orders.items
    distribution.value = regions.items
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    pending.value = false
  }
}
watch(period, load)
onMounted(load)
const revenueData = computed(() => {
  const days = Number(period.value)
  return Array.from({ length: days }, (_, i) => ({
    day: `${i + 1}`,
    revenue: Math.round(
      (overview.value.revenue / days) * (0.65 + i / days * 0.4 + Math.sin(i * 0.7) * 0.18)
    ),
    target: Math.round(overview.value.revenue / days)
  }))
})
const chartCategories = computed(() => [{ key: 'revenue' as const, label: text('业务收入', 'Revenue'), color: 'primary' }])
const regions: Record<string, [string, string]> = {
  east: ['华东', 'East'],
  south: ['华南', 'South'],
  north: ['华北', 'North'],
  west: ['西部', 'West']
}
const donut = computed(() =>
  distribution.value.map(row => ({
    region: text(...regions[row.region]!),
    amount: row.amount
  }))
)
const chartType = ref<'bar' | 'area' | 'line'>('bar')
const chartViews = computed(() => [
  { 'value': 'bar', 'icon': 'i-lucide-chart-column', 'aria-label': text('柱状图', 'Bar chart'), 'title': text('柱状图', 'Bar chart') },
  { 'value': 'area', 'icon': 'i-lucide-chart-area', 'aria-label': text('面积图', 'Area chart'), 'title': text('面积图', 'Area chart') },
  { 'value': 'line', 'icon': 'i-lucide-chart-line', 'aria-label': text('折线图', 'Line chart'), 'title': text('折线图', 'Line chart') }
])
function selectChartType(value: unknown) {
  if (value === 'bar' || value === 'area' || value === 'line') chartType.value = value
}
const regionColors = ['var(--ui-primary)', 'var(--ui-info)', 'var(--ui-warning)', 'var(--ui-text-highlighted)']
const regionRows = computed(() => donut.value.map((item, i) => ({ label: item.region, value: Number(item.amount), color: regionColors[i % regionColors.length] })).sort((a, b) => b.value - a.value))
const currency = (value: number) => number(value, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
const shortcuts = computed(() => [
  { label: text('团队成员', 'Team members'), icon: 'i-lucide-users', to: '/examples/manage/users' },
  { label: text('订单管理', 'Orders'), icon: 'i-lucide-shopping-bag', to: '/examples/manage/orders' },
  { label: text('表单与组件', 'Forms & components'), icon: 'i-lucide-blocks', to: '/examples/components' },
  { label: text('系统设置', 'Settings'), icon: 'i-lucide-sliders-horizontal', to: '/examples/settings' }
])
const columns = computed<TableColumn<DemoRow>[]>(() => [
  { accessorKey: 'title', header: text('订单', 'Order') },
  { accessorKey: 'customer', header: text('客户', 'Customer') },
  { accessorKey: 'status', header: text('状态', 'Status') },
  { accessorKey: 'amount', header: text('金额', 'Amount'), meta: { class: { th: 'text-end', td: 'text-end' } } }
])
</script>

<template>
  <div class="flex flex-1 flex-col">
    <UDashboardToolbar class="sticky top-0 z-10 shrink-0 bg-default" :ui="{ root: 'px-4 sm:px-4' }">
      <template #left>
        <USelect
          v-model="period"
          size="sm"
          color="neutral"
          variant="ghost"
          :ui="{ base: 'ps-7', leading: '-start-px ps-0', leadingIcon: 'size-4.5' }"
          :items="[
            { label: text('最近 7 天', 'Last 7 days'), value: '7' },
            { label: text('最近 14 天', 'Last 14 days'), value: '14' },
            { label: text('最近 30 天', 'Last 30 days'), value: '30' }
          ]"
          icon="i-lucide-calendar-days"
          :aria-label="text('统计范围', 'Reporting period')"
        />
      </template>
    </UDashboardToolbar>
    <div class="dashboard-page flex-1 bg-muted/25">
      <Teleport defer to="#workspace-header-actions">
        <UButton
          to="/examples/manage/orders"
          size="sm"
          variant="soft"
          icon="i-lucide-arrow-up-right"
          :label="text('查看业务数据', 'Explore data')"
        />
      </Teleport>
      <UAlert
        v-if="error"
        color="error"
        :title="error"
        :actions="[{ label: text('重试', 'Retry'), onClick: load }]"
      />
      <div class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-default bg-(--ui-border) xl:grid-cols-4 [&>section]:bg-default">
        <ProStatCard
          integrated
          :label="text('业务总收入', 'Total revenue')"
          :value="pending ? '—' : currency(overview.revenue)"
        />
        <ProStatCard
          integrated
          :label="text('业务订单', 'Orders')"
          :value="pending ? '—' : number(overview.orders)"
        />
        <ProStatCard
          integrated
          :label="text('团队成员', 'Team members')"
          :value="pending ? '—' : number(overview.users)"
        />
        <ProStatCard
          integrated
          :label="text('区域覆盖', 'Regions served')"
          :value="pending ? '—' : distribution.length"
        />
      </div>
      <div class="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <AnalyticsPanel :title="text('收入趋势（模拟）', 'Revenue trend (simulated)')">
          <template #actions>
            <UToggleGroup
              :model-value="chartType"
              :items="chartViews"
              size="xs"
              color="neutral"
              active-color="neutral"
              active-variant="outline"
              class="gap-0.5 rounded-md bg-muted p-0.5"
              :ui="{ item: 'size-7 justify-center' }"
              :aria-label="text('图表类型', 'Chart type')"
              @update:model-value="selectChartType"
            />
          </template>
          <div class="px-5 pt-3 pb-5 sm:px-6">
            <USkeleton v-if="pending" class="h-[320px]" />
            <UChart
              v-else
              :type="chartType"
              :data="revenueData"
              index="day"
              :categories="chartCategories"
              class="revenue-chart"
              :data-period="period"
              curve="linear"
              :height="320"
              :format="v => number(v, { notation: 'compact' })"
              :aria-label="text('收入趋势，模拟演示数据', 'Revenue trend, illustrative data')"
            />
          </div>
        </AnalyticsPanel>
        <AnalyticsPanel :title="text('区域贡献', 'Revenue by region')">
          <USkeleton v-if="pending" class="mx-6 mb-6 h-80" />
          <template v-else>
            <UChart
              v-if="donut.length"
              type="donut"
              :data="donut"
              index="region"
              :categories="['amount']"
              :height="180"
              :thickness="16"
              :legend="false"
              :colors="['primary', 'info', 'warning', 'neutral']"
              :format="currency"
              :aria-label="text('区域收入占比', 'Regional revenue share')"
            >
              <template #center>
                <div class="text-center">
                  <p class="text-3xl font-semibold tabular-nums text-highlighted">
                    {{ distribution.length }}
                  </p><p class="mt-0.5 text-xs tabular-nums text-muted">
                    {{ text('业务区域', 'Regions') }}
                  </p>
                </div>
              </template>
            </UChart>
            <BreakdownList
              v-if="regionRows.length"
              class="px-5 pt-3 pb-5 sm:px-6"
              :items="regionRows"
              :format="v => number(v, { notation: 'compact' })"
              :label="text('区域金额排行', 'Revenue by region')"
            />
            <p v-else class="px-6 py-16 text-center text-sm text-muted">
              {{ text('当前范围暂无区域数据', 'No regional data for this period') }}
            </p>
          </template>
        </AnalyticsPanel>
      </div>
      <div class="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <AnalyticsPanel :title="text('最新订单', 'Recent orders')">
          <template #actions>
            <UButton
              to="/examples/manage/orders"
              color="neutral"
              variant="ghost"
              size="xs"
              trailing-icon="i-lucide-arrow-up-right"
              :label="text('查看全部', 'View all')"
            />
          </template>
          <UTable
            :data="recent"
            :columns="columns"
            :loading="pending"
            :ui="{ thead: 'divide-y-0', tbody: 'divide-y-0', th: 'px-5 h-9 border-y border-default text-xs font-medium text-muted whitespace-nowrap sm:px-6', td: 'px-5 py-3 border-b border-default text-sm group-last:border-b-0 sm:px-6', tr: 'group hover:bg-muted/50' }"
          >
            <template #title-cell="{ row }">
              <p class="font-medium whitespace-nowrap text-highlighted">
                {{ row.original.title }}
              </p>
              <p class="mt-0.5 text-xs tabular-nums text-muted">
                #{{ String(row.original.id).padStart(4, "0") }}
              </p>
            </template><template #status-cell="{ row }">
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
                  row.original.status === "active"
                    ? text("已完成", "Completed")
                    : row.original.status === "pending"
                      ? text("处理中", "In progress")
                      : text("已关闭", "Closed")
                }}
              </UBadge>
            </template><template #amount-cell="{ row }">
              <span class="font-medium whitespace-nowrap tabular-nums text-highlighted">{{
                number(row.original.amount, {
                  style: "currency",
                  currency: "CNY",
                  maximumFractionDigits: 0
                })
              }}</span>
            </template>
          </UTable>
        </AnalyticsPanel>
        <AnalyticsPanel :title="text('工作区入口', 'Workspace')">
          <nav :aria-label="text('工作区快捷入口', 'Workspace shortcuts')" class="divide-y divide-default border-t border-default">
            <NuxtLink
              v-for="item in shortcuts"
              :key="item.to"
              :to="item.to"
              class="group flex items-center gap-3 px-5 py-3.5 hover:bg-muted/50 focus-visible:-outline-offset-2 focus-visible:outline-2 sm:px-6 focus-visible:outline-primary"
            >
              <UIcon :name="item.icon" class="size-4 shrink-0 text-muted" />
              <span class="min-w-0 flex-1 text-sm font-medium text-highlighted">{{ item.label }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 text-dimmed group-hover:text-default" />
            </NuxtLink>
          </nav>
        </AnalyticsPanel>
      </div>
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
