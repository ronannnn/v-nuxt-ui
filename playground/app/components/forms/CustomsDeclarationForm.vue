<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { EditableSubtableColumn } from '#v/components/data/EditableSubtable.vue'
import type { DocumentSectionStat } from './DocumentFormToolbar.vue'
import type { FieldGridItem } from './FieldGrid.vue'
import DocumentFormToolbar from './DocumentFormToolbar.vue'
import FieldGrid from './FieldGrid.vue'

interface ContainerItem { containerNo: string, spec: '20GP' | '40GP' | '40HQ' }
interface CommodityRow {
  id: number
  hsCode: string
  name: string
  spec: string
  qty: number
  unit: string
  unitPrice: number
  origin: string
  netWeight: number
  dutyMode: string
  taxRate: number
}
interface CustomsFormState {
  direction: 'import' | 'export'
  preEntryNo: string
  customsNo: string
  declarePort: string
  entryPort: string
  declareDate: string
  contractNo: string
  tradeMode: string
  exemptionNature: string
  tradeTerm: 'CIF' | 'FOB' | 'CFR' | 'EXW'
  currency: 'USD' | 'EUR' | 'CNY' | 'JPY'
  domesticCode: string
  domesticName: string
  overseasAeo: string
  overseasName: string
  consumerName: string
  brokerName: string
  contactName: string
  contactPhone: string
  transportMode: 'sea' | 'air' | 'road'
  vesselVoyage: string
  billNo: string
  originCountry: string
  stopoverPort: string
  packageType: string
  packagesCount: number | null
  grossWeight: number | null
  netWeight: number | null
  containers: ContainerItem[]
  freight: number | null
  insurance: number | null
  otherFee: number | null
  attachedDocs: string[]
  specialRelation: boolean
  priceInfluence: boolean
  royaltyConfirm: boolean
  marksAndNotes: string
  items: CommodityRow[]
}

const { text, number } = useLibraryLocale()
const toast = useToast()

const mkItem = (
  id: number,
  hsCode: string,
  name: string,
  spec: string,
  qty: number,
  unit: string,
  unitPrice: number,
  origin: string,
  netWeight: number,
  taxRate = 0.13
): CommodityRow => ({
  id, hsCode, name, spec, qty, unit, unitPrice, origin, netWeight, dutyMode: '照章征税', taxRate
})

function createState(sample: boolean): CustomsFormState {
  return {
    direction: 'import',
    preEntryNo: sample ? 'PRE-20261206-8842' : '',
    customsNo: sample ? '220120261000491827' : '',
    declarePort: sample ? '2201 上海浦东机场海关' : '',
    entryPort: sample ? '2200 上海海关' : '',
    declareDate: '2026-12-06',
    contractNo: sample ? 'CT-SH-2026-0912' : '',
    tradeMode: '0110 一般贸易',
    exemptionNature: '101 一般征税',
    tradeTerm: 'FOB',
    currency: 'USD',
    domesticCode: sample ? '91310115MA1K38920X' : '',
    domesticName: sample ? '上海微芯智能制造股份有限公司' : '',
    overseasAeo: sample ? 'JP-AEO-004918' : '',
    overseasName: sample ? 'TOKYO PRECISION OPTICS K.K.' : '',
    consumerName: sample ? '上海微芯智能制造股份有限公司（浦东晶圆二厂）' : '',
    brokerName: sample ? '中远海运报关代理有限公司' : '',
    contactName: sample ? '陆沉舟' : '',
    contactPhone: sample ? '13817620914' : '',
    transportMode: 'sea',
    vesselVoyage: sample ? 'COSCO SHIPPING GEMINI / 048E' : '',
    billNo: sample ? 'COSU6391820471' : '',
    originCountry: sample ? '日本 (JPN)' : '',
    stopoverPort: sample ? '大阪港 (OSA)' : '',
    packageType: sample ? '纸箱及托盘混合包装' : '',
    packagesCount: sample ? 42 : null,
    grossWeight: sample ? 3860 : null,
    netWeight: sample ? 3420 : null,
    containers: sample ? [{ containerNo: 'CSNU7248190', spec: '40HQ' }, { containerNo: 'TCNU3910422', spec: '20GP' }] : [],
    freight: sample ? 2450 : null,
    insurance: sample ? 380 : null,
    otherFee: sample ? 120 : 0,
    attachedDocs: sample ? ['商业发票', '装箱单', '提单', '原产地证 CO'] : [],
    specialRelation: false,
    priceInfluence: false,
    royaltyConfirm: false,
    marksAndNotes: sample ? 'N/M · 精密光学设备请防潮轻放，外箱附恒温标识。' : '',
    items: sample
      ? [
          mkItem(1, '8542319000', '高速数字信号处理器芯片', 'BGA-512 封装 / 14nm 工业级', 4800, '个', 28.5, '日本', 1240, 0.13),
          mkItem(2, '9031499090', '晶圆表面激光缺陷检测仪', '分辨率 0.12μm · 双通道光学模块', 4, '台', 36500, '日本', 1680, 0.17),
          mkItem(3, '8501520000', '高响应交流伺服电机组件', '额定功率 2.4kW / 200V AC', 36, '套', 640, '日本', 500, 0.15)
        ]
      : []
  }
}

const form = ref<CustomsFormState>(createState(true))
const fieldErrors = ref<Record<string, string>>({})
const lastDraftAt = ref('')
const receiptModalOpen = ref(false)
const showJsonPayload = ref(false)
const nextItemId = ref(10)

const sectionIds = {
  header: 'customs-header',
  parties: 'customs-parties',
  transport: 'customs-transport',
  fees: 'customs-fees',
  items: 'customs-items'
} as const

const portOptions = ['2201 上海浦东机场海关', '2202 上海外港海关', '2244 上海洋山海关', '5301 深圳皇岗海关', '5141 广州白云机场海关']
const tradeModeOptions = ['0110 一般贸易', '0615 进料对口', '1210 保税电商', '9610 跨境电商']
const docOptions = ['商业发票', '装箱单', '提单', '原产地证 CO', '3C认证', '动植物检疫证']
const currencyMultiplier: Record<CustomsFormState['currency'], number> = { USD: 7.24, EUR: 7.78, CNY: 1, JPY: 0.048 }

const requiresFreightInsurance = computed(() =>
  form.value.direction === 'import' && (form.value.tradeTerm === 'FOB' || form.value.tradeTerm === 'EXW')
)
const itemsTotalAmount = computed(() =>
  form.value.items.reduce((s, item) => s + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0)
)
const itemsTotalNetWeight = computed(() =>
  form.value.items.reduce((s, item) => s + (Number(item.netWeight) || 0), 0)
)
const estimatedTaxTotal = computed(() => {
  const rate = currencyMultiplier[form.value.currency]
  return form.value.items.reduce((s, item) => s + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0) * rate * (Number(item.taxRate) || 0), 0)
})
const weightCrossError = computed(() =>
  form.value.grossWeight !== null && form.value.netWeight !== null && form.value.netWeight > form.value.grossWeight
    ? text('净重不能大于毛重，请核对包装重量。', 'Net weight cannot exceed gross weight.')
    : ''
)
const itemsWeightDiff = computed(() =>
  form.value.netWeight === null ? 0 : Math.round((itemsTotalNetWeight.value - form.value.netWeight) * 100) / 100
)

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const req = text('该项为必填项', 'Required field')
  const needText = (key: keyof CustomsFormState) => {
    if (!String(form.value[key] ?? '').trim()) errors[key] = req
  }
  ;(['preEntryNo', 'declarePort', 'contractNo', 'declareDate', 'domesticName', 'overseasName', 'contactPhone', 'vesselVoyage', 'billNo', 'originCountry'] as const).forEach(needText)

  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(form.value.domesticCode.trim())) {
    errors.domesticCode = text('请输入 18 位统一社会信用代码', 'Enter an 18-char unified credit code')
  }
  if (!form.value.packagesCount || form.value.packagesCount <= 0) errors.packagesCount = text('件数须大于 0', 'Packages must be > 0')
  if (!form.value.grossWeight || form.value.grossWeight <= 0) errors.grossWeight = text('毛重须大于 0', 'Gross weight must be > 0')
  if (!form.value.netWeight || form.value.netWeight <= 0) errors.netWeight = text('净重须大于 0', 'Net weight must be > 0')
  else if (weightCrossError.value) errors.netWeight = weightCrossError.value

  if (requiresFreightInsurance.value) {
    if (form.value.freight === null || form.value.freight <= 0) errors.freight = text(`${form.value.tradeTerm} 进口需申报运费`, `${form.value.tradeTerm} import requires freight`)
    if (form.value.insurance === null || form.value.insurance < 0) errors.insurance = text(`${form.value.tradeTerm} 进口需申报保费`, `${form.value.tradeTerm} import requires insurance`)
  }
  if (!form.value.attachedDocs.length) errors.attachedDocs = text('请至少勾选一份随附单证', 'Select at least one attached document')
  if (!form.value.items.length) errors.items = text('请至少添加一条商品申报明细', 'Add at least one commodity item')
  else {
    form.value.items.forEach((item, idx) => {
      if (!/^\d{10}$/.test(item.hsCode.trim())) errors[`item_${idx}_hsCode`] = text(`第 ${idx + 1} 项 HS 编码须为 10 位数字`, `Row ${idx + 1} HS code must be 10 digits`)
      if (!item.name.trim()) errors[`item_${idx}_name`] = text(`第 ${idx + 1} 项缺少商品名称`, `Row ${idx + 1} missing item name`)
      if (!item.qty || item.qty <= 0 || item.unitPrice < 0) errors[`item_${idx}_qty`] = text(`第 ${idx + 1} 项数量或单价无效`, `Row ${idx + 1} has invalid qty/price`)
    })
  }
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

const sectionMeta = computed(() => [
  { id: sectionIds.header, step: '01', label: text('申报单头', 'Header'), keys: ['preEntryNo', 'declarePort', 'contractNo', 'declareDate'], done: [form.value.preEntryNo, form.value.declarePort, form.value.contractNo, form.value.declareDate].filter(Boolean).length, total: 4 },
  { id: sectionIds.parties, step: '02', label: text('收发货人', 'Parties'), keys: ['domesticCode', 'domesticName', 'overseasName', 'contactPhone'], done: [form.value.domesticCode, form.value.domesticName, form.value.overseasName, form.value.contactPhone].filter(Boolean).length, total: 4 },
  {
    id: sectionIds.transport,
    step: '03',
    label: text('运输包装', 'Transport'),
    keys: ['vesselVoyage', 'billNo', 'originCountry', 'packagesCount', 'grossWeight', 'netWeight'],
    done: [form.value.vesselVoyage, form.value.billNo, form.value.originCountry, form.value.packagesCount && form.value.packagesCount > 0 ? 'ok' : '', form.value.grossWeight && form.value.grossWeight > 0 ? 'ok' : '', form.value.netWeight && form.value.netWeight > 0 ? 'ok' : ''].filter(Boolean).length,
    total: 6
  },
  {
    id: sectionIds.fees,
    step: '04',
    label: text('费用单证', 'Fees & docs'),
    keys: ['freight', 'insurance', 'attachedDocs'],
    done: [!requiresFreightInsurance.value || (form.value.freight !== null && form.value.freight > 0) ? 'ok' : '', form.value.attachedDocs.length > 0 ? 'ok' : ''].filter(Boolean).length,
    total: 2
  },
  {
    id: sectionIds.items,
    step: '05',
    label: text('商品明细', 'Commodities'),
    keys: ['items'],
    prefix: 'item_',
    done: form.value.items.length > 0 && form.value.items.every(i => /^\d{10}$/.test(i.hsCode) && i.name.trim() && i.qty > 0) ? 1 : 0,
    total: 1
  }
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
    const sec = sectionMeta.value.find(s => s.keys.includes(key) || (s.prefix ? key.startsWith(s.prefix) : false)) ?? sectionMeta.value[4]!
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
function loadState(sample: boolean, title: string, color: 'primary' | 'neutral') {
  form.value = createState(sample)
  fieldErrors.value = {}
  toast.add({ title, color })
}
function triggerErrorDemo() {
  form.value = { ...createState(true), domesticCode: '91310115INVALID', grossWeight: 1200, netWeight: 2600, freight: null, tradeTerm: 'FOB' }
  validateAll()
  jumpToFirstError()
  toast.add({
    title: text('已定位至错误分区', 'Jumped to validation errors'),
    description: text('演示 18 位信用代码、净重>毛重跨字段校验及 FOB 运费必填规则。', 'Demonstrating credit code, net>gross weight, and FOB freight rules.'),
    color: 'warning'
  })
}

const presetMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: text('填充标准进口示例', 'Fill standard import sample'), icon: 'i-lucide-sparkles', onSelect: () => loadState(true, text('已填充标准进口报关单示例', 'Standard import sample loaded'), 'primary') },
    { label: text('演示跨字段校验定位', 'Demo validation jump'), icon: 'i-lucide-triangle-alert', onSelect: triggerErrorDemo }
  ],
  [{ label: text('清空全部字段', 'Clear all fields'), icon: 'i-lucide-eraser', onSelect: () => loadState(false, text('已清空表单内容', 'Form cleared'), 'neutral') }]
])

function syncHeaderNetWeight() {
  form.value.netWeight = Math.round(itemsTotalNetWeight.value * 100) / 100
  if (form.value.grossWeight !== null && form.value.grossWeight < form.value.netWeight) form.value.grossWeight = Math.round(form.value.netWeight * 1.12)
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => k !== 'netWeight'))
  toast.add({ title: text('已按商品明细重算表头净重', 'Header net weight synced from items'), color: 'success' })
}

function toggleDoc(doc: string) {
  const i = form.value.attachedDocs.indexOf(doc)
  if (i >= 0) form.value.attachedDocs.splice(i, 1)
  else form.value.attachedDocs.push(doc)
}

const makeEmptyCommodityRow = (): CommodityRow => mkItem(nextItemId.value++, '', '', '', 1, '件', 0, '中国', 10, 0.13)
function addCommodityRow(preset?: 'ic' | 'sensor') {
  const id = nextItemId.value++
  if (preset === 'ic') form.value.items.push(mkItem(id, '8541499000', '光电耦合器阵列', 'SMD-16 车规级隔离模块', 1200, '个', 14.5, '马来西亚', 180))
  else if (preset === 'sensor') form.value.items.push(mkItem(id, '9027899090', '在线光谱膜厚测量探头', '波长 200-1000nm', 6, '套', 4800, '德国', 210))
  else form.value.items.push(makeEmptyCommodityRow())
}

const commodityColumns = computed<EditableSubtableColumn[]>(() => [
  { key: 'hsCode', label: text('HS 编码（10位）', 'HS code'), type: 'text', width: '132px', required: true },
  { key: 'name', label: text('商品名称与规格', 'Description & spec'), type: 'text', width: '196px', required: true },
  { key: 'qty', label: text('数量 / 单位', 'Qty / Unit'), type: 'number', width: '110px', align: 'right', sum: true },
  { key: 'unitPrice', label: text('单价', 'Unit price'), type: 'number', width: '96px', align: 'right', step: 0.01, min: 0 },
  { key: 'amount', label: text('总价', 'Amount'), type: 'readonly', width: '112px', align: 'right' },
  { key: 'netWeight', label: text('净重 (KG)', 'Net KG'), type: 'number', width: '96px', align: 'right', step: 0.1, min: 0, sum: true },
  { key: 'origin', label: text('原产国', 'Origin'), type: 'text', width: '96px' },
  { key: 'dutyMode', label: text('征免', 'Duty mode'), type: 'select', width: '116px', options: ['照章征税', '全免', '保证金'].map(v => ({ label: v, value: v })) }
])

function saveDraft() {
  lastDraftAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  toast.add({ title: text('报关草稿已本地暂存', 'Declaration draft saved'), description: `${text('暂存时间', 'Saved at')} ${lastDraftAt.value}`, color: 'neutral' })
}
function submitDeclaration() {
  if (!validateAll()) {
    jumpToFirstError()
    toast.add({ title: text(`发现 ${totalErrorsCount.value} 处校验问题`, `${totalErrorsCount.value} validation issue(s) found`), description: text('请查看左侧导航角标或高亮字段后重新提交。', 'Check error badges in the outline and highlighted fields.'), color: 'error' })
    return
  }
  receiptModalOpen.value = true
  toast.add({ title: text('报关单校验通过，已生成电子回执', 'Declaration validated & receipt generated'), color: 'success' })
}

const headerFields = computed<FieldGridItem[]>(() => [
  { key: 'preEntryNo', label: text('预录入编号', 'Pre-entry No.'), required: true, inputClass: 'font-mono text-xs', placeholder: 'PRE-20261206-...' },
  { key: 'customsNo', label: text('海关编号（18位）', 'Customs No.'), inputClass: 'font-mono text-xs', placeholder: text('正式申报后回填', 'Assigned on filing') },
  { key: 'declarePort', label: text('申报地海关', 'Declaration port'), kind: 'select', required: true, items: portOptions, placeholder: text('选择申报海关', 'Select port') },
  { key: 'entryPort', label: text('进出境关别', 'Entry/Exit port'), placeholder: text('例：2200 上海海关', 'e.g. 2200 Shanghai') },
  { key: 'declareDate', label: text('申报日期', 'Filing date'), kind: 'date', required: true, inputClass: 'tabular-nums' },
  { key: 'contractNo', label: text('合同协议号', 'Contract No.'), required: true, inputClass: 'font-mono text-xs', placeholder: 'CT-SH-2026-...' },
  { key: 'tradeMode', label: text('监管方式', 'Trade mode'), kind: 'select', items: tradeModeOptions },
  { key: 'exemptionNature', label: text('征免性质', 'Exemption nature'), kind: 'select', items: ['101 一般征税', '502 鼓励项目', '601 中外合资', '299 其他法定'] },
  { key: 'tradeTerm', label: text('成交方式 (Incoterms)', 'Trade term'), kind: 'toggle', spanClass: 'sm:col-span-2', items: ['FOB', 'CIF', 'CFR', 'EXW'].map(v => ({ value: v, label: v })) },
  { key: 'currency', label: text('申报币制', 'Currency'), kind: 'select', items: ['USD', 'EUR', 'CNY', 'JPY'] }
])

const partyFields = computed<FieldGridItem[]>(() => [
  { key: 'domesticCode', label: text('境内收发货人信用代码', 'Domestic credit code (18 chars)'), required: true, inputClass: 'font-mono text-xs', placeholder: '91310115MA1K...' },
  { key: 'domesticName', label: text('境内收发货人名称', 'Domestic entity name'), required: true, spanClass: 'lg:col-span-2' },
  { key: 'overseasAeo', label: text('境外 AEO 编码', 'Overseas AEO code'), inputClass: 'font-mono text-xs' },
  { key: 'overseasName', label: text('境外收发货人名称', 'Overseas entity name'), required: true, spanClass: 'lg:col-span-2' },
  { key: 'consumerName', label: text('消费使用 / 生产销售单位', 'Consumer / producer') },
  { key: 'brokerName', label: text('申报单位名称', 'Customs broker') },
  { key: 'contactPhone', label: text('联系专员 / 电话', 'Contact phone'), kind: 'pair', required: true, pair: { leftKey: 'contactName', rightKey: 'contactPhone', leftPlaceholder: text('姓名', 'Name'), rightPlaceholder: text('联系电话', 'Phone') } }
])

const transportFields = computed<FieldGridItem[]>(() => [
  { key: 'vesselVoyage', label: text('运输工具及航次号', 'Vessel / Voyage'), required: true, spanClass: 'sm:col-span-2', inputClass: 'font-mono text-xs' },
  { key: 'billNo', label: text('提运单号 (B/L)', 'Bill of lading'), required: true, inputClass: 'font-mono text-xs' },
  { key: 'originCountry', label: text('启运国 / 抵运国', 'Origin / Destination'), required: true },
  { key: 'stopoverPort', label: text('经停港', 'Port of call') },
  { key: 'packageType', label: text('包装种类', 'Package type') },
  { key: 'packagesCount', label: text('总件数', 'Packages'), kind: 'number', min: 1, required: true }
])

const feeFields = computed<FieldGridItem[]>(() => [
  { key: 'freight', label: `${text('运费', 'Freight')} (${form.value.currency})`, kind: 'number', step: 0.01, required: requiresFreightInsurance.value },
  { key: 'insurance', label: `${text('保费', 'Insurance')} (${form.value.currency})`, kind: 'number', step: 0.01, required: requiresFreightInsurance.value },
  { key: 'otherFee', label: `${text('杂费', 'Misc fee')} (${form.value.currency})`, kind: 'number', step: 0.01 }
])
</script>

<template>
  <div class="flex min-w-0 flex-col overflow-hidden rounded-xl border border-default bg-default shadow-2xs">
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-5 py-3">
      <div class="flex min-w-0 items-center gap-3">
        <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-ship" class="size-4" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="truncate text-sm font-semibold text-highlighted">
              {{ text('海关进出口货物报关单', 'Customs Import/Export Declaration') }}
            </h2>
            <span v-if="form.preEntryNo" class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">{{ form.preEntryNo }}</span>
            <UBadge :color="form.direction === 'import' ? 'primary' : 'info'" variant="soft" size="xs">
              {{ form.direction === 'import' ? text('进口申报', 'Import') : text('出口申报', 'Export') }}
            </UBadge>
            <span v-if="lastDraftAt" class="text-[11px] text-dimmed">{{ text('暂存于', 'Draft') }} {{ lastDraftAt }}</span>
          </div>
          <p class="mt-0.5 truncate text-xs text-muted">
            {{ form.declarePort || text('待选择申报海关', 'Select customs port') }} · {{ form.tradeTerm }} · {{ form.currency }}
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
          icon="i-lucide-file-check-2"
          :label="text('校验并生成申报回执', 'Validate & file receipt')"
          @click="submitDeclaration"
        />
      </div>
    </header>

    <DocumentFormToolbar
      :total-errors="totalErrorsCount"
      :error-banner-title="text(`发现 ${totalErrorsCount} 处校验错误，请核对高亮字段或点击右侧定位。`, `${totalErrorsCount} validation issue(s) found.`)"
      :error-entries="errorEntries"
      :sections="sectionStats"
      :completion-pct="completionPct"
      :nav-label="text('报关单分区导航', 'Declaration sections')"
      :readiness-label="text('完整度', 'Readiness')"
      @scroll-to="scrollToSection"
      @jump-to-error="jumpToFirstError"
    >
      <template #telemetry>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span class="text-muted">{{ text('原币货值', 'Goods total') }}: <strong class="ms-1 font-semibold text-highlighted">{{ form.currency }} {{ number(itemsTotalAmount, { maximumFractionDigits: 0 }) }}</strong></span>
          <span class="text-muted">{{ text('预估税费', 'Est. tax') }}: <strong class="ms-1 font-semibold text-primary">¥{{ number(estimatedTaxTotal, { maximumFractionDigits: 0 }) }}</strong></span>
          <span class="text-muted">{{ text('随附单证', 'Documents') }}: <strong class="ms-1 font-medium text-highlighted">{{ form.attachedDocs.length }} / {{ docOptions.length }}</strong></span>
          <span class="text-muted">{{ text('明细净重', 'Items net wt') }}: <strong class="ms-1 font-medium text-highlighted">{{ itemsTotalNetWeight }} KG</strong></span>
        </div>
        <div v-if="form.netWeight !== null" class="flex items-center gap-2">
          <UBadge :color="Math.abs(itemsWeightDiff) < 0.01 ? 'success' : 'warning'" variant="soft" size="xs">
            {{ Math.abs(itemsWeightDiff) < 0.01 ? text('净重与单头一致', 'Matches header net weight') : `${text('净重差异', 'Diff')}: ${itemsWeightDiff > 0 ? `+${itemsWeightDiff}` : itemsWeightDiff} KG` }}
          </UBadge>
          <UButton
            v-if="Math.abs(itemsWeightDiff) >= 0.01"
            size="xs"
            color="warning"
            variant="outline"
            icon="i-lucide-refresh-cw"
            :label="text('同步至单头净重', 'Sync header net wt')"
            @click="syncHeaderNetWeight"
          />
        </div>
      </template>
    </DocumentFormToolbar>

    <div class="min-w-0 divide-y divide-default bg-default">
      <section :id="sectionIds.header" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">01</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('申报单头与口岸', 'Header & port') }}
              </h3>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('FOB/EXW 进口条款将自动联动要求申报运费与保费。', 'FOB/EXW import terms trigger freight & insurance requirements.') }}
            </p>
          </div>
          <UToggleGroup
            :model-value="form.direction"
            :items="[{ value: 'import', label: text('进口申报', 'Import') }, { value: 'export', label: text('出口申报', 'Export') }]"
            size="xs"
            color="neutral"
            active-color="primary"
            active-variant="soft"
            class="gap-0.5 rounded-md bg-muted p-0.5"
            @update:model-value="v => { if (v === 'import' || v === 'export') form.direction = v }"
          />
        </div>
        <FieldGrid v-model="form" :fields="headerFields" :errors="fieldErrors">
          <template #extra>
            <div class="flex items-end">
              <p class="text-xs leading-5 text-muted">
                {{ requiresFreightInsurance ? text('当前条款需在 04 区填报运保费。', 'Freight & insurance required in Section 04.') : text('CIF/CFR 条款已含主运费。', 'Main freight included in trade term.') }}
              </p>
            </div>
          </template>
        </FieldGrid>
      </section>

      <section :id="sectionIds.parties" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-semibold text-primary">02</span>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('收发货人与申报单位', 'Parties & declarant') }}
            </h3>
          </div>
          <p class="mt-0.5 text-xs text-muted">
            {{ text('核验 18 位统一社会信用代码与境外 AEO 资质编码。', 'Validates 18-char domestic credit code and overseas AEO entity.') }}
          </p>
        </div>
        <FieldGrid
          v-model="form"
          :fields="partyFields"
          :errors="fieldErrors"
          grid-class="grid min-w-0 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3"
        />
      </section>

      <section :id="sectionIds.transport" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">03</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('运输、包装与集装箱', 'Transport & packaging') }}
              </h3>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('含毛重/净重实时交叉约束与 ISO 集装箱号动态管理。', 'Live gross/net weight cross-check and dynamic ISO containers.') }}
            </p>
          </div>
          <UToggleGroup
            :model-value="form.transportMode"
            :items="[{ value: 'sea', icon: 'i-lucide-ship', label: text('水路', 'Sea') }, { value: 'air', icon: 'i-lucide-plane', label: text('航空', 'Air') }, { value: 'road', icon: 'i-lucide-truck', label: text('公路', 'Road') }]"
            size="xs"
            color="neutral"
            active-color="neutral"
            active-variant="outline"
            class="gap-0.5 rounded-md bg-muted p-0.5"
            @update:model-value="v => { if (v === 'sea' || v === 'air' || v === 'road') form.transportMode = v }"
          />
        </div>

        <div class="space-y-4">
          <UAlert
            v-if="weightCrossError"
            color="error"
            variant="soft"
            icon="i-lucide-scale"
            :title="weightCrossError"
          />
          <FieldGrid v-model="form" :fields="transportFields" :errors="fieldErrors">
            <template #extra>
              <div class="grid grid-cols-2 gap-2">
                <UFormField :label="text('毛重 (KG)', 'Gross (KG)')" required :error="fieldErrors.grossWeight">
                  <UInput
                    v-model.number="form.grossWeight"
                    type="number"
                    min="0"
                    step="0.01"
                    class="w-full tabular-nums"
                  />
                </UFormField>
                <UFormField :label="text('净重 (KG)', 'Net (KG)')" required :error="fieldErrors.netWeight || weightCrossError">
                  <UInput
                    v-model.number="form.netWeight"
                    type="number"
                    min="0"
                    step="0.01"
                    class="w-full tabular-nums"
                  />
                </UFormField>
              </div>
            </template>
          </FieldGrid>

          <div class="rounded-lg border border-default bg-muted/20 p-3">
            <div class="mb-2 flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-highlighted">{{ text('集装箱箱号清单', 'Container list') }} <span class="ms-1 text-muted tabular-nums">({{ form.containers.length }})</span></span>
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-plus"
                :label="text('添加集装箱', 'Add container')"
                @click="form.containers.push({ containerNo: '', spec: '40GP' })"
              />
            </div>
            <div v-if="form.containers.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="(box, idx) in form.containers" :key="idx" class="flex items-center gap-1.5 rounded-md border border-default bg-default p-1.5">
                <UInput
                  v-model="box.containerNo"
                  size="xs"
                  class="min-w-0 flex-1 font-mono"
                  placeholder="CSNU7248190"
                />
                <USelect
                  v-model="box.spec"
                  size="xs"
                  :items="['20GP', '40GP', '40HQ']"
                  class="w-20 shrink-0"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-x"
                  square
                  :aria-label="text('移除集装箱', 'Remove container')"
                  @click="form.containers.splice(idx, 1)"
                />
              </div>
            </div>
            <p v-else class="text-xs text-muted">
              {{ text('散货或空运无需填写集装箱号。', 'Optional for LCL / air freight.') }}
            </p>
          </div>
        </div>
      </section>

      <section :id="sectionIds.fees" class="min-w-0 space-y-4 px-5 py-5 sm:px-6">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-semibold text-primary">04</span>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('费用、单证与声明', 'Fees & declarations') }}
            </h3>
          </div>
          <p class="mt-0.5 text-xs text-muted">
            {{ text('核对杂费及随附单证，确认价格影响与特许权使用费。', 'Term-driven fees, attached documents and compliance switches.') }}
          </p>
        </div>

        <div class="space-y-4">
          <FieldGrid
            v-model="form"
            :fields="feeFields"
            :errors="fieldErrors"
            grid-class="grid grid-cols-1 gap-4 sm:grid-cols-3"
          />

          <UFormField :label="text('随附单证（多选）', 'Attached documents')" required :error="fieldErrors.attachedDocs">
            <div class="flex flex-wrap gap-2">
              <button
                v-for="doc in docOptions"
                :key="doc"
                type="button"
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
                :class="form.attachedDocs.includes(doc) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-default bg-default text-muted hover:text-highlighted'"
                @click="toggleDoc(doc)"
              >
                <UIcon :name="form.attachedDocs.includes(doc) ? 'i-lucide-check' : 'i-lucide-plus'" class="size-3.5" />
                <span>{{ doc }}</span>
              </button>
            </div>
          </UFormField>

          <div class="grid grid-cols-1 gap-3 rounded-lg border border-default bg-muted/20 p-3 sm:grid-cols-3">
            <USwitch v-model="form.specialRelation" :label="text('存在特殊关系', 'Special relationship')" size="sm" />
            <USwitch v-model="form.priceInfluence" :label="text('价格受影响确认', 'Price influence')" size="sm" />
            <USwitch v-model="form.royaltyConfirm" :label="text('支付特许权使用费', 'Royalty payment')" size="sm" />
          </div>

          <UFormField :label="text('标记唛码及备注', 'Shipping marks & remarks')">
            <UTextarea v-model="form.marksAndNotes" :rows="2" class="w-full" />
          </UFormField>
        </div>
      </section>

      <section :id="sectionIds.items" class="min-w-0 space-y-4 px-5 py-6 sm:px-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">05</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('商品项申报明细表', 'Commodity declaration ledger') }}
              </h3>
              <UBadge
                color="neutral"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              >
                {{ form.items.length }} {{ text('项', 'items') }}
              </UBadge>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('支持快速预制商品插入、行复制与实时货值/税费/净重对账。', 'Preset quick-add, row duplication, live totals, tax & weight reconciliation.') }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-cpu"
              :label="text('+ 芯片元件', '+ IC sample')"
              @click="addCommodityRow('ic')"
            />
            <UButton
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-microscope"
              :label="text('+ 光学探头', '+ Optical sample')"
              @click="addCommodityRow('sensor')"
            />
            <UButton
              size="xs"
              color="primary"
              variant="soft"
              icon="i-lucide-plus"
              :label="text('新增空行', 'Add row')"
              @click="addCommodityRow()"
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
          :columns="commodityColumns"
          :add-label="text('新增空行', 'Add row')"
          :create-row="makeEmptyCommodityRow"
          :min-rows="1"
        >
          <template #cell-hsCode="{ row, index }">
            <UInput
              v-model="row.hsCode"
              size="xs"
              class="w-full font-mono"
              :color="fieldErrors[`item_${index}_hsCode`] ? 'error' : 'neutral'"
              placeholder="8542319000"
            />
            <p v-if="fieldErrors[`item_${index}_hsCode`]" class="mt-0.5 text-[10px] text-error">
              {{ fieldErrors[`item_${index}_hsCode`] }}
            </p>
          </template>
          <template #cell-name="{ row, index }">
            <div class="space-y-1">
              <UInput
                v-model="row.name"
                size="xs"
                class="w-full"
                :color="fieldErrors[`item_${index}_name`] ? 'error' : 'neutral'"
                :placeholder="text('商品中文名称', 'Commodity name')"
              />
              <UInput
                v-model="row.spec"
                size="xs"
                class="w-full text-muted"
                :placeholder="text('规格型号要素', 'Specification')"
              />
            </div>
          </template>
          <template #cell-qty="{ row }">
            <div class="space-y-1">
              <UInput
                v-model.number="row.qty"
                type="number"
                min="0"
                size="xs"
                class="w-full text-end tabular-nums"
              />
              <UInput v-model="row.unit" size="xs" class="w-full" />
            </div>
          </template>
          <template #cell-amount="{ row }">
            <span class="font-mono font-semibold text-highlighted tabular-nums">
              {{ form.currency }} {{ number((Number(row.qty) || 0) * (Number(row.unitPrice) || 0), { maximumFractionDigits: 2 }) }}
            </span>
          </template>
        </ProEditableSubtable>

        <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-muted/25 px-4 py-3 text-xs tabular-nums">
          <div class="flex flex-wrap items-center gap-4">
            <span>{{ text('明细项数', 'Lines') }}: <strong class="font-semibold text-highlighted">{{ form.items.length }}</strong></span>
            <span>{{ text('明细合计净重', 'Items net weight') }}: <strong class="font-semibold text-highlighted">{{ itemsTotalNetWeight }} KG</strong></span>
            <UBadge
              v-if="form.netWeight !== null"
              :color="Math.abs(itemsWeightDiff) < 0.01 ? 'success' : 'warning'"
              variant="soft"
              size="xs"
            >
              {{ Math.abs(itemsWeightDiff) < 0.01 ? text('净重与单头一致', 'Matches header net weight') : `${text('与表头差', 'Diff')}: ${itemsWeightDiff > 0 ? `+${itemsWeightDiff}` : itemsWeightDiff} KG` }}
            </UBadge>
            <UButton
              v-if="Math.abs(itemsWeightDiff) >= 0.01"
              size="xs"
              color="warning"
              variant="outline"
              icon="i-lucide-refresh-cw"
              :label="text('同步至单头净重', 'Sync to header')"
              @click="syncHeaderNetWeight"
            />
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <span>{{ text('原币货值合计', 'Goods total') }}: <strong class="font-semibold text-highlighted">{{ form.currency }} {{ number(itemsTotalAmount, { maximumFractionDigits: 2 }) }}</strong></span>
            <span>{{ text('预估综合税额', 'Est. duty & VAT') }}: <strong class="font-semibold text-primary">¥{{ number(estimatedTaxTotal, { maximumFractionDigits: 0 }) }}</strong></span>
          </div>
        </div>
      </section>
    </div>

    <UModal
      v-model:open="receiptModalOpen"
      :title="text('海关电子申报预校验回执', 'Customs Pre-filing Receipt')"
      :description="text('以下为结构化申报回执与标准 JSON 报文预览（本地演示）。', 'Structured declaration summary and normalized JSON payload.')"
      :ui="{ content: 'sm:max-w-2xl' }"
    >
      <template #body>
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3 rounded-lg border border-default bg-muted/30 p-3.5 sm:grid-cols-3">
            <div>
              <p class="text-muted">
                {{ text('预录入编号', 'Pre-entry No.') }}
              </p>
              <p class="mt-0.5 font-mono font-semibold text-highlighted">
                {{ form.preEntryNo }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('申报关别 / 条款', 'Port / Term') }}
              </p>
              <p class="mt-0.5 font-medium text-highlighted">
                {{ form.declarePort }} · {{ form.tradeTerm }}
              </p>
            </div>
            <div>
              <p class="text-muted">
                {{ text('原币货值 / 预估税费', 'Value / Est. Tax') }}
              </p>
              <p class="mt-0.5 font-semibold text-primary tabular-nums">
                {{ form.currency }} {{ number(itemsTotalAmount, { maximumFractionDigits: 2 }) }} / ¥{{ number(estimatedTaxTotal, { maximumFractionDigits: 0 }) }}
              </p>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <span class="font-medium text-highlighted">{{ text('申报报文数据结构', 'Normalized JSON Payload') }}</span>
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
          <UButton size="sm" :label="text('完成确认', 'Done')" @click="receiptModalOpen = false" />
        </div>
      </template>
    </UModal>
  </div>
</template>
