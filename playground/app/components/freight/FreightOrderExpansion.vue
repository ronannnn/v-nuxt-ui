<script setup lang="ts">
import type { FreightOrderRecord } from '../../composables/useFreightOrders'
import { buildFreightFlowData } from '../../data/freightFlowBuilders'

const props = defineProps<{ order: FreightOrderRecord }>()
const emit = defineEmits<{ edit: [order: FreightOrderRecord], history: [order: FreightOrderRecord] }>()

const { text, number, locale } = useLibraryLocale()
const activeTab = ref<'flow' | 'finance' | 'record'>('flow')

const navigation = computed(() => [
  { id: 'flow' as const, label: text('流程与时间线', 'Flow & timeline'), icon: 'i-lucide-git-branch' },
  { id: 'finance' as const, label: text('财务四线', 'Finance'), icon: 'i-lucide-landmark' },
  { id: 'record' as const, label: text('记录信息', 'Record information'), icon: 'i-lucide-history' }
].map(tab => ({
  label: tab.label,
  icon: tab.icon,
  active: activeTab.value === tab.id,
  onSelect: () => {
    activeTab.value = tab.id
  }
})))

const flowData = computed(() => buildFreightFlowData(props.order.direction, props.order.scenarioId, {
  orderNo: props.order.orderNo,
  orderStatus: props.order.orderStatus,
  customsStatus: props.order.customsStatus,
  arriveDate: props.order.arriveDate,
  etdDate: props.order.etdDate,
  totalContainers: props.order.totalContainers,
  serviceRule: props.order.serviceRule
}))

const graphTitle = computed(() =>
  props.order.direction === 'import' ? text('进口全局流程 · 时间标尺', 'Import flow & timeline') : text('出口全局流程 · 时间标尺', 'Export flow & timeline')
)

const graphSubtitle = computed(() => {
  const f = flowData.value
  const nodeCount = f.root
    ? 1 + f.lanes.reduce((sum, l) => sum + l.nodes.length, 0) + (f.gateNode ? 1 : 0) + (f.trunkNodes?.length ?? 0)
    : 0
  return text(`${nodeCount} 节点 · ${f.timeMarkers?.length ?? 0} 标尺`, `${nodeCount} nodes · ${f.timeMarkers?.length ?? 0} markers`)
})

const headerActions = computed(() => [
  { color: 'neutral' as const, icon: 'i-lucide-history', label: text('变更历史', 'History'), fn: () => emit('history', props.order) },
  { color: 'primary' as const, icon: 'i-lucide-square-pen', label: text('编辑完整业务单', 'Edit full order'), fn: () => emit('edit', props.order) }
])

const formatDateTime = (value?: string) => value
  ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

const formatCurrency = (val: number) => number(val, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })

const recordFields = computed(() => [
  { label: text('货代订单号', 'Order No.'), value: props.order.orderNo },
  { label: text('标箱 / 件重体', 'Containers / Wt'), value: `${props.order.containerNorm} · ${props.order.totalPackages} ${text('件', 'pkgs')} / ${props.order.totalGrossWeightT}T` },
  { label: text('报关单号', 'Customs Entry ID'), value: props.order.declarationNo || '—' },
  { label: text('操作员', 'Operator'), value: `${props.order.operatorName} (v${props.order.version})` },
  { label: text('创建时间', 'Created'), value: formatDateTime(props.order.createdAt) },
  { label: text('更新时间', 'Updated'), value: formatDateTime(props.order.updatedAt) }
])
</script>

<template>
  <div class="@container min-w-0 overflow-hidden whitespace-normal">
    <div class="flex min-w-0 items-center justify-between gap-2 rounded-md border border-default bg-muted px-2 in-[[data-resource-card]]:bg-muted/40">
      <UNavigationMenu
        :items="navigation"
        variant="pill"
        highlight
        class="-mb-px min-w-0 overflow-x-auto"
        :ui="{ root: 'py-1', item: 'py-0', list: 'gap-0', link: 'h-7 gap-1 px-2 py-1 text-xs after:-bottom-1', linkLeadingIcon: 'size-3.5' }"
      />
      <div class="hidden shrink-0 items-center gap-1 sm:flex">
        <UButton
          v-for="act in headerActions"
          :key="act.icon"
          size="xs"
          :color="act.color"
          variant="ghost"
          :icon="act.icon"
          :label="act.label"
          @click="act.fn"
        />
      </div>
    </div>

    <div v-if="activeTab === 'flow'" class="pt-3">
      <ProFlowLaneGraph
        :data="flowData"
        :title="graphTitle"
        :subtitle="graphSubtitle"
        compact
        @gate-click="activeTab = 'finance'"
      />
    </div>

    <section v-else-if="activeTab === 'finance'" class="mt-3 overflow-hidden rounded-(--ui-radius) border border-default bg-default">
      <header class="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2.5">
        <div class="flex items-center gap-2">
          <span class="flex size-6 items-center justify-center rounded-(--ui-radius) bg-primary/10 text-primary">
            <UIcon name="i-lucide-landmark" class="size-4" />
          </span>
          <h3 class="text-xs font-semibold text-highlighted">
            {{ text('独立财务四线与押金进度', 'Independent finance & deposit tracks') }}
          </h3>
          <UBadge
            :label="order.finance.summary"
            color="primary"
            variant="soft"
            size="xs"
          />
        </div>
        <span class="text-[11px] text-muted">
          {{ text('应收 / 应付 / 代垫 / 押金四线独立 · 与作业办结解耦', 'AR / AP / Advances / Deposits tracked independently') }}
        </span>
      </header>

      <div class="space-y-3 p-4">
        <div class="grid min-w-0 grid-cols-1 gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
          <div
            v-for="line in order.finance.lines"
            :key="line.key"
            class="min-w-0 rounded-(--ui-radius) border border-default bg-muted/20 p-3 dark:bg-elevated/40"
          >
            <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
              <UIcon :name="line.icon" class="size-3.5 shrink-0 text-primary" />
              <span class="truncate">{{ line.name }}</span>
            </div>
            <div class="mt-1.5 break-words text-sm font-semibold text-highlighted tabular-nums">
              {{ line.status }}
            </div>
            <p class="mt-1 break-words text-xs leading-4 text-muted">
              {{ line.detail }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 rounded-(--ui-radius) border border-default bg-muted/30 px-3.5 py-2.5 text-xs tabular-nums dark:bg-elevated/50">
          <div class="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span><span class="text-muted">{{ text('预计收入：', 'Est. revenue: ') }}</span><strong class="text-highlighted">{{ formatCurrency(order.finance.profit.revenue) }}</strong></span>
            <span><span class="text-muted">{{ text('预计成本：', 'Est. cost: ') }}</span><strong class="text-highlighted">{{ formatCurrency(order.finance.profit.cost) }}</strong></span>
            <span>
              <span class="text-muted">{{ text('预计毛利：', 'Est. margin: ') }}</span>
              <strong :class="order.finance.profit.margin >= 0 ? 'text-success' : 'text-error'">
                {{ formatCurrency(order.finance.profit.margin) }} ({{ order.finance.profit.ratePct }}%)
              </strong>
            </span>
          </div>
          <span class="text-[11px] text-muted">{{ text('财务锁单后允许经审批追加/冲销，不覆盖历史记录', 'Post-lock adjustments require approval without overwriting history') }}</span>
        </div>
      </div>
    </section>

    <div v-else class="mt-3 space-y-3 rounded-(--ui-radius) border border-default p-4">
      <dl class="grid gap-5 @md:grid-cols-3">
        <div v-for="field in recordFields" :key="field.label" class="flex min-w-0 flex-col gap-1">
          <dt class="text-xs leading-4 text-muted">
            {{ field.label }}
          </dt>
          <dd class="break-words text-sm font-medium leading-5 text-highlighted tabular-nums">
            {{ field.value }}
          </dd>
        </div>
      </dl>
      <div class="flex flex-wrap items-center justify-end gap-2 border-t border-default pt-3">
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-history"
          :label="text('查看完整变更历史', 'View full change history')"
          @click="emit('history', order)"
        />
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-square-pen"
          :label="text('打开独立单据编辑', 'Edit full order')"
          @click="emit('edit', order)"
        />
      </div>
    </div>
  </div>
</template>
