<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import { rowsToCSV } from '#v/infra/query'
import {
  useFreightOrders,
  type FreightCustomsStatus,
  type FreightDirection,
  type FreightOrderRecord,
  type FreightOrderStatus
} from '../../composables/useFreightOrders'

const props = defineProps<{
  direction: FreightDirection
}>()

const { text, number } = useLibraryLocale()
const toast = useToast()
const {
  version,
  batchUpdateStatus,
  getOrderHistory,
  createFreightQuerySource
} = useFreightOrders()

const statusFilter = ref<'all' | FreightOrderStatus>('all')
const source = createFreightQuerySource(props.direction, statusFilter)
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

const allHistoryEntries = computed(() => {
  if (!historyRow.value) return []
  return getOrderHistory(props.direction, historyRow.value.id)
})

const filteredHistoryEntries = computed(() => {
  let list = allHistoryEntries.value
  if (historyOperation.value) {
    list = list.filter(entry => entry.operation === historyOperation.value)
  }
  const q = historySearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(entry => JSON.stringify(entry).toLowerCase().includes(q))
  }
  return list
})

const displayedHistoryEntries = computed(() =>
  filteredHistoryEntries.value.slice(0, historyVisibleCount.value)
)

const historyHasMore = computed(() =>
  displayedHistoryEntries.value.length < filteredHistoryEntries.value.length
)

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

watch(statusFilter, () => {
  void freightTableRef.value?.refresh()
})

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
  const isImport = props.direction === 'import'
  return [
    { accessorKey: 'orderNo', header: text('货代订单号', 'Order No.'), size: 176 },
    {
      accessorKey: isImport ? 'blNo' : 'bookingNo',
      header: isImport ? text('海运提单 / 单证', 'MBL / Docs') : text('SO 订舱 / 提单', 'SO / MBL'),
      size: 184
    },
    { accessorKey: 'customerName', header: isImport ? text('客户 / 消费单位', 'Customer / Consignee') : text('客户 / 发货人', 'Customer / Shipper'), size: 204 },
    { accessorKey: 'vesselName', header: isImport ? text('船名航次 / 码头', 'Vessel / Terminal') : text('船名航次 / 航线', 'Vessel / Route'), size: 196 },
    { accessorKey: 'containerNorm', header: text('标箱 / 件重体', 'Containers / Wt'), size: 164 },
    {
      accessorKey: isImport ? 'arriveDate' : 'etdDate',
      header: isImport ? text('到港 / 末还箱日', 'ETA / Last return') : text('ETD / 截关 / 截港', 'ETD / Cutoffs'),
      size: 172
    },
    { accessorKey: 'customsStatus', header: text('报关 / 单证', 'Customs / Docs'), size: 152 },
    { accessorKey: 'profit', header: text('收支与毛利', 'Rev / Margin'), size: 148 },
    { accessorKey: 'orderStatus', header: text('状态', 'Status'), size: 100 }
  ]
})

const filterChoices = computed(() => ({
  declarationType: [
    { label: text('一般贸易', 'General trade'), value: '一般贸易' },
    { label: text('保税', 'Bonded'), value: '保税' }
  ],
  packingMode: props.direction === 'import'
    ? [
        { label: text('全套委托', 'Full service'), value: '全套委托' },
        { label: text('仅换单自提', 'D/O self-pickup'), value: '仅换单自提' }
      ]
    : [
        { label: text('仓库装柜', 'Warehouse stuffing'), value: '仓库装柜' },
        { label: text('工厂产装', 'Factory loading'), value: '工厂产装' },
        { label: text('客户自送', 'Customer drop-off'), value: '客户自送' }
      ],
  customsStatus: [
    { label: text('已接单', 'Received'), value: '已接单' },
    { label: text('已申报', 'Declared'), value: '已申报' },
    { label: text('待付税', 'Tax pending'), value: '待付税' },
    { label: text('待查验', 'Inspection'), value: '待查验' },
    { label: text('已审结', 'Cleared'), value: '已审结' },
    { label: text('已放行', 'Released'), value: '已放行' }
  ],
  orderStatus: [
    { label: text('草稿', 'Draft'), value: 'draft' },
    { label: text('作业中', 'In progress'), value: 'in_progress' },
    { label: text('查验监管', 'Inspection'), value: 'inspection' },
    { label: text('预警阻断', 'Exception'), value: 'exception' },
    { label: text('可提/可装', 'Ready'), value: 'ready' },
    { label: text('已办结', 'Completed'), value: 'completed' }
  ]
}))

function orderStatusMeta(s: FreightOrderStatus) {
  if (s === 'completed') return { label: text('已办结', 'Completed'), color: 'success' as const }
  if (s === 'ready') return { label: props.direction === 'import' ? text('全箱可提', 'Ready') : text('可配载装船', 'Ready'), color: 'info' as const }
  if (s === 'inspection') return { label: text('查验隔离', 'Inspection'), color: 'warning' as const }
  if (s === 'exception') return { label: text('截点/甩柜预警', 'Blocked'), color: 'error' as const }
  if (s === 'draft') return { label: text('草稿', 'Draft'), color: 'neutral' as const }
  return { label: text('作业中', 'In progress'), color: 'primary' as const }
}

function customsBadgeColor(status: FreightCustomsStatus) {
  if (status === '已放行' || status === '已审结') return 'success' as const
  if (status === '待查验') return 'error' as const
  if (status === '待付税') return 'warning' as const
  if (status === '已申报') return 'info' as const
  return 'neutral' as const
}

function formatMoney(val: number) {
  return number(val, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
}

function openCreatePage() {
  void navigateTo(`/examples/freight/${props.direction}/new`)
}

function openEditPage(row: FreightOrderRecord) {
  void navigateTo(`/examples/freight/${props.direction}/${row.id}`)
}

function rowMenuItems(row: FreightOrderRecord): DropdownMenuItem[] {
  return [
    {
      label: text('标记为已放行', 'Mark released'),
      icon: 'i-lucide-check-circle-2',
      onSelect: () => {
        batchUpdateStatus(props.direction, [row.id], 'ready', '已放行')
        toast.add({
          title: text(`${row.orderNo} 已更新为海关放行`, `${row.orderNo} marked customs released`),
          color: 'success'
        })
      }
    }
  ]
}

function batchMarkCompleted() {
  const rows = selectedRows.value
  if (!rows.length) return
  batchUpdateStatus(props.direction, rows.map(r => r.id), 'completed', '已放行')
  freightTableRef.value?.clearSelection()
  toast.add({
    title: text(`已批量办结 ${rows.length} 票货代订单`, `Completed ${rows.length} freight order(s)`),
    color: 'success'
  })
}

function exportSelectedCsv() {
  const rows = selectedRows.value
  if (!rows.length) return
  const csv = rowsToCSV(
    rows as unknown as Record<string, any>[],
    ['orderNo', 'blNo', 'customerName', 'containerNorm', 'totalGrossWeightT', 'customsStatus', 'revenue', 'cost', 'profit'],
    [
      text('货代订单号', 'Order No.'),
      text('海运提单号', 'MBL No.'),
      text('客户名称', 'Customer'),
      text('标箱汇总', 'Containers'),
      text('毛重(T)', 'Gross Wt(T)'),
      text('报关状态', 'Customs Status'),
      text('收入', 'Revenue'),
      text('成本', 'Cost'),
      text('毛利', 'Profit')
    ]
  )
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `freight-${props.direction}-orders.csv`
  link.click()
  URL.revokeObjectURL(url)
  toast.add({ title: text(`已导出 ${rows.length} 条货代订单`, `Exported ${rows.length} order(s)`), color: 'success' })
}

const historyFieldLabels = computed<Record<string, string>>(() => ({
  orderNo: text('货代订单号', 'Order No.'),
  customerName: text('客户名称', 'Customer'),
  blNo: text('海运提单号', 'MBL No.'),
  bookingNo: text('SO 订舱号', 'Booking No.'),
  vesselName: text('船名', 'Vessel'),
  voyageNo: text('航次', 'Voyage'),
  declarationType: text('申报类型', 'Declaration type'),
  packingMode: text('服务/装柜方式', 'Service mode'),
  declarationNo: text('报关单号', 'Declaration No.'),
  customsStatus: text('报关状态', 'Customs status'),
  docStatus: text('单证状态', 'Document status'),
  orderStatus: text('订单状态', 'Order status'),
  containerNorm: text('标箱汇总', 'Containers'),
  arriveDate: text('到港日期', 'Arrive date'),
  etdDate: text('ETD 开船日', 'ETD date'),
  releaseDate: text('放行日期', 'Release date'),
  lastReturnDate: text('最后还箱日', 'Last return date'),
  revenue: text('预计收入', 'Revenue'),
  cost: text('预计成本', 'Cost'),
  remark: text('备注', 'Remarks')
}))

function formatHistoryValue(field: string, value: unknown): string {
  if (value == null || value === '') return '—'
  if ((field === 'revenue' || field === 'cost') && typeof value === 'number') {
    return formatMoney(value)
  }
  if (field === 'orderStatus' && typeof value === 'string') {
    return orderStatusMeta(value as FreightOrderStatus).label
  }
  return String(value)
}

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—'
  const clean = iso.replace('T', ' ')
  return clean.slice(5, 16)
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
      <template #toolbar-start>
        <UToggleGroup
          :model-value="statusFilter"
          :items="statusFilterItems"
          size="xs"
          color="neutral"
          active-color="primary"
          active-variant="soft"
          class="hidden gap-0.5 rounded-md bg-muted p-0.5 lg:inline-flex"
          :aria-label="text('按订单状态筛选', 'Filter by order status')"
          @update:model-value="(v) => { if (typeof v === 'string') statusFilter = v as typeof statusFilter }"
        />
      </template>

      <template #orderNo-cell="{ row }">
        <button
          type="button"
          class="group min-w-0 cursor-pointer text-left"
          @click.stop="openEditPage(row.original)"
        >
          <div class="flex items-center gap-1.5">
            <span class="truncate font-mono text-xs font-semibold text-primary group-hover:underline">
              {{ row.original.orderNo }}
            </span>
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
        </button>
      </template>

      <template #blNo-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate font-mono text-xs font-medium text-highlighted">
            {{ row.original.blNo || '—' }}
          </div>
          <div class="truncate font-mono text-[11px] text-muted">
            {{ row.original.forwarderBlNo || row.original.customerDocsNo || '—' }}
          </div>
        </div>
      </template>

      <template #bookingNo-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate font-mono text-xs font-medium text-highlighted">
            {{ row.original.bookingNo || '—' }}
          </div>
          <div class="truncate font-mono text-[11px] text-muted">
            BL: {{ row.original.blNo || '—' }}
          </div>
        </div>
      </template>

      <template #customerName-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate text-xs font-medium text-highlighted">
            {{ row.original.customerName }}
          </div>
          <div class="truncate text-[11px] text-muted">
            {{ direction === 'import' ? (row.original.ownerUnit || '—') : (row.original.domesticShipper || '—') }}
          </div>
        </div>
      </template>

      <template #vesselName-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate text-xs font-medium text-highlighted">
            {{ row.original.vesselName || '—' }} <span class="font-mono text-muted">{{ row.original.voyageNo }}</span>
          </div>
          <div class="truncate text-[11px] text-muted">
            {{ direction === 'import' ? row.original.portZone : `${row.original.portOfLoading} → ${row.original.portOfDischarge}` }}
          </div>
        </div>
      </template>

      <template #containerNorm-cell="{ row }">
        <div class="min-w-0 tabular-nums">
          <div class="truncate text-xs font-semibold text-highlighted">
            {{ row.original.containerNorm }}
          </div>
          <div class="truncate text-[11px] text-muted">
            {{ row.original.totalPackages }} {{ text('件', 'pkgs') }} · {{ row.original.totalGrossWeightT }}T · {{ row.original.totalVolumeCbm }}m³
          </div>
        </div>
      </template>

      <template #arriveDate-cell="{ row }">
        <div class="font-mono text-xs tabular-nums">
          <div class="text-highlighted">
            {{ text('到港', 'ETA') }} {{ row.original.arriveDate ? row.original.arriveDate.slice(5) : '—' }}
          </div>
          <div class="text-[11px] text-muted">
            {{ text('末还', 'Ret') }} {{ row.original.lastReturnDate ? row.original.lastReturnDate.slice(5) : '—' }}
          </div>
        </div>
      </template>

      <template #etdDate-cell="{ row }">
        <div class="font-mono text-xs tabular-nums">
          <div class="text-highlighted">
            ETD {{ row.original.etdDate ? row.original.etdDate.slice(5) : '—' }}
          </div>
          <div class="text-[11px] text-muted">
            {{ text('截关', 'Cut') }} {{ formatDateTimeShort(row.original.cutCustomsAt) }}
          </div>
        </div>
      </template>

      <template #customsStatus-cell="{ row }">
        <div class="flex flex-wrap items-center gap-1">
          <UBadge
            :label="row.original.customsStatus"
            :color="customsBadgeColor(row.original.customsStatus)"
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
        <ProTableCellBadge
          :label="orderStatusMeta(row.original.orderStatus).label"
          :color="orderStatusMeta(row.original.orderStatus).color"
        />
      </template>

      <template #expanded="{ row }">
        <FreightOrderExpansion
          :order="row.original"
          @edit="openEditPage($event)"
          @history="openHistory($event)"
        />
      </template>

      <template #card="{ row }">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">{{ row.original.orderNo }}</span>
              <UBadge
                :label="row.original.declarationType"
                color="neutral"
                variant="outline"
                size="xs"
              />
              <ProTableCellBadge
                :label="orderStatusMeta(row.original.orderStatus).label"
                :color="orderStatusMeta(row.original.orderStatus).color"
              />
            </div>
            <p class="mt-1 truncate text-xs text-muted">
              {{ row.original.customerName }} · {{ row.original.containerNorm }} · {{ row.original.blNo }}
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs tabular-nums">
            <strong :class="row.original.profit >= 0 ? 'text-success' : 'text-error'">
              {{ formatMoney(row.original.profit) }}
            </strong>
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
      </template>
    </ProResourceTable>

    <Transition name="fade">
      <div
        v-if="selectedRows.length > 0"
        class="pointer-events-none absolute inset-x-0 bottom-14 z-30 flex justify-center px-4"
      >
        <div class="pointer-events-auto flex flex-wrap items-center gap-2 rounded-full border border-default bg-default/95 px-4 py-1.5 shadow-lg backdrop-blur">
          <span class="text-xs font-medium text-highlighted tabular-nums">
            {{ text(`已选 ${selectedRows.length} 票货代订单`, `${selectedRows.length} selected`) }}
          </span>
          <span class="h-3.5 w-px bg-default" />
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            icon="i-lucide-check-check"
            :label="text('批量确认办结', 'Batch complete')"
            @click="batchMarkCompleted"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            :label="text('导出选中 CSV', 'Export CSV')"
            @click="exportSelectedCsv"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            :label="text('取消选择', 'Clear')"
            @click="freightTableRef?.clearSelection()"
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
  </div>
</template>
