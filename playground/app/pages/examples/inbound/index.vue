<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import { rowsToCSV } from '#v/infra/query'
import type { InboundOrderRecord, InboundOrderStatus, InboundTempZone, InboundType } from '../../../composables/useInboundOrders'

definePageMeta({ layout: 'examples' })

const { text, number } = useLibraryLocale()
const toast = useToast()
const { version, updateOrder, createInboundQuerySource } = useInboundOrders()

const statusFilter = ref<'all' | InboundOrderStatus>('all')
const source = createInboundQuerySource(statusFilter)
const inboundTableRef = useTemplateRef<{
  refresh: () => Promise<void>
  selectedRows: InboundOrderRecord[]
  clearSelection: () => void
}>('inboundTableRef')

const selectedRows = computed<InboundOrderRecord[]>(() => inboundTableRef.value?.selectedRows ?? [])

function batchCompleteSelected() {
  const rows = selectedRows.value
  if (!rows.length) return
  for (const row of rows) {
    updateOrder(row.id, row, 'completed')
  }
  inboundTableRef.value?.clearSelection()
  toast.add({
    title: text(`已批量确认 ${rows.length} 条入库单`, `Completed ${rows.length} inbound order(s)`),
    color: 'success'
  })
}

function exportSelectedCsv() {
  const rows = selectedRows.value
  if (!rows.length) return
  const csv = rowsToCSV(
    rows as unknown as Record<string, any>[],
    ['inboundNo', 'warehouse', 'supplierName', 'expectedQty', 'receivedQty', 'status'],
    [
      text('入库单号', 'Inbound No.'),
      text('仓库', 'Warehouse'),
      text('供应商', 'Supplier'),
      text('应收数量', 'Expected'),
      text('实收数量', 'Received'),
      text('状态', 'Status')
    ]
  )
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'inbound-orders-selected.csv'
  link.click()
  URL.revokeObjectURL(url)
  toast.add({ title: text(`已导出 ${rows.length} 条选中记录`, `Exported ${rows.length} row(s)`), color: 'success' })
}

const isViewActive = ref(true)
let syncedVersion = version.value

watch(statusFilter, () => {
  void inboundTableRef.value?.refresh()
})

watch(version, (next) => {
  if (!isViewActive.value) return
  syncedVersion = next
  void inboundTableRef.value?.refresh()
})

onDeactivated(() => {
  isViewActive.value = false
})

onActivated(() => {
  isViewActive.value = true
  if (syncedVersion !== version.value) {
    syncedVersion = version.value
    void inboundTableRef.value?.refresh()
  }
})

const statusFilterItems = computed(() => [
  { value: 'all', label: text('全部', 'All') },
  { value: 'pending', label: text('待收货', 'Pending') },
  { value: 'receiving', label: text('收货中', 'Receiving') },
  { value: 'qc', label: text('质检中', 'QC') },
  { value: 'completed', label: text('已入库', 'Completed') },
  { value: 'hold', label: text('挂起', 'Hold') }
])

const inboundColumns = computed<TableColumn<InboundOrderRecord>[]>(() => [
  { accessorKey: 'inboundNo', header: text('入库单号', 'Inbound No.'), size: 176 },
  { accessorKey: 'inboundType', header: text('类型', 'Type'), size: 88 },
  { accessorKey: 'warehouse', header: text('仓库 / 月台', 'Warehouse / Dock'), size: 176 },
  { accessorKey: 'supplierName', header: text('供应商 / 承运', 'Supplier / Carrier'), size: 184 },
  { accessorKey: 'tempZone', header: text('温控层', 'Temp zone'), size: 96 },
  { accessorKey: 'receivedQty', header: text('收货进度', 'Receiving'), size: 116 },
  { accessorKey: 'totalWeightKg', header: text('重 / 体积', 'Wt / Vol'), size: 100 },
  { accessorKey: 'status', header: text('状态', 'Status'), size: 88 },
  { accessorKey: 'eta', header: text('预计到达', 'ETA'), size: 132 }
])

const filterChoices = computed(() => ({
  inboundType: [
    { label: text('采购入库', 'Purchase'), value: 'purchase' },
    { label: text('退货入库', 'Return'), value: 'return' },
    { label: text('调拨入库', 'Transfer'), value: 'transfer' },
    { label: text('生产入库', 'Production'), value: 'production' }
  ],
  tempZone: [
    { label: text('常温', 'Ambient'), value: 'ambient' },
    { label: text('恒温 15-25°C', '15-25°C'), value: 'controlled' },
    { label: text('冷藏 2-8°C', '2-8°C'), value: 'chilled' },
    { label: text('冷冻 -18°C', '-18°C'), value: 'frozen' }
  ],
  status: [
    { label: text('待收货', 'Pending'), value: 'pending' },
    { label: text('收货中', 'Receiving'), value: 'receiving' },
    { label: text('质检中', 'QC review'), value: 'qc' },
    { label: text('已入库', 'Completed'), value: 'completed' },
    { label: text('异常挂起', 'On hold'), value: 'hold' }
  ]
}))

function typeLabel(t: InboundType): string {
  const map: Record<InboundType, [string, string]> = {
    purchase: ['采购入库', 'Purchase'],
    return: ['退货入库', 'Return'],
    transfer: ['调拨入库', 'Transfer'],
    production: ['生产入库', 'Production']
  }
  return text(...map[t])
}

function tempMeta(zone: InboundTempZone) {
  if (zone === 'chilled') return { label: text('冷藏 2-8°C', '2-8°C'), color: 'info' as const }
  if (zone === 'frozen') return { label: text('冷冻 -18°C', '-18°C'), color: 'primary' as const }
  if (zone === 'controlled') return { label: text('恒温 15-25°C', '15-25°C'), color: 'neutral' as const }
  return { label: text('常温', 'Ambient'), color: 'neutral' as const }
}

function statusMeta(s: InboundOrderStatus) {
  if (s === 'completed') return { label: text('已入库', 'Completed'), color: 'success' as const }
  if (s === 'qc') return { label: text('质检中', 'QC review'), color: 'info' as const }
  if (s === 'receiving') return { label: text('收货中', 'Receiving'), color: 'primary' as const }
  if (s === 'hold') return { label: text('异常挂起', 'On hold'), color: 'error' as const }
  return { label: text('待收货', 'Pending'), color: 'neutral' as const }
}

function openCreatePage() {
  void navigateTo('/examples/inbound/new')
}

function openEditPage(row: InboundOrderRecord) {
  void navigateTo(`/examples/inbound/${row.id}`)
}

function rowMenuItems(row: InboundOrderRecord): DropdownMenuItem[] {
  return [
    {
      label: text('新页签编辑', 'Edit in new tab'),
      icon: 'i-lucide-square-pen',
      onSelect: () => openEditPage(row)
    }
  ]
}
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProResourceTable
      ref="inboundTableRef"
      :source="source"
      :columns="inboundColumns"
      :title="text('入库订单', 'Inbound orders')"
      settings-key="wms-inbound-orders"
      :search-fields="['inboundNo', 'sourceOrderNo', 'warehouse', 'supplierName', 'ownerName']"
      :filter-choices="filterChoices"
      :row-menu-items="rowMenuItems"
      :display-fn-in-delete-modal="(row: InboundOrderRecord) => row.inboundNo"
      :default-page-size="10"
      expandable
      fill
      show-row-quick-actions
      row-dblclick-action="edit"
      @create="openCreatePage"
      @edit="openEditPage($event)"
      @detail="openEditPage($event)"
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
          :aria-label="text('按入库状态筛选', 'Filter by inbound status')"
          @update:model-value="(v) => { if (typeof v === 'string') statusFilter = v as typeof statusFilter }"
        />
      </template>

      <template #inboundNo-cell="{ row }">
        <button
          type="button"
          class="group min-w-0 cursor-pointer text-left"
          @click.stop="openEditPage(row.original)"
        >
          <div class="truncate font-mono text-xs font-semibold text-primary group-hover:underline">
            {{ row.original.inboundNo }}
          </div>
          <div class="truncate font-mono text-[11px] text-dimmed">
            {{ row.original.sourceOrderNo }} · {{ row.original.skuCount }} SKU
          </div>
        </button>
      </template>

      <template #inboundType-cell="{ row }">
        <UBadge
          :label="typeLabel(row.original.inboundType)"
          color="neutral"
          variant="outline"
          size="xs"
        />
      </template>

      <template #warehouse-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate text-xs font-medium text-highlighted">
            {{ row.original.warehouse }}
          </div>
          <div class="truncate font-mono text-[11px] text-muted">
            {{ row.original.dockCode }} · {{ row.original.ownerName }}
          </div>
        </div>
      </template>

      <template #supplierName-cell="{ row }">
        <div class="min-w-0">
          <div class="truncate text-xs font-medium text-highlighted">
            {{ row.original.supplierName }}
          </div>
          <div class="truncate text-[11px] text-muted">
            {{ row.original.carrierName }} · {{ row.original.plateNo }}
          </div>
        </div>
      </template>

      <template #tempZone-cell="{ row }">
        <UBadge
          :label="tempMeta(row.original.tempZone).label"
          :color="tempMeta(row.original.tempZone).color"
          variant="soft"
          size="xs"
        />
      </template>

      <template #receivedQty-cell="{ row }">
        <div class="space-y-1 tabular-nums">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-highlighted">{{ row.original.receivedQty }}</span>
            <span class="text-muted">/ {{ row.original.expectedQty }}</span>
          </div>
          <div class="h-1 w-full overflow-hidden rounded-full bg-elevated">
            <div
              class="h-full rounded-full bg-primary"
              :style="{ width: `${Math.min(100, row.original.expectedQty ? Math.round((row.original.receivedQty / row.original.expectedQty) * 100) : 0)}%` }"
            />
          </div>
        </div>
      </template>

      <template #totalWeightKg-cell="{ row }">
        <div class="text-xs tabular-nums">
          <div class="font-medium text-highlighted">
            {{ number(row.original.totalWeightKg) }} kg
          </div>
          <div class="text-[11px] text-muted">
            {{ row.original.totalVolumeCbm }} m³
          </div>
        </div>
      </template>

      <template #status-cell="{ row }">
        <ProTableCellBadge
          :label="statusMeta(row.original.status).label"
          :color="statusMeta(row.original.status).color"
        />
      </template>

      <template #eta-cell="{ row }">
        <span class="font-mono text-xs text-muted tabular-nums">
          {{ row.original.eta.replace('T', ' ') }}
        </span>
      </template>

      <template #expanded="{ row }">
        <div class="rounded-lg border border-default bg-default p-4">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs">
              <span class="font-semibold text-highlighted">{{ text('SKU 货品与储位清单', 'SKU & bin preview') }}</span>
              <span class="text-muted">({{ row.original.items.length }})</span>
              <span class="text-muted">· {{ row.original.putawayStrategy }}</span>
            </div>
            <UButton
              size="xs"
              color="primary"
              variant="soft"
              icon="i-lucide-square-pen"
              :label="text('打开独立页面编辑此入库单', 'Open full editor tab')"
              @click="openEditPage(row.original)"
            />
          </div>
          <div class="overflow-x-auto rounded-md border border-default">
            <table class="w-full border-collapse text-xs">
              <thead>
                <tr class="border-b border-default bg-muted/40 text-left text-muted">
                  <th class="px-3 py-2 font-medium">
                    SKU
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ text('品名规格', 'Item') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ text('批次 / 效期', 'Batch / Expiry') }}
                  </th>
                  <th class="px-3 py-2 text-end font-medium">
                    {{ text('实收 / 应收', 'Recv / Exp') }}
                  </th>
                  <th class="px-3 py-2 font-medium">
                    {{ text('分配库位', 'Bin') }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="item in row.original.items" :key="item.id">
                  <td class="px-3 py-2 font-mono font-medium text-highlighted">
                    {{ item.sku }}
                  </td>
                  <td class="px-3 py-2">
                    <span class="font-medium text-highlighted">{{ item.name }}</span>
                    <span class="ms-2 text-muted">{{ item.spec }}</span>
                  </td>
                  <td class="px-3 py-2 font-mono text-muted">
                    {{ item.batchNo }} · {{ item.expDate }}
                  </td>
                  <td class="px-3 py-2 text-end tabular-nums">
                    <strong class="text-primary">{{ item.receivedQty }}</strong> / {{ item.expectedQty }} {{ item.unit }}
                  </td>
                  <td class="px-3 py-2 font-mono text-highlighted">
                    {{ item.binCode }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template #card="{ row }">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">{{ row.original.inboundNo }}</span>
              <UBadge
                :label="typeLabel(row.original.inboundType)"
                color="neutral"
                variant="outline"
                size="xs"
              />
              <ProTableCellBadge :label="statusMeta(row.original.status).label" :color="statusMeta(row.original.status).color" />
            </div>
            <p class="mt-1 truncate text-xs text-muted">
              {{ row.original.warehouse }} · {{ row.original.supplierName }}
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs tabular-nums">
            <span>{{ row.original.receivedQty }}/{{ row.original.expectedQty }}</span>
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
            {{ text(`已选 ${selectedRows.length} 条入库单`, `${selectedRows.length} selected`) }}
          </span>
          <span class="h-3.5 w-px bg-default" />
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            icon="i-lucide-check-check"
            :label="text('批量确认入库', 'Batch complete')"
            @click="batchCompleteSelected"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            :label="text('导出选中', 'Export CSV')"
            @click="exportSelectedCsv"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            :label="text('取消选择', 'Clear')"
            @click="inboundTableRef?.clearSelection()"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>
