<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import type { ExportColumnOption, ExportFormat } from '#v/components/files/ExportModal.vue'
import type { ResourceCardView } from '#v/types'
import { rowsToCSV } from '#v/infra/query'
import {
  FREIGHT_CUSTOMS_COLORS,
  FREIGHT_ORDER_STATUS_META,
  useFreightOrders,
  type FreightDirection,
  type FreightOrderRecord,
  type FreightOrderStatus
} from '../../composables/useFreightOrders'

const props = defineProps<{ direction: FreightDirection }>()

const { text, number } = useLibraryLocale()
const toast = useToast()
const { importOrders, exportOrders, version, batchUpdateStatus, getOrderHistory, createFreightQuerySource } = useFreightOrders()

const statusFilter = ref<'all' | FreightOrderStatus>('all')
const quickFacets = ref<Record<string, any>>({})
const exportModalOpen = ref(false)
const allDirectionOrders = computed(() => props.direction === 'export' ? exportOrders.value : importOrders.value)
const source = createFreightQuerySource(props.direction, statusFilter, quickFacets)
const freightTableRef = useTemplateRef<{
  refresh: () => Promise<void>
  selectedRows: FreightOrderRecord[]
  clearSelection: () => void
}>('freightTableRef')

const selectedRows = computed<FreightOrderRecord[]>(() => freightTableRef.value?.selectedRows ?? [])
const historyOpen = ref(false)
const historyRow = ref<FreightOrderRecord | null>(null)
const historySearch = ref('')
const historyOperation = ref<'create' | 'update' | 'delete' | undefined>()
const historyVisibleCount = ref(5)

const allHistoryEntries = computed(() => historyRow.value ? getOrderHistory(props.direction, historyRow.value.id) : [])

const filteredHistoryEntries = computed(() => {
  let list = allHistoryEntries.value
  if (historyOperation.value) list = list.filter(e => e.operation === historyOperation.value)
  const q = historySearch.value.trim().toLowerCase()
  return q ? list.filter(e => JSON.stringify(e).toLowerCase().includes(q)) : list
})

const displayedHistoryEntries = computed(() => filteredHistoryEntries.value.slice(0, historyVisibleCount.value))
const historyHasMore = computed(() => displayedHistoryEntries.value.length < filteredHistoryEntries.value.length)

const historyCounts = computed(() => {
  const all = allHistoryEntries.value
  return {
    all: all.length,
    create: all.filter(e => e.operation === 'create').length,
    update: all.filter(e => e.operation === 'update').length,
    delete: all.filter(e => e.operation === 'delete').length
  }
})

function openHistory(row: FreightOrderRecord) {
  historyRow.value = row
  historySearch.value = ''
  historyOperation.value = undefined
  historyVisibleCount.value = 5
  historyOpen.value = true
}

function onHistoryQueryChange(payload: { operation?: 'create' | 'update' | 'delete', search?: string }) {
  historyOperation.value = payload.operation
  historySearch.value = payload.search ?? ''
  historyVisibleCount.value = 5
}

const isViewActive = ref(true)
let syncedVersion = version.value

watch([statusFilter, quickFacets], () => void freightTableRef.value?.refresh(), { deep: true })
watch(version, (next) => {
  if (!isViewActive.value) return
  syncedVersion = next
  void freightTableRef.value?.refresh()
})
onDeactivated(() => {
  isViewActive.value = false
})
onActivated(() => {
  isViewActive.value = true
  if (syncedVersion !== version.value) {
    syncedVersion = version.value
    void freightTableRef.value?.refresh()
  }
})

const statusFilterItems = computed(() => [
  { value: 'all', label: text('全部', 'All') },
  { value: 'in_progress', label: text('作业中', 'In progress') },
  { value: 'inspection', label: text('查验监管', 'Inspection') },
  { value: 'exception', label: text('预警阻断', 'Exception') },
  { value: 'ready', label: props.direction === 'import' ? text('可提箱', 'Ready') : text('可装船', 'Ready') },
  { value: 'completed', label: text('已办结', 'Completed') }
])

const columns = computed<TableColumn<FreightOrderRecord>[]>(() => {
  const imp = props.direction === 'import'
  return [
    { accessorKey: 'orderNo', header: text('货代订单号', 'Order No.'), size: 176 },
    { accessorKey: imp ? 'blNo' : 'bookingNo', header: imp ? text('海运提单 / 单证', 'MBL / Docs') : text('SO 订舱 / 提单', 'SO / MBL'), size: 184 },
    { accessorKey: 'customerName', header: imp ? text('客户 / 消费单位', 'Customer / Consignee') : text('客户 / 发货人', 'Customer / Shipper'), size: 204 },
    { accessorKey: 'vesselName', header: imp ? text('船名航次 / 码头', 'Vessel / Terminal') : text('船名航次 / 航线', 'Vessel / Route'), size: 196 },
    { accessorKey: 'containerNorm', header: text('标箱 / 件重体', 'Containers / Wt'), size: 164 },
    { accessorKey: imp ? 'arriveDate' : 'etdDate', header: imp ? text('到港 / 末还箱日', 'ETA / Last return') : text('ETD / 截关 / 截港', 'ETD / Cutoffs'), size: 172 },
    { accessorKey: 'customsStatus', header: text('报关 / 单证', 'Customs / Docs'), size: 152 },
    { accessorKey: 'profit', header: text('收支与毛利', 'Rev / Margin'), size: 148 },
    { accessorKey: 'orderStatus', header: text('状态', 'Status'), size: 100 }
  ]
})

const STACKED_CELL_KEYS = ['blNo', 'bookingNo', 'customerName', 'vesselName', 'containerNorm', 'arriveDate', 'etdDate'] as const
type StackedCellKey = (typeof STACKED_CELL_KEYS)[number]

const formatDateTimeShort = (iso?: string) => iso ? iso.replace('T', ' ').slice(5, 16) : '—'

function stackedCell(key: StackedCellKey, r: FreightOrderRecord): {
  top: string
  subTop?: string
  bottom: string
  mono?: boolean
  bottomMono?: boolean
  tabular?: boolean
  boldTop?: boolean
} {
  const imp = props.direction === 'import'
  if (key === 'blNo') return { top: r.blNo || '—', bottom: r.forwarderBlNo || r.customerDocsNo || '—', mono: true, bottomMono: true }
  if (key === 'bookingNo') return { top: r.bookingNo || '—', bottom: `BL: ${r.blNo || '—'}`, mono: true, bottomMono: true }
  if (key === 'customerName') return { top: r.customerName, bottom: imp ? (r.ownerUnit || '—') : (r.domesticShipper || '—') }
  if (key === 'vesselName') return { top: r.vesselName || '—', subTop: r.voyageNo, bottom: imp ? r.portZone : `${r.portOfLoading} → ${r.portOfDischarge}` }
  if (key === 'containerNorm') return { top: r.containerNorm, bottom: `${r.totalPackages} ${text('件', 'pkgs')} · ${r.totalGrossWeightT}T · ${r.totalVolumeCbm}m³`, tabular: true, boldTop: true }
  if (key === 'arriveDate') return { top: `${text('到港', 'ETA')} ${r.arriveDate ? r.arriveDate.slice(5) : '—'}`, bottom: `${text('末还', 'Ret')} ${r.lastReturnDate ? r.lastReturnDate.slice(5) : '—'}`, mono: true, bottomMono: true, tabular: true }
  return { top: `ETD ${r.etdDate ? r.etdDate.slice(5) : '—'}`, bottom: `${text('截关', 'Cut')} ${formatDateTimeShort(r.cutCustomsAt)}`, mono: true, bottomMono: true, tabular: true }
}

const opt = (zh: string, en: string, value: string) => ({ label: text(zh, en), value })
const filterChoices = computed(() => ({
  declarationType: [opt('一般贸易', 'General trade', '一般贸易'), opt('保税', 'Bonded', '保税')],
  packingMode: props.direction === 'import'
    ? [opt('全套委托', 'Full service', '全套委托'), opt('仅换单自提', 'D/O self-pickup', '仅换单自提')]
    : [opt('仓库装柜', 'Warehouse stuffing', '仓库装柜'), opt('工厂产装', 'Factory loading', '工厂产装'), opt('客户自送', 'Customer drop-off', '客户自送')],
  customsStatus: [
    opt('已接单', 'Received', '已接单'), opt('已申报', 'Declared', '已申报'), opt('待付税', 'Tax pending', '待付税'),
    opt('待查验', 'Inspection', '待查验'), opt('已审结', 'Cleared', '已审结'), opt('已放行', 'Released', '已放行')
  ],
  orderStatus: [
    opt('草稿', 'Draft', 'draft'), opt('作业中', 'In progress', 'in_progress'), opt('查验监管', 'Inspection', 'inspection'),
    opt('预警阻断', 'Exception', 'exception'), opt('可提/可装', 'Ready', 'ready'), opt('已办结', 'Completed', 'completed')
  ]
}))

function orderStatusMeta(s: FreightOrderStatus) {
  if (s === 'ready') return { label: props.direction === 'import' ? text('全箱可提', 'Ready') : text('可配载装船', 'Ready'), color: 'info' as const }
  const m = FREIGHT_ORDER_STATUS_META[s]
  return { label: text(m.zh, m.en), color: m.color }
}

const formatMoney = (val: number) => number(val, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
const cardView = computed<ResourceCardView>(() => {
  const imp = props.direction === 'import'
  return {
    defaultLayout: 'table',
    columns: 2,
    gap: 12,
    density: 'standard',
    titleField: 'orderNo',
    statusField: 'orderStatus',
    statusColor: status => orderStatusMeta(status.value as FreightOrderStatus).color,
    fields: ['customerName', 'vesselName', 'containerNorm', imp ? 'arriveDate' : 'etdDate', 'customsStatus', 'profit']
  }
})
const openCreatePage = () => void navigateTo(`/examples/freight/${props.direction}/new`)
const openEditPage = (row: FreightOrderRecord) => void navigateTo(`/examples/freight/${props.direction}/${row.id}`)

function rowMenuItems(row: FreightOrderRecord): DropdownMenuItem[] {
  return [{
    label: text('标记为已放行', 'Mark released'),
    icon: 'i-lucide-check-circle-2',
    onSelect: () => {
      batchUpdateStatus(props.direction, [row.id], 'ready', '已放行')
      toast.add({ title: text(`${row.orderNo} 已更新为海关放行`, `${row.orderNo} marked customs released`), color: 'success' })
    }
  }]
}

function batchMarkCompleted() {
  const rows = selectedRows.value
  if (!rows.length) return
  batchUpdateStatus(props.direction, rows.map(r => r.id), 'completed', '已放行')
  freightTableRef.value?.clearSelection()
  toast.add({ title: text(`已批量办结 ${rows.length} 票货代订单`, `Completed ${rows.length} freight order(s)`), color: 'success' })
}

const historyFieldLabels = computed<Record<string, string>>(() => ({
  orderNo: text('货代订单号', 'Order No.'), customerName: text('客户名称', 'Customer'), blNo: text('海运提单号', 'MBL No.'),
  bookingNo: text('SO 订舱号', 'Booking No.'), vesselName: text('船名', 'Vessel'), voyageNo: text('航次', 'Voyage'),
  declarationType: text('申报类型', 'Declaration type'), packingMode: text('服务/装柜方式', 'Service mode'),
  declarationNo: text('报关单号', 'Declaration No.'), customsStatus: text('报关状态', 'Customs status'),
  docStatus: text('单证状态', 'Document status'), orderStatus: text('订单状态', 'Order status'),
  containerNorm: text('标箱汇总', 'Containers'), arriveDate: text('到港日期', 'Arrive date'),
  etdDate: text('ETD 开船日', 'ETD date'), releaseDate: text('放行日期', 'Release date'),
  lastReturnDate: text('最后还箱日', 'Last return date'), revenue: text('预计收入', 'Revenue'),
  cost: text('预计成本', 'Cost'), remark: text('备注', 'Remarks')
}))

const quickFilterFacetItems = computed(() => [
  {
    key: 'customsStatus',
    label: text('报关状态', 'Customs'),
    icon: 'i-lucide-shield-check',
    multiple: true,
    options: filterChoices.value.customsStatus
  },
  {
    key: 'declarationType',
    label: text('贸易方式', 'Trade mode'),
    icon: 'i-lucide-tag',
    options: filterChoices.value.declarationType
  }
])

const exportColumns = computed<ExportColumnOption[]>(() => [
  { key: 'orderNo', label: text('货代订单号', 'Order No.') },
  { key: 'blNo', label: text('海运提单号', 'MBL No.') },
  { key: 'customerName', label: text('客户名称', 'Customer') },
  { key: 'containerNorm', label: text('标箱汇总', 'Containers') },
  { key: 'totalGrossWeightT', label: text('毛重(T)', 'Gross Wt(T)') },
  { key: 'customsStatus', label: text('报关状态', 'Customs Status') },
  { key: 'revenue', label: text('收入', 'Revenue') },
  { key: 'cost', label: text('成本', 'Cost') },
  { key: 'profit', label: text('毛利', 'Profit') }
])

function handleCustomExport(payload: { format: ExportFormat, scope: 'all' | 'selected', columns: string[] }) {
  const targetRows = payload.scope === 'selected' && selectedRows.value.length > 0
    ? selectedRows.value
    : allDirectionOrders.value
  const headers = payload.columns.map(k => exportColumns.value.find(c => c.key === k)?.label ?? k)
  let blob: Blob
  let ext: string = payload.format
  if (payload.format === 'csv') {
    const csv = rowsToCSV(targetRows as unknown as Record<string, any>[], payload.columns, headers)
    blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  } else if (payload.format === 'ndjson') {
    const lines = targetRows.map(r => JSON.stringify(Object.fromEntries(payload.columns.map(k => [k, (r as Record<string, any>)[k]])))).join('\n')
    blob = new Blob([lines], { type: 'application/x-ndjson;charset=utf-8;' })
  } else {
    ext = 'json'
    const json = JSON.stringify(targetRows.map(r => Object.fromEntries(payload.columns.map(k => [k, (r as Record<string, any>)[k]]))), null, 2)
    blob = new Blob([json], { type: 'application/json;charset=utf-8;' })
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `freight-${props.direction}-orders.${ext}`
  link.click()
  URL.revokeObjectURL(url)
  exportModalOpen.value = false
  toast.add({ title: text(`已导出 ${targetRows.length} 条记录 (${ext.toUpperCase()})`, `Exported ${targetRows.length} rows (${ext.toUpperCase()})`), color: 'success' })
}

const batchActions = computed(() => [
  { color: 'primary' as const, variant: 'soft' as const, icon: 'i-lucide-check-check', label: text('批量确认办结', 'Batch complete'), fn: batchMarkCompleted },
  { color: 'neutral' as const, variant: 'outline' as const, icon: 'i-lucide-download', label: text('自定义导出...', 'Custom export...'), fn: () => {
    exportModalOpen.value = true
  } },
  { color: 'neutral' as const, variant: 'ghost' as const, icon: 'i-lucide-x', label: text('取消选择', 'Clear'), fn: () => freightTableRef.value?.clearSelection() }
])

function formatHistoryValue(field: string, value: unknown): string {
  if (value == null || value === '') return '—'
  if ((field === 'revenue' || field === 'cost') && typeof value === 'number') return formatMoney(value)
  if (field === 'orderStatus' && typeof value === 'string') return orderStatusMeta(value as FreightOrderStatus).label
  return String(value)
}
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProResourceTable
      ref="freightTableRef"
      :source="source"
      :columns="columns"
      :title="direction === 'import' ? text('进口货代订单', 'Import freight orders') : text('出口货代订单', 'Export freight orders')"
      :settings-key="`freight-orders-${direction}`"
      :card-view="cardView"
      :search-fields="['orderNo', 'blNo', 'bookingNo', 'customerName', 'vesselName', 'declarationNo']"
      :filter-choices="filterChoices"
      :row-menu-items="rowMenuItems"
      :display-fn-in-delete-modal="(row: FreightOrderRecord) => `${row.orderNo} (${row.customerName})`"
      :default-page-size="10"
      expandable
      fill
      show-history
      row-dblclick-action="edit"
      @create="openCreatePage"
      @edit="openEditPage($event)"
      @detail="openEditPage($event)"
      @history="openHistory($event)"
    >
      <template #quick-filters>
        <ProQuickFilterBar
          v-model:active-tab="statusFilter"
          v-model:filters="quickFacets"
          :tabs="statusFilterItems"
          :facets="quickFilterFacetItems"
        >
          <template #right>
            <UButton
              v-if="allDirectionOrders.length > 0"
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-download"
              :label="text('自定义导出', 'Custom export')"
              @click="exportModalOpen = true"
            />
          </template>
        </ProQuickFilterBar>
      </template>

      <template #orderNo-cell="{ row }">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="cursor-pointer truncate font-mono text-xs font-semibold text-primary hover:underline"
              @click.stop="openEditPage(row.original)"
            >
              {{ row.original.orderNo }}
            </button>
            <ProCopyableText
              :value="row.original.orderNo"
              display=""
              always-show-icon
              @click.stop
            />
            <UBadge
              :label="row.original.declarationType"
              :color="row.original.declarationType === '保税' ? 'info' : 'neutral'"
              variant="subtle"
              size="xs"
            />
          </div>
          <div class="truncate text-[11px] text-dimmed">
            {{ row.original.packingMode }} · {{ row.original.transportType }}
          </div>
        </div>
      </template>

      <template v-for="colKey in STACKED_CELL_KEYS" :key="colKey" #[`${colKey}-cell`]="{ row }">
        <template v-for="cell in [stackedCell(colKey, row.original)]" :key="`${colKey}-${cell.top}`">
          <div class="min-w-0 text-xs" :class="{ 'font-mono': cell.mono, 'tabular-nums': cell.tabular }">
            <div class="truncate text-highlighted" :class="cell.boldTop ? 'font-semibold' : 'font-medium'">
              {{ cell.top }}
              <span v-if="cell.subTop" class="font-mono font-normal text-muted">{{ cell.subTop }}</span>
            </div>
            <div class="truncate text-[11px] text-muted" :class="{ 'font-mono': cell.bottomMono }">
              {{ cell.bottom }}
            </div>
          </div>
        </template>
      </template>

      <template #customsStatus-cell="{ row }">
        <div class="flex flex-wrap items-center gap-1">
          <UBadge
            :label="row.original.customsStatus"
            :color="FREIGHT_CUSTOMS_COLORS[row.original.customsStatus] ?? 'neutral'"
            variant="soft"
            size="xs"
          />
          <UBadge
            :label="row.original.docStatus"
            color="neutral"
            variant="outline"
            size="xs"
          />
        </div>
      </template>

      <template #profit-cell="{ row }">
        <div class="text-xs tabular-nums">
          <div class="font-semibold" :class="row.original.profit >= 0 ? 'text-success' : 'text-error'">
            {{ formatMoney(row.original.profit) }}
            <span class="ms-1 text-[11px] font-normal text-muted">({{ row.original.profitRatePct }}%)</span>
          </div>
          <div class="text-[11px] text-muted">
            {{ formatMoney(row.original.revenue) }} / {{ formatMoney(row.original.cost) }}
          </div>
        </div>
      </template>

      <template #orderStatus-cell="{ row }">
        <ProTableCellBadge v-bind="orderStatusMeta(row.original.orderStatus)" />
      </template>

      <template #expanded="{ row }">
        <FreightOrderExpansion :order="row.original" @edit="openEditPage($event)" @history="openHistory($event)" />
      </template>

      <template #card="{ row }">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <button
                type="button"
                class="cursor-pointer font-mono text-xs font-semibold text-primary hover:underline"
                @click.stop="openEditPage(row.original)"
              >
                {{ row.original.orderNo }}
              </button>
              <UBadge
                :label="row.original.declarationType"
                :color="row.original.declarationType === '保税' ? 'info' : 'neutral'"
                variant="subtle"
                size="xs"
              />
              <UBadge
                :label="row.original.customsStatus"
                :color="FREIGHT_CUSTOMS_COLORS[row.original.customsStatus] ?? 'neutral'"
                variant="soft"
                size="xs"
              />
            </div>
            <ProTableCellBadge v-bind="orderStatusMeta(row.original.orderStatus)" />
          </div>
          <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div class="truncate text-highlighted">
              {{ row.original.customerName }}
            </div>
            <div class="truncate font-mono text-muted">
              {{ row.original.blNo || row.original.bookingNo }}
            </div>
            <div class="truncate text-muted">
              {{ row.original.vesselName }} {{ row.original.voyageNo }}
            </div>
            <div class="truncate font-medium text-highlighted tabular-nums">
              {{ row.original.containerNorm }} · {{ direction === 'import' ? row.original.arriveDate : row.original.etdDate }}
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 border-t border-default pt-2 text-xs tabular-nums">
            <div>
              <strong :class="row.original.profit >= 0 ? 'text-success' : 'text-error'">{{ formatMoney(row.original.profit) }}</strong>
              <span class="ms-1 text-[11px] text-muted">({{ row.original.profitRatePct }}%)</span>
            </div>
            <div class="flex items-center gap-1.5">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-history"
                :label="text('历史', 'History')"
                @click.stop="openHistory(row.original)"
              />
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-square-pen"
                :label="text('编辑', 'Edit')"
                @click.stop="openEditPage(row.original)"
              />
            </div>
          </div>
        </div>
      </template>
    </ProResourceTable>

    <Transition name="fade">
      <div v-if="selectedRows.length > 0" class="pointer-events-none absolute inset-x-0 bottom-14 z-30 flex justify-center px-4">
        <div class="pointer-events-auto flex flex-wrap items-center gap-2 rounded-full border border-default bg-default/95 px-4 py-1.5 shadow-lg backdrop-blur">
          <span class="text-xs font-medium text-highlighted tabular-nums">{{ text(`已选 ${selectedRows.length} 票货代订单`, `${selectedRows.length} selected`) }}</span>
          <span class="h-3.5 w-px bg-default" />
          <UButton
            v-for="act in batchActions"
            :key="act.icon"
            size="xs"
            :color="act.color"
            :variant="act.variant"
            :icon="act.icon"
            :label="act.label"
            @click="act.fn"
          />
        </div>
      </div>
    </Transition>

    <ProRowHistoryDrawer
      v-model:open="historyOpen"
      server-side
      :page-size="5"
      :record-label="historyRow ? `${historyRow.orderNo} · ${historyRow.customerName}` : undefined"
      :entries="displayedHistoryEntries"
      :has-more="historyHasMore"
      :total="filteredHistoryEntries.length"
      :operation-counts="historyCounts"
      :field-labels="historyFieldLabels"
      :format-value="formatHistoryValue"
      @load-more="historyVisibleCount += 5"
      @query-change="onHistoryQueryChange"
      @refresh="() => {}"
    />

    <ProExportModal
      v-model:open="exportModalOpen"
      :columns="exportColumns"
      :selected-count="selectedRows.length"
      :total-count="allDirectionOrders.length"
      @export="handleCustomExport"
    />
  </div>
</template>
