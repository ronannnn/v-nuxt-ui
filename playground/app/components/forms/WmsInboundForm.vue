<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { EditableSubtableColumn } from '#v/components/data/EditableSubtable.vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import {
  cloneInboundData,
  createColdChainInboundData,
  createEmptyInboundData,
  createStandardPurchaseInboundData,
  type InboundOrderStatus,
  type WmsInboundFormData
} from '../../composables/useInboundOrders'
import type { DocumentSectionStat } from './DocumentFormToolbar.vue'
import type { FieldGridItem } from './FieldGrid.vue'
import DocumentFormToolbar from './DocumentFormToolbar.vue'
import FieldGrid from './FieldGrid.vue'

const props = withDefaults(defineProps<{
  mode?: 'demo' | 'create' | 'edit'
  standalone?: boolean
  initialData?: WmsInboundFormData
  orderStatus?: InboundOrderStatus
}>(), {
  mode: 'demo',
  standalone: false,
  initialData: undefined,
  orderStatus: undefined
})

const emit = defineEmits<{
  'submit': [payload: WmsInboundFormData]
  'saveDraft': [payload: WmsInboundFormData]
  'cancel': []
  'update:dirty': [dirty: boolean]
}>()

const { text, number } = useLibraryLocale()
const toast = useToast()

const form = ref<WmsInboundFormData>(props.initialData ? cloneInboundData(props.initialData) : createStandardPurchaseInboundData())
const isDirty = ref(false)
let suppressDirty = false

watch(() => props.initialData, async (next) => {
  if (!next) return
  suppressDirty = true
  form.value = cloneInboundData(next)
  fieldErrors.value = {}
  isDirty.value = false
  await nextTick()
  suppressDirty = false
})
watch(form, () => {
  if (!suppressDirty) isDirty.value = true
}, { deep: true })
watch(isDirty, val => emit('update:dirty', val))

const fieldErrors = ref<Record<string, string>>({})
const lastDraftAt = ref('')
const receiptModalOpen = ref(false)
const showJsonPayload = ref(false)
const nextRowId = ref(200)
const sectionIds = { header: 'wms-header', carrier: 'wms-carrier', qc: 'wms-qc', items: 'wms-items' } as const

const isColdChain = computed(() => form.value.tempZone === 'chilled' || form.value.tempZone === 'frozen')
const tempRangeError = computed(() => {
  if (!isColdChain.value) return ''
  if (form.value.tempMin === null || form.value.tempMax === null) return text('冷链温层必须设置目标温区上下限', 'Cold chain requires min and max target temperatures')
  if (form.value.tempMin >= form.value.tempMax) return text('下限温度必须低于上限温度', 'Min temperature must be lower than max temperature')
  return ''
})

const totals = computed(() => {
  let expected = 0
  let received = 0
  let damaged = 0
  let weight = 0
  let volume = 0
  for (const r of form.value.items) {
    expected += Number(r.expectedQty) || 0
    received += Number(r.receivedQty) || 0
    damaged += Number(r.damagedQty) || 0
    const u = (Number(r.receivedQty) || 0) + (Number(r.damagedQty) || 0)
    weight += u * (Number(r.unitWeightKg) || 0)
    volume += u * (Number(r.unitVolumeCbm) || 0)
  }
  return {
    expected,
    received,
    damaged,
    weight: Math.round(weight * 10) / 10,
    volume: Math.round(volume * 100) / 100,
    passRate: received + damaged > 0 ? Math.round((received / (received + damaged)) * 1000) / 10 : 100,
    pallets: Math.max(1, Math.ceil(volume / 1.45)),
    capacityPct: Math.min(100, Math.round((volume / 60) * 100))
  }
})

function rowVariance(row: WmsInboundFormData['items'][number]) {
  if (row.damagedQty > 0) return { color: 'warning' as const, label: `${text('含残次', 'Damaged')} ${row.damagedQty}` }
  const diff = row.receivedQty - row.expectedQty
  if (diff === 0) return { color: 'success' as const, label: text('齐套', 'Matched') }
  if (diff < 0) return { color: 'error' as const, label: `${text('短少', 'Short')} ${diff}` }
  return { color: 'info' as const, label: `${text('超收', 'Over')} +${diff}` }
}

const statusMeta = computed(() => {
  const map: Record<string, { label: string, color: 'success' | 'info' | 'primary' | 'error' | 'neutral' }> = {
    completed: { label: text('已入库', 'Completed'), color: 'success' },
    qc: { label: text('质检中', 'QC review'), color: 'info' },
    receiving: { label: text('收货中', 'Receiving'), color: 'primary' },
    hold: { label: text('异常挂起', 'On hold'), color: 'error' },
    pending: { label: text('待收货', 'Pending'), color: 'neutral' }
  }
  return (props.orderStatus && map[props.orderStatus]) || {
    label: props.mode === 'create' ? text('新建作业', 'New order') : text('示例单据', 'Workbench demo'),
    color: 'primary' as const
  }
})

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const req = text('该项为必填项', 'Required field')
  ;(['inboundNo', 'sourceOrderNo', 'warehouse', 'ownerName', 'supplierName', 'carrierName', 'plateNo', 'driverPhone', 'dockCode', 'putawayStrategy'] as const).forEach((k) => {
    if (!String(form.value[k] ?? '').trim()) errors[k] = req
  })
  if (isColdChain.value) {
    if (tempRangeError.value) errors.tempRange = tempRangeError.value
    if (!form.value.coldChainPreCoolCheck) errors.coldChainPreCoolCheck = text('冷链入库需勾选车厢预冷温度确认', 'Confirm cold-chain pre-cooling check')
  }
  if (!form.value.items.length) errors.items = text('请至少录入一条 SKU 收货明细', 'Add at least one SKU row')
  else {
    form.value.items.forEach((row, idx) => {
      if (!row.sku.trim()) errors[`row_${idx}_sku`] = text(`第 ${idx + 1} 行缺少 SKU 编码`, `Row ${idx + 1} missing SKU`)
      if (!row.name.trim()) errors[`row_${idx}_name`] = text(`第 ${idx + 1} 行缺少品名`, `Row ${idx + 1} missing name`)
      if (form.value.requireBatchExpiry && (!row.batchNo.trim() || !row.expDate.trim())) errors[`row_${idx}_batch`] = text(`第 ${idx + 1} 行需填写批次与效期`, `Row ${idx + 1} requires batch & expiry`)
      if (!row.binCode.trim()) errors[`row_${idx}_bin`] = text(`第 ${idx + 1} 行未分配上架库位`, `Row ${idx + 1} needs putaway bin`)
    })
  }
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

const sectionMeta = computed(() => [
  { id: sectionIds.header, step: '01', label: text('入库单头', 'Header & temp'), keys: ['inboundNo', 'sourceOrderNo', 'warehouse', 'ownerName', 'tempRange', 'coldChainPreCoolCheck'], done: [form.value.inboundNo, form.value.sourceOrderNo, form.value.warehouse, form.value.ownerName].filter(Boolean).length, total: 4 },
  { id: sectionIds.carrier, step: '02', label: text('承运月台', 'Carrier & dock'), keys: ['supplierName', 'carrierName', 'plateNo', 'driverPhone', 'dockCode'], done: [form.value.supplierName, form.value.carrierName, form.value.plateNo, form.value.driverPhone, form.value.dockCode].filter(Boolean).length, total: 5 },
  { id: sectionIds.qc, step: '03', label: text('质检上架', 'QC & putaway'), keys: ['putawayStrategy'], done: form.value.putawayStrategy ? 1 : 0, total: 1 },
  { id: sectionIds.items, step: '04', label: text('SKU 明细', 'SKU ledger'), keys: ['items'], prefix: 'row_', done: form.value.items.length > 0 && form.value.items.every(r => r.sku.trim() && r.binCode.trim()) ? 1 : 0, total: 1 }
])

const sectionStats = computed<DocumentSectionStat[]>(() => {
  const errKeys = Object.keys(fieldErrors.value)
  return sectionMeta.value.map(s => ({
    id: s.id,
    step: s.step,
    label: s.label,
    done: s.done,
    total: s.total,
    errors: errKeys.filter(k => s.keys.includes(k) || (s.prefix ? k.startsWith(s.prefix) : false)).length
  }))
})

const totalErrorsCount = computed(() => Object.keys(fieldErrors.value).length)
const errorEntries = computed(() =>
  Object.entries(fieldErrors.value).map(([key, message]) => {
    const sec = sectionMeta.value.find(s => s.keys.includes(key) || (s.prefix ? key.startsWith(s.prefix) : false)) ?? sectionMeta.value[3]!
    return { key, message, sectionId: sec.id, sectionLabel: sec.label }
  })
)
const completionPct = computed(() => {
  const done = sectionStats.value.reduce((s, i) => s + i.done, 0)
  const total = sectionStats.value.reduce((s, i) => s + i.total, 0)
  return total ? Math.round((done / total) * 100) : 0
})

function scrollToSection(id: string) {
  if (import.meta.client) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function jumpToFirstError() {
  const firstBad = sectionStats.value.find(s => s.errors > 0)
  if (firstBad) scrollToSection(firstBad.id)
}
function applySample(next: WmsInboundFormData, title: string, color: 'primary' | 'info' | 'neutral') {
  form.value = next
  fieldErrors.value = {}
  toast.add({ title, color })
}
function triggerErrorDemo() {
  const base = createColdChainInboundData()
  base.coldChainPreCoolCheck = false
  base.dockCode = ''
  if (base.items[0]) {
    base.items[0].binCode = ''
    base.items[0].batchNo = ''
  }
  form.value = base
  validateAll()
  jumpToFirstError()
  toast.add({
    title: text('已定位至异常必填区', 'Jumped to validation errors'),
    description: text('演示冷链温控确认、月台预约及强制批次/库位校验规则。', 'Demonstrating cold-chain check, dock booking and batch/bin rules.'),
    color: 'warning'
  })
}

const presetMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: text('标准采购入库示例', 'Standard purchase sample'), icon: 'i-lucide-package-check', onSelect: () => applySample(createStandardPurchaseInboundData(), text('已填充标准采购入库示例', 'Standard purchase inbound sample loaded'), 'primary') },
    { label: text('冷链 2-8°C 入库示例', 'Cold-chain (2-8°C) sample'), icon: 'i-lucide-snowflake', onSelect: () => applySample(createColdChainInboundData(), text('已切换至 2-8°C 冷链入库示例', 'Cold-chain (2-8°C) inbound sample loaded'), 'info') },
    { label: text('演示跨区校验定位', 'Demo validation jump'), icon: 'i-lucide-triangle-alert', onSelect: triggerErrorDemo }
  ],
  [
    { label: props.mode === 'edit' ? text('还原初始单据', 'Restore original') : text('重置为空白模板', 'Reset template'), icon: 'i-lucide-rotate-ccw', onSelect: () => applySample(props.initialData ? cloneInboundData(props.initialData) : createEmptyInboundData(), text('已重置表单内容', 'Form reset'), 'neutral') },
    { label: text('清空全部字段', 'Clear all fields'), icon: 'i-lucide-eraser', onSelect: () => applySample({ ...createEmptyInboundData(), inboundNo: '', items: [] }, text('已清空作业单字段', 'Inbound fields cleared'), 'neutral') }
  ]
])

function receiveAllMatched() {
  form.value.items.forEach((row) => {
    row.receivedQty = row.expectedQty
    row.damagedQty = 0
  })
  toast.add({ title: text('已按应收数量全部齐收', 'All SKU lines marked received'), color: 'success' })
}

function autoAssignBins() {
  const prefix = isColdChain.value ? 'C02' : 'A01'
  form.value.items.forEach((row, idx) => {
    row.binCode = `${prefix}-${String(idx + 1).padStart(2, '0')}-0${(idx % 4) + 1}`
  })
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.endsWith('_bin')))
  toast.add({ title: text(`已按${isColdChain.value ? '冷库 C 区' : '立体库 A 区'}智能分配库位`, 'Smart bin codes assigned'), color: 'primary' })
}

function makeEmptySkuRow() {
  const idx = form.value.items.length + 1
  return {
    id: nextRowId.value++,
    sku: `SKU-NEW-${100 + idx}`,
    name: '',
    spec: '标准包装',
    batchNo: `B261206-${idx}`,
    mfgDate: '2026-12-01',
    expDate: '2028-12-01',
    expectedQty: 20,
    receivedQty: 20,
    damagedQty: 0,
    unit: '箱',
    unitWeightKg: 12,
    unitVolumeCbm: 0.1,
    binCode: ''
  }
}

const skuColumns = computed<EditableSubtableColumn[]>(() => [
  { key: 'sku', label: 'SKU', type: 'text', width: '124px', required: true },
  { key: 'name', label: text('商品名称与包装', 'Item & spec'), type: 'text', width: '176px', required: true },
  { key: 'batchNo', label: text('批次 / 有效期', 'Batch / Expiry'), type: 'text', width: '128px' },
  { key: 'expectedQty', label: text('应收', 'Exp'), type: 'number', width: '80px', align: 'right', min: 0, sum: true },
  { key: 'receivedQty', label: text('实收合格', 'Recv'), type: 'number', width: '84px', align: 'right', min: 0, sum: true },
  { key: 'damagedQty', label: text('残次', 'Dmg'), type: 'number', width: '74px', align: 'right', min: 0, sum: true },
  { key: 'binCode', label: text('分配库位', 'Bin code'), type: 'text', width: '112px' },
  { key: 'status', label: text('差异状态', 'Status'), type: 'readonly', width: '92px' }
])

function saveDraft() {
  lastDraftAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  if (props.mode === 'demo') {
    toast.add({ title: text('入库草稿已本地暂存', 'Inbound draft saved'), description: `${text('暂存时间', 'Saved at')} ${lastDraftAt.value}`, color: 'neutral' })
    return
  }
  emit('saveDraft', cloneInboundData(form.value))
}

function submitInbound() {
  if (!validateAll()) {
    jumpToFirstError()
    toast.add({ title: text(`尚有 ${totalErrorsCount.value} 项作业信息未就绪`, `${totalErrorsCount.value} issue(s) need attention`), color: 'error' })
    return
  }
  isDirty.value = false
  if (props.mode === 'demo') {
    receiptModalOpen.value = true
    toast.add({ title: text('已确认收货并下发上架波次', 'Receipt confirmed & putaway task dispatched'), color: 'success' })
    return
  }
  emit('submit', cloneInboundData(form.value))
}

const primaryButtonLabel = computed(() =>
  props.mode === 'create'
    ? text('提交并保存入库单', 'Save inbound order')
    : props.mode === 'edit'
      ? text('保存修改并返回', 'Save changes')
      : text('确认收货并生成上架任务', 'Confirm receipt & putaway')
)

const headerFields = computed<FieldGridItem[]>(() => [
  { key: 'inboundNo', label: text('入库单号', 'Inbound No.'), required: true, inputClass: 'font-mono text-xs' },
  { key: 'sourceOrderNo', label: text('关联来源单号', 'Source order No.'), required: true, inputClass: 'font-mono text-xs' },
  { key: 'warehouse', label: text('目标收货仓库', 'Target warehouse'), kind: 'select', required: true, items: ['WH-SH01 华东一号智能仓', 'WH-SZ02 华南冷链保税仓', 'WH-BJ03 华北前置仓'], placeholder: text('选择收货仓', 'Select warehouse') },
  { key: 'ownerName', label: text('货主名称', 'Cargo owner'), required: true },
  { key: 'eta', label: text('预计到货时间 (ETA)', 'Expected arrival'), kind: 'datetime-local', inputClass: 'tabular-nums' },
  { key: 'priority', label: text('作业优先级', 'Priority'), kind: 'toggle', activeColor: 'neutral', activeVariant: 'outline', items: [{ value: 'normal', label: text('普通', 'Normal') }, { value: 'urgent', label: text('加急', 'Urgent') }, { value: 'crossdock', label: text('越库直通', 'Cross-dock') }] },
  { key: 'tempZone', label: text('存储温控层', 'Temp zone'), kind: 'toggle', activeColor: 'info', spanClass: 'sm:col-span-2', items: [{ value: 'ambient', label: text('常温', 'Ambient') }, { value: 'controlled', label: text('恒温 15-25°C', '15-25°C') }, { value: 'chilled', label: text('冷藏 2-8°C', '2-8°C') }, { value: 'frozen', label: text('冷冻 -18°C', '-18°C') }] }
])

const carrierFields = computed<FieldGridItem[]>(() => [
  { key: 'supplierCode', label: text('供应商编码', 'Supplier code'), inputClass: 'font-mono text-xs' },
  { key: 'supplierName', label: text('供应商名称', 'Supplier name'), required: true, spanClass: 'lg:col-span-2' },
  { key: 'carrierName', label: text('承运物流商', 'Carrier'), required: true },
  { key: 'plateNo', label: text('车牌号', 'Plate No.'), required: true, inputClass: 'font-mono text-xs' },
  { key: 'driverPhone', label: text('司机姓名与手机', 'Driver & phone'), kind: 'pair', required: true, pair: { leftKey: 'driverName', rightKey: 'driverPhone', leftPlaceholder: text('姓名', 'Name'), rightPlaceholder: text('手机号', 'Phone') } },
  { key: 'dockCode', label: text('预约月台口', 'Dock gate'), kind: 'select', required: true, inputClass: 'font-mono text-xs', items: ['DOCK-A01', 'DOCK-A02', 'DOCK-A03', 'DOCK-B01', 'DOCK-B02', 'DOCK-B06'], placeholder: text('分配月台', 'Select dock') },
  { key: 'unloadingMethod', label: text('卸货方式', 'Unloading method'), kind: 'select', items: ['叉车托盘卸货', '人工散货分拣', '液压尾板直卸'] }
])

const qcFields = computed<FieldGridItem[]>(() => [
  { key: 'qcPlan', label: text('收货质检方案', 'QC mode'), kind: 'toggle', activeColor: 'neutral', activeVariant: 'outline', items: [{ value: 'full', label: text('全检', '100% Full') }, { value: 'aql', label: text('AQL 抽检', 'AQL Sample') }, { value: 'skip', label: text('免检直上', 'Skip QC') }] },
  { key: 'putawayStrategy', label: text('上架储位推荐策略', 'Putaway strategy'), kind: 'select', required: true, items: ['系统智能推荐库位', '固定拣选储位优先', 'FIFO 同批号合并冷库', '越库直发月台', '异常挂起待质检审批'] },
  { key: 'variancePolicy', label: text('超收 / 差异容忍策略', 'Variance policy'), kind: 'select', items: ['严格按单收货', '允许超收 5%', '异常挂起待质检审批'] }
])
</script>

<template>
  <div :class="standalone ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-default' : 'flex min-w-0 flex-col overflow-hidden rounded-xl border border-default bg-default shadow-2xs'">
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-5 py-3">
      <div class="flex min-w-0 items-center gap-3">
        <UButton
          v-if="standalone"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          :aria-label="text('返回列表', 'Back to list')"
          @click="emit('cancel')"
        />
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-warehouse" class="size-4" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="truncate text-sm font-semibold text-highlighted">
              {{ text('WMS 仓库入库作业单', 'WMS Inbound Order') }}
            </h2>
            <span v-if="form.inboundNo" class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">{{ form.inboundNo }}</span>
            <UBadge :color="statusMeta.color" variant="soft" size="xs">
              {{ statusMeta.label }}
            </UBadge>
            <span v-if="lastDraftAt" class="text-[11px] text-dimmed">{{ text('暂存于', 'Draft') }} {{ lastDraftAt }}</span>
          </div>
          <p class="mt-0.5 truncate text-xs text-muted">
            {{ form.warehouse || text('待选择目标收货仓库', 'Select target warehouse') }}<span v-if="form.dockCode"> · {{ form.dockCode }}</span><span v-if="form.ownerName"> · {{ form.ownerName }}</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UDropdownMenu :items="presetMenuItems" :content="{ align: 'end' }">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            icon="i-lucide-sparkles"
            trailing-icon="i-lucide-chevron-down"
            :label="text('快捷填充 / 演示', 'Presets / Demo')"
          />
        </UDropdownMenu>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-save"
          :label="text('暂存草稿', 'Save draft')"
          @click="saveDraft"
        />
        <UButton
          size="sm"
          color="primary"
          icon="i-lucide-check-circle-2"
          :label="primaryButtonLabel"
          @click="submitInbound"
        />
      </div>
    </header>

    <DocumentFormToolbar
      :total-errors="totalErrorsCount"
      :error-banner-title="text(`当前有 ${totalErrorsCount} 处字段未通过校验，请核对高亮区块。`, `${totalErrorsCount} validation issue(s) detected.`)"
      :error-entries="errorEntries"
      :sections="sectionStats"
      :completion-pct="completionPct"
      :nav-label="text('入库单分区导航', 'Inbound sections')"
      :readiness-label="text('完备度', 'Readiness')"
      @scroll-to="scrollToSection"
      @jump-to-error="jumpToFirstError"
    >
      <template #telemetry>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span class="text-muted">{{ text('实收 / 应收', 'Recv / Exp') }}: <strong class="ms-1 font-semibold text-primary">{{ totals.received }}</strong> / {{ totals.expected }}</span>
          <span class="text-muted">{{ text('质检合格率', 'Pass rate') }}: <strong class="ms-1 font-semibold text-success">{{ totals.passRate }}%</strong></span>
          <span class="text-muted">{{ text('预估托盘', 'Est. pallets') }}: <strong class="ms-1 font-medium text-highlighted">{{ totals.pallets }}</strong></span>
          <span class="text-muted">{{ text('总重 / 体积', 'Wt / Vol') }}: <strong class="ms-1 font-medium text-highlighted">{{ number(totals.weight) }}kg · {{ totals.volume }}m³</strong></span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-muted">{{ text('月台波次负荷', 'Wave load') }}</span>
          <UProgress :model-value="totals.capacityPct" size="xs" class="w-20" />
          <span class="font-semibold text-highlighted">{{ totals.capacityPct }}%</span>
        </div>
      </template>
    </DocumentFormToolbar>

    <component :is="standalone ? ProScrollArea : 'div'" v-bind="standalone ? { enableHorizontal: false } : {}" class="min-w-0 flex-1 overflow-hidden bg-default">
      <div class="min-w-0 divide-y divide-default">
        <section :id="sectionIds.header" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-semibold text-primary">01</span>
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ text('入库单头与温控', 'Header & temp zone') }}
                </h3>
              </div>
              <p class="mt-0.5 text-xs text-muted">
                {{ text('选择冷链温层后将动态展开目标温区上下限与车厢预冷核验项。', 'Cold-chain mode dynamically activates target temperature controls.') }}
              </p>
            </div>
            <UToggleGroup
              :model-value="form.inboundType"
              :items="[{ value: 'purchase', label: text('采购', 'PO') }, { value: 'return', label: text('退货', 'RMA') }, { value: 'transfer', label: text('调拨', 'Transfer') }, { value: 'production', label: text('生产', 'Prod') }]"
              size="xs"
              color="neutral"
              active-color="primary"
              active-variant="soft"
              class="gap-0.5 rounded-md bg-muted p-0.5"
              @update:model-value="v => { if (v === 'purchase' || v === 'return' || v === 'transfer' || v === 'production') form.inboundType = v }"
            />
          </div>

          <div class="space-y-4">
            <FieldGrid v-model="form" :fields="headerFields" :errors="fieldErrors" />
            <div v-if="isColdChain" class="grid grid-cols-1 items-end gap-4 rounded-lg border border-info/35 bg-info/5 p-3.5 sm:grid-cols-3">
              <UFormField :label="text('温区下限 (°C)', 'Min temp (°C)')" required :error="fieldErrors.tempRange">
                <UInput v-model.number="form.tempMin" type="number" class="w-full tabular-nums" />
              </UFormField>
              <UFormField :label="text('温区上限 (°C)', 'Max temp (°C)')" required :error="fieldErrors.tempRange">
                <UInput v-model.number="form.tempMax" type="number" class="w-full tabular-nums" />
              </UFormField>
              <UFormField :error="fieldErrors.coldChainPreCoolCheck">
                <USwitch v-model="form.coldChainPreCoolCheck" :label="text('已核验随车温度曲线与月台预冷', 'Verified data-logger & dock pre-cool')" size="sm" />
              </UFormField>
            </div>
          </div>
        </section>

        <section :id="sectionIds.carrier" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">02</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('承运与月台预约', 'Carrier & dock') }}
              </h3>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('登记来货供应商、承运车牌司机及预约卸货月台窗口。', 'Bind supplier, carrier plate, driver contact and unloading dock slot.') }}
            </p>
          </div>
          <FieldGrid v-model="form" :fields="carrierFields" :errors="fieldErrors" />
        </section>

        <section :id="sectionIds.qc" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">03</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('质检与上架策略', 'QC & putaway') }}
              </h3>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('开启批次效期校验后，系统将强制核验明细行的批号与效期。', 'Batch/expiry toggle enforces line-item lot & expiration date rules.') }}
            </p>
          </div>
          <FieldGrid
            v-model="form"
            :fields="qcFields"
            :errors="fieldErrors"
            grid-class="grid min-w-0 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <template #extra>
              <div class="flex flex-wrap items-center gap-6 py-1 sm:col-span-2 2xl:col-span-3">
                <USwitch v-model="form.requireBatchExpiry" :label="text('强制校验批次号与有效期', 'Require batch & expiry')" size="sm" />
                <USwitch v-model="form.requireSnScan" :label="text('逐件扫描序列号 (SN)', 'Scan serial numbers (SN)')" size="sm" />
              </div>
              <UFormField :label="text('入库作业交接备注', 'Warehouse remarks')" class="sm:col-span-2 2xl:col-span-3">
                <UTextarea v-model="form.remarks" :rows="2" class="w-full" />
              </UFormField>
            </template>
          </FieldGrid>
        </section>

        <section :id="sectionIds.items" class="min-w-0 space-y-4 px-5 py-6 sm:px-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-semibold text-primary">04</span>
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ text('SKU 收货明细与智能库位分配', 'SKU receiving & bin ledger') }}
                </h3>
                <UBadge
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  class="tabular-nums"
                >
                  {{ form.items.length }} SKU
                </UBadge>
              </div>
              <p class="mt-0.5 text-xs text-muted">
                {{ text('宽裕列宽直接编辑数量与储位编码，支持一键按单齐收及温区智能分配。', 'Generous ledger columns for batch, quantities, variance and zone-aware bin assignment.') }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <UButton
                size="xs"
                color="success"
                variant="soft"
                icon="i-lucide-check-check"
                :label="text('一键按单齐收', 'Receive all matched')"
                @click="receiveAllMatched"
              />
              <UButton
                size="xs"
                color="info"
                variant="soft"
                icon="i-lucide-wand-sparkles"
                :label="text('智能分配库位', 'Auto-assign bins')"
                @click="autoAssignBins"
              />
              <UButton
                size="xs"
                color="primary"
                variant="soft"
                icon="i-lucide-plus"
                :label="text('添加 SKU 行', 'Add SKU')"
                @click="form.items.push(makeEmptySkuRow())"
              />
            </div>
          </div>

          <UAlert
            v-if="fieldErrors.items"
            color="error"
            variant="soft"
            :title="fieldErrors.items"
          />

          <ProEditableSubtable
            v-model="form.items"
            :columns="skuColumns"
            :add-label="text('添加 SKU 行', 'Add SKU')"
            :create-row="makeEmptySkuRow"
            :min-rows="1"
          >
            <template #cell-sku="{ row, index }">
              <UInput
                v-model="row.sku"
                size="xs"
                class="w-full font-mono"
                :color="fieldErrors[`row_${index}_sku`] ? 'error' : 'neutral'"
              />
            </template>
            <template #cell-name="{ row, index }">
              <div class="space-y-1">
                <UInput
                  v-model="row.name"
                  size="xs"
                  class="w-full"
                  :color="fieldErrors[`row_${index}_name`] ? 'error' : 'neutral'"
                  :placeholder="text('SKU 商品名称', 'SKU name')"
                />
                <UInput v-model="row.spec" size="xs" class="w-full text-muted" />
              </div>
            </template>
            <template #cell-batchNo="{ row, index }">
              <div class="space-y-1">
                <UInput
                  v-model="row.batchNo"
                  size="xs"
                  class="w-full font-mono"
                  :color="fieldErrors[`row_${index}_batch`] ? 'error' : 'neutral'"
                  :placeholder="text('批次号', 'Batch')"
                />
                <UInput
                  v-model="row.expDate"
                  type="date"
                  size="xs"
                  class="w-full tabular-nums"
                />
              </div>
            </template>
            <template #cell-binCode="{ row, index }">
              <UInput
                v-model="row.binCode"
                size="xs"
                class="w-full font-mono"
                :color="fieldErrors[`row_${index}_bin`] ? 'error' : 'neutral'"
                placeholder="A01-01-01"
              />
            </template>
            <template #cell-status="{ row }">
              <UBadge
                :color="rowVariance(row as any).color"
                variant="soft"
                size="xs"
                class="whitespace-nowrap"
              >
                {{ rowVariance(row as any).label }}
              </UBadge>
            </template>
          </ProEditableSubtable>

          <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-muted/25 px-4 py-3 text-xs tabular-nums">
            <div class="flex flex-wrap items-center gap-4">
              <span>{{ text('应收', 'Expected') }}: <strong class="font-semibold text-highlighted">{{ totals.expected }}</strong></span>
              <span>{{ text('实收合格', 'Received') }}: <strong class="font-semibold text-primary">{{ totals.received }}</strong></span>
              <span>{{ text('合格率', 'Pass rate') }}: <strong class="font-semibold text-success">{{ totals.passRate }}%</strong></span>
            </div>
            <div class="flex flex-wrap items-center gap-4">
              <span>{{ text('预计托盘', 'Est. pallets') }}: <strong class="font-semibold text-highlighted">{{ totals.pallets }}</strong></span>
              <span>{{ text('总重', 'Weight') }}: <strong class="font-semibold text-highlighted">{{ number(totals.weight) }} KG</strong></span>
              <span>{{ text('总体积', 'Volume') }}: <strong class="font-semibold text-highlighted">{{ totals.volume }} CBM</strong></span>
            </div>
          </div>
        </section>
      </div>
    </component>

    <UModal
      v-model:open="receiptModalOpen"
      :title="text('WMS 入库收货与上架波次指令', 'WMS Putaway Task Dispatched')"
      :description="text('已生成库位上架任务指令与标准化作业报文（本地演示）。', 'Generated bin putaway instructions and normalized payload.')"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3 rounded-lg border border-default bg-muted/30 p-3.5 sm:grid-cols-3">
            <div>
              <p class="text-muted">
                {{ text('入库单号', 'Inbound No.') }}
              </p>
              <p class="mt-0.5 font-mono font-semibold text-highlighted">
                {{ form.inboundNo }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('目标仓库 / 月台', 'Warehouse / Dock') }}
              </p>
              <p class="mt-0.5 font-medium text-highlighted">
                {{ form.warehouse }} · {{ form.dockCode }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('实收 / 体积 / 托盘', 'Qty / Vol / Pallets') }}
              </p>
              <p class="mt-0.5 font-semibold text-primary tabular-nums">
                {{ totals.received }} · {{ totals.volume }} CBM · {{ totals.pallets }}P
              </p>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <span class="font-medium text-highlighted">{{ text('WMS 入库波次报文', 'WMS Task Payload') }}</span>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="showJsonPayload ? text('收起 JSON', 'Hide JSON') : text('展开 JSON', 'Show JSON')"
              @click="showJsonPayload = !showJsonPayload"
            />
          </div>
          <ProJsonViewer v-if="showJsonPayload" :value="form" max-height="280px" />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end">
          <UButton size="sm" :label="text('完成', 'Done')" @click="receiptModalOpen = false" />
        </div>
      </template>
    </UModal>
  </div>
</template>
