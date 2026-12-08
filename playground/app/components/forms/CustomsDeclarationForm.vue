<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const { text, number } = useLibraryLocale()
const toast = useToast()

interface ContainerItem {
  containerNo: string
  spec: '20GP' | '40GP' | '40HQ'
}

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

function createSampleState(): CustomsFormState {
  return {
    direction: 'import',
    preEntryNo: 'PRE-20261206-8842',
    customsNo: '220120261000491827',
    declarePort: '2201 上海浦东机场海关',
    entryPort: '2200 上海海关',
    declareDate: '2026-12-06',
    contractNo: 'CT-SH-2026-0912',
    tradeMode: '0110 一般贸易',
    exemptionNature: '101 一般征税',
    tradeTerm: 'FOB',
    currency: 'USD',
    domesticCode: '91310115MA1K38920X',
    domesticName: '上海微芯智能制造股份有限公司',
    overseasAeo: 'JP-AEO-004918',
    overseasName: 'TOKYO PRECISION OPTICS K.K.',
    consumerName: '上海微芯智能制造股份有限公司（浦东晶圆二厂）',
    brokerName: '中远海运报关代理有限公司',
    contactName: '陆沉舟',
    contactPhone: '13817620914',
    transportMode: 'sea',
    vesselVoyage: 'COSCO SHIPPING GEMINI / 048E',
    billNo: 'COSU6391820471',
    originCountry: '日本 (JPN)',
    stopoverPort: '大阪港 (OSA)',
    packageType: '纸箱及托盘混合包装',
    packagesCount: 42,
    grossWeight: 3860,
    netWeight: 3420,
    containers: [
      { containerNo: 'CSNU7248190', spec: '40HQ' },
      { containerNo: 'TCNU3910422', spec: '20GP' }
    ],
    freight: 2450,
    insurance: 380,
    otherFee: 120,
    attachedDocs: ['商业发票', '装箱单', '提单', '原产地证 CO'],
    specialRelation: false,
    priceInfluence: false,
    royaltyConfirm: false,
    marksAndNotes: 'N/M · 精密光学设备请防潮轻放，外箱附恒温标识。',
    items: [
      {
        id: 1,
        hsCode: '8542319000',
        name: '高速数字信号处理器芯片',
        spec: 'BGA-512 封装 / 14nm 工业级',
        qty: 4800,
        unit: '个',
        unitPrice: 28.5,
        origin: '日本',
        netWeight: 1240,
        dutyMode: '照章征税',
        taxRate: 0.13
      },
      {
        id: 2,
        hsCode: '9031499090',
        name: '晶圆表面激光缺陷检测仪',
        spec: '分辨率 0.12μm · 双通道光学模块',
        qty: 4,
        unit: '台',
        unitPrice: 36500,
        origin: '日本',
        netWeight: 1680,
        dutyMode: '照章征税',
        taxRate: 0.17
      },
      {
        id: 3,
        hsCode: '8501520000',
        name: '高响应交流伺服电机组件',
        spec: '额定功率 2.4kW / 200V AC',
        qty: 36,
        unit: '套',
        unitPrice: 640,
        origin: '日本',
        netWeight: 500,
        dutyMode: '照章征税',
        taxRate: 0.15
      }
    ]
  }
}

function createEmptyState(): CustomsFormState {
  return {
    direction: 'import',
    preEntryNo: '',
    customsNo: '',
    declarePort: '',
    entryPort: '',
    declareDate: '2026-12-06',
    contractNo: '',
    tradeMode: '0110 一般贸易',
    exemptionNature: '101 一般征税',
    tradeTerm: 'FOB',
    currency: 'USD',
    domesticCode: '',
    domesticName: '',
    overseasAeo: '',
    overseasName: '',
    consumerName: '',
    brokerName: '',
    contactName: '',
    contactPhone: '',
    transportMode: 'sea',
    vesselVoyage: '',
    billNo: '',
    originCountry: '',
    stopoverPort: '',
    packageType: '',
    packagesCount: null,
    grossWeight: null,
    netWeight: null,
    containers: [],
    freight: null,
    insurance: null,
    otherFee: 0,
    attachedDocs: [],
    specialRelation: false,
    priceInfluence: false,
    royaltyConfirm: false,
    marksAndNotes: '',
    items: []
  }
}

const form = ref<CustomsFormState>(createSampleState())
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

const requiresFreightInsurance = computed(() =>
  form.value.direction === 'import' && (form.value.tradeTerm === 'FOB' || form.value.tradeTerm === 'EXW')
)

const currencyMultiplier: Record<CustomsFormState['currency'], number> = {
  USD: 7.24,
  EUR: 7.78,
  CNY: 1,
  JPY: 0.048
}

const itemsTotalAmount = computed(() =>
  form.value.items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0)
)

const itemsTotalNetWeight = computed(() =>
  form.value.items.reduce((sum, item) => sum + (Number(item.netWeight) || 0), 0)
)

const estimatedTaxTotal = computed(() => {
  const rateToCny = currencyMultiplier[form.value.currency]
  return form.value.items.reduce((sum, item) => {
    const lineValue = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0) * rateToCny
    return sum + lineValue * (Number(item.taxRate) || 0)
  }, 0)
})

const weightCrossError = computed(() => {
  if (form.value.grossWeight !== null && form.value.netWeight !== null && form.value.netWeight > form.value.grossWeight) {
    return text('净重不能大于毛重，请核对包装重量。', 'Net weight cannot exceed gross weight.')
  }
  return ''
})

const itemsWeightDiff = computed(() => {
  if (form.value.netWeight === null) return 0
  return Math.round((itemsTotalNetWeight.value - form.value.netWeight) * 100) / 100
})

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const reqMsg = text('该项为必填项', 'Required field')

  if (!form.value.preEntryNo.trim()) errors.preEntryNo = reqMsg
  if (!form.value.declarePort.trim()) errors.declarePort = reqMsg
  if (!form.value.contractNo.trim()) errors.contractNo = reqMsg
  if (!form.value.declareDate.trim()) errors.declareDate = reqMsg

  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(form.value.domesticCode.trim())) {
    errors.domesticCode = text('请输入 18 位统一社会信用代码', 'Enter an 18-char unified credit code')
  }
  if (!form.value.domesticName.trim()) errors.domesticName = reqMsg
  if (!form.value.overseasName.trim()) errors.overseasName = reqMsg
  if (!form.value.contactPhone.trim()) errors.contactPhone = reqMsg

  if (!form.value.vesselVoyage.trim()) errors.vesselVoyage = reqMsg
  if (!form.value.billNo.trim()) errors.billNo = reqMsg
  if (!form.value.originCountry.trim()) errors.originCountry = reqMsg
  if (!form.value.packagesCount || form.value.packagesCount <= 0) {
    errors.packagesCount = text('件数须大于 0', 'Packages must be > 0')
  }
  if (!form.value.grossWeight || form.value.grossWeight <= 0) {
    errors.grossWeight = text('毛重须大于 0', 'Gross weight must be > 0')
  }
  if (!form.value.netWeight || form.value.netWeight <= 0) {
    errors.netWeight = text('净重须大于 0', 'Net weight must be > 0')
  } else if (form.value.grossWeight !== null && form.value.netWeight > form.value.grossWeight) {
    errors.netWeight = weightCrossError.value
  }

  if (requiresFreightInsurance.value) {
    if (form.value.freight === null || form.value.freight <= 0) {
      errors.freight = text(`${form.value.tradeTerm} 进口需申报运费`, `${form.value.tradeTerm} import requires freight`)
    }
    if (form.value.insurance === null || form.value.insurance < 0) {
      errors.insurance = text(`${form.value.tradeTerm} 进口需申报保费`, `${form.value.tradeTerm} import requires insurance`)
    }
  }
  if (!form.value.attachedDocs.length) {
    errors.attachedDocs = text('请至少勾选一份随附单证', 'Select at least one attached document')
  }

  if (!form.value.items.length) {
    errors.items = text('请至少添加一条商品申报明细', 'Add at least one commodity item')
  } else {
    form.value.items.forEach((item, idx) => {
      if (!/^\d{10}$/.test(item.hsCode.trim())) {
        errors[`item_${idx}_hsCode`] = text(`第 ${idx + 1} 项 HS 编码须为 10 位数字`, `Row ${idx + 1} HS code must be 10 digits`)
      }
      if (!item.name.trim()) {
        errors[`item_${idx}_name`] = text(`第 ${idx + 1} 项缺少商品名称`, `Row ${idx + 1} missing item name`)
      }
      if (!item.qty || item.qty <= 0 || item.unitPrice < 0) {
        errors[`item_${idx}_qty`] = text(`第 ${idx + 1} 项数量或单价无效`, `Row ${idx + 1} has invalid qty/price`)
      }
    })
  }

  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

const sectionStats = computed(() => {
  const errKeys = Object.keys(fieldErrors.value)
  const countErrors = (keys: string[], prefix?: string) =>
    errKeys.filter(k => keys.includes(k) || (prefix ? k.startsWith(prefix) : false)).length

  const headerDone = [form.value.preEntryNo, form.value.declarePort, form.value.contractNo, form.value.declareDate].filter(Boolean).length
  const partiesDone = [form.value.domesticCode, form.value.domesticName, form.value.overseasName, form.value.contactPhone].filter(Boolean).length
  const transportDone = [
    form.value.vesselVoyage,
    form.value.billNo,
    form.value.originCountry,
    form.value.packagesCount && form.value.packagesCount > 0 ? 'ok' : '',
    form.value.grossWeight && form.value.grossWeight > 0 ? 'ok' : '',
    form.value.netWeight && form.value.netWeight > 0 ? 'ok' : ''
  ].filter(Boolean).length
  const feesDone = [
    !requiresFreightInsurance.value || (form.value.freight !== null && form.value.freight > 0) ? 'ok' : '',
    form.value.attachedDocs.length > 0 ? 'ok' : ''
  ].filter(Boolean).length
  const itemsDone = form.value.items.length > 0 && form.value.items.every(i => /^\d{10}$/.test(i.hsCode) && i.name.trim() && i.qty > 0) ? 1 : 0

  return [
    {
      id: sectionIds.header,
      step: '01',
      label: text('申报单头', 'Header'),
      done: headerDone,
      total: 4,
      errors: countErrors(['preEntryNo', 'declarePort', 'contractNo', 'declareDate'])
    },
    {
      id: sectionIds.parties,
      step: '02',
      label: text('收发货人', 'Parties'),
      done: partiesDone,
      total: 4,
      errors: countErrors(['domesticCode', 'domesticName', 'overseasName', 'contactPhone'])
    },
    {
      id: sectionIds.transport,
      step: '03',
      label: text('运输包装', 'Transport'),
      done: transportDone,
      total: 6,
      errors: countErrors(['vesselVoyage', 'billNo', 'originCountry', 'packagesCount', 'grossWeight', 'netWeight'])
    },
    {
      id: sectionIds.fees,
      step: '04',
      label: text('费用单证', 'Fees & docs'),
      done: feesDone,
      total: 2,
      errors: countErrors(['freight', 'insurance', 'attachedDocs'])
    },
    {
      id: sectionIds.items,
      step: '05',
      label: text('商品明细', 'Commodities'),
      done: itemsDone,
      total: 1,
      errors: countErrors(['items'], 'item_')
    }
  ]
})

const totalErrorsCount = computed(() => Object.keys(fieldErrors.value).length)
const errorEntries = computed(() => {
  const resolveSection = (key: string) => {
    if (['preEntryNo', 'declarePort', 'contractNo', 'declareDate'].includes(key)) return { id: sectionIds.header, label: text('申报单头', 'Header') }
    if (['domesticCode', 'domesticName', 'overseasName', 'contactPhone'].includes(key)) return { id: sectionIds.parties, label: text('收发货人', 'Parties') }
    if (['vesselVoyage', 'billNo', 'originCountry', 'packagesCount', 'grossWeight', 'netWeight'].includes(key)) return { id: sectionIds.transport, label: text('运输包装', 'Transport') }
    if (['freight', 'insurance', 'attachedDocs'].includes(key)) return { id: sectionIds.fees, label: text('费用单证', 'Fees') }
    return { id: sectionIds.items, label: text('商品明细', 'Commodities') }
  }
  return Object.entries(fieldErrors.value).map(([key, message]) => {
    const sec = resolveSection(key)
    return { key, message, sectionId: sec.id, sectionLabel: sec.label }
  })
})
const completionPct = computed(() => {
  const done = sectionStats.value.reduce((s, item) => s + item.done, 0)
  const total = sectionStats.value.reduce((s, item) => s + item.total, 0)
  return total ? Math.round((done / total) * 100) : 0
})

function scrollToSection(id: string) {
  if (!import.meta.client) return
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function jumpToFirstError() {
  const firstBad = sectionStats.value.find(s => s.errors > 0)
  if (firstBad) scrollToSection(firstBad.id)
}

function fillSample() {
  form.value = createSampleState()
  fieldErrors.value = {}
  toast.add({ title: text('已填充标准进口报关单示例', 'Standard import sample loaded'), color: 'primary' })
}

function clearForm() {
  form.value = createEmptyState()
  fieldErrors.value = {}
  toast.add({ title: text('已清空表单内容', 'Form cleared'), color: 'neutral' })
}

function triggerErrorDemo() {
  form.value = {
    ...createSampleState(),
    domesticCode: '91310115INVALID',
    grossWeight: 1200,
    netWeight: 2600,
    freight: null,
    tradeTerm: 'FOB'
  }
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
    {
      label: text('填充标准进口示例', 'Fill standard import sample'),
      icon: 'i-lucide-sparkles',
      onSelect: fillSample
    },
    {
      label: text('演示跨字段校验定位', 'Demo validation jump'),
      icon: 'i-lucide-triangle-alert',
      onSelect: triggerErrorDemo
    }
  ],
  [
    {
      label: text('清空全部字段', 'Clear all fields'),
      icon: 'i-lucide-eraser',
      onSelect: clearForm
    }
  ]
])

function syncHeaderNetWeight() {
  form.value.netWeight = Math.round(itemsTotalNetWeight.value * 100) / 100
  if (form.value.grossWeight !== null && form.value.grossWeight < form.value.netWeight) {
    form.value.grossWeight = Math.round(form.value.netWeight * 1.12)
  }
  if (fieldErrors.value.netWeight) {
    fieldErrors.value = Object.fromEntries(
      Object.entries(fieldErrors.value).filter(([key]) => key !== 'netWeight')
    )
  }
  toast.add({ title: text('已按商品明细重算表头净重', 'Header net weight synced from items'), color: 'success' })
}

function addContainer() {
  form.value.containers.push({ containerNo: '', spec: '40GP' })
}

function removeContainer(index: number) {
  form.value.containers.splice(index, 1)
}

function toggleDoc(doc: string) {
  const idx = form.value.attachedDocs.indexOf(doc)
  if (idx >= 0) {
    form.value.attachedDocs.splice(idx, 1)
  } else {
    form.value.attachedDocs.push(doc)
  }
}

function addCommodityRow(preset?: 'ic' | 'sensor') {
  const id = nextItemId.value++
  if (preset === 'ic') {
    form.value.items.push({
      id,
      hsCode: '8541499000',
      name: '光电耦合器阵列',
      spec: 'SMD-16 车规级隔离模块',
      qty: 1200,
      unit: '个',
      unitPrice: 14.5,
      origin: '马来西亚',
      netWeight: 180,
      dutyMode: '照章征税',
      taxRate: 0.13
    })
  } else if (preset === 'sensor') {
    form.value.items.push({
      id,
      hsCode: '9027899090',
      name: '在线光谱膜厚测量探头',
      spec: '波长 200-1000nm',
      qty: 6,
      unit: '套',
      unitPrice: 4800,
      origin: '德国',
      netWeight: 210,
      dutyMode: '照章征税',
      taxRate: 0.13
    })
  } else {
    form.value.items.push({
      id,
      hsCode: '',
      name: '',
      spec: '',
      qty: 1,
      unit: '件',
      unitPrice: 0,
      origin: '中国',
      netWeight: 10,
      dutyMode: '照章征税',
      taxRate: 0.13
    })
  }
}

function duplicateCommodityRow(row: CommodityRow) {
  form.value.items.push({ ...row, id: nextItemId.value++ })
}

function removeCommodityRow(index: number) {
  form.value.items.splice(index, 1)
}

function saveDraft() {
  lastDraftAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  toast.add({
    title: text('报关草稿已本地暂存', 'Declaration draft saved'),
    description: `${text('暂存时间', 'Saved at')} ${lastDraftAt.value}`,
    color: 'neutral'
  })
}

function submitDeclaration() {
  if (!validateAll()) {
    jumpToFirstError()
    toast.add({
      title: text(`发现 ${totalErrorsCount.value} 处校验问题`, `${totalErrorsCount.value} validation issue(s) found`),
      description: text('请查看左侧导航角标或高亮字段后重新提交。', 'Check error badges in the outline and highlighted fields.'),
      color: 'error'
    })
    return
  }
  receiptModalOpen.value = true
  toast.add({
    title: text('报关单校验通过，已生成电子回执', 'Declaration validated & receipt generated'),
    color: 'success'
  })
}

const portOptions = [
  '2201 上海浦东机场海关',
  '2202 上海外港海关',
  '2244 上海洋山海关',
  '5301 深圳皇岗海关',
  '5141 广州白云机场海关'
]

const tradeModeOptions = [
  '0110 一般贸易',
  '0615 进料对口',
  '1210 保税电商',
  '9610 跨境电商'
]

const docOptions = ['商业发票', '装箱单', '提单', '原产地证 CO', '3C认证', '动植物检疫证']
</script>

<template>
  <div class="flex flex-col overflow-hidden rounded-xl border border-default bg-default shadow-2xs">
    <!-- Top Command Bar -->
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
            <span v-if="form.preEntryNo" class="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted tabular-nums">
              {{ form.preEntryNo }}
            </span>
            <UBadge :color="form.direction === 'import' ? 'primary' : 'info'" variant="soft" size="xs">
              {{ form.direction === 'import' ? text('进口申报', 'Import') : text('出口申报', 'Export') }}
            </UBadge>
            <span v-if="lastDraftAt" class="text-[11px] text-dimmed">
              {{ text('暂存于', 'Draft') }} {{ lastDraftAt }}
            </span>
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

    <!-- Validation Error Banner -->
    <div
      v-if="totalErrorsCount > 0"
      class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-error/25 bg-error/5 px-5 py-2 text-xs text-error"
    >
      <div class="flex items-center gap-2 font-medium">
        <UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" />
        <span>{{ text(`发现 ${totalErrorsCount} 处校验错误，请核对高亮字段或点击右侧定位。`, `${totalErrorsCount} validation issue(s) found.`) }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <UPopover :content="{ align: 'end' }">
          <UButton
            size="xs"
            color="error"
            variant="ghost"
            icon="i-lucide-list-checks"
            :label="text(`错误清单 (${totalErrorsCount})`, `All (${totalErrorsCount})`)"
          />
          <template #content>
            <ProScrollArea viewport-class="max-h-60 w-72 divide-y divide-default">
              <button
                v-for="err in errorEntries"
                :key="err.key"
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/40"
                @click="scrollToSection(err.sectionId)"
              >
                <div class="min-w-0">
                  <span class="block text-[10px] font-medium text-muted">{{ err.sectionLabel }} · {{ err.key }}</span>
                  <span class="block truncate text-error">{{ err.message }}</span>
                </div>
                <UIcon name="i-lucide-arrow-right" class="size-3.5 shrink-0 text-dimmed" />
              </button>
            </ProScrollArea>
          </template>
        </UPopover>
        <UButton
          size="xs"
          color="error"
          variant="soft"
          icon="i-lucide-arrow-down-right"
          :label="text('定位首个异常字段', 'Jump to first error')"
          @click="jumpToFirstError"
        />
      </div>
    </div>

    <!-- Split Architectural Body -->
    <div class="flex min-h-0 flex-1">
      <!-- Left Structural Rail -->
      <aside class="sticky top-4 hidden w-64 shrink-0 flex-col justify-between gap-6 self-start border-e border-default bg-muted/20 p-5 xl:flex">
        <div class="space-y-5">
          <div>
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-highlighted">{{ text('申报完整度', 'Readiness') }}</span>
              <span class="font-semibold text-primary tabular-nums">{{ completionPct }}%</span>
            </div>
            <UProgress :model-value="completionPct" size="sm" class="mt-2" />
          </div>

          <nav :aria-label="text('报关单分区导航', 'Declaration sections')" class="space-y-1">
            <button
              v-for="sec in sectionStats"
              :key="sec.id"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-default"
              @click="scrollToSection(sec.id)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold tabular-nums"
                  :class="
                    sec.errors > 0
                      ? 'bg-error/15 text-error'
                      : sec.done === sec.total
                        ? 'bg-success/15 text-success'
                        : 'bg-muted text-muted'
                  "
                >
                  {{ sec.step }}
                </span>
                <span class="truncate font-medium text-highlighted">{{ sec.label }}</span>
              </span>
              <UBadge
                v-if="sec.errors > 0"
                color="error"
                variant="solid"
                size="xs"
                class="tabular-nums"
              >
                {{ sec.errors }}
              </UBadge>
              <span v-else class="text-[11px] text-muted tabular-nums">
                {{ sec.done }}/{{ sec.total }}
              </span>
            </button>
          </nav>
        </div>

        <!-- Live Financial & Weight Telemetry -->
        <div class="space-y-3 border-t border-default pt-4 text-xs">
          <p class="font-semibold text-highlighted">
            {{ text('货值与净重遥测', 'Valuation & weight') }}
          </p>
          <dl class="space-y-2 tabular-nums">
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('原币货值', 'Goods total') }}
              </dt>
              <dd class="font-semibold text-highlighted">
                {{ form.currency }} {{ number(itemsTotalAmount, { maximumFractionDigits: 0 }) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('预估税费', 'Est. tax') }}
              </dt>
              <dd class="font-semibold text-primary">
                ¥{{ number(estimatedTaxTotal, { maximumFractionDigits: 0 }) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('随附单证', 'Documents') }}
              </dt>
              <dd class="font-medium text-highlighted">
                {{ form.attachedDocs.length }} / {{ docOptions.length }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">
                {{ text('明细净重', 'Items net wt') }}
              </dt>
              <dd class="font-medium text-highlighted">
                {{ itemsTotalNetWeight }} KG
              </dd>
            </div>
          </dl>

          <div v-if="form.netWeight !== null" class="space-y-2 pt-1">
            <UBadge
              :color="Math.abs(itemsWeightDiff) < 0.01 ? 'success' : 'warning'"
              variant="soft"
              size="xs"
            >
              {{ Math.abs(itemsWeightDiff) < 0.01 ? text('净重与单头完全一致', 'Matches header net weight') : `${text('净重差异', 'Diff')}: ${itemsWeightDiff > 0 ? `+${itemsWeightDiff}` : itemsWeightDiff} KG` }}
            </UBadge>
            <UButton
              v-if="Math.abs(itemsWeightDiff) >= 0.01"
              block
              size="xs"
              color="warning"
              variant="outline"
              icon="i-lucide-refresh-cw"
              :label="text('同步至单头净重', 'Sync header net wt')"
              @click="syncHeaderNetWeight"
            />
          </div>
        </div>
      </aside>

      <!-- Right Continuous Document Sheet -->
      <div class="min-w-0 flex-1 divide-y divide-default bg-default">
        <!-- Mobile Anchor Strip -->
        <div class="flex flex-wrap items-center justify-between gap-2 bg-muted/20 px-5 py-2.5 xl:hidden">
          <span class="text-xs font-semibold text-highlighted tabular-nums">
            {{ text('完备度', 'Readiness') }} {{ completionPct }}% · {{ form.currency }} {{ number(itemsTotalAmount, { maximumFractionDigits: 0 }) }}
          </span>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="sec in sectionStats"
              :key="sec.id"
              type="button"
              class="rounded-md bg-default px-2 py-1 text-[11px] font-medium text-muted ring-1 ring-default"
              @click="scrollToSection(sec.id)"
            >
              {{ sec.step }} {{ sec.label }}
            </button>
          </div>
        </div>

        <!-- 01 · Header -->
        <section :id="sectionIds.header" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">01</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('申报单头与口岸', 'Header & port') }}
              </h3>
            </div>
            <p class="text-xs leading-5 text-muted">
              {{ text('FOB/EXW 进口条款将自动联动要求申报运费与保费。', 'FOB/EXW import terms trigger freight & insurance requirements.') }}
            </p>
            <UToggleGroup
              :model-value="form.direction"
              :items="[
                { value: 'import', label: text('进口申报', 'Import') },
                { value: 'export', label: text('出口申报', 'Export') }
              ]"
              size="xs"
              color="neutral"
              active-color="primary"
              active-variant="soft"
              class="gap-0.5 rounded-md bg-muted p-0.5"
              @update:model-value="(v) => { if (v === 'import' || v === 'export') form.direction = v }"
            />
          </div>

          <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
            <UFormField :label="text('预录入编号', 'Pre-entry No.')" required :error="fieldErrors.preEntryNo">
              <UInput v-model="form.preEntryNo" class="w-full font-mono text-xs" placeholder="PRE-20261206-..." />
            </UFormField>
            <UFormField :label="text('海关编号（18位）', 'Customs No.')">
              <UInput v-model="form.customsNo" class="w-full font-mono text-xs" :placeholder="text('正式申报后回填', 'Assigned on filing')" />
            </UFormField>
            <UFormField :label="text('申报地海关', 'Declaration port')" required :error="fieldErrors.declarePort">
              <USelect
                v-model="form.declarePort"
                :items="portOptions"
                class="w-full"
                :placeholder="text('选择申报海关', 'Select port')"
              />
            </UFormField>
            <UFormField :label="text('进出境关别', 'Entry/Exit port')">
              <UInput v-model="form.entryPort" class="w-full" :placeholder="text('例：2200 上海海关', 'e.g. 2200 Shanghai')" />
            </UFormField>

            <UFormField :label="text('申报日期', 'Filing date')" required :error="fieldErrors.declareDate">
              <UInput v-model="form.declareDate" type="date" class="w-full tabular-nums" />
            </UFormField>
            <UFormField :label="text('合同协议号', 'Contract No.')" required :error="fieldErrors.contractNo">
              <UInput v-model="form.contractNo" class="w-full font-mono text-xs" placeholder="CT-SH-2026-..." />
            </UFormField>
            <UFormField :label="text('监管方式', 'Trade mode')">
              <USelect v-model="form.tradeMode" :items="tradeModeOptions" class="w-full" />
            </UFormField>
            <UFormField :label="text('征免性质', 'Exemption nature')">
              <USelect v-model="form.exemptionNature" :items="['101 一般征税', '502 鼓励项目', '601 中外合资', '299 其他法定']" class="w-full" />
            </UFormField>

            <UFormField :label="text('成交方式 (Incoterms)', 'Trade term')" class="sm:col-span-2">
              <UToggleGroup
                :model-value="form.tradeTerm"
                :items="['FOB', 'CIF', 'CFR', 'EXW'].map(v => ({ value: v, label: v }))"
                size="xs"
                color="neutral"
                active-color="primary"
                active-variant="soft"
                class="gap-0.5 rounded-md bg-muted p-0.5"
                @update:model-value="(v) => { if (v === 'FOB' || v === 'CIF' || v === 'CFR' || v === 'EXW') form.tradeTerm = v }"
              />
            </UFormField>
            <UFormField :label="text('申报币制', 'Currency')">
              <USelect v-model="form.currency" :items="['USD', 'EUR', 'CNY', 'JPY']" class="w-full" />
            </UFormField>
            <div class="flex items-end">
              <p class="text-xs leading-5 text-muted">
                {{ requiresFreightInsurance ? text('当前条款需在 04 区填报运保费。', 'Freight & insurance required in Section 04.') : text('CIF/CFR 条款已含主运费。', 'Main freight included in trade term.') }}
              </p>
            </div>
          </div>
        </section>

        <!-- 02 · Parties -->
        <section :id="sectionIds.parties" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">02</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('收发货人与申报单位', 'Parties & declarant') }}
              </h3>
            </div>
            <p class="text-xs leading-5 text-muted">
              {{ text('核验 18 位统一社会信用代码与境外 AEO 资质编码。', 'Validates 18-char domestic credit code and overseas AEO entity.') }}
            </p>
          </div>

          <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-3">
            <UFormField :label="text('境内收发货人信用代码', 'Domestic credit code (18 chars)')" required :error="fieldErrors.domesticCode">
              <UInput v-model="form.domesticCode" class="w-full font-mono text-xs" placeholder="91310115MA1K..." />
            </UFormField>
            <UFormField
              :label="text('境内收发货人名称', 'Domestic entity name')"
              required
              :error="fieldErrors.domesticName"
              class="2xl:col-span-2"
            >
              <UInput v-model="form.domesticName" class="w-full" />
            </UFormField>

            <UFormField :label="text('境外 AEO 编码', 'Overseas AEO code')">
              <UInput v-model="form.overseasAeo" class="w-full font-mono text-xs" />
            </UFormField>
            <UFormField
              :label="text('境外收发货人名称', 'Overseas entity name')"
              required
              :error="fieldErrors.overseasName"
              class="2xl:col-span-2"
            >
              <UInput v-model="form.overseasName" class="w-full" />
            </UFormField>

            <UFormField :label="text('消费使用 / 生产销售单位', 'Consumer / producer')">
              <UInput v-model="form.consumerName" class="w-full" />
            </UFormField>
            <UFormField :label="text('申报单位名称', 'Customs broker')">
              <UInput v-model="form.brokerName" class="w-full" />
            </UFormField>
            <UFormField :label="text('联系专员 / 电话', 'Contact phone')" required :error="fieldErrors.contactPhone">
              <div class="flex gap-2">
                <UInput v-model="form.contactName" class="w-24 shrink-0" :placeholder="text('姓名', 'Name')" />
                <UInput v-model="form.contactPhone" class="min-w-0 flex-1 font-mono text-xs" :placeholder="text('联系电话', 'Phone')" />
              </div>
            </UFormField>
          </div>
        </section>

        <!-- 03 · Transport & Packaging -->
        <section :id="sectionIds.transport" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">03</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('运输、包装与集装箱', 'Transport & packaging') }}
              </h3>
            </div>
            <p class="text-xs leading-5 text-muted">
              {{ text('含毛重/净重实时交叉约束与 ISO 集装箱号动态管理。', 'Live gross/net weight cross-check and dynamic ISO containers.') }}
            </p>
            <UToggleGroup
              :model-value="form.transportMode"
              :items="[
                { value: 'sea', icon: 'i-lucide-ship', label: text('水路', 'Sea') },
                { value: 'air', icon: 'i-lucide-plane', label: text('航空', 'Air') },
                { value: 'road', icon: 'i-lucide-truck', label: text('公路', 'Road') }
              ]"
              size="xs"
              color="neutral"
              active-color="neutral"
              active-variant="outline"
              class="gap-0.5 rounded-md bg-muted p-0.5"
              @update:model-value="(v) => { if (v === 'sea' || v === 'air' || v === 'road') form.transportMode = v }"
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

            <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
              <UFormField
                :label="text('运输工具及航次号', 'Vessel / Voyage')"
                required
                :error="fieldErrors.vesselVoyage"
                class="sm:col-span-2"
              >
                <UInput v-model="form.vesselVoyage" class="w-full font-mono text-xs" />
              </UFormField>
              <UFormField :label="text('提运单号 (B/L)', 'Bill of lading')" required :error="fieldErrors.billNo">
                <UInput v-model="form.billNo" class="w-full font-mono text-xs" />
              </UFormField>
              <UFormField :label="text('启运国 / 抵运国', 'Origin / Destination')" required :error="fieldErrors.originCountry">
                <UInput v-model="form.originCountry" class="w-full" />
              </UFormField>

              <UFormField :label="text('经停港', 'Port of call')">
                <UInput v-model="form.stopoverPort" class="w-full" />
              </UFormField>
              <UFormField :label="text('包装种类', 'Package type')">
                <UInput v-model="form.packageType" class="w-full" />
              </UFormField>
              <UFormField :label="text('总件数', 'Packages')" required :error="fieldErrors.packagesCount">
                <UInput
                  v-model.number="form.packagesCount"
                  type="number"
                  min="1"
                  class="w-full tabular-nums"
                />
              </UFormField>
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
            </div>

            <div class="rounded-lg border border-default bg-muted/20 p-3">
              <div class="mb-2 flex items-center justify-between gap-2">
                <span class="text-xs font-medium text-highlighted">
                  {{ text('集装箱箱号清单', 'Container list') }}
                  <span class="ms-1 text-muted tabular-nums">({{ form.containers.length }})</span>
                </span>
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-plus"
                  :label="text('添加集装箱', 'Add container')"
                  @click="addContainer"
                />
              </div>
              <div v-if="form.containers.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <div
                  v-for="(box, idx) in form.containers"
                  :key="idx"
                  class="flex items-center gap-1.5 rounded-md border border-default bg-default p-1.5"
                >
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
                    @click="removeContainer(idx)"
                  />
                </div>
              </div>
              <p v-else class="text-xs text-muted">
                {{ text('散货或空运无需填写集装箱号。', 'Optional for LCL / air freight.') }}
              </p>
            </div>
          </div>
        </section>

        <!-- 04 · Fees, Documents & Compliance -->
        <section :id="sectionIds.fees" class="grid grid-cols-1 gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold text-primary">04</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('费用、单证与声明', 'Fees & declarations') }}
              </h3>
            </div>
            <p class="text-xs leading-5 text-muted">
              {{ text('核对杂费及随附单证，确认价格影响与特许权使用费。', 'Term-driven fees, attached documents and compliance switches.') }}
            </p>
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <UFormField
                :label="`${text('运费', 'Freight')} (${form.currency})`"
                :required="requiresFreightInsurance"
                :error="fieldErrors.freight"
              >
                <UInput
                  v-model.number="form.freight"
                  type="number"
                  min="0"
                  step="0.01"
                  class="w-full tabular-nums"
                />
              </UFormField>
              <UFormField
                :label="`${text('保费', 'Insurance')} (${form.currency})`"
                :required="requiresFreightInsurance"
                :error="fieldErrors.insurance"
              >
                <UInput
                  v-model.number="form.insurance"
                  type="number"
                  min="0"
                  step="0.01"
                  class="w-full tabular-nums"
                />
              </UFormField>
              <UFormField :label="`${text('杂费', 'Misc fee')} (${form.currency})`">
                <UInput
                  v-model.number="form.otherFee"
                  type="number"
                  min="0"
                  step="0.01"
                  class="w-full tabular-nums"
                />
              </UFormField>
            </div>

            <UFormField :label="text('随附单证（多选）', 'Attached documents')" required :error="fieldErrors.attachedDocs">
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="doc in docOptions"
                  :key="doc"
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors"
                  :class="form.attachedDocs.includes(doc)
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-default bg-default text-muted hover:text-highlighted'"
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

        <!-- 05 · Full-Width Commodity Ledger -->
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

          <ProScrollArea class="rounded-lg border border-default">
            <table class="min-w-[1040px] w-full border-collapse text-xs">
              <thead>
                <tr class="border-b border-default bg-muted/40 text-left text-muted">
                  <th class="w-10 px-3 py-2.5 font-medium">
                    #
                  </th>
                  <th class="w-36 px-2.5 py-2.5 font-medium">
                    {{ text('HS 编码（10位）', 'HS code') }}
                  </th>
                  <th class="min-w-48 px-2.5 py-2.5 font-medium">
                    {{ text('商品名称与规格', 'Description & spec') }}
                  </th>
                  <th class="w-28 px-2.5 py-2.5 font-medium">
                    {{ text('数量 / 单位', 'Qty / Unit') }}
                  </th>
                  <th class="w-24 px-2.5 py-2.5 text-end font-medium">
                    {{ text('单价', 'Unit price') }}
                  </th>
                  <th class="w-28 px-2.5 py-2.5 text-end font-medium">
                    {{ text('总价', 'Amount') }}
                  </th>
                  <th class="w-24 px-2.5 py-2.5 text-end font-medium">
                    {{ text('净重 (KG)', 'Net KG') }}
                  </th>
                  <th class="w-24 px-2.5 py-2.5 font-medium">
                    {{ text('原产国', 'Origin') }}
                  </th>
                  <th class="w-28 px-2.5 py-2.5 font-medium">
                    {{ text('征免', 'Duty mode') }}
                  </th>
                  <th class="w-20 px-2.5 py-2.5 text-end font-medium">
                    {{ text('操作', 'Act') }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="(item, idx) in form.items" :key="item.id" class="align-top hover:bg-muted/25">
                  <td class="px-3 py-3 font-mono text-muted tabular-nums">
                    {{ idx + 1 }}
                  </td>
                  <td class="px-2.5 py-2.5">
                    <UInput
                      v-model="item.hsCode"
                      size="xs"
                      class="w-full font-mono"
                      :color="fieldErrors[`item_${idx}_hsCode`] ? 'error' : 'neutral'"
                      placeholder="8542319000"
                    />
                    <p v-if="fieldErrors[`item_${idx}_hsCode`]" class="mt-0.5 text-[10px] text-error">
                      {{ fieldErrors[`item_${idx}_hsCode`] }}
                    </p>
                  </td>
                  <td class="space-y-1 px-2.5 py-2.5">
                    <UInput
                      v-model="item.name"
                      size="xs"
                      class="w-full"
                      :color="fieldErrors[`item_${idx}_name`] ? 'error' : 'neutral'"
                      :placeholder="text('商品中文名称', 'Commodity name')"
                    />
                    <UInput
                      v-model="item.spec"
                      size="xs"
                      class="w-full text-muted"
                      :placeholder="text('规格型号要素', 'Specification')"
                    />
                  </td>
                  <td class="space-y-1 px-2.5 py-2.5">
                    <UInput
                      v-model.number="item.qty"
                      type="number"
                      min="0"
                      size="xs"
                      class="w-full tabular-nums"
                    />
                    <UInput v-model="item.unit" size="xs" class="w-full" />
                  </td>
                  <td class="px-2.5 py-2.5">
                    <UInput
                      v-model.number="item.unitPrice"
                      type="number"
                      min="0"
                      step="0.01"
                      size="xs"
                      class="w-full text-end tabular-nums"
                    />
                  </td>
                  <td class="px-2.5 py-3 text-end font-semibold text-highlighted tabular-nums">
                    {{ form.currency }} {{ number(item.qty * item.unitPrice, { maximumFractionDigits: 2 }) }}
                  </td>
                  <td class="px-2.5 py-2.5">
                    <UInput
                      v-model.number="item.netWeight"
                      type="number"
                      min="0"
                      step="0.1"
                      size="xs"
                      class="w-full text-end tabular-nums"
                    />
                  </td>
                  <td class="px-2.5 py-2.5">
                    <UInput v-model="item.origin" size="xs" class="w-full" />
                  </td>
                  <td class="px-2.5 py-2.5">
                    <USelect
                      v-model="item.dutyMode"
                      size="xs"
                      :items="['照章征税', '全免', '保证金']"
                      class="w-full"
                    />
                  </td>
                  <td class="px-2.5 py-2.5 text-end">
                    <div class="inline-flex items-center gap-0.5">
                      <UButton
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        icon="i-lucide-copy"
                        square
                        :aria-label="text('复制行', 'Duplicate row')"
                        @click="duplicateCommodityRow(item)"
                      />
                      <UButton
                        size="xs"
                        color="error"
                        variant="ghost"
                        icon="i-lucide-trash-2"
                        square
                        :aria-label="text('删除行', 'Remove row')"
                        @click="removeCommodityRow(idx)"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </ProScrollArea>

          <!-- Weight & Value Reconciliation Summary -->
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
    </div>

    <!-- Submission Receipt Modal -->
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

          <ProScrollArea v-if="showJsonPayload" viewport-class="max-h-72 rounded-lg border border-default bg-muted/40 p-3">
            <pre class="font-mono text-[11px] leading-5">{{ JSON.stringify(form, null, 2) }}</pre>
          </ProScrollArea>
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
