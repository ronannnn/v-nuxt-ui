import type { Ref } from 'vue'
import type { FieldMetadata, RowHistoryEntry } from '#v/infra/contracts'
import { createLocalQuerySource } from '#v/infra/local'
import type { QuerySource } from '#v/infra/useResourceQuery'
import {
  buildFreightFinance,
  type FreightExportScenarioId,
  type FreightFinanceSummary,
  type FreightImportScenarioId
} from '../data/freightFlowBuilders'

export type FreightDirection = 'import' | 'export'
export type FreightOrderStatus = 'draft' | 'in_progress' | 'inspection' | 'ready' | 'completed' | 'exception'
export type FreightDeclarationType = '一般贸易' | '保税'
export type FreightTransportType = '海运' | '空运' | '铁路' | '公路' | '海铁联运' | '海陆联运'
export type FreightPackageType = '集装箱' | '散货'
export type FreightCustomsStatus = '已接单' | '已申报' | '待付税' | '待查验' | '已审结' | '已放行'
export type FreightDocStatus = '已接单' | '已收单' | '已换单' | '已交单' | '已放行'
export type FreightPackingMode = '仓库装柜' | '工厂产装' | '客户自送' | '全套委托' | '仅换单自提'
export type FreightContainerSize = '20GP' | '40GP' | '40HQ' | '22GP' | '45GP' | '20TK'

export interface FreightContainerItem {
  id: number
  containerNo: string
  containerSize: FreightContainerSize
  sealNo: string
  portZone: string
  rePortZone: string
  weightT: number
  grossWeightT: number
  packages: number
  volumeCbm: number
  shipUnloadingDate: string
  pickupDate: string
  returnDate: string
  deliveryMode: '委托拖车' | '客户自提' | '散货自送'
  voyageOverride: string
  gateStatus: '已卸船/可提' | '查验冻结' | '在途未靠' | '已装船' | '甩柜改配' | '已还空'
  remark: string
}

export interface FreightCargoItem {
  id: number
  containerNo: string
  goodsName: string
  goodsSpec: string
  goodsStyle: string
  packageType: string
  hsCode: string
  customsGoodsName: string
  declarationElements: string
  batchNo: string
  weightT: number
  grossWeightT: number
  quantity: number
  volumeCbm: number
  remark: string
}

export interface FreightAttachmentItem {
  id: number
  name: string
  category: '海运提单' | '报关单证' | '箱封照片' | 'SO放舱单' | '费用水单' | '其他附件'
  sizeKb: number
  uploadedAt: string
}

export interface FreightOrderFormData {
  direction: FreightDirection
  scenarioId: FreightImportScenarioId | FreightExportScenarioId
  orderNo: string
  customerId: string
  customerName: string
  inOrderDate: string
  blNo: string
  bookingNo: string
  forwarderBlNo: string
  customerDocsNo: string
  vesselName: string
  voyageNo: string
  transportType: FreightTransportType
  packageMode: FreightPackageType
  declarationType: FreightDeclarationType
  packingMode: FreightPackingMode
  declarationNo: string
  customsBroker: string
  customsStatus: FreightCustomsStatus
  docStatus: FreightDocStatus
  // Import specific
  ownerUnit: string
  domesticConsignee: string
  portZone: string
  arriveDate: string
  shipUnloadingDate: string
  receiptDate: string
  changeOrderDate: string
  submitOrderDate: string
  releaseDate: string
  freeStorageDays: number
  freeContainerDays: number
  lastReturnDate: string
  // Export specific
  productionUnit: string
  domesticShipper: string
  portOfLoading: string
  portOfDischarge: string
  etdDate: string
  atdDate: string
  cutSiAt: string
  cutVgmAt: string
  cutPortAt: string
  cutCustomsAt: string
  // Finance & audit
  revenue: number
  cost: number
  remark: string
  auditComment: string
  attachments: FreightAttachmentItem[]
  containers: FreightContainerItem[]
  cargos: FreightCargoItem[]
}

export interface FreightOrderRecord extends FreightOrderFormData {
  id: number
  version: number
  orderStatus: FreightOrderStatus
  containerNorm: string
  totalContainers: number
  totalPackages: number
  totalNetWeightT: number
  totalGrossWeightT: number
  totalVolumeCbm: number
  profit: number
  profitRatePct: number
  serviceRule: string
  finance: FreightFinanceSummary
  operatorName: string
  createdAt: string
  updatedAt: string
}

export const FREIGHT_CUSTOMER_OPTIONS = [
  '宁波中大化工有限公司',
  '浙商兴业聚酯进出口有限公司',
  '华峰保税贸易（宁波）有限公司',
  '甬港橡塑自提贸易部',
  '宁波申洲针织出口事业部',
  '海天精工智能装备股份有限公司',
  '雅戈尔集团国际贸易部',
  '中基宁波集团股份有限公司',
  '盛威国际供应链有限公司'
]

export const FREIGHT_BROKER_OPTIONS = [
  '中远海运报关物流（宁波）',
  '高新国际关务中心',
  '宁波港兴报关代理有限公司',
  '浙江外运报关行',
  '金关通达供应链报关部'
]

export const FREIGHT_PORT_ZONES = [
  '北仑三期码头（NBCT）',
  '穿山港区集装箱码头',
  '梅山保税港区码头',
  '大榭招商国际码头',
  '北仑公用保税仓库区',
  '上海洋山四期自动化码头'
]

export const FREIGHT_CONTAINER_SIZES: FreightContainerSize[] = ['20GP', '40GP', '40HQ', '22GP', '45GP', '20TK']

export function computeLastReturnDate(baseDate: string, freeDays: number): string {
  if (!baseDate) return ''
  const parsed = new Date(`${baseDate.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return ''
  const days = Math.max(0, Math.round(Number(freeDays) || 0))
  parsed.setUTCDate(parsed.getUTCDate() + Math.max(0, days - 1))
  return parsed.toISOString().slice(0, 10)
}

export function summarizeContainers(containers: FreightContainerItem[]) {
  const counts = new Map<FreightContainerSize, number>()
  let totalPackages = 0
  let totalNetWeightT = 0
  let totalGrossWeightT = 0
  let totalVolumeCbm = 0

  for (const row of containers) {
    const size = row.containerSize || '40HQ'
    counts.set(size, (counts.get(size) ?? 0) + 1)
    totalPackages += Number(row.packages) || 0
    totalNetWeightT += Number(row.weightT) || 0
    totalGrossWeightT += Number(row.grossWeightT) || 0
    totalVolumeCbm += Number(row.volumeCbm) || 0
  }

  const containerNorm = counts.size
    ? [...counts.entries()].map(([size, count]) => `${count}×${size}`).join(', ')
    : '0×标箱'

  return {
    containerNorm,
    totalContainers: containers.length,
    totalPackages,
    totalNetWeightT: Math.round(totalNetWeightT * 100) / 100,
    totalGrossWeightT: Math.round(totalGrossWeightT * 100) / 100,
    totalVolumeCbm: Math.round(totalVolumeCbm * 100) / 100
  }
}

export function parseBulkContainerText(
  rawText: string,
  defaults: { portZone: string, rePortZone: string, deliveryMode: FreightContainerItem['deliveryMode'], startId: number }
): FreightContainerItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)

  const out: FreightContainerItem[] = []
  let nextId = defaults.startId

  for (const line of lines) {
    const tokens = line.split(/[\s,，;\t]+/).filter(Boolean)
    if (!tokens.length) continue
    const containerNo = tokens[0]!.toUpperCase()
    const maybeSize = tokens[1]?.toUpperCase() as FreightContainerSize | undefined
    const containerSize: FreightContainerSize = FREIGHT_CONTAINER_SIZES.includes(maybeSize as FreightContainerSize)
      ? (maybeSize as FreightContainerSize)
      : '40HQ'
    const weightT = Number(tokens[2]) || 18.5
    const grossWeightT = Number(tokens[3]) || Math.round((weightT + 3.8) * 100) / 100
    const packages = Number(tokens[4]) || 400
    const volumeCbm = Number(tokens[5]) || (containerSize.startsWith('20') ? 28 : 62)
    const sealNo = tokens[6] || `SL${String(2600 + out.length)}`

    out.push({
      id: nextId++,
      containerNo,
      containerSize,
      sealNo,
      portZone: defaults.portZone || '穿山港区集装箱码头',
      rePortZone: defaults.rePortZone || '高新梅山堆场',
      weightT,
      grossWeightT,
      packages,
      volumeCbm,
      shipUnloadingDate: '',
      pickupDate: '',
      returnDate: '',
      deliveryMode: defaults.deliveryMode,
      voyageOverride: '',
      gateStatus: '在途未靠',
      remark: ''
    })
  }

  return out
}

export function cloneFreightFormData<T extends FreightOrderFormData>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T
}

export function createEmptyFreightData(direction: FreightDirection): FreightOrderFormData {
  const today = '2026-12-12'
  const isImport = direction === 'import'
  return {
    direction,
    scenarioId: isImport ? 'im_predeclare' : 'ex_wh',
    orderNo: isImport ? 'IM-2612-0210' : 'EX-2612-0330',
    customerId: 'CUST-101',
    customerName: isImport ? '宁波中大化工有限公司' : '宁波申洲针织出口事业部',
    inOrderDate: today,
    blNo: '',
    bookingNo: '',
    forwarderBlNo: '',
    customerDocsNo: '',
    vesselName: '',
    voyageNo: '',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: isImport ? '全套委托' : '仓库装柜',
    declarationNo: '',
    customsBroker: '中远海运报关物流（宁波）',
    customsStatus: '已接单',
    docStatus: '已接单',
    ownerUnit: isImport ? '宁波中大化工有限公司' : '',
    domesticConsignee: isImport ? '高新国际供应链宁波分公司' : '',
    portZone: '穿山港区集装箱码头',
    arriveDate: isImport ? '2026-12-20' : '',
    shipUnloadingDate: '',
    receiptDate: '',
    changeOrderDate: '',
    submitOrderDate: '',
    releaseDate: '',
    freeStorageDays: 5,
    freeContainerDays: 7,
    lastReturnDate: isImport ? computeLastReturnDate('2026-12-20', 7) : '',
    productionUnit: isImport ? '' : '宁波申洲针织服饰制造厂',
    domesticShipper: isImport ? '' : '高新国际货代（宁波）有限公司',
    portOfLoading: isImport ? '' : '宁波港穿山三期（CNNGB）',
    portOfDischarge: isImport ? '' : '鹿特丹港（NLRTM）',
    etdDate: isImport ? '' : '2026-12-22',
    atdDate: '',
    cutSiAt: isImport ? '' : '2026-12-20T12:00',
    cutVgmAt: isImport ? '' : '2026-12-20T17:00',
    cutPortAt: isImport ? '' : '2026-12-21T12:00',
    cutCustomsAt: isImport ? '' : '2026-12-21T16:00',
    revenue: 12000,
    cost: 7800,
    remark: '',
    auditComment: '',
    attachments: [],
    containers: [
      {
        id: 1,
        containerNo: isImport ? 'COSU5019901' : 'MSCU8812091',
        containerSize: '40HQ',
        sealNo: 'NB261201',
        portZone: '穿山港区集装箱码头',
        rePortZone: isImport ? '梅山空箱返场站' : '高新二期拼箱仓',
        weightT: 21.4,
        grossWeightT: 25.2,
        packages: 420,
        volumeCbm: 62.5,
        shipUnloadingDate: '',
        pickupDate: '',
        returnDate: '',
        deliveryMode: '委托拖车',
        voyageOverride: '',
        gateStatus: '在途未靠',
        remark: ''
      }
    ],
    cargos: [
      {
        id: 1,
        containerNo: isImport ? 'COSU5019901' : 'MSCU8812091',
        goodsName: isImport ? '聚乙烯树脂颗粒' : '高支全棉针织成衣',
        goodsSpec: isImport ? 'SABIC / 沙特' : '申洲制造 / 浙江宁波',
        goodsStyle: isImport ? 'HDPE-5502' : 'SZ-KNIT-26A',
        packageType: '托盘',
        hsCode: isImport ? '3901200090' : '6109100021',
        customsGoodsName: isImport ? '初级形状高密度聚乙烯' : '棉制男式针织T恤',
        declarationElements: isImport ? '0|3|初级形状|比重0.955|白色颗粒' : '0|3|男式|T恤|100%棉|机织非起绒',
        batchNo: 'B2612-01',
        weightT: 21.4,
        grossWeightT: 25.2,
        quantity: 420,
        volumeCbm: 62.5,
        remark: ''
      }
    ]
  }
}

function hydrateOrder(
  id: number,
  version: number,
  orderStatus: FreightOrderStatus,
  data: FreightOrderFormData,
  operatorName = '陈若楠',
  createdAt = '2026-12-12T09:30:00+08:00',
  updatedAt = '2026-12-18T14:20:00+08:00'
): FreightOrderRecord {
  const agg = summarizeContainers(data.containers)
  const profit = data.revenue - data.cost
  const profitRatePct = data.revenue > 0 ? Math.round((profit / data.revenue) * 1000) / 10 : 0
  const lastReturnDate = data.direction === 'import'
    ? computeLastReturnDate(data.shipUnloadingDate || data.arriveDate, data.freeContainerDays)
    : ''
  const serviceRule = data.packingMode === '仅换单自提'
    ? '签出D/O与单箱提箱码及放行回执即办结（客户自负还空与超期）'
    : data.packingMode === '客户自送'
      ? 'SO及关务放行回执与正式提单交付即办结'
      : data.direction === 'import'
        ? '全套交付（TMS提重入仓回执+还空EIR，不因财务月结阻塞）'
        : '实装离港/正式提单交付即办结（单证交付与海关结关分开管理）'

  return {
    ...cloneFreightFormData(data),
    id,
    version,
    orderStatus,
    lastReturnDate,
    containerNorm: agg.containerNorm,
    totalContainers: agg.totalContainers,
    totalPackages: agg.totalPackages,
    totalNetWeightT: agg.totalNetWeightT,
    totalGrossWeightT: agg.totalGrossWeightT,
    totalVolumeCbm: agg.totalVolumeCbm,
    profit,
    profitRatePct,
    serviceRule,
    finance: buildFreightFinance(data.direction, data.scenarioId, data.revenue, data.cost),
    operatorName,
    createdAt,
    updatedAt
  }
}

function makeInitialImportOrders(): FreightOrderRecord[] {
  const s1: FreightOrderFormData = {
    direction: 'import',
    scenarioId: 'im_partial',
    orderNo: 'IM-2612-0188',
    customerId: 'CUST-001',
    customerName: '宁波中大化工有限公司',
    inOrderDate: '2026-12-12',
    blNo: 'COSU6391882410',
    bookingNo: '',
    forwarderBlNo: 'GXNB26120188',
    customerDocsNo: 'PO-ZD-20261208',
    vesselName: 'COSCO SHIPPING GEMINI',
    voyageNo: '041W',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '全套委托',
    declarationNo: '3104202610018801 / 02',
    customsBroker: '中远海运报关物流（宁波）',
    customsStatus: '待查验',
    docStatus: '已换单',
    ownerUnit: '宁波中大化工新材料厂',
    domesticConsignee: '宁波中大化工有限公司',
    portZone: '穿山港区集装箱码头',
    arriveDate: '2026-12-16',
    shipUnloadingDate: '2026-12-16',
    receiptDate: '2026-12-13',
    changeOrderDate: '2026-12-16',
    submitOrderDate: '2026-12-15',
    releaseDate: '2026-12-16',
    freeStorageDays: 5,
    freeContainerDays: 8,
    lastReturnDate: '2026-12-23',
    productionUnit: '',
    domesticShipper: '',
    portOfLoading: '',
    portOfDischarge: '',
    etdDate: '',
    atdDate: '',
    cutSiAt: '',
    cutVgmAt: '',
    cutPortAt: '',
    cutCustomsAt: '',
    revenue: 18500,
    cost: 11700,
    remark: '5×40HQ 拆2票报关单：第1票箱1~4已放行派车提重；箱5（COSU5019285）海关查验中，12-20逼近免堆期红线。',
    auditComment: '拆单查验仅隔离箱5，箱1~4照常解锁TMS/WMS委托，严防整体阻塞。',
    attachments: [
      { id: 1, name: 'COSU6391882410_电放MBL.pdf', category: '海运提单', sizeKb: 428, uploadedAt: '2026-12-13 10:15' },
      { id: 2, name: '易港通5箱EIR提箱码_多页.pdf', category: '海运提单', sizeKb: 960, uploadedAt: '2026-12-16 15:10' },
      { id: 3, name: '第2票箱5查验通知回执.png', category: '报关单证', sizeKb: 312, uploadedAt: '2026-12-17 09:40' }
    ],
    containers: [
      { id: 1, containerNo: 'COSU5019281', containerSize: '40HQ', sealNo: 'CS88121', portZone: '穿山港区集装箱码头', rePortZone: '北仑梅山返空站', weightT: 22.4, grossWeightT: 26.2, packages: 520, volumeCbm: 63.2, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '2026-12-18', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已卸船/可提', remark: '第1票#01 已入高新仓' },
      { id: 2, containerNo: 'COSU5019282', containerSize: '40HQ', sealNo: 'CS88122', portZone: '穿山港区集装箱码头', rePortZone: '北仑梅山返空站', weightT: 22.1, grossWeightT: 25.9, packages: 510, volumeCbm: 62.0, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已卸船/可提', remark: '第1票#01 已签收POD' },
      { id: 3, containerNo: 'COSU5019283', containerSize: '40HQ', sealNo: 'CS88123', portZone: '穿山港区集装箱码头', rePortZone: '北仑梅山返空站', weightT: 21.8, grossWeightT: 25.6, packages: 500, volumeCbm: 61.5, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '2026-12-17', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已还空', remark: '第1票#01 已还空EIR' },
      { id: 4, containerNo: 'COSU5019284', containerSize: '40HQ', sealNo: 'CS88124', portZone: '穿山港区集装箱码头', rePortZone: '北仑梅山返空站', weightT: 22.5, grossWeightT: 26.3, packages: 520, volumeCbm: 63.8, shipUnloadingDate: '2026-12-16', pickupDate: '', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已卸船/可提', remark: '第1票#01 TMS已派车' },
      { id: 5, containerNo: 'COSU5019285', containerSize: '40HQ', sealNo: 'CS88125', portZone: '穿山港区集装箱码头', rePortZone: '北仑梅山返空站', weightT: 20.6, grossWeightT: 24.4, packages: 450, volumeCbm: 59.0, shipUnloadingDate: '2026-12-16', pickupDate: '', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '查验冻结', remark: '第2票#02 查验移箱预约中' }
    ],
    cargos: [
      { id: 1, containerNo: 'COSU5019281', goodsName: '苯乙烯-丁二烯共聚物', goodsSpec: 'LG Chem / 韩国', goodsStyle: 'SBS-LG411', packageType: '托盘', hsCode: '4002191200', customsGoodsName: '初级形状热塑性丁苯橡胶', declarationElements: '0|3|初级形状|块状|丁苯橡胶', batchNo: 'K2612-A1', weightT: 88.8, grossWeightT: 104.0, quantity: 2050, volumeCbm: 250.5, remark: '对应第1票报关单箱1~4' },
      { id: 2, containerNo: 'COSU5019285', goodsName: '特种化工抗氧剂助剂', goodsSpec: 'BASF / 德国', goodsStyle: 'IRGANOX-1010', packageType: '纸桶', hsCode: '3812399000', customsGoodsName: '橡胶或塑料用抗氧制剂', declarationElements: '0|3|抗氧剂|白色粉末|工业级', batchNo: 'DE2611-C5', weightT: 20.6, grossWeightT: 24.4, quantity: 450, volumeCbm: 59.0, remark: '对应第2票报关单（缺FORM E按非优惠先报）' }
    ]
  }

  const s2: FreightOrderFormData = {
    direction: 'import',
    scenarioId: 'im_predeclare',
    orderNo: 'IM-2612-0192',
    customerId: 'CUST-002',
    customerName: '浙商兴业聚酯进出口有限公司',
    inOrderDate: '2026-12-13',
    blNo: 'MSCU7721948102',
    bookingNo: '',
    forwarderBlNo: 'GXNB26120192',
    customerDocsNo: 'ZS-PET-202619',
    vesselName: 'MSC ANNA',
    voyageNo: 'FE650E',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '全套委托',
    declarationNo: '3104202610019201',
    customsBroker: '高新国际关务中心',
    customsStatus: '已申报',
    docStatus: '已收单',
    ownerUnit: '浙江兴业化纤原料基地',
    domesticConsignee: '浙商兴业聚酯进出口有限公司',
    portZone: '北仑三期码头（NBCT）',
    arriveDate: '2026-12-17',
    shipUnloadingDate: '',
    receiptDate: '2026-12-14',
    changeOrderDate: '',
    submitOrderDate: '2026-12-15',
    releaseDate: '',
    freeStorageDays: 5,
    freeContainerDays: 9,
    lastReturnDate: '2026-12-25',
    productionUnit: '',
    domesticShipper: '',
    portOfLoading: '',
    portOfDischarge: '',
    etdDate: '',
    atdDate: '',
    cutSiAt: '',
    cutVgmAt: '',
    cutPortAt: '',
    cutCustomsAt: '',
    revenue: 12000,
    cost: 7800,
    remark: '船舶在途提前申报已受理，收到AN到货通知并预审船代费用，等待12-17靠泊触发进境核税。',
    auditComment: '已核原始舱单与电子代理委托，预排TMS重箱入仓车次。',
    attachments: [
      { id: 1, name: 'MSCU7721948102_AN到货通知.pdf', category: '海运提单', sizeKb: 265, uploadedAt: '2026-12-14 16:00' },
      { id: 2, name: '单一窗口提前申报回执.pdf', category: '报关单证', sizeKb: 184, uploadedAt: '2026-12-15 09:20' }
    ],
    containers: [
      { id: 1, containerNo: 'MSCU8821011', containerSize: '40HQ', sealNo: 'MS99101', portZone: '北仑三期码头（NBCT）', rePortZone: '北仑大碶返空点', weightT: 24.0, grossWeightT: 27.9, packages: 40, volumeCbm: 58.0, shipUnloadingDate: '', pickupDate: '', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '在途未靠', remark: '' },
      { id: 2, containerNo: 'MSCU8821012', containerSize: '40HQ', sealNo: 'MS99102', portZone: '北仑三期码头（NBCT）', rePortZone: '北仑大碶返空点', weightT: 24.0, grossWeightT: 27.9, packages: 40, volumeCbm: 58.0, shipUnloadingDate: '', pickupDate: '', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '在途未靠', remark: '' },
      { id: 3, containerNo: 'MSCU8821013', containerSize: '40HQ', sealNo: 'MS99103', portZone: '北仑三期码头（NBCT）', rePortZone: '北仑大碶返空点', weightT: 24.0, grossWeightT: 27.9, packages: 40, volumeCbm: 58.0, shipUnloadingDate: '', pickupDate: '', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '在途未靠', remark: '' }
    ],
    cargos: [
      { id: 1, containerNo: 'MSCU8821011', goodsName: '瓶级聚酯切片（PET）', goodsSpec: 'Indorama / 印尼', goodsStyle: 'PET-BG80', packageType: '吨袋', hsCode: '3907611000', customsGoodsName: '聚对苯二甲酸乙二酯切片', declarationElements: '0|3|切片|粘度≥78ml/g|原生', batchNo: 'ID-261202', weightT: 72.0, grossWeightT: 83.7, quantity: 120, volumeCbm: 174.0, remark: '3箱整票提前申报' }
    ]
  }

  const s3: FreightOrderFormData = {
    direction: 'import',
    scenarioId: 'im_bonded',
    orderNo: 'IM-2612-0196',
    customerId: 'CUST-003',
    customerName: '华峰保税贸易（宁波）有限公司',
    inOrderDate: '2026-12-11',
    blNo: 'OOLU2738192044',
    bookingNo: '',
    forwarderBlNo: 'GXNB26120196',
    customerDocsNo: 'HF-BLC-8812',
    vesselName: 'OOCL VALENCIA',
    voyageNo: '029W',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '保税',
    packingMode: '全套委托',
    declarationNo: 'QD31042026B00196',
    customsBroker: '宁波港兴报关代理有限公司',
    customsStatus: '已放行',
    docStatus: '已放行',
    ownerUnit: '宁波梅山公用保税仓库',
    domesticConsignee: '华峰保税贸易（宁波）有限公司',
    portZone: '梅山保税港区码头',
    arriveDate: '2026-12-16',
    shipUnloadingDate: '2026-12-16',
    receiptDate: '2026-12-12',
    changeOrderDate: '2026-12-16',
    submitOrderDate: '2026-12-15',
    releaseDate: '2026-12-16',
    freeStorageDays: 7,
    freeContainerDays: 10,
    lastReturnDate: '2026-12-25',
    productionUnit: '',
    domesticShipper: '',
    portOfLoading: '',
    portOfDischarge: '',
    etdDate: '',
    atdDate: '',
    cutSiAt: '',
    cutVgmAt: '',
    cutPortAt: '',
    cutCustomsAt: '',
    revenue: 9600,
    cost: 6100,
    remark: '公用保税仓库核注核放进口，已完成一线核放销账与保税账册入库；WMS实收与保税底账分离。',
    auditComment: '保税保证金 ¥50,000 + 押箱 ¥8,000 单独台账跟踪，不阻塞作业办结。',
    attachments: [
      { id: 1, name: '金关二期保税核放单回执.pdf', category: '报关单证', sizeKb: 210, uploadedAt: '2026-12-16 14:15' }
    ],
    containers: [
      { id: 1, containerNo: 'OOLU7742101', containerSize: '40HQ', sealNo: 'OO66101', portZone: '梅山保税港区码头', rePortZone: '梅山保税堆场', weightT: 19.5, grossWeightT: 23.2, packages: 380, volumeCbm: 56.0, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '2026-12-17', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已还空', remark: '核注单#B01' },
      { id: 2, containerNo: 'OOLU7742102', containerSize: '40HQ', sealNo: 'OO66102', portZone: '梅山保税港区码头', rePortZone: '梅山保税堆场', weightT: 19.5, grossWeightT: 23.2, packages: 380, volumeCbm: 56.0, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '2026-12-17', deliveryMode: '委托拖车', voyageOverride: '', gateStatus: '已还空', remark: '核注单#B01' }
    ],
    cargos: [
      { id: 1, containerNo: 'OOLU7742101', goodsName: '精密液压伺服阀组', goodsSpec: 'Bosch Rexroth / 德国', goodsStyle: '4WRPEH-6', packageType: '木箱', hsCode: '8481201000', customsGoodsName: '油压传动阀', declarationElements: '0|3|液压控制|带电子比例阀|博世力士乐', batchNo: 'BR-26119', weightT: 39.0, grossWeightT: 46.4, quantity: 760, volumeCbm: 112.0, remark: '公用保税账册入库' }
    ]
  }

  const s4: FreightOrderFormData = {
    direction: 'import',
    scenarioId: 'im_agency',
    orderNo: 'IM-2612-0201',
    customerId: 'CUST-004',
    customerName: '甬港橡塑自提贸易部',
    inOrderDate: '2026-12-12',
    blNo: 'EGLV142600819201',
    bookingNo: '',
    forwarderBlNo: 'GXNB26120201',
    customerDocsNo: 'YG-SELF-201',
    vesselName: 'EVER FORTUNE',
    voyageNo: '128W',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '仅换单自提',
    declarationNo: '3104202610020101',
    customsBroker: '浙江外运报关行',
    customsStatus: '已放行',
    docStatus: '已放行',
    ownerUnit: '甬港橡塑制品有限公司',
    domesticConsignee: '甬港橡塑自提贸易部',
    portZone: '大榭招商国际码头',
    arriveDate: '2026-12-16',
    shipUnloadingDate: '2026-12-16',
    receiptDate: '2026-12-13',
    changeOrderDate: '2026-12-16',
    submitOrderDate: '2026-12-15',
    releaseDate: '2026-12-16',
    freeStorageDays: 4,
    freeContainerDays: 7,
    lastReturnDate: '2026-12-22',
    productionUnit: '',
    domesticShipper: '',
    portOfLoading: '',
    portOfDischarge: '',
    etdDate: '',
    atdDate: '',
    cutSiAt: '',
    cutVgmAt: '',
    cutPortAt: '',
    cutCustomsAt: '',
    revenue: 6800,
    cost: 3700,
    remark: '无拖车无仓储委托，已将D/O与单箱提箱二维码交付客户自提，自动按自提规则办结。',
    auditComment: '客户签署《自提超期责任确认函》，不再跟踪后续还空节点。',
    attachments: [
      { id: 1, name: 'D/O提货单及箱码交付回执.pdf', category: '海运提单', sizeKb: 195, uploadedAt: '2026-12-17 09:30' }
    ],
    containers: [
      { id: 1, containerNo: 'EMCU3319201', containerSize: '20GP', sealNo: 'EG33201', portZone: '大榭招商国际码头', rePortZone: '客户自还指定堆场', weightT: 17.8, grossWeightT: 20.1, packages: 700, volumeCbm: 27.5, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '', deliveryMode: '客户自提', voyageOverride: '', gateStatus: '已卸船/可提', remark: '已交付提箱码' },
      { id: 2, containerNo: 'EMCU3319202', containerSize: '20GP', sealNo: 'EG33202', portZone: '大榭招商国际码头', rePortZone: '客户自还指定堆场', weightT: 17.6, grossWeightT: 19.9, packages: 700, volumeCbm: 27.2, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-17', returnDate: '', deliveryMode: '客户自提', voyageOverride: '', gateStatus: '已卸船/可提', remark: '已交付提箱码' }
    ],
    cargos: [
      { id: 1, containerNo: 'EMCU3319201', goodsName: '天然烟片胶 RSS3', goodsSpec: 'Thai Rubber / 泰国', goodsStyle: 'RSS-3', packageType: '胶包', hsCode: '4001210000', customsGoodsName: '天然橡胶烟胶片', declarationElements: '0|3|烟胶片|泰标RSS3', batchNo: 'TH-26120', weightT: 35.4, grossWeightT: 40.0, quantity: 1400, volumeCbm: 54.7, remark: '客户自提' }
    ]
  }

  return [
    hydrateOrder(101, 4, 'inspection', s1, '陈若楠', '2026-12-12T09:30:00+08:00', '2026-12-18T14:30:00+08:00'),
    hydrateOrder(102, 2, 'in_progress', s2, '林知远', '2026-12-13T10:00:00+08:00', '2026-12-15T10:00:00+08:00'),
    hydrateOrder(103, 3, 'completed', s3, '周予安', '2026-12-11T08:40:00+08:00', '2026-12-18T10:00:00+08:00'),
    hydrateOrder(104, 2, 'completed', s4, '陈若楠', '2026-12-12T11:20:00+08:00', '2026-12-17T10:05:00+08:00'),
    hydrateOrder(105, 1, 'ready', {
      ...s1,
      scenarioId: 'im_partial',
      orderNo: 'IM-2612-0204',
      customerName: '盛威国际供应链有限公司',
      blNo: 'MAEU918273645',
      vesselName: 'MAERSK EDMONTON',
      voyageNo: '649W',
      declarationNo: '3104202610020401',
      customsStatus: '已放行',
      docStatus: '已放行',
      revenue: 14200,
      cost: 8900,
      containers: s1.containers.slice(0, 3).map((c, i) => ({
        ...c,
        id: i + 1,
        containerNo: `MSKU660120${i + 1}`,
        gateStatus: '已卸船/可提'
      }))
    }, '林知远', '2026-12-14T09:10:00+08:00', '2026-12-18T11:30:00+08:00'),
    hydrateOrder(106, 1, 'in_progress', {
      ...s2,
      scenarioId: 'im_predeclare',
      orderNo: 'IM-2612-0206',
      customerName: '海天精工智能装备股份有限公司',
      blNo: 'HLCUNBG26120981',
      vesselName: 'BERLIN EXPRESS',
      voyageNo: '018W',
      customsStatus: '待付税',
      docStatus: '已换单',
      revenue: 15800,
      cost: 10200,
      containers: s2.containers.slice(0, 2)
    }, '周予安', '2026-12-14T15:00:00+08:00', '2026-12-17T16:40:00+08:00')
  ]
}

function makeInitialExportOrders(): FreightOrderRecord[] {
  const e1: FreightOrderFormData = {
    direction: 'export',
    scenarioId: 'ex_wh',
    orderNo: 'EX-2612-0301',
    customerId: 'CUST-201',
    customerName: '宁波申洲针织出口事业部',
    inOrderDate: '2026-12-13',
    blNo: 'COSU8812031900',
    bookingNo: 'NB-SO-26120301',
    forwarderBlNo: 'GXEX26120301',
    customerDocsNo: 'SZ-EXP-8891',
    vesselName: 'COSCO DENMARK',
    voyageNo: '015E',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '仓库装柜',
    declarationNo: '3101202605030188',
    customsBroker: '中远海运报关物流（宁波）',
    customsStatus: '已放行',
    docStatus: '已交单',
    ownerUnit: '',
    domesticConsignee: '',
    portZone: '穿山港区集装箱码头',
    arriveDate: '',
    shipUnloadingDate: '',
    receiptDate: '2026-12-13',
    changeOrderDate: '',
    submitOrderDate: '2026-12-16',
    releaseDate: '2026-12-17',
    freeStorageDays: 5,
    freeContainerDays: 7,
    lastReturnDate: '',
    productionUnit: '宁波申洲针织服饰制造厂',
    domesticShipper: '高新国际供应链宁波公司',
    portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '汉堡港（DEHAM）',
    etdDate: '2026-12-17',
    atdDate: '2026-12-17',
    cutSiAt: '2026-12-16T12:00',
    cutVgmAt: '2026-12-16T17:00',
    cutPortAt: '2026-12-16T20:00',
    cutCustomsAt: '2026-12-17T10:00',
    revenue: 17250,
    cost: 11350,
    remark: 'WMS/TMS外部装柜回传箱封与实重，5条件全齐已装船，电放提单等待最终交付及ATD+24h结关跟踪。',
    auditComment: '提单签发交付与退税结关分节点跟踪，不合并状态。',
    attachments: [
      { id: 1, name: 'SO放舱确认书_015E.pdf', category: 'SO放舱单', sizeKb: 310, uploadedAt: '2026-12-14 11:20' },
      { id: 2, name: 'WMS装柜实重清单与铅封照.zip', category: '箱封照片', sizeKb: 2450, uploadedAt: '2026-12-15 17:30' }
    ],
    containers: [
      { id: 1, containerNo: 'COSU8812031', containerSize: '40HQ', sealNo: 'SZ26101', portZone: '穿山港区集装箱码头', rePortZone: '高新二期出口仓', weightT: 16.4, grossWeightT: 20.2, packages: 680, volumeCbm: 64.5, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '015E', gateStatus: '已装船', remark: 'WMS装柜+VGM已收' },
      { id: 2, containerNo: 'COSU8812032', containerSize: '40HQ', sealNo: 'SZ26102', portZone: '穿山港区集装箱码头', rePortZone: '高新二期出口仓', weightT: 16.1, grossWeightT: 19.9, packages: 660, volumeCbm: 63.8, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '015E', gateStatus: '已装船', remark: 'WMS装柜+VGM已收' }
    ],
    cargos: [
      { id: 1, containerNo: 'COSU8812031', goodsName: '针织运动卫衣套装', goodsSpec: '申洲智造 / 浙江宁波', goodsStyle: 'SZ-SP2601', packageType: '纸箱', hsCode: '6110200090', customsGoodsName: '棉制针织套头衫', declarationElements: '0|3|男式|非起绒|100%棉|运动服', batchNo: 'SZ-B1214', weightT: 32.5, grossWeightT: 40.1, quantity: 1340, volumeCbm: 128.3, remark: '仓库装柜出口' }
    ]
  }

  const e2: FreightOrderFormData = {
    direction: 'export',
    scenarioId: 'ex_factory_pre',
    orderNo: 'EX-2612-0309',
    customerId: 'CUST-202',
    customerName: '海天精工智能装备股份有限公司',
    inOrderDate: '2026-12-13',
    blNo: 'MSCU4410992801',
    bookingNo: 'MSC-SO-26120309',
    forwarderBlNo: 'GXEX26120309',
    customerDocsNo: 'HT-CNC-309',
    vesselName: 'MSC LAUREN',
    voyageNo: 'MSC-22W',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '工厂产装',
    declarationNo: '3101202605030912',
    customsBroker: '高新国际关务中心',
    customsStatus: '已申报',
    docStatus: '已交单',
    ownerUnit: '',
    domesticConsignee: '',
    portZone: '北仑三期码头（NBCT）',
    arriveDate: '',
    shipUnloadingDate: '',
    receiptDate: '2026-12-13',
    changeOrderDate: '',
    submitOrderDate: '2026-12-15',
    releaseDate: '',
    freeStorageDays: 5,
    freeContainerDays: 7,
    lastReturnDate: '',
    productionUnit: '海天精工大港工业城工厂',
    domesticShipper: '海天精工智能装备股份有限公司',
    portOfLoading: '宁波港北仑三期（CNNGB）',
    portOfDischarge: '洛杉矶港（USLAX）',
    etdDate: '2026-12-18',
    atdDate: '',
    cutSiAt: '2026-12-16T17:00',
    cutVgmAt: '2026-12-16T18:00',
    cutPortAt: '2026-12-17T12:00',
    cutCustomsAt: '2026-12-17T16:00',
    revenue: 21400,
    cost: 14200,
    remark: '工厂产装+提前报关：箱1已运抵放行且VGM已收；箱2（CMAU6610212）重箱已进港但运抵未入库且VGM待接收回执，触发截VGM前预警。',
    auditComment: '严格区分「重箱已进港」与「海关运抵」及「VGM已提交/已接收」。',
    attachments: [
      { id: 1, name: '工厂产装过磅单_CMAU6610212.jpg', category: '箱封照片', sizeKb: 512, uploadedAt: '2026-12-16 11:10' }
    ],
    containers: [
      { id: 1, containerNo: 'CMAU6610211', containerSize: '40HQ', sealNo: 'HT8801', portZone: '北仑三期码头（NBCT）', rePortZone: '北仑海天工厂', weightT: 23.8, grossWeightT: 27.6, packages: 24, volumeCbm: 52.0, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: 'MSC-22W', gateStatus: '已卸船/可提', remark: '运抵+VGM全齐' },
      { id: 2, containerNo: 'CMAU6610212', containerSize: '40HQ', sealNo: 'HT8802', portZone: '北仑三期码头（NBCT）', rePortZone: '北仑海天工厂', weightT: 24.2, grossWeightT: 28.1, packages: 26, volumeCbm: 54.5, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: 'MSC-22W', gateStatus: '查验冻结', remark: '已进港待运抵与VGM回执' }
    ],
    cargos: [
      { id: 1, containerNo: 'CMAU6610211', goodsName: '五轴联动立式加工中心组件', goodsSpec: '海天精工 / 中国宁波', goodsStyle: 'VMC-850II', packageType: '木箱', hsCode: '8457101000', customsGoodsName: '立式加工中心', declarationElements: '0|3|数控|五轴联动|X行程850mm|全新', batchNo: 'HT-2612M', weightT: 48.0, grossWeightT: 55.7, quantity: 50, volumeCbm: 106.5, remark: '提前申报待箱2运抵' }
    ]
  }

  const e3: FreightOrderFormData = {
    direction: 'export',
    scenarioId: 'ex_roll',
    orderNo: 'EX-2612-0315',
    customerId: 'CUST-203',
    customerName: '雅戈尔集团国际贸易部',
    inOrderDate: '2026-12-14',
    blNo: 'YMLU901200188',
    bookingNo: 'YML-SO-26120315',
    forwarderBlNo: 'GXEX26120315',
    customerDocsNo: 'YGR-SUIT-315',
    vesselName: 'YM WISDOM',
    voyageNo: '016E / 017E',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '仓库装柜',
    declarationNo: '3101202605031502',
    customsBroker: '浙江外运报关行',
    customsStatus: '已放行',
    docStatus: '已放行',
    ownerUnit: '',
    domesticConsignee: '',
    portZone: '穿山港区集装箱码头',
    arriveDate: '',
    shipUnloadingDate: '',
    receiptDate: '2026-12-14',
    changeOrderDate: '',
    submitOrderDate: '2026-12-16',
    releaseDate: '2026-12-17',
    freeStorageDays: 5,
    freeContainerDays: 7,
    lastReturnDate: '',
    productionUnit: '雅戈尔西服智能制造基地',
    domesticShipper: '雅戈尔集团国际贸易部',
    portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '东京港（JPTYO）',
    etdDate: '2026-12-18',
    atdDate: '2026-12-18',
    cutSiAt: '2026-12-16T12:00',
    cutVgmAt: '2026-12-16T17:00',
    cutPortAt: '2026-12-16T20:00',
    cutCustomsAt: '2026-12-17T10:00',
    revenue: 17100,
    cost: 12300,
    remark: '部分装船甩柜改配：箱1已装原航次 016E 并签发首票提单；箱2（YMLU9012002）被甩柜改配新航次 017E，绝不覆写箱1航次记录。',
    auditComment: '改配新增换船费单独挂代垫/异常确认单，与基础包干费拆分。',
    attachments: [
      { id: 1, name: '船司部分甩柜改配通知_017E.pdf', category: 'SO放舱单', sizeKb: 242, uploadedAt: '2026-12-19 08:45' }
    ],
    containers: [
      { id: 1, containerNo: 'YMLU9012001', containerSize: '40HQ', sealNo: 'YM1001', portZone: '穿山港区集装箱码头', rePortZone: '高新三期保税仓', weightT: 14.8, grossWeightT: 18.6, packages: 540, volumeCbm: 60.0, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '016E(原航次)', gateStatus: '已装船', remark: '已随016E离港' },
      { id: 2, containerNo: 'YMLU9012002', containerSize: '40HQ', sealNo: 'YM1002', portZone: '穿山港区集装箱码头', rePortZone: '高新三期保税仓', weightT: 15.1, grossWeightT: 18.9, packages: 550, volumeCbm: 61.2, shipUnloadingDate: '2026-12-16', pickupDate: '2026-12-15', returnDate: '', deliveryMode: '委托拖车', voyageOverride: '017E(新航次)', gateStatus: '甩柜改配', remark: '改配017E等待舱单重配' }
    ],
    cargos: [
      { id: 1, containerNo: 'YMLU9012001', goodsName: '全羊毛精纺男装西服', goodsSpec: '雅戈尔 / 中国宁波', goodsStyle: 'YGR-WOOL-26', packageType: '挂装纸箱', hsCode: '6203110000', customsGoodsName: '羊毛制男式西服套装', declarationElements: '0|3|男式|西服套装|100%羊毛|梭织', batchNo: 'YG-2612-01', weightT: 29.9, grossWeightT: 37.5, quantity: 1090, volumeCbm: 121.2, remark: '分航次独立装船交付' }
    ]
  }

  const e4: FreightOrderFormData = {
    direction: 'export',
    scenarioId: 'ex_self',
    orderNo: 'EX-2612-0322',
    customerId: 'CUST-204',
    customerName: '中基宁波集团股份有限公司',
    inOrderDate: '2026-12-13',
    blNo: 'MSCU441200890',
    bookingNo: 'MSC-SO-26120322',
    forwarderBlNo: 'GXEX26120322',
    customerDocsNo: 'ZJ-SELF-322',
    vesselName: 'MSC NOVA',
    voyageNo: '018E',
    transportType: '海运',
    packageMode: '集装箱',
    declarationType: '一般贸易',
    packingMode: '客户自送',
    declarationNo: '3101202605032209',
    customsBroker: '中远海运报关物流（宁波）',
    customsStatus: '已放行',
    docStatus: '已放行',
    ownerUnit: '',
    domesticConsignee: '',
    portZone: '穿山港区集装箱码头',
    arriveDate: '',
    shipUnloadingDate: '',
    receiptDate: '2026-12-13',
    changeOrderDate: '',
    submitOrderDate: '2026-12-16',
    releaseDate: '2026-12-17',
    freeStorageDays: 5,
    freeContainerDays: 7,
    lastReturnDate: '',
    productionUnit: '中基合作机电厂',
    domesticShipper: '中基宁波集团股份有限公司',
    portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '杰贝阿里港（AEJEA）',
    etdDate: '2026-12-17',
    atdDate: '2026-12-17',
    cutSiAt: '2026-12-16T16:00',
    cutVgmAt: '2026-12-16T17:00',
    cutPortAt: '2026-12-17T08:30',
    cutCustomsAt: '2026-12-17T10:00',
    revenue: 4600,
    cost: 2700,
    remark: '仅订舱+报关委托：客户持SO自行提空装柜并自送重箱入闸，已完成正式提单交付及出口退税结关办结。',
    auditComment: '按自送分支自动闭环办结，退税结关回执已推客户门户。',
    attachments: [
      { id: 1, name: '出口退税结关电子证明.pdf', category: '报关单证', sizeKb: 168, uploadedAt: '2026-12-18 10:10' }
    ],
    containers: [
      { id: 1, containerNo: 'MSCU4412008', containerSize: '40HQ', sealNo: 'ZJ4418', portZone: '穿山港区集装箱码头', rePortZone: '客户自提空箱', weightT: 20.4, grossWeightT: 24.2, packages: 320, volumeCbm: 59.0, shipUnloadingDate: '2026-12-17', pickupDate: '2026-12-16', returnDate: '', deliveryMode: '客户自提', voyageOverride: '018E', gateStatus: '已装船', remark: '已装船离港办结' }
    ],
    cargos: [
      { id: 1, containerNo: 'MSCU4412008', goodsName: '便携式光伏逆变电源', goodsSpec: '德业 / 中国宁波', goodsStyle: 'SUN-8K-SG01', packageType: '托盘', hsCode: '8504403090', customsGoodsName: '光伏并网逆变器', declarationElements: '0|3|逆变器|额定功率8KW|家用储能', batchNo: 'PV-261208', weightT: 20.4, grossWeightT: 24.2, quantity: 320, volumeCbm: 59.0, remark: '客户自送重箱' }
    ]
  }

  return [
    hydrateOrder(201, 3, 'in_progress', e1, '周予安', '2026-12-13T10:00:00+08:00', '2026-12-17T16:00:00+08:00'),
    hydrateOrder(202, 2, 'exception', e2, '陈若楠', '2026-12-13T11:30:00+08:00', '2026-12-16T14:20:00+08:00'),
    hydrateOrder(203, 4, 'exception', e3, '林知远', '2026-12-14T09:00:00+08:00', '2026-12-19T11:00:00+08:00'),
    hydrateOrder(204, 2, 'completed', e4, '陈若楠', '2026-12-13T14:00:00+08:00', '2026-12-18T10:40:00+08:00'),
    hydrateOrder(205, 1, 'ready', {
      ...e1,
      scenarioId: 'ex_wh',
      orderNo: 'EX-2612-0328',
      customerName: '盛威国际供应链有限公司',
      bookingNo: 'COS-SO-26120328',
      blNo: 'COSU8812032801',
      vesselName: 'COSCO EUROPE',
      voyageNo: '094E',
      declarationType: '保税',
      revenue: 15600,
      cost: 10100
    }, '周予安', '2026-12-15T09:10:00+08:00', '2026-12-18T15:20:00+08:00')
  ]
}

function makeInitialHistory(orders: FreightOrderRecord[], direction: FreightDirection): Record<string, RowHistoryEntry[]> {
  const out: Record<string, RowHistoryEntry[]> = {}
  orders.forEach((order) => {
    const key = `${direction}:${order.id}`
    const tableName = direction === 'import' ? 'freight_import_orders' : 'freight_export_orders'
    const entries: RowHistoryEntry[] = [
      {
        id: order.id * 10 + 2,
        tableName,
        rowId: order.id,
        rowVersion: order.version,
        version: order.version,
        operation: 'update',
        actorName: order.operatorName,
        createdAt: order.updatedAt,
        changes: direction === 'import'
          ? {
              customsStatus: { before: '已申报', after: order.customsStatus },
              docStatus: { before: '已收单', after: order.docStatus },
              revenue: { before: Math.max(0, order.revenue - 1200), after: order.revenue },
              remark: { before: '单证AI预校验通过，待靠泊核税', after: order.remark }
            }
          : {
              customsStatus: { before: '已接单', after: order.customsStatus },
              docStatus: { before: '已收单', after: order.docStatus },
              revenue: { before: Math.max(0, order.revenue - 900), after: order.revenue },
              remark: { before: 'SO放舱已确认，等待WMS回传箱封毛重', after: order.remark }
            }
      },
      {
        id: order.id * 10 + 1,
        tableName,
        rowId: order.id,
        rowVersion: 1,
        version: 1,
        operation: 'create',
        actorName: order.operatorName,
        createdAt: order.createdAt,
        changes: {
          orderNo: { after: order.orderNo },
          customerName: { after: order.customerName },
          blNo: { after: order.blNo },
          containerNorm: { after: order.containerNorm },
          declarationType: { after: order.declarationType },
          customsStatus: { after: '已接单' },
          revenue: { after: order.revenue }
        }
      }
    ]
    out[key] = entries
  })
  return out
}

function diffChanges(before: FreightOrderRecord, after: FreightOrderRecord) {
  const trackedKeys: (keyof FreightOrderRecord)[] = [
    'orderNo',
    'customerName',
    'blNo',
    'bookingNo',
    'vesselName',
    'voyageNo',
    'declarationType',
    'packingMode',
    'declarationNo',
    'customsStatus',
    'docStatus',
    'orderStatus',
    'containerNorm',
    'arriveDate',
    'etdDate',
    'releaseDate',
    'lastReturnDate',
    'revenue',
    'cost',
    'remark'
  ]
  const changes: Record<string, { before?: any, after?: any }> = {}
  for (const key of trackedKeys) {
    const b = before[key]
    const a = after[key]
    if (b !== a) {
      changes[String(key)] = { before: b ?? null, after: a ?? null }
    }
  }
  return changes
}

export function useFreightOrders() {
  const importOrders = useState<FreightOrderRecord[]>('v-demo-freight-import-orders', makeInitialImportOrders)
  const exportOrders = useState<FreightOrderRecord[]>('v-demo-freight-export-orders', makeInitialExportOrders)
  const historyMap = useState<Record<string, RowHistoryEntry[]>>('v-demo-freight-history', () => ({
    ...makeInitialHistory(importOrders.value, 'import'),
    ...makeInitialHistory(exportOrders.value, 'export')
  }))
  const version = useState<number>('v-demo-freight-version', () => 1)
  const nextId = useState<number>('v-demo-freight-next-id', () => 301)

  function storeOf(direction: FreightDirection) {
    return direction === 'export' ? exportOrders : importOrders
  }

  function getOrder(direction: FreightDirection, id: number): FreightOrderRecord | undefined {
    return storeOf(direction).value.find(item => item.id === id)
  }

  function getOrderHistory(direction: FreightDirection, id: number): RowHistoryEntry[] {
    return historyMap.value[`${direction}:${id}`] ?? []
  }

  function appendHistory(direction: FreightDirection, entry: RowHistoryEntry) {
    const key = `${direction}:${entry.rowId}`
    const current = historyMap.value[key] ?? []
    historyMap.value = {
      ...historyMap.value,
      [key]: [entry, ...current]
    }
  }

  function createOrder(
    direction: FreightDirection,
    data: FreightOrderFormData,
    status: FreightOrderStatus = 'in_progress'
  ): FreightOrderRecord {
    const id = nextId.value
    nextId.value += 1
    const now = new Date().toISOString()
    const order = hydrateOrder(id, 1, status, { ...data, direction }, '陈若楠', now, now)
    const store = storeOf(direction)
    store.value = [order, ...store.value]

    appendHistory(direction, {
      id: Date.now(),
      tableName: direction === 'import' ? 'freight_import_orders' : 'freight_export_orders',
      rowId: id,
      rowVersion: 1,
      version: 1,
      operation: 'create',
      actorName: '陈若楠',
      createdAt: now,
      changes: {
        orderNo: { after: order.orderNo },
        customerName: { after: order.customerName },
        blNo: { after: order.blNo },
        containerNorm: { after: order.containerNorm },
        customsStatus: { after: order.customsStatus },
        revenue: { after: order.revenue }
      }
    })

    version.value += 1
    return order
  }

  function updateOrder(
    direction: FreightDirection,
    id: number,
    data: FreightOrderFormData,
    status?: FreightOrderStatus
  ): FreightOrderRecord | undefined {
    const store = storeOf(direction)
    const idx = store.value.findIndex(item => item.id === id)
    if (idx === -1) return undefined
    const prev = store.value[idx]!
    const nextVersion = prev.version + 1
    const now = new Date().toISOString()
    const next = hydrateOrder(
      id,
      nextVersion,
      status ?? prev.orderStatus,
      { ...data, direction },
      '陈若楠',
      prev.createdAt,
      now
    )
    store.value = store.value.toSpliced(idx, 1, next)

    const changes = diffChanges(prev, next)
    if (Object.keys(changes).length) {
      appendHistory(direction, {
        id: Date.now(),
        tableName: direction === 'import' ? 'freight_import_orders' : 'freight_export_orders',
        rowId: id,
        rowVersion: nextVersion,
        version: nextVersion,
        operation: 'update',
        actorName: '陈若楠',
        createdAt: now,
        changes
      })
    }

    version.value += 1
    return next
  }

  function batchUpdateStatus(
    direction: FreightDirection,
    ids: number[],
    nextStatus: FreightOrderStatus,
    customsStatus?: FreightCustomsStatus
  ) {
    const store = storeOf(direction)
    const idSet = new Set(ids)
    const now = new Date().toISOString()

    store.value = store.value.map((item) => {
      if (!idSet.has(item.id)) return item
      const nextVersion = item.version + 1
      const updated = hydrateOrder(
        item.id,
        nextVersion,
        nextStatus,
        {
          ...item,
          customsStatus: customsStatus ?? item.customsStatus
        },
        '陈若楠',
        item.createdAt,
        now
      )
      const changes = diffChanges(item, updated)
      if (Object.keys(changes).length) {
        appendHistory(direction, {
          id: Date.now() + item.id,
          tableName: direction === 'import' ? 'freight_import_orders' : 'freight_export_orders',
          rowId: item.id,
          rowVersion: nextVersion,
          version: nextVersion,
          operation: 'update',
          actorName: '陈若楠',
          createdAt: now,
          changes
        })
      }
      return updated
    })

    version.value += 1
  }

  function deleteOrders(direction: FreightDirection, ids: number[]) {
    const store = storeOf(direction)
    const idSet = new Set(ids)
    store.value = store.value.filter(item => !idSet.has(item.id))
    version.value += 1
  }

  function createFreightQuerySource(
    direction: FreightDirection,
    statusFilter: Ref<string>
  ): QuerySource<FreightOrderRecord> & {
    delete: (id: number) => Promise<void>
    batchDelete: (ids: number[]) => Promise<void>
  } {
    const field = (
      key: string,
      type: FieldMetadata['type'],
      operators: string[]
    ): FieldMetadata => ({
      key,
      type,
      nullable: false,
      filterable: true,
      sortable: true,
      readable: true,
      aggregatable: type === 'number',
      groupable: type === 'string',
      operators
    })

    const fields: FieldMetadata[] = [
      field('orderNo', 'string', ['contains', 'eq', 'starts_with']),
      field('blNo', 'string', ['contains', 'eq', 'starts_with']),
      ...(direction === 'export' ? [field('bookingNo', 'string', ['contains', 'eq'])] : []),
      field('customerName', 'string', ['contains', 'eq']),
      field('declarationType', 'string', ['eq', 'ne', 'in']),
      field('packingMode', 'string', ['eq', 'ne', 'in']),
      field('customsStatus', 'string', ['eq', 'ne', 'in']),
      field('orderStatus', 'string', ['eq', 'ne', 'in']),
      field('vesselName', 'string', ['contains', 'eq']),
      field('containerNorm', 'string', ['contains', 'eq']),
      field('totalGrossWeightT', 'number', ['eq', 'gt', 'gte', 'lt', 'lte']),
      field('revenue', 'number', ['eq', 'gt', 'gte', 'lt', 'lte']),
      field('profit', 'number', ['eq', 'gt', 'gte', 'lt', 'lte']),
      field(direction === 'import' ? 'arriveDate' : 'etdDate', 'string', ['contains', 'gte', 'lte'])
    ]

    const grant = { view: true, create: true, edit: true, filter: true, sort: true, export: true }
    const columns = Object.fromEntries(fields.map(f => [f.key, grant]))

    const baseSource = createLocalQuerySource<FreightOrderRecord>({
      resource: `freight-${direction}-orders`,
      rows: () => {
        const list = storeOf(direction).value
        if (!statusFilter.value || statusFilter.value === 'all') return list
        return list.filter(row => row.orderStatus === statusFilter.value)
      },
      fields,
      permissions: {
        resource: `freight-${direction}-orders`,
        controlled: false,
        rowControlled: false,
        actions: { view: true, create: true, edit: true, delete: true, export: true },
        columns
      }
    })

    return {
      ...baseSource,
      delete: async (id: number) => {
        deleteOrders(direction, [id])
      },
      batchDelete: async (ids: number[]) => {
        deleteOrders(direction, ids)
      }
    }
  }

  return {
    importOrders,
    exportOrders,
    version,
    getOrder,
    getOrderHistory,
    createOrder,
    updateOrder,
    batchUpdateStatus,
    deleteOrders,
    createFreightQuerySource
  }
}
