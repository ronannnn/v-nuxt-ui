<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import ProScrollArea from '#v/components/ScrollArea.vue'
import {
  FREIGHT_BROKER_OPTIONS,
  FREIGHT_CONTAINER_SIZES,
  FREIGHT_CUSTOMER_OPTIONS,
  FREIGHT_PORT_ZONES,
  cloneFreightFormData,
  computeLastReturnDate,
  createEmptyFreightData,
  parseBulkContainerText,
  summarizeContainers,
  useFreightOrders,
  type FreightAttachmentItem,
  type FreightCustomsStatus,
  type FreightDeclarationType,
  type FreightDirection,
  type FreightDocStatus,
  type FreightOrderFormData,
  type FreightOrderStatus,
  type FreightPackageType,
  type FreightPackingMode,
  type FreightTransportType
} from '../../composables/useFreightOrders'

const props = withDefaults(defineProps<{
  direction: FreightDirection
  mode?: 'create' | 'edit'
  initialData: FreightOrderFormData
  orderStatus?: FreightOrderStatus
}>(), {
  mode: 'create',
  orderStatus: 'draft'
})

const emit = defineEmits<{
  'submit': [payload: FreightOrderFormData]
  'saveDraft': [payload: FreightOrderFormData]
  'cancel': []
  'update:dirty': [dirty: boolean]
}>()

const { text, number } = useLibraryLocale()
const toast = useToast()
const { importOrders, exportOrders } = useFreightOrders()

const form = ref<FreightOrderFormData>(cloneFreightFormData(props.initialData))
const isDirty = ref(false)
let suppressDirty = false
const nextRowId = ref(500)
const bulkOpen = ref(false)
const bulkRawText = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)
const fieldErrors = ref<Record<string, string>>({})

const sectionIds = {
  header: 'freight-sec-header',
  customs: 'freight-sec-customs',
  containers: 'freight-sec-containers',
  cargos: 'freight-sec-cargos',
  audit: 'freight-sec-audit'
} as const

watch(
  () => props.initialData,
  async (next) => {
    if (next) {
      suppressDirty = true
      form.value = cloneFreightFormData(next)
      fieldErrors.value = {}
      isDirty.value = false
      await nextTick()
      suppressDirty = false
    }
  }
)

watch(form, () => {
  if (!suppressDirty) isDirty.value = true
}, { deep: true })

watch(isDirty, (val) => {
  emit('update:dirty', val)
})

const isImport = computed(() => props.direction === 'import')

const aggregates = computed(() => summarizeContainers(form.value.containers))

const computedLastReturnDate = computed(() => {
  if (!isImport.value) return ''
  return computeLastReturnDate(
    form.value.shipUnloadingDate || form.value.arriveDate,
    form.value.freeContainerDays
  )
})

const profitSummary = computed(() => {
  const revenue = Number(form.value.revenue) || 0
  const cost = Number(form.value.cost) || 0
  const profit = revenue - cost
  const ratePct = revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0
  return { revenue, cost, profit, ratePct }
})

const statusMeta = computed(() => {
  const s = props.orderStatus
  if (s === 'completed') return { label: text('已办结', 'Completed'), color: 'success' as const }
  if (s === 'ready') return { label: isImport.value ? text('全箱可提', 'Ready') : text('可配载装船', 'Ready'), color: 'info' as const }
  if (s === 'inspection') return { label: text('查验隔离', 'Inspection'), color: 'warning' as const }
  if (s === 'exception') return { label: text('截点/甩柜预警', 'Blocked'), color: 'error' as const }
  if (s === 'draft') return { label: text('草稿', 'Draft'), color: 'neutral' as const }
  return { label: text('作业中', 'In progress'), color: 'primary' as const }
})

const containerNoOptions = computed(() =>
  form.value.containers
    .map(c => c.containerNo.trim())
    .filter(Boolean)
)

const transportOptions: FreightTransportType[] = ['海运', '空运', '铁路', '公路', '海铁联运', '海陆联运']
const packageModeOptions: FreightPackageType[] = ['集装箱', '散货']
const declarationTypeOptions: FreightDeclarationType[] = ['一般贸易', '保税']
const customsStatusOptions: FreightCustomsStatus[] = ['已接单', '已申报', '待付税', '待查验', '已审结', '已放行']
const docStatusOptions: FreightDocStatus[] = ['已接单', '已收单', '已换单', '已交单', '已放行']
const packingModeOptions = computed<FreightPackingMode[]>(() =>
  isImport.value
    ? ['全套委托', '仅换单自提']
    : ['仓库装柜', '工厂产装', '客户自送']
)
const attachmentCategoryOptions: FreightAttachmentItem['category'][] = [
  '海运提单',
  '报关单证',
  '箱封照片',
  'SO放舱单',
  '费用水单',
  '其他附件'
]

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const reqMsg = text('该项为必填项', 'Required field')

  if (!form.value.orderNo.trim()) errors.orderNo = reqMsg
  if (!form.value.customerName.trim()) errors.customerName = reqMsg
  if (!form.value.blNo.trim()) errors.blNo = reqMsg
  if (!isImport.value && !form.value.bookingNo.trim()) errors.bookingNo = reqMsg

  if (isImport.value) {
    if (!form.value.ownerUnit.trim()) errors.ownerUnit = reqMsg
    if (!form.value.arriveDate.trim()) errors.arriveDate = reqMsg
  } else {
    if (!form.value.productionUnit.trim()) errors.productionUnit = reqMsg
    if (!form.value.etdDate.trim()) errors.etdDate = reqMsg
  }

  if (!form.value.containers.length) {
    errors.containers = text('请至少录入一条集装箱记录', 'Add at least one container row')
  } else {
    form.value.containers.forEach((row, idx) => {
      if (!row.containerNo.trim()) {
        errors[`ctr_${idx}_no`] = text(`集装箱第 ${idx + 1} 行缺少箱号`, `Container row ${idx + 1} missing No.`)
      }
    })
  }

  if (!form.value.cargos.length) {
    errors.cargos = text('请至少录入一条装箱货物明细', 'Add at least one cargo item')
  } else {
    form.value.cargos.forEach((row, idx) => {
      if (!row.containerNo.trim()) {
        errors[`cargo_${idx}_ctr`] = text(`货物第 ${idx + 1} 行未关联集装箱号`, `Cargo row ${idx + 1} missing container`)
      }
      if (!row.goodsName.trim()) {
        errors[`cargo_${idx}_name`] = text(`货物第 ${idx + 1} 行缺少品名`, `Cargo row ${idx + 1} missing goods name`)
      }
      if (!row.hsCode.trim()) {
        errors[`cargo_${idx}_hs`] = text(`货物第 ${idx + 1} 行缺少 HS 编码`, `Cargo row ${idx + 1} missing HS code`)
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

  const headerDone = isImport.value
    ? [form.value.orderNo, form.value.customerName, form.value.blNo].filter(Boolean).length
    : [form.value.orderNo, form.value.customerName, form.value.blNo, form.value.bookingNo].filter(Boolean).length
  const headerTotal = isImport.value ? 3 : 4

  const customsDone = isImport.value
    ? [form.value.ownerUnit, form.value.arriveDate].filter(Boolean).length
    : [form.value.productionUnit, form.value.etdDate].filter(Boolean).length

  const containersDone = form.value.containers.length > 0 && form.value.containers.every(c => c.containerNo.trim()) ? 1 : 0
  const cargosDone = form.value.cargos.length > 0 && form.value.cargos.every(g => g.goodsName.trim() && g.hsCode.trim()) ? 1 : 0

  return [
    {
      id: sectionIds.header,
      step: '01',
      label: text('主单与船期', 'Header & vessel'),
      done: headerDone,
      total: headerTotal,
      errors: countErrors(['orderNo', 'customerName', 'blNo', 'bookingNo'])
    },
    {
      id: sectionIds.customs,
      step: '02',
      label: text('报关与时效', 'Customs & dates'),
      done: customsDone,
      total: 2,
      errors: countErrors(['ownerUnit', 'arriveDate', 'productionUnit', 'etdDate'])
    },
    {
      id: sectionIds.containers,
      step: '03',
      label: text('集装箱信息', 'Containers'),
      done: containersDone,
      total: 1,
      errors: countErrors(['containers'], 'ctr_')
    },
    {
      id: sectionIds.cargos,
      step: '04',
      label: text('装箱货物明细', 'Cargo items'),
      done: cargosDone,
      total: 1,
      errors: countErrors(['cargos'], 'cargo_')
    },
    {
      id: sectionIds.audit,
      step: '05',
      label: text('附件与财务审核', 'Docs & finance'),
      done: form.value.revenue > 0 ? 1 : 0,
      total: 1,
      errors: 0
    }
  ]
})

const totalErrorsCount = computed(() => Object.keys(fieldErrors.value).length)

const errorEntries = computed(() => {
  const resolveSection = (key: string) => {
    if (['orderNo', 'customerName', 'blNo', 'bookingNo'].includes(key)) {
      return { id: sectionIds.header, label: text('01 主单与船期', 'Header') }
    }
    if (['ownerUnit', 'arriveDate', 'productionUnit', 'etdDate'].includes(key)) {
      return { id: sectionIds.customs, label: text('02 报关与时效', 'Customs') }
    }
    if (key === 'containers' || key.startsWith('ctr_')) {
      return { id: sectionIds.containers, label: text('03 集装箱信息', 'Containers') }
    }
    return { id: sectionIds.cargos, label: text('04 装箱货物', 'Cargo') }
  }
  return Object.entries(fieldErrors.value).map(([key, message]) => {
    const sec = resolveSection(key)
    return { key, message, sectionId: sec.id, sectionLabel: sec.label }
  })
})

function scrollToSection(id: string) {
  if (!import.meta.client) return
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function jumpToFirstError() {
  const firstBad = sectionStats.value.find(s => s.errors > 0)
  if (firstBad) scrollToSection(firstBad.id)
}

function loadScenarioSample(idx: number) {
  const list = isImport.value ? importOrders.value : exportOrders.value
  const sample = list[idx]
  if (!sample) return
  const cloned = cloneFreightFormData(sample)
  if (props.mode === 'create') {
    cloned.orderNo = isImport.value ? 'IM-2612-0218' : 'EX-2612-0338'
  }
  form.value = cloned
  fieldErrors.value = {}
  toast.add({
    title: text(`已载入「${sample.customerName}」场景模板`, 'Scenario template loaded'),
    color: 'primary'
  })
}

function demoValidationErrors() {
  form.value.blNo = ''
  if (isImport.value) form.value.arriveDate = ''
  else form.value.bookingNo = ''
  if (form.value.cargos[0]) form.value.cargos[0].hsCode = ''
  validateAll()
  jumpToFirstError()
  toast.add({
    title: text('已演示必填联动校验与快速定位', 'Demonstrating cross-section validation'),
    color: 'warning'
  })
}

function resetTemplate() {
  form.value = props.mode === 'edit'
    ? cloneFreightFormData(props.initialData)
    : createEmptyFreightData(props.direction)
  fieldErrors.value = {}
  toast.add({ title: text('已恢复表单初始状态', 'Form reset'), color: 'neutral' })
}

const presetMenuItems = computed<DropdownMenuItem[][]>(() => [
  isImport.value
    ? [
        { label: text('5箱分单 · 4放行1查验模板', '5-box split customs inspection'), icon: 'i-lucide-layers', onSelect: () => loadScenarioSample(0) },
        { label: text('公用保税仓核注模板', 'Bonded warehouse clearance'), icon: 'i-lucide-shield-check', onSelect: () => loadScenarioSample(2) },
        { label: text('演示必填校验与锚点定位', 'Demo validation jump'), icon: 'i-lucide-triangle-alert', onSelect: demoValidationErrors }
      ]
    : [
        { label: text('仓库装柜委托模板', 'Warehouse stuffing template'), icon: 'i-lucide-warehouse', onSelect: () => loadScenarioSample(0) },
        { label: text('工厂产装 · 提前申报模板', 'Factory loading + pre-declare'), icon: 'i-lucide-factory', onSelect: () => loadScenarioSample(1) },
        { label: text('部分装船 · 甩柜改配模板', 'Partial loading + roll-over'), icon: 'i-lucide-repeat', onSelect: () => loadScenarioSample(2) },
        { label: text('演示必填校验与锚点定位', 'Demo validation jump'), icon: 'i-lucide-triangle-alert', onSelect: demoValidationErrors }
      ],
  [
    { label: text('恢复初始数据', 'Reset initial data'), icon: 'i-lucide-rotate-ccw', onSelect: resetTemplate }
  ]
])

function addContainerRow() {
  const seq = form.value.containers.length + 1
  const prefix = isImport.value ? 'COSU' : 'MSCU'
  form.value.containers.push({
    id: nextRowId.value++,
    containerNo: `${prefix}${5019300 + seq}`,
    containerSize: '40HQ',
    sealNo: `SL${2610 + seq}`,
    portZone: form.value.portZone || '穿山港区集装箱码头',
    rePortZone: isImport.value ? '梅山空箱返场站' : '高新二期出口仓',
    weightT: 20.0,
    grossWeightT: 23.8,
    packages: 400,
    volumeCbm: 60.0,
    shipUnloadingDate: form.value.shipUnloadingDate,
    pickupDate: '',
    returnDate: '',
    deliveryMode: form.value.packingMode === '仅换单自提' || form.value.packingMode === '客户自送' ? '客户自提' : '委托拖车',
    voyageOverride: form.value.voyageNo,
    gateStatus: '在途未靠',
    remark: ''
  })
}

function removeContainerRow(idx: number) {
  form.value.containers.splice(idx, 1)
}

function fillBulkExample() {
  bulkRawText.value = isImport.value
    ? 'COSU5019286 40HQ 21.5 25.3 480 62.4\nCOSU5019287 40HQ 22.0 25.8 510 63.1\nMSCU3310992 20GP 16.2 18.6 320 27.8'
    : 'MSCU8812101 40HQ 18.4 22.2 520 61.5 SL9011\nMSCU8812102 40HQ 19.1 22.9 540 62.8 SL9012'
}

function applyBulkContainers() {
  const parsed = parseBulkContainerText(bulkRawText.value, {
    portZone: form.value.portZone || '穿山港区集装箱码头',
    rePortZone: isImport.value ? '北仑梅山返空站' : '高新二期出口仓',
    deliveryMode: form.value.packingMode === '仅换单自提' || form.value.packingMode === '客户自送' ? '客户自提' : '委托拖车',
    startId: nextRowId.value
  })
  if (!parsed.length) {
    toast.add({ title: text('未解析到有效箱号行', 'No valid container lines parsed'), color: 'warning' })
    return
  }
  nextRowId.value += parsed.length
  form.value.containers.push(...parsed)
  bulkRawText.value = ''
  bulkOpen.value = false
  toast.add({
    title: text(`已批量解析填充 ${parsed.length} 只集装箱并重算主单汇总`, `Parsed ${parsed.length} container(s)`),
    color: 'success'
  })
}

function addCargoRow(containerNo?: string) {
  const defaultCtr = containerNo || form.value.containers[0]?.containerNo || ''
  form.value.cargos.push({
    id: nextRowId.value++,
    containerNo: defaultCtr,
    goodsName: '',
    goodsSpec: '',
    goodsStyle: '',
    packageType: '托盘',
    hsCode: '',
    customsGoodsName: '',
    declarationElements: '0|3|用途|材质',
    batchNo: `B2612-${form.value.cargos.length + 1}`,
    weightT: 10.0,
    grossWeightT: 11.8,
    quantity: 100,
    volumeCbm: 24.0,
    remark: ''
  })
}

function removeCargoRow(idx: number) {
  form.value.cargos.splice(idx, 1)
}

function syncContainersFromCargos() {
  if (!form.value.cargos.length) return
  const byContainer = new Map<string, { w: number, gw: number, qty: number, vol: number }>()
  for (const cargo of form.value.cargos) {
    const key = cargo.containerNo.trim()
    if (!key) continue
    const prev = byContainer.get(key) ?? { w: 0, gw: 0, qty: 0, vol: 0 }
    prev.w += Number(cargo.weightT) || 0
    prev.gw += Number(cargo.grossWeightT) || 0
    prev.qty += Number(cargo.quantity) || 0
    prev.vol += Number(cargo.volumeCbm) || 0
    byContainer.set(key, prev)
  }
  for (const ctr of form.value.containers) {
    const sum = byContainer.get(ctr.containerNo.trim())
    if (!sum) continue
    ctr.weightT = Math.round(sum.w * 100) / 100
    ctr.grossWeightT = Math.round(sum.gw * 100) / 100
    ctr.packages = sum.qty
    ctr.volumeCbm = Math.round(sum.vol * 100) / 100
  }
  toast.add({ title: text('已按货物明细反算同步集装箱件重体', 'Synced container totals from cargo items'), color: 'success' })
}

function triggerFilePick() {
  fileInputRef.value?.click()
}

function onFilesPicked(e: Event) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files?.length) return
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
  for (const file of files) {
    form.value.attachments.push({
      id: nextRowId.value++,
      name: file.name,
      category: '报关单证',
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      uploadedAt: now
    })
  }
  input.value = ''
}

function handleSaveDraft() {
  emit('saveDraft', cloneFreightFormData({
    ...form.value,
    lastReturnDate: computedLastReturnDate.value
  }))
}

function handleSubmit() {
  if (!validateAll()) {
    jumpToFirstError()
    toast.add({
      title: text(`共有 ${totalErrorsCount.value} 项待补全校验`, `${totalErrorsCount.value} validation issue(s)`),
      description: text('点击顶部错误气泡可逐项定位。', 'Click the error pill above to jump to any field.'),
      color: 'error'
    })
    return
  }
  emit('submit', cloneFreightFormData({
    ...form.value,
    lastReturnDate: computedLastReturnDate.value
  }))
}

function formatCurrency(val: number) {
  return number(val, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <!-- 顶部操作栏 -->
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-default bg-default px-4 py-2">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          :label="text('返回列表', 'Back')"
          @click="emit('cancel')"
        />
        <span class="h-4 w-px bg-default" />
        <span class="font-mono text-sm font-semibold text-highlighted">
          {{ form.orderNo || text('未编号货代单', 'Draft freight order') }}
        </span>
        <UBadge
          :label="isImport ? text('进口货代', 'Import') : text('出口货代', 'Export')"
          :color="isImport ? 'primary' : 'info'"
          variant="soft"
          size="xs"
        />
        <UBadge
          :label="statusMeta.label"
          :color="statusMeta.color"
          variant="outline"
          size="xs"
        />
        <UDropdownMenu :items="presetMenuItems">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-sparkles"
            trailing-icon="i-lucide-chevron-down"
            :label="text('填充场景示例 / 演示', 'Templates')"
          />
        </UDropdownMenu>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <UPopover v-if="totalErrorsCount > 0">
          <UButton
            size="xs"
            color="error"
            variant="soft"
            icon="i-lucide-triangle-alert"
            :label="text(`${totalErrorsCount} 项待补全`, `${totalErrorsCount} errors`)"
          />
          <template #content>
            <div class="w-80 space-y-2 p-3 text-xs">
              <div class="flex items-center justify-between font-semibold text-highlighted">
                <span>{{ text('校验错误定位清单', 'Validation checklist') }}</span>
                <UButton
                  size="xs"
                  color="error"
                  variant="ghost"
                  :label="text('定位首项', 'First error')"
                  @click="jumpToFirstError"
                />
              </div>
              <div class="max-h-56 space-y-1 overflow-y-auto">
                <button
                  v-for="item in errorEntries"
                  :key="item.key"
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-default px-2.5 py-1.5 text-left hover:bg-muted/40"
                  @click="scrollToSection(item.sectionId)"
                >
                  <span class="truncate text-error">{{ item.message }}</span>
                  <UBadge
                    :label="item.sectionLabel"
                    color="neutral"
                    variant="subtle"
                    size="xs"
                  />
                </button>
              </div>
            </div>
          </template>
        </UPopover>

        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-save"
          :label="text('暂存草稿', 'Save draft')"
          @click="handleSaveDraft"
        />
        <UButton
          size="sm"
          color="primary"
          icon="i-lucide-check"
          :label="mode === 'edit' ? text('提交保存', 'Submit changes') : text('提交建单', 'Submit order')"
          @click="handleSubmit"
        />
      </div>
    </div>

    <!-- 顶部紧凑锚点导航 + 实时遥测汇总条 -->
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-for="sec in sectionStats"
          :key="sec.id"
          size="xs"
          :color="sec.errors > 0 ? 'error' : 'neutral'"
          :variant="sec.errors > 0 ? 'soft' : 'outline'"
          @click="scrollToSection(sec.id)"
        >
          <span class="font-mono text-[11px] opacity-70">{{ sec.step }}</span>
          <span>{{ sec.label }}</span>
          <UBadge
            :label="sec.errors > 0 ? `${sec.errors}` : `${sec.done}/${sec.total}`"
            :color="sec.errors > 0 ? 'error' : (sec.done >= sec.total ? 'success' : 'neutral')"
            variant="subtle"
            size="xs"
            class="tabular-nums"
          />
        </UButton>
      </div>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
        <span>
          <span class="text-muted">{{ text('总标箱：', 'Containers: ') }}</span>
          <strong class="text-highlighted">{{ aggregates.containerNorm }}</strong>
        </span>
        <span>
          <span class="text-muted">{{ text('件数：', 'Pkgs: ') }}</span>
          <strong class="text-highlighted">{{ aggregates.totalPackages }}</strong>
        </span>
        <span>
          <span class="text-muted">{{ text('毛重 / 净重：', 'Gross / Net: ') }}</span>
          <strong class="text-highlighted">{{ aggregates.totalGrossWeightT }}T / {{ aggregates.totalNetWeightT }}T</strong>
        </span>
        <span>
          <span class="text-muted">{{ text('体积：', 'Vol: ') }}</span>
          <strong class="text-highlighted">{{ aggregates.totalVolumeCbm }}m³</strong>
        </span>
        <span>
          <span class="text-muted">{{ text('预计毛利：', 'Margin: ') }}</span>
          <strong :class="profitSummary.profit >= 0 ? 'text-success' : 'text-error'">
            {{ formatCurrency(profitSummary.profit) }} ({{ profitSummary.ratePct }}%)
          </strong>
        </span>
      </div>
    </div>

    <!-- 全宽表单主体 -->
    <ProScrollArea class="min-h-0 flex-1" :enable-horizontal="false">
      <div class="mx-auto max-w-7xl space-y-5 p-4 md:p-5">
        <!-- 01 主单与船期 -->
        <section :id="sectionIds.header" class="rounded-lg border border-default bg-default">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">01</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('货代业务主单与船期', 'Freight master header & vessel schedule') }}
              </h3>
            </div>
            <span class="text-xs text-muted">
              {{ text('标 * 为提交必填项；件重体与标箱由集装箱明细实时联动汇总', 'Required fields marked *; totals auto-computed from containers') }}
            </span>
          </header>

          <div class="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            <UFormField :label="text('货代订单号 *', 'Order No. *')" :error="fieldErrors.orderNo">
              <UInput
                v-model="form.orderNo"
                readonly
                variant="subtle"
                class="w-full font-mono"
              />
            </UFormField>

            <UFormField :label="text('所属客户 *', 'Customer *')" :error="fieldErrors.customerName">
              <USelectMenu
                v-model="form.customerName"
                :items="FREIGHT_CUSTOMER_OPTIONS"
                class="w-full"
                :placeholder="text('选择或搜索客户名称', 'Select customer')"
              />
            </UFormField>

            <UFormField :label="text('接单日期', 'Order date')">
              <UInput v-model="form.inOrderDate" type="date" class="w-full font-mono" />
            </UFormField>

            <UFormField :label="text('海运提单号 *', 'Ocean MBL No. *')" :error="fieldErrors.blNo">
              <UInput
                v-model="form.blNo"
                class="w-full font-mono"
                :placeholder="text('录入海运提单号，如 COSU6391882410', 'Enter ocean MBL No.')"
              />
            </UFormField>

            <UFormField
              v-if="!isImport"
              :label="text('SO 订舱号 *', 'Booking / SO No. *')"
              :error="fieldErrors.bookingNo"
            >
              <UInput
                v-model="form.bookingNo"
                class="w-full font-mono"
                :placeholder="text('录入船司 SO 放舱号', 'Enter carrier booking No.')"
              />
            </UFormField>

            <UFormField :label="text('货代提单号 (HBL)', 'Forwarder HBL No.')">
              <UInput
                v-model="form.forwarderBlNo"
                class="w-full font-mono"
                :placeholder="text('可选 HBL 编号', 'Optional HBL No.')"
              />
            </UFormField>

            <UFormField :label="text('客户单证号', 'Customer Ref.')">
              <UInput
                v-model="form.customerDocsNo"
                class="w-full font-mono"
                :placeholder="text('录入客户合同/发票/PO号', 'Customer PO / Ref.')"
              />
            </UFormField>

            <UFormField :label="text('船名', 'Vessel name')">
              <UInput
                v-model="form.vesselName"
                class="w-full"
                :placeholder="text('录入船名', 'Enter vessel name')"
              />
            </UFormField>

            <UFormField :label="text('航次', 'Voyage No.')">
              <UInput
                v-model="form.voyageNo"
                class="w-full font-mono"
                :placeholder="text('录入航次', 'Enter voyage No.')"
              />
            </UFormField>

            <UFormField :label="text('申报类型', 'Declaration type')">
              <USelect v-model="form.declarationType" :items="declarationTypeOptions" class="w-full" />
            </UFormField>

            <UFormField :label="text('运输类型', 'Transport mode')">
              <USelect v-model="form.transportType" :items="transportOptions" class="w-full" />
            </UFormField>

            <UFormField :label="text('装载船类型', 'Cargo load type')">
              <USelect v-model="form.packageMode" :items="packageModeOptions" class="w-full" />
            </UFormField>
          </div>
        </section>

        <!-- 02 报关单证与时效控制 -->
        <section :id="sectionIds.customs" class="rounded-lg border border-default bg-default">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">02</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ isImport ? text('进口报关、换单与免期时效', 'Import customs, D/O & D&D control') : text('出口报关、装柜与五截点时效', 'Export customs, stuffing & 5-cutoffs') }}
              </h3>
            </div>
            <UBadge
              :label="isImport ? text('进口免期自动推算最后还箱日', 'Auto-computes last return date') : text('五截点挂载流程时间标尺', 'Syncs with 5-cutoff timeline')"
              color="info"
              variant="soft"
              size="xs"
            />
          </header>

          <div class="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            <UFormField :label="text('报关单号', 'Customs Entry ID')">
              <UInput
                v-model="form.declarationNo"
                class="w-full font-mono"
                :placeholder="text('支持分单多号，如 #01 / #02', 'Enter customs entry ID')"
              />
            </UFormField>

            <UFormField :label="text('报关单位', 'Customs broker')">
              <USelectMenu v-model="form.customsBroker" :items="FREIGHT_BROKER_OPTIONS" class="w-full" />
            </UFormField>

            <UFormField :label="text('服务 / 装柜方式', 'Service / Stuffing mode')">
              <USelect v-model="form.packingMode" :items="packingModeOptions" class="w-full" />
            </UFormField>

            <UFormField :label="text('报关状态', 'Customs status')">
              <USelect v-model="form.customsStatus" :items="customsStatusOptions" class="w-full" />
            </UFormField>

            <UFormField :label="text('单证状态', 'Document status')">
              <USelect v-model="form.docStatus" :items="docStatusOptions" class="w-full" />
            </UFormField>

            <!-- 进口专属字段 -->
            <template v-if="isImport">
              <UFormField :label="text('消费使用单位 *', 'Consignee / Owner unit *')" :error="fieldErrors.ownerUnit">
                <UInput
                  v-model="form.ownerUnit"
                  class="w-full"
                  :placeholder="text('填写消费使用单位', 'Enter owner unit')"
                />
              </UFormField>

              <UFormField :label="text('境内收货人', 'Domestic consignee')">
                <UInput v-model="form.domesticConsignee" class="w-full" />
              </UFormField>

              <UFormField :label="text('提货地点 / 码头', 'Pickup terminal')">
                <USelectMenu v-model="form.portZone" :items="FREIGHT_PORT_ZONES" class="w-full" />
              </UFormField>

              <UFormField :label="text('到港日期 *', 'ETA / ATA arrive date *')" :error="fieldErrors.arriveDate">
                <UInput v-model="form.arriveDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('实际卸船日期', 'Unloading date')">
                <UInput v-model="form.shipUnloadingDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('收单日期', 'Docs received')">
                <UInput v-model="form.receiptDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('换单日期 (D/O)', 'D/O exchange date')">
                <UInput v-model="form.changeOrderDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('交单申报日期', 'Customs submit date')">
                <UInput v-model="form.submitOrderDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('海关放行日期', 'Customs release date')">
                <UInput v-model="form.releaseDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('客户码头免存期 (天)', 'Free storage (days)')">
                <UInputNumber
                  v-model="form.freeStorageDays"
                  :min="0"
                  :max="60"
                  class="w-full"
                />
              </UFormField>

              <UFormField :label="text('船司免用箱期 (天)', 'Free detention (days)')">
                <UInputNumber
                  v-model="form.freeContainerDays"
                  :min="0"
                  :max="60"
                  class="w-full"
                />
              </UFormField>

              <UFormField :label="text('最后还箱日期 (自动推算)', 'Last return date (auto)')">
                <UInput
                  :model-value="computedLastReturnDate || '—'"
                  readonly
                  variant="subtle"
                  class="w-full font-mono"
                />
              </UFormField>
            </template>

            <!-- 出口专属字段 -->
            <template v-else>
              <UFormField :label="text('生产销售单位 *', 'Producer / Shipper unit *')" :error="fieldErrors.productionUnit">
                <UInput
                  v-model="form.productionUnit"
                  class="w-full"
                  :placeholder="text('填写生产销售单位', 'Enter producer unit')"
                />
              </UFormField>

              <UFormField :label="text('境内发货人', 'Domestic shipper')">
                <UInput v-model="form.domesticShipper" class="w-full" />
              </UFormField>

              <UFormField :label="text('起运港码头', 'Port of loading')">
                <UInput v-model="form.portOfLoading" class="w-full" />
              </UFormField>

              <UFormField :label="text('目的港', 'Port of discharge')">
                <UInput v-model="form.portOfDischarge" class="w-full" />
              </UFormField>

              <UFormField :label="text('ETD 预计开船日 *', 'ETD date *')" :error="fieldErrors.etdDate">
                <UInput v-model="form.etdDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('ATD 实际离港日', 'ATD date')">
                <UInput v-model="form.atdDate" type="date" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('截 SI 截止时间', 'SI cutoff')">
                <UInput v-model="form.cutSiAt" type="datetime-local" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('截 VGM 截止时间', 'VGM cutoff')">
                <UInput v-model="form.cutVgmAt" type="datetime-local" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('截港 / 重箱截进时间', 'Port gate cutoff')">
                <UInput v-model="form.cutPortAt" type="datetime-local" class="w-full font-mono" />
              </UFormField>

              <UFormField :label="text('截关 / 截放行时间', 'Customs cutoff')">
                <UInput v-model="form.cutCustomsAt" type="datetime-local" class="w-full font-mono" />
              </UFormField>
            </template>
          </div>
        </section>

        <!-- 03 集装箱信息动态子表 -->
        <section :id="sectionIds.containers" class="rounded-lg border border-default bg-default">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">03</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('集装箱信息动态明细', 'Container ledger') }}
              </h3>
              <UBadge
                :label="aggregates.containerNorm"
                color="primary"
                variant="soft"
                size="xs"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-clipboard-paste"
                :label="text('批量文本解析填充集装箱', 'Bulk parse & fill')"
                @click="bulkOpen = !bulkOpen"
              />
              <UButton
                size="xs"
                color="primary"
                variant="soft"
                icon="i-lucide-plus"
                :label="text('新增集装箱', 'Add container')"
                @click="addContainerRow"
              />
            </div>
          </header>

          <div class="space-y-3 p-4">
            <UAlert
              v-if="fieldErrors.containers"
              color="error"
              variant="soft"
              :title="fieldErrors.containers"
            />

            <!-- 批量文本解析面板 -->
            <div v-if="bulkOpen" class="space-y-2 rounded-lg border border-default bg-muted/25 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-medium text-highlighted">
                  {{ text('粘贴批量集装箱文本（每行一只：箱号 箱型 净重T 毛重T 件数 体积m³ 封号）', 'Paste one container per line: ContainerNo Size NetT GrossT Pkgs VolCbm SealNo') }}
                </span>
                <div class="flex items-center gap-1.5">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    :label="text('填入示例文本', 'Fill example')"
                    @click="fillBulkExample"
                  />
                  <UButton
                    size="xs"
                    color="primary"
                    icon="i-lucide-wand-sparkles"
                    :label="text('解析并追加到下方表格', 'Parse & append')"
                    @click="applyBulkContainers"
                  />
                </div>
              </div>
              <UTextarea
                v-model="bulkRawText"
                :rows="3"
                class="w-full font-mono text-xs"
                placeholder="COSU5019286 40HQ 21.5 25.3 480 62.4"
              />
            </div>

            <div class="overflow-x-auto rounded-lg border border-default">
              <table class="w-full min-w-[1180px] border-collapse text-xs">
                <thead>
                  <tr class="border-b border-default bg-muted/40 text-left text-muted">
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('集装箱号 *', 'Container No. *') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('箱型', 'Size') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('铅封号', 'Seal No.') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ isImport ? text('提箱码头', 'Pickup dock') : text('进港码头', 'Loading dock') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ isImport ? text('还箱地点', 'Return yard') : text('装柜点/仓', 'Stuffing loc') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('净重(T)', 'Net(T)') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('毛重(T)', 'Gross(T)') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('件数', 'Pkgs') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('体积(m³)', 'Vol') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('提货方式', 'Delivery') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('备注', 'Remark') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('操作', 'Actions') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr v-for="(row, idx) in form.containers" :key="row.id" class="hover:bg-muted/20">
                    <td class="px-2 py-1.5">
                      <UInput
                        v-model="row.containerNo"
                        size="xs"
                        class="w-32 font-mono"
                        :color="fieldErrors[`ctr_${idx}_no`] ? 'error' : undefined"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <USelect
                        v-model="row.containerSize"
                        :items="FREIGHT_CONTAINER_SIZES"
                        size="xs"
                        class="w-22"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="row.sealNo" size="xs" class="w-24 font-mono" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="row.portZone" size="xs" class="w-36" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="row.rePortZone" size="xs" class="w-32" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="row.weightT"
                        :step="0.1"
                        :min="0"
                        size="xs"
                        class="w-22"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="row.grossWeightT"
                        :step="0.1"
                        :min="0"
                        size="xs"
                        class="w-22"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="row.packages"
                        :min="0"
                        size="xs"
                        class="w-20"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="row.volumeCbm"
                        :step="0.5"
                        :min="0"
                        size="xs"
                        class="w-20"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <USelect
                        v-model="row.deliveryMode"
                        :items="['委托拖车', '客户自提', '散货自送']"
                        size="xs"
                        class="w-26"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="row.remark" size="xs" class="w-32" />
                    </td>
                    <td class="px-2 py-1.5 text-end">
                      <div class="inline-flex items-center gap-1">
                        <UButton
                          size="xs"
                          color="primary"
                          variant="ghost"
                          icon="i-lucide-package-plus"
                          :aria-label="text('添加装箱货物', 'Add cargo')"
                          @click="addCargoRow(row.containerNo)"
                        />
                        <UButton
                          size="xs"
                          color="error"
                          variant="ghost"
                          icon="i-lucide-trash-2"
                          :aria-label="text('删除集装箱', 'Remove')"
                          @click="removeContainerRow(idx)"
                        />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 04 装箱货物明细动态子表 -->
        <section :id="sectionIds.cargos" class="rounded-lg border border-default bg-default">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">04</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('装箱货物明细 (关务归类与申报要素)', 'Stuffing cargo & customs classification items') }}
              </h3>
              <UBadge
                :label="`${form.cargos.length} ${text('项货品', 'items')}`"
                color="neutral"
                variant="soft"
                size="xs"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-refresh-cw"
                :label="text('按货物反算同步集装箱件重体', 'Sync totals to containers')"
                @click="syncContainersFromCargos"
              />
              <UButton
                size="xs"
                color="primary"
                variant="soft"
                icon="i-lucide-plus"
                :label="text('新增货物明细', 'Add cargo item')"
                @click="addCargoRow()"
              />
            </div>
          </header>

          <div class="space-y-3 p-4">
            <UAlert
              v-if="fieldErrors.cargos"
              color="error"
              variant="soft"
              :title="fieldErrors.cargos"
            />

            <div class="overflow-x-auto rounded-lg border border-default">
              <table class="w-full min-w-[1340px] border-collapse text-xs">
                <thead>
                  <tr class="border-b border-default bg-muted/40 text-left text-muted">
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('关联箱号 *', 'Container *') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('品名 *', 'Goods name *') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('品牌 / 产地', 'Brand / Origin') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('型号', 'Model') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('HS编码 *', 'HS Code *') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('海关货物名称', 'Customs name') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('申报要素', 'Declaration elements') }}
                    </th>
                    <th class="px-2.5 py-2 font-medium">
                      {{ text('包装 / 批次', 'Pkg / Batch') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('净重(T)', 'Net(T)') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('毛重(T)', 'Gross(T)') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('数量', 'Qty') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('体积', 'Vol') }}
                    </th>
                    <th class="px-2.5 py-2 text-end font-medium">
                      {{ text('删', 'Del') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr v-for="(cargo, idx) in form.cargos" :key="cargo.id" class="hover:bg-muted/20">
                    <td class="px-2 py-1.5">
                      <USelectMenu
                        v-model="cargo.containerNo"
                        :items="containerNoOptions"
                        size="xs"
                        class="w-32 font-mono"
                        :placeholder="text('选箱号', 'Select')"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput
                        v-model="cargo.goodsName"
                        size="xs"
                        class="w-36"
                        :color="fieldErrors[`cargo_${idx}_name`] ? 'error' : undefined"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="cargo.goodsSpec" size="xs" class="w-28" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="cargo.goodsStyle" size="xs" class="w-24 font-mono" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput
                        v-model="cargo.hsCode"
                        size="xs"
                        class="w-28 font-mono"
                        :color="fieldErrors[`cargo_${idx}_hs`] ? 'error' : undefined"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="cargo.customsGoodsName" size="xs" class="w-32" />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInput v-model="cargo.declarationElements" size="xs" class="w-44" />
                    </td>
                    <td class="px-2 py-1.5">
                      <div class="flex gap-1">
                        <UInput
                          v-model="cargo.packageType"
                          size="xs"
                          class="w-16"
                        />
                        <UInput
                          v-model="cargo.batchNo"
                          size="xs"
                          class="w-20 font-mono"
                        />
                      </div>
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="cargo.weightT"
                        :step="0.1"
                        :min="0"
                        size="xs"
                        class="w-20"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="cargo.grossWeightT"
                        :step="0.1"
                        :min="0"
                        size="xs"
                        class="w-20"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="cargo.quantity"
                        :min="0"
                        size="xs"
                        class="w-18"
                      />
                    </td>
                    <td class="px-2 py-1.5">
                      <UInputNumber
                        v-model="cargo.volumeCbm"
                        :step="0.5"
                        :min="0"
                        size="xs"
                        class="w-18"
                      />
                    </td>
                    <td class="px-2 py-1.5 text-end">
                      <UButton
                        size="xs"
                        color="error"
                        variant="ghost"
                        icon="i-lucide-trash-2"
                        :aria-label="text('删除货物明细', 'Remove cargo')"
                        @click="removeCargoRow(idx)"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 05 附件、财务预估与审核意见 -->
        <section :id="sectionIds.audit" class="rounded-lg border border-default bg-default">
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">05</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('单证附件、财务预估与审核意见', 'Attachments, finance estimate & review') }}
              </h3>
            </div>
            <div>
              <input
                ref="fileInputRef"
                type="file"
                multiple
                class="hidden"
                @change="onFilesPicked"
              >
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-paperclip"
                :label="text('上传提单 / 报关附件', 'Upload documents')"
                @click="triggerFilePick"
              />
            </div>
          </header>

          <div class="space-y-4 p-4">
            <div v-if="form.attachments.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div
                v-for="(att, idx) in form.attachments"
                :key="att.id"
                class="flex items-center justify-between gap-2 rounded-md border border-default bg-muted/20 px-3 py-2 text-xs"
              >
                <div class="min-w-0 flex-1">
                  <div class="truncate font-medium text-highlighted">
                    {{ att.name }}
                  </div>
                  <div class="mt-0.5 text-[11px] text-muted tabular-nums">
                    {{ att.sizeKb }} KB · {{ att.uploadedAt }}
                  </div>
                </div>
                <USelect
                  v-model="att.category"
                  :items="attachmentCategoryOptions"
                  size="xs"
                  class="w-26 shrink-0"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-x"
                  @click="form.attachments.splice(idx, 1)"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
              <UFormField :label="text('预计应收总收入 (¥)', 'Est. revenue (CNY)')">
                <UInputNumber
                  v-model="form.revenue"
                  :step="100"
                  :min="0"
                  class="w-full"
                />
              </UFormField>
              <UFormField :label="text('预计应付总成本 (¥)', 'Est. cost (CNY)')">
                <UInputNumber
                  v-model="form.cost"
                  :step="100"
                  :min="0"
                  class="w-full"
                />
              </UFormField>
              <UFormField :label="text('测算预计毛利 / 毛利率', 'Computed margin')">
                <div class="flex h-8 items-center justify-between rounded-md border border-default bg-muted/30 px-3 text-xs tabular-nums">
                  <strong :class="profitSummary.profit >= 0 ? 'text-success' : 'text-error'">
                    {{ formatCurrency(profitSummary.profit) }}
                  </strong>
                  <UBadge
                    :label="`${profitSummary.ratePct}%`"
                    :color="profitSummary.profit >= 0 ? 'success' : 'error'"
                    variant="soft"
                    size="xs"
                  />
                </div>
              </UFormField>
            </div>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <UFormField :label="text('业务备注', 'Operational remarks')">
                <UTextarea
                  v-model="form.remark"
                  :rows="3"
                  class="w-full"
                  :placeholder="text('记录分单、异常隔离、免期红线或客户特殊要求...', 'Enter notes...')"
                />
              </UFormField>
              <UFormField :label="text('关务 / 主管审核意见', 'Audit & review notes')">
                <UTextarea
                  v-model="form.auditComment"
                  :rows="3"
                  class="w-full"
                  :placeholder="text('填写风控复核、锁单调整或放行确认意见...', 'Enter review comments...')"
                />
              </UFormField>
            </div>
          </div>
        </section>
      </div>
    </ProScrollArea>
  </div>
</template>
