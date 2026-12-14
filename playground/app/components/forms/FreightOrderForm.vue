<script setup lang="ts">
import { UInput, UInputNumber, USelect, USelectMenu } from '#components'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { EditableSubtableColumn } from '#v/components/data/EditableSubtable.vue'
import type { UploadedAttachment } from '#v/components/files/FileUploader.vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import { triggerFileDownloadFromUrl } from '#v/utils/download'
import {
  FREIGHT_BROKER_OPTIONS, FREIGHT_CONTAINER_SIZES, FREIGHT_CUSTOMER_OPTIONS, FREIGHT_ORDER_STATUS_META, FREIGHT_PORT_ZONES,
  cloneFreightFormData, computeLastReturnDate, createEmptyFreightData, parseBulkContainerText, summarizeContainers, useFreightOrders,
  type FreightCustomsStatus, type FreightDeclarationType, type FreightDirection, type FreightDocStatus,
  type FreightOrderFormData, type FreightOrderStatus, type FreightPackageType, type FreightPackingMode, type FreightTransportType
} from '../../composables/useFreightOrders'

type EditableFormKey = Exclude<keyof FreightOrderFormData, 'direction' | 'scenarioId' | 'attachments' | 'containers' | 'cargos'>
type FieldKind = 'text' | 'date' | 'datetime-local' | 'number' | 'select' | 'selectMenu' | 'readonly'
type FOpts = { items?: readonly string[], placeholder?: string, mono?: boolean, readonly?: boolean, variant?: 'subtle', min?: number, max?: number }
type FSpec = [EditableFormKey | '_computedLastReturn', string, string, FieldKind?, FOpts?]

const props = withDefaults(defineProps<{
  direction: FreightDirection
  mode?: 'create' | 'edit'
  initialData: FreightOrderFormData
  orderStatus?: FreightOrderStatus
}>(), { mode: 'create', orderStatus: 'draft' })

const emit = defineEmits<{ 'submit': [payload: FreightOrderFormData], 'saveDraft': [payload: FreightOrderFormData], 'cancel': [], 'update:dirty': [dirty: boolean] }>()

const { locale, text, number } = useLibraryLocale()
const toast = useToast()
const { importOrders, exportOrders } = useFreightOrders()

const form = ref<FreightOrderFormData>(cloneFreightFormData(props.initialData))
const isDirty = ref(false)
let suppressDirty = false
const nextRowId = ref(500)
const bulkOpen = ref(false)
const bulkRawText = ref('')
const previewOpen = ref(false)
const previewIndex = ref(0)
const uploadedFiles = ref<UploadedAttachment[]>(
  form.value.attachments.map(att => ({
    id: String(att.id),
    name: att.name,
    size: att.sizeKb * 1024,
    status: 'done' as const,
    uploadedAt: att.uploadedAt
  }))
)
const fieldErrors = ref<Record<string, string>>({})
const sectionIds = { header: 'freight-sec-header', customs: 'freight-sec-customs', containers: 'freight-sec-containers', cargos: 'freight-sec-cargos', audit: 'freight-sec-audit' } as const

watch(() => props.initialData, async (next) => {
  if (!next) return
  suppressDirty = true
  form.value = cloneFreightFormData(next)
  fieldErrors.value = {}
  isDirty.value = false
  await nextTick()
  suppressDirty = false
})

watch(form, () => {
  if (!suppressDirty) isDirty.value = true
}, { deep: true })
watch(isDirty, val => emit('update:dirty', val))

const isImport = computed(() => props.direction === 'import')
const aggregates = computed(() => summarizeContainers(form.value.containers))
const computedLastReturnDate = computed(() => isImport.value
  ? computeLastReturnDate(form.value.shipUnloadingDate || form.value.arriveDate, form.value.freeContainerDays)
  : '')

const profitSummary = computed(() => {
  const revenue = Number(form.value.revenue) || 0
  const cost = Number(form.value.cost) || 0
  const profit = revenue - cost
  return { revenue, cost, profit, ratePct: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0 }
})

const statusMeta = computed(() => {
  if (props.orderStatus === 'ready') {
    return { label: isImport.value ? text('全箱可提', 'Ready') : text('可配载装船', 'Ready'), color: 'info' as const }
  }
  const meta = FREIGHT_ORDER_STATUS_META[props.orderStatus]
  return { label: text(meta.zh, meta.en), color: meta.color }
})

const containerNoOptions = computed(() => form.value.containers.map(c => c.containerNo.trim()).filter(Boolean))
const transportOptions: FreightTransportType[] = ['海运', '空运', '铁路', '公路', '海铁联运', '海陆联运']
const packageModeOptions: FreightPackageType[] = ['集装箱', '散货']
const declarationTypeOptions: FreightDeclarationType[] = ['一般贸易', '保税']
const customsStatusOptions: FreightCustomsStatus[] = ['已接单', '已申报', '待付税', '待查验', '已审结', '已放行']
const docStatusOptions: FreightDocStatus[] = ['已接单', '已收单', '已换单', '已交单', '已放行']
const toFields = (specs: FSpec[]) => specs.map(([key, zh, en, kind = 'text', opts]) => ({ key, label: text(zh, en), kind, ...opts }))
const toSubCols = (specs: Array<EditableSubtableColumn>): EditableSubtableColumn[] => specs

// Static schema computed strictly from [isImport, locale] so keystrokes never rebuild field descriptors
const fieldSections = computed(() => {
  void locale.value
  const imp = isImport.value
  const packingOpts: FreightPackingMode[] = imp ? ['全套委托', '仅换单自提'] : ['仓库装柜', '工厂产装', '客户自送']
  const headerSpecs: FSpec[] = [
    ['orderNo', '货代订单号 *', 'Order No. *', 'text', { readonly: true, variant: 'subtle', mono: true }],
    ['customerName', '所属客户 *', 'Customer *', 'selectMenu', { items: FREIGHT_CUSTOMER_OPTIONS, placeholder: text('选择或搜索客户名称', 'Select customer') }],
    ['inOrderDate', '接单日期', 'Order date', 'date', { mono: true }],
    ['blNo', '海运提单号 *', 'Ocean MBL No. *', 'text', { mono: true, placeholder: text('录入海运提单号，如 COSU6391882410', 'Enter ocean MBL No.') }],
    ...(!imp ? [['bookingNo', 'SO 订舱号 *', 'Booking / SO No. *', 'text', { mono: true, placeholder: text('录入船司 SO 放舱号', 'Enter carrier booking No.') }] as FSpec] : []),
    ['forwarderBlNo', '货代提单号 (HBL)', 'Forwarder HBL No.', 'text', { mono: true, placeholder: text('可选 HBL 编号', 'Optional HBL No.') }],
    ['customerDocsNo', '客户单证号', 'Customer Ref.', 'text', { mono: true, placeholder: text('录入客户合同/发票/PO号', 'Customer PO / Ref.') }],
    ['vesselName', '船名', 'Vessel name', 'text', { placeholder: text('录入船名', 'Enter vessel name') }],
    ['voyageNo', '航次', 'Voyage No.', 'text', { mono: true, placeholder: text('录入航次', 'Enter voyage No.') }],
    ['declarationType', '申报类型', 'Declaration type', 'select', { items: declarationTypeOptions }],
    ['transportType', '运输类型', 'Transport mode', 'select', { items: transportOptions }],
    ['packageMode', '装载船类型', 'Cargo load type', 'select', { items: packageModeOptions }]
  ]
  const customsSpecs: FSpec[] = [
    ['declarationNo', '报关单号', 'Customs Entry ID', 'text', { mono: true, placeholder: text('支持分单多号，如 #01 / #02', 'Enter customs entry ID') }],
    ['customsBroker', '报关单位', 'Customs broker', 'selectMenu', { items: FREIGHT_BROKER_OPTIONS }],
    ['packingMode', '服务 / 装柜方式', 'Service / Stuffing mode', 'select', { items: packingOpts }],
    ['customsStatus', '报关状态', 'Customs status', 'select', { items: customsStatusOptions }],
    ['docStatus', '单证状态', 'Document status', 'select', { items: docStatusOptions }],
    ...(imp
      ? ([
          ['ownerUnit', '消费使用单位 *', 'Consignee / Owner unit *', 'text', { placeholder: text('填写消费使用单位', 'Enter owner unit') }],
          ['domesticConsignee', '境内收货人', 'Domestic consignee'],
          ['portZone', '提货地点 / 码头', 'Pickup terminal', 'selectMenu', { items: FREIGHT_PORT_ZONES }],
          ['arriveDate', '到港日期 *', 'ETA / ATA arrive date *', 'date', { mono: true }],
          ['shipUnloadingDate', '实际卸船日期', 'Unloading date', 'date', { mono: true }],
          ['receiptDate', '收单日期', 'Docs received', 'date', { mono: true }],
          ['changeOrderDate', '换单日期 (D/O)', 'D/O exchange date', 'date', { mono: true }],
          ['submitOrderDate', '交单申报日期', 'Customs submit date', 'date', { mono: true }],
          ['releaseDate', '海关放行日期', 'Customs release date', 'date', { mono: true }],
          ['freeStorageDays', '客户码头免存期 (天)', 'Free storage (days)', 'number', { min: 0, max: 60 }],
          ['freeContainerDays', '船司免用箱期 (天)', 'Free detention (days)', 'number', { min: 0, max: 60 }],
          ['_computedLastReturn', '最后还箱日期 (自动推算)', 'Last return date (auto)', 'readonly', { variant: 'subtle', mono: true }]
        ] as FSpec[])
      : ([
          ['productionUnit', '生产销售单位 *', 'Producer / Shipper unit *', 'text', { placeholder: text('填写生产销售单位', 'Enter producer unit') }],
          ['domesticShipper', '境内发货人', 'Domestic shipper'], ['portOfLoading', '起运港码头', 'Port of loading'], ['portOfDischarge', '目的港', 'Port of discharge'],
          ['etdDate', 'ETD 预计开船日 *', 'ETD date *', 'date', { mono: true }], ['atdDate', 'ATD 实际离港日', 'ATD date', 'date', { mono: true }],
          ['cutSiAt', '截 SI 截止时间', 'SI cutoff', 'datetime-local', { mono: true }], ['cutVgmAt', '截 VGM 截止时间', 'VGM cutoff', 'datetime-local', { mono: true }],
          ['cutPortAt', '截港 / 重箱截进时间', 'Port gate cutoff', 'datetime-local', { mono: true }], ['cutCustomsAt', '截关 / 截放行时间', 'Customs cutoff', 'datetime-local', { mono: true }]
        ] as FSpec[]))
  ]
  return [
    {
      id: sectionIds.header, step: '01',
      title: text('货代业务主单与船期', 'Freight master header & vessel schedule'),
      hint: text('标 * 为提交必填项；件重体与标箱由集装箱明细实时联动汇总', 'Required fields marked *; totals auto-computed from containers'),
      badge: undefined as string | undefined, fields: toFields(headerSpecs)
    },
    {
      id: sectionIds.customs, step: '02',
      title: imp ? text('进口报关、换单与免期时效', 'Import customs, D/O & D&D control') : text('出口报关、装柜与五截点时效', 'Export customs, stuffing & 5-cutoffs'),
      hint: undefined as string | undefined,
      badge: imp ? text('进口免期自动推算最后还箱日', 'Auto-computes last return date') : text('五截点挂载流程时间标尺', 'Syncs with 5-cutoff timeline'),
      fields: toFields(customsSpecs)
    }
  ]
})

const deliveryModeOptions = ['委托拖车', '客户自提', '散货自送'] as const

const containerColumns = computed<EditableSubtableColumn[]>(() => {
  void locale.value
  const imp = isImport.value
  return toSubCols([
    { key: 'containerNo', label: text('集装箱号', 'Container No.'), type: 'text', width: '132px', required: true },
    { key: 'containerSize', label: text('箱型', 'Size'), type: 'select', width: '92px', options: FREIGHT_CONTAINER_SIZES.map(v => ({ label: v, value: v })) },
    { key: 'sealNo', label: text('铅封号', 'Seal No.'), type: 'text', width: '104px' },
    { key: 'portZone', label: imp ? text('提箱码头', 'Pickup dock') : text('进港码头', 'Loading dock'), type: 'text', width: '140px' },
    { key: 'rePortZone', label: imp ? text('还箱地点', 'Return yard') : text('装柜点/仓', 'Stuffing loc'), type: 'text', width: '128px' },
    { key: 'weightT', label: text('净重(T)', 'Net(T)'), type: 'number', width: '90px', align: 'right', step: 0.1, min: 0, sum: true },
    { key: 'grossWeightT', label: text('毛重(T)', 'Gross(T)'), type: 'number', width: '90px', align: 'right', step: 0.1, min: 0, sum: true },
    { key: 'packages', label: text('件数', 'Pkgs'), type: 'number', width: '82px', align: 'right', min: 0, sum: true },
    { key: 'volumeCbm', label: text('体积(m³)', 'Vol'), type: 'number', width: '86px', align: 'right', step: 0.5, min: 0, sum: true },
    { key: 'deliveryMode', label: text('提货方式', 'Delivery'), type: 'select', width: '112px', options: deliveryModeOptions.map(v => ({ label: v, value: v })) },
    { key: 'remark', label: text('备注', 'Remark'), type: 'text', width: '128px' }
  ])
})

const cargoColumns = computed<EditableSubtableColumn[]>(() => {
  void locale.value
  return toSubCols([
    { key: 'containerNo', label: text('关联箱号', 'Container'), type: 'select', width: '136px', required: true, options: containerNoOptions.value.map(v => ({ label: v, value: v })) },
    { key: 'goodsName', label: text('品名', 'Goods name'), type: 'text', width: '140px', required: true },
    { key: 'goodsSpec', label: text('品牌 / 产地', 'Brand / Origin'), type: 'text', width: '112px' },
    { key: 'goodsStyle', label: text('型号', 'Model'), type: 'text', width: '96px' },
    { key: 'hsCode', label: text('HS编码', 'HS Code'), type: 'text', width: '116px', required: true },
    { key: 'customsGoodsName', label: text('海关货物名称', 'Customs name'), type: 'text', width: '128px' },
    { key: 'declarationElements', label: text('申报要素', 'Elements'), type: 'text', width: '164px' },
    { key: 'pkgBatch', label: text('包装 / 批次', 'Pkg / Batch'), type: 'text', width: '156px' },
    { key: 'weightT', label: text('净重(T)', 'Net(T)'), type: 'number', width: '84px', align: 'right', step: 0.1, min: 0, sum: true },
    { key: 'grossWeightT', label: text('毛重(T)', 'Gross(T)'), type: 'number', width: '84px', align: 'right', step: 0.1, min: 0, sum: true },
    { key: 'quantity', label: text('数量', 'Qty'), type: 'number', width: '78px', align: 'right', min: 0, sum: true },
    { key: 'volumeCbm', label: text('体积', 'Vol'), type: 'number', width: '78px', align: 'right', step: 0.5, min: 0, sum: true }
  ])
})

function makeContainerRow() {
  const seq = form.value.containers.length + 1
  return {
    id: nextRowId.value++,
    containerNo: `${isImport.value ? 'COSU' : 'MSCU'}${5019300 + seq}`,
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
    voyageOverride: form.value.voyageNo,
    gateStatus: '在途未靠',
    remark: '',
    deliveryMode: form.value.packingMode === '仅换单自提' || form.value.packingMode === '客户自送' ? '客户自提' : '委托拖车'
  }
}

function makeCargoRow(containerNo?: string) {
  return {
    id: nextRowId.value++,
    containerNo: containerNo || form.value.containers[0]?.containerNo || '',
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
  }
}

const telemetryStats = computed(() => [
  { label: text('总标箱：', 'Containers: '), value: aggregates.value.containerNorm, cls: 'text-highlighted' },
  { label: text('件数：', 'Pkgs: '), value: String(aggregates.value.totalPackages), cls: 'text-highlighted' },
  { label: text('毛重 / 净重：', 'Gross / Net: '), value: `${aggregates.value.totalGrossWeightT}T / ${aggregates.value.totalNetWeightT}T`, cls: 'text-highlighted' },
  { label: text('体积：', 'Vol: '), value: `${aggregates.value.totalVolumeCbm}m³`, cls: 'text-highlighted' },
  { label: text('预计毛利：', 'Margin: '), value: `${formatCurrency(profitSummary.value.profit)} (${profitSummary.value.ratePct}%)`, cls: profitSummary.value.profit >= 0 ? 'text-success' : 'text-error' }
])

function validateAll(): boolean {
  const errors: Record<string, string> = {}
  const reqMsg = text('该项为必填项', 'Required field')
  const reqKeys: EditableFormKey[] = isImport.value
    ? ['orderNo', 'customerName', 'blNo', 'ownerUnit', 'arriveDate']
    : ['orderNo', 'customerName', 'blNo', 'bookingNo', 'productionUnit', 'etdDate']
  for (const key of reqKeys) {
    if (!String(form.value[key] ?? '').trim()) errors[key] = reqMsg
  }
  if (!form.value.containers.length) errors.containers = text('请至少录入一条集装箱记录', 'Add at least one container row')
  else form.value.containers.forEach((r, i) => {
    if (!r.containerNo.trim()) errors[`ctr_${i}_no`] = text(`集装箱第 ${i + 1} 行缺少箱号`, `Container row ${i + 1} missing No.`)
  })
  if (!form.value.cargos.length) errors.cargos = text('请至少录入一条装箱货物明细', 'Add at least one cargo item')
  else form.value.cargos.forEach((r, i) => {
    if (!r.containerNo.trim()) errors[`cargo_${i}_ctr`] = text(`货物第 ${i + 1} 行未关联集装箱号`, `Cargo row ${i + 1} missing container`)
    if (!r.goodsName.trim()) errors[`cargo_${i}_name`] = text(`货物第 ${i + 1} 行缺少品名`, `Cargo row ${i + 1} missing goods name`)
    if (!r.hsCode.trim()) errors[`cargo_${i}_hs`] = text(`货物第 ${i + 1} 行缺少 HS 编码`, `Cargo row ${i + 1} missing HS code`)
  })
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

const sectionStats = computed(() => {
  const errKeys = Object.keys(fieldErrors.value)
  const countErrors = (keys: string[], prefix?: string) => errKeys.filter(k => keys.includes(k) || (prefix ? k.startsWith(prefix) : false)).length
  const headerKeys = isImport.value ? ['orderNo', 'customerName', 'blNo'] as const : ['orderNo', 'customerName', 'blNo', 'bookingNo'] as const
  const customsKeys = isImport.value ? ['ownerUnit', 'arriveDate'] as const : ['productionUnit', 'etdDate'] as const
  return [
    { id: sectionIds.header, step: '01', label: text('主单与船期', 'Header & vessel'), done: headerKeys.filter(k => Boolean(form.value[k])).length, total: headerKeys.length, errors: countErrors(['orderNo', 'customerName', 'blNo', 'bookingNo']) },
    { id: sectionIds.customs, step: '02', label: text('报关与时效', 'Customs & dates'), done: customsKeys.filter(k => Boolean(form.value[k])).length, total: 2, errors: countErrors(['ownerUnit', 'arriveDate', 'productionUnit', 'etdDate']) },
    { id: sectionIds.containers, step: '03', label: text('集装箱信息', 'Containers'), done: form.value.containers.length > 0 && form.value.containers.every(c => c.containerNo.trim()) ? 1 : 0, total: 1, errors: countErrors(['containers'], 'ctr_') },
    { id: sectionIds.cargos, step: '04', label: text('装箱货物明细', 'Cargo items'), done: form.value.cargos.length > 0 && form.value.cargos.every(g => g.goodsName.trim() && g.hsCode.trim()) ? 1 : 0, total: 1, errors: countErrors(['cargos'], 'cargo_') },
    { id: sectionIds.audit, step: '05', label: text('附件与财务审核', 'Docs & finance'), done: form.value.revenue > 0 ? 1 : 0, total: 1, errors: 0 }
  ]
})

const totalErrorsCount = computed(() => Object.keys(fieldErrors.value).length)
const errorSection = (key: string) => ['orderNo', 'customerName', 'blNo', 'bookingNo'].includes(key)
  ? { id: sectionIds.header, label: text('01 主单与船期', 'Header') }
  : ['ownerUnit', 'arriveDate', 'productionUnit', 'etdDate'].includes(key)
      ? { id: sectionIds.customs, label: text('02 报关与时效', 'Customs') }
      : key === 'containers' || key.startsWith('ctr_')
        ? { id: sectionIds.containers, label: text('03 集装箱信息', 'Containers') }
        : { id: sectionIds.cargos, label: text('04 装箱货物', 'Cargo') }
const errorEntries = computed(() => Object.entries(fieldErrors.value).map(([key, message]) => {
  const sec = errorSection(key)
  return { key, message, sectionId: sec.id, sectionLabel: sec.label }
}))

const scrollToSection = (id: string) => import.meta.client && document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const jumpToFirstError = () => {
  const bad = sectionStats.value.find(s => s.errors > 0)
  if (bad) scrollToSection(bad.id)
}

function loadScenarioSample(idx: number) {
  const sample = (isImport.value ? importOrders.value : exportOrders.value)[idx]
  if (!sample) return
  const cloned = cloneFreightFormData(sample)
  if (props.mode === 'create') cloned.orderNo = isImport.value ? 'IM-2612-0218' : 'EX-2612-0338'
  form.value = cloned
  fieldErrors.value = {}
  toast.add({ title: text(`已载入「${sample.customerName}」场景模板`, 'Scenario template loaded'), color: 'primary' })
}

function demoValidationErrors() {
  form.value.blNo = ''
  if (isImport.value) form.value.arriveDate = ''
  else form.value.bookingNo = ''
  if (form.value.cargos[0]) form.value.cargos[0].hsCode = ''
  validateAll()
  jumpToFirstError()
  toast.add({ title: text('已演示必填联动校验与快速定位', 'Demonstrating cross-section validation'), color: 'warning' })
}

function resetTemplate() {
  form.value = props.mode === 'edit' ? cloneFreightFormData(props.initialData) : createEmptyFreightData(props.direction)
  fieldErrors.value = {}
  toast.add({ title: text('已恢复表单初始状态', 'Form reset'), color: 'neutral' })
}

const presetMenuItems = computed<DropdownMenuItem[][]>(() => {
  const items: Array<[string, string, string, number]> = isImport.value
    ? [['5箱分单 · 4放行1查验模板', '5-box split customs inspection', 'i-lucide-layers', 0], ['公用保税仓核注模板', 'Bonded warehouse clearance', 'i-lucide-shield-check', 2]]
    : [['仓库装柜委托模板', 'Warehouse stuffing template', 'i-lucide-warehouse', 0], ['工厂产装 · 提前申报模板', 'Factory loading + pre-declare', 'i-lucide-factory', 1], ['部分装船 · 甩柜改配模板', 'Partial loading + roll-over', 'i-lucide-repeat', 2]]
  return [
    [
      ...items.map(([zh, en, icon, i]) => ({ label: text(zh, en), icon, onSelect: () => loadScenarioSample(i) })),
      { label: text('演示必填校验与锚点定位', 'Demo validation jump'), icon: 'i-lucide-triangle-alert', onSelect: demoValidationErrors }
    ],
    [{ label: text('恢复初始数据', 'Reset initial data'), icon: 'i-lucide-rotate-ccw', onSelect: resetTemplate }]
  ]
})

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
  toast.add({ title: text(`已批量解析填充 ${parsed.length} 只集装箱并重算主单汇总`, `Parsed ${parsed.length} container(s)`), color: 'success' })
}

function syncContainersFromCargos() {
  if (!form.value.cargos.length) return
  const byCtr = new Map<string, { w: number, gw: number, qty: number, vol: number }>()
  for (const c of form.value.cargos) {
    const key = c.containerNo.trim()
    if (!key) continue
    const prev = byCtr.get(key) ?? { w: 0, gw: 0, qty: 0, vol: 0 }
    prev.w += Number(c.weightT) || 0
    prev.gw += Number(c.grossWeightT) || 0
    prev.qty += Number(c.quantity) || 0
    prev.vol += Number(c.volumeCbm) || 0
    byCtr.set(key, prev)
  }
  for (const ctr of form.value.containers) {
    const sum = byCtr.get(ctr.containerNo.trim())
    if (!sum) continue
    ctr.weightT = Math.round(sum.w * 100) / 100
    ctr.grossWeightT = Math.round(sum.gw * 100) / 100
    ctr.packages = sum.qty
    ctr.volumeCbm = Math.round(sum.vol * 100) / 100
  }
  toast.add({ title: text('已按货物明细反算同步集装箱件重体', 'Synced container totals from cargo items'), color: 'success' })
}

function syncUploadedToForm(items: UploadedAttachment[]) {
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
  form.value.attachments.push(
    ...items.map(att => ({
      id: nextRowId.value++,
      name: att.name,
      category: '报关单证' as const,
      sizeKb: Math.max(1, Math.round(att.size / 1024)),
      uploadedAt: att.uploadedAt ?? now
    }))
  )
}

function removeUploadedFile(item: UploadedAttachment) {
  uploadedFiles.value = uploadedFiles.value.filter(f => f.id !== item.id)
  form.value.attachments = form.value.attachments.filter(att => att.name !== item.name)
}

function previewUploadedFile(_item: UploadedAttachment, idx: number) {
  previewIndex.value = idx
  previewOpen.value = true
}

function downloadUploadedFile(item: UploadedAttachment) {
  if (item.url) triggerFileDownloadFromUrl(item.url, item.name)
  else toast.add({ title: text(`准备下载 ${item.name}`, `Downloading ${item.name}`), color: 'neutral' })
}

const buildPayload = () => cloneFreightFormData({ ...form.value, lastReturnDate: computedLastReturnDate.value })
const handleSaveDraft = () => emit('saveDraft', buildPayload())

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
  emit('submit', buildPayload())
}

const formatCurrency = (val: number) => number(val, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
const setField = (key: EditableFormKey, val: unknown) => {
  (form.value as Record<string, unknown>)[key] = val
}
const fieldComp = (kind: FieldKind) => kind === 'number' ? UInputNumber : kind === 'select' ? USelect : kind === 'selectMenu' ? USelectMenu : UInput
function fieldBind(f: { key: EditableFormKey | '_computedLastReturn', kind: FieldKind, items?: readonly string[], placeholder?: string, mono?: boolean, readonly?: boolean, variant?: 'subtle', min?: number, max?: number }) {
  if (f.kind === 'readonly') return { modelValue: computedLastReturnDate.value || '—', readonly: true, variant: 'subtle', class: 'w-full font-mono' }
  const val = form.value[f.key as EditableFormKey]
  if (f.kind === 'number') return { modelValue: Number(val ?? 0), min: f.min ?? 0, max: f.max ?? 60, class: 'w-full' }
  if (f.kind === 'select') return { modelValue: String(val ?? ''), items: (f.items as string[] | undefined) ?? [], class: 'w-full' }
  if (f.kind === 'selectMenu') return { modelValue: String(val ?? ''), items: (f.items as string[] | undefined) ?? [], placeholder: f.placeholder, class: 'w-full' }
  return { modelValue: String(val ?? ''), type: f.kind === 'text' ? undefined : f.kind, readonly: f.readonly, variant: f.variant, placeholder: f.placeholder, class: ['w-full', { 'font-mono': f.mono }] }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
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
        <span class="font-mono text-sm font-semibold text-highlighted">{{ form.orderNo || text('未编号货代单', 'Draft freight order') }}</span>
        <UBadge :label="isImport ? text('进口货代', 'Import') : text('出口货代', 'Export')" :color="isImport ? 'primary' : 'info'" variant="soft" />
        <UBadge :label="statusMeta.label" :color="statusMeta.color" variant="outline" />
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
                  <UBadge :label="item.sectionLabel" color="neutral" variant="subtle" />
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
            class="tabular-nums"
          />
        </UButton>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
        <span v-for="stat in telemetryStats" :key="stat.label">
          <span class="text-muted">{{ stat.label }}</span>
          <strong :class="stat.cls">{{ stat.value }}</strong>
        </span>
      </div>
    </div>

    <ProScrollArea class="min-h-0 flex-1" :enable-horizontal="false">
      <div class="mx-auto max-w-7xl space-y-5 p-4 md:p-5">
        <!-- 01 主单与船期 & 02 报关单证与时效控制 -->
        <section
          v-for="sec in fieldSections"
          :id="sec.id"
          :key="sec.id"
          class="rounded-lg border border-default bg-default"
        >
          <header class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/25 px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="flex size-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-semibold text-primary">{{ sec.step }}</span>
              <h3 class="text-sm font-semibold text-highlighted">
                {{ sec.title }}
              </h3>
            </div>
            <span v-if="sec.hint" class="text-xs text-muted">{{ sec.hint }}</span>
            <UBadge
              v-else-if="sec.badge"
              :label="sec.badge"
              color="info"
              variant="soft"
              size="xs"
            />
          </header>

          <div class="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            <UFormField
              v-for="f in sec.fields"
              :key="f.key"
              :label="f.label"
              :error="f.key === '_computedLastReturn' ? undefined : fieldErrors[f.key]"
            >
              <component
                :is="fieldComp(f.kind)"
                v-bind="fieldBind(f)"
                @update:model-value="f.key !== '_computedLastReturn' && setField(f.key, $event)"
              />
            </UFormField>
          </div>
        </section>

        <!-- 03 集装箱信息 -->
        <section
          :id="sectionIds.containers"
          class="rounded-lg border border-default bg-default"
        >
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
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-clipboard-paste"
              :label="text('批量文本解析填充集装箱', 'Bulk parse & fill')"
              @click="bulkOpen = !bulkOpen"
            />
          </header>

          <div class="space-y-3 p-4">
            <UAlert
              v-if="fieldErrors.containers"
              color="error"
              variant="soft"
              :title="fieldErrors.containers"
            />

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

            <ProEditableSubtable
              v-model="form.containers"
              :columns="containerColumns"
              :add-label="text('新增集装箱', 'Add container')"
              :create-row="makeContainerRow"
              :min-rows="1"
            />
          </div>
        </section>

        <!-- 04 装箱货物明细 -->
        <section
          :id="sectionIds.cargos"
          class="rounded-lg border border-default bg-default"
        >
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
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-refresh-cw"
              :label="text('按货物反算同步集装箱件重体', 'Sync totals to containers')"
              @click="syncContainersFromCargos"
            />
          </header>

          <div class="space-y-3 p-4">
            <UAlert
              v-if="fieldErrors.cargos"
              color="error"
              variant="soft"
              :title="fieldErrors.cargos"
            />

            <ProEditableSubtable
              v-model="form.cargos"
              :columns="cargoColumns"
              :add-label="text('新增货物明细', 'Add cargo item')"
              :create-row="() => makeCargoRow()"
              :min-rows="1"
            >
              <template #cell-pkgBatch="{ row }">
                <div class="flex gap-1">
                  <UInput v-model="row.packageType" size="xs" class="w-16" />
                  <UInput v-model="row.batchNo" size="xs" class="w-20 font-mono" />
                </div>
              </template>
            </ProEditableSubtable>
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
            <UBadge
              :label="text(`${uploadedFiles.length} 份附件`, `${uploadedFiles.length} file(s)`)"
              color="neutral"
              variant="subtle"
              size="xs"
              class="tabular-nums"
            />
          </header>

          <div class="space-y-4 p-4">
            <ProFileUploader
              v-model="uploadedFiles"
              accept=".pdf,.png,.jpg,.jpeg,.xlsx,.csv"
              @added="syncUploadedToForm"
            />

            <ProAttachmentList
              :items="uploadedFiles"
              compact
              @preview="previewUploadedFile"
              @download="downloadUploadedFile"
              @remove="removeUploadedFile"
            />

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
                  <strong :class="profitSummary.profit >= 0 ? 'text-success' : 'text-error'">{{ formatCurrency(profitSummary.profit) }}</strong>
                  <UBadge :label="`${profitSummary.ratePct}%`" :color="profitSummary.profit >= 0 ? 'success' : 'error'" variant="soft" />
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

    <ProUnsavedBar
      :dirty="isDirty"
      :message="text('货代单据有未保存修改', 'Unsaved freight order changes')"
      position="sticky"
      @discard="resetTemplate"
      @save="handleSaveDraft"
    />

    <ProDocumentPreview
      v-model:open="previewOpen"
      :items="uploadedFiles"
      :initial-index="previewIndex"
    />
  </div>
</template>
