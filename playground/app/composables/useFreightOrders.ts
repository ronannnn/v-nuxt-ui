import type { Ref } from 'vue'
import type { FieldMetadata, QueryRequest, RowHistoryEntry } from '#v/infra/contracts'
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
  '宁波中大化工有限公司', '浙商兴业聚酯进出口有限公司', '华峰保税贸易（宁波）有限公司',
  '甬港橡塑自提贸易部', '宁波申洲针织出口事业部', '海天精工智能装备股份有限公司',
  '雅戈尔集团国际贸易部', '中基宁波集团股份有限公司', '盛威国际供应链有限公司'
]
export const FREIGHT_BROKER_OPTIONS = [
  '中远海运报关物流（宁波）', '高新国际关务中心', '宁波港兴报关代理有限公司', '浙江外运报关行', '金关通达供应链报关部'
]
export const FREIGHT_PORT_ZONES = [
  '北仑三期码头（NBCT）', '穿山港区集装箱码头', '梅山保税港区码头', '大榭招商国际码头', '北仑公用保税仓库区', '上海洋山四期自动化码头'
]
export const FREIGHT_CONTAINER_SIZES: FreightContainerSize[] = ['20GP', '40GP', '40HQ', '22GP', '45GP', '20TK']
export const FREIGHT_ORDER_STATUS_META: Record<Exclude<FreightOrderStatus, 'ready'>, { zh: string, en: string, color: 'success' | 'warning' | 'error' | 'neutral' | 'primary' }> = {
  completed: { zh: '已办结', en: 'Completed', color: 'success' },
  inspection: { zh: '查验隔离', en: 'Inspection', color: 'warning' },
  exception: { zh: '截点/甩柜预警', en: 'Blocked', color: 'error' },
  draft: { zh: '草稿', en: 'Draft', color: 'neutral' },
  in_progress: { zh: '作业中', en: 'In progress', color: 'primary' }
}
export const FREIGHT_CUSTOMS_COLORS: Record<string, 'success' | 'error' | 'warning' | 'info' | 'neutral'> = {
  已放行: 'success',
  已审结: 'success',
  待查验: 'error',
  待付税: 'warning',
  已申报: 'info',
  已接单: 'neutral'
}

const round2 = (n: number) => Math.round(n * 100) / 100
const tableNameOf = (d: FreightDirection) => d === 'import' ? 'freight_import_orders' : 'freight_export_orders'

export function computeLastReturnDate(baseDate: string, freeDays: number): string {
  if (!baseDate) return ''
  const parsed = new Date(`${baseDate.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return ''
  parsed.setUTCDate(parsed.getUTCDate() + Math.max(0, Math.round(Number(freeDays) || 0) - 1))
  return parsed.toISOString().slice(0, 10)
}

export function summarizeContainers(containers: FreightContainerItem[]) {
  const counts = new Map<FreightContainerSize, number>()
  let totalPackages = 0, totalNetWeightT = 0, totalGrossWeightT = 0, totalVolumeCbm = 0
  for (const row of containers) {
    const size = row.containerSize || '40HQ'
    counts.set(size, (counts.get(size) ?? 0) + 1)
    totalPackages += Number(row.packages) || 0
    totalNetWeightT += Number(row.weightT) || 0
    totalGrossWeightT += Number(row.grossWeightT) || 0
    totalVolumeCbm += Number(row.volumeCbm) || 0
  }
  return {
    containerNorm: counts.size ? [...counts.entries()].map(([s, c]) => `${c}×${s}`).join(', ') : '0×标箱',
    totalContainers: containers.length, totalPackages, totalNetWeightT: round2(totalNetWeightT),
    totalGrossWeightT: round2(totalGrossWeightT), totalVolumeCbm: round2(totalVolumeCbm)
  }
}

export function parseBulkContainerText(rawText: string, defaults: { portZone: string, rePortZone: string, deliveryMode: FreightContainerItem['deliveryMode'], startId: number }): FreightContainerItem[] {
  const out: FreightContainerItem[] = []
  let nextId = defaults.startId
  for (const line of rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    const tokens = line.split(/[\s,，;\t]+/).filter(Boolean)
    if (!tokens.length) continue
    const maybeSize = tokens[1]?.toUpperCase() as FreightContainerSize | undefined
    const containerSize: FreightContainerSize = FREIGHT_CONTAINER_SIZES.includes(maybeSize as FreightContainerSize) ? (maybeSize as FreightContainerSize) : '40HQ'
    const weightT = Number(tokens[2]) || 18.5
    out.push(mkCtr([nextId++, tokens[0]!.toUpperCase(), tokens[6] || `SL${String(2600 + out.length)}`, defaults.portZone || '穿山港区集装箱码头', defaults.rePortZone || '高新梅山堆场', weightT, Number(tokens[3]) || round2(weightT + 3.8), Number(tokens[4]) || 400, Number(tokens[5]) || (containerSize.startsWith('20') ? 28 : 62), '', '', '', '在途未靠', '', { containerSize, deliveryMode: defaults.deliveryMode }]))
  }
  return out
}

export const cloneFreightFormData = <T extends FreightOrderFormData>(data: T): T => JSON.parse(JSON.stringify(data)) as T

const BLANK_FORM: FreightOrderFormData = {
  direction: 'import', scenarioId: 'im_predeclare', orderNo: '', customerId: '', customerName: '', inOrderDate: '', blNo: '', bookingNo: '',
  forwarderBlNo: '', customerDocsNo: '', vesselName: '', voyageNo: '', transportType: '海运', packageMode: '集装箱', declarationType: '一般贸易',
  packingMode: '全套委托', declarationNo: '', customsBroker: '中远海运报关物流（宁波）', customsStatus: '已接单', docStatus: '已接单',
  ownerUnit: '', domesticConsignee: '', portZone: '穿山港区集装箱码头', arriveDate: '', shipUnloadingDate: '', receiptDate: '',
  changeOrderDate: '', submitOrderDate: '', releaseDate: '', freeStorageDays: 5, freeContainerDays: 7, lastReturnDate: '',
  productionUnit: '', domesticShipper: '', portOfLoading: '', portOfDischarge: '', etdDate: '', atdDate: '',
  cutSiAt: '', cutVgmAt: '', cutPortAt: '', cutCustomsAt: '', revenue: 0, cost: 0, remark: '', auditComment: '',
  attachments: [], containers: [], cargos: []
}

type CSpec = [number, string, string, string, string, number, number, number, number, string, string, string, FreightContainerItem['gateStatus'], string, Partial<Pick<FreightContainerItem, 'containerSize' | 'deliveryMode' | 'voyageOverride'>>?]
type GSpec = [number, string, string, string, string, string, string, string, string, string, number, number, number, number, string]
type ASpec = [number, string, FreightAttachmentItem['category'], number, string]

const mkCtr = (s: CSpec): FreightContainerItem => ({
  id: s[0], containerNo: s[1], containerSize: s[14]?.containerSize ?? '40HQ', sealNo: s[2], portZone: s[3], rePortZone: s[4],
  weightT: s[5], grossWeightT: s[6], packages: s[7], volumeCbm: s[8], shipUnloadingDate: s[9], pickupDate: s[10], returnDate: s[11],
  deliveryMode: s[14]?.deliveryMode ?? '委托拖车', voyageOverride: s[14]?.voyageOverride ?? '', gateStatus: s[12], remark: s[13]
})
const mkCargo = (s: GSpec): FreightCargoItem => ({
  id: s[0], containerNo: s[1], goodsName: s[2], goodsSpec: s[3], goodsStyle: s[4], packageType: s[5], hsCode: s[6], customsGoodsName: s[7],
  declarationElements: s[8], batchNo: s[9], weightT: s[10], grossWeightT: s[11], quantity: s[12], volumeCbm: s[13], remark: s[14]
})
const mkAtt = (s: ASpec): FreightAttachmentItem => ({ id: s[0], name: s[1], category: s[2], sizeKb: s[3], uploadedAt: s[4] })
const mkSeed = (direction: FreightDirection, patch: Partial<FreightOrderFormData>, attachments: ASpec[], containers: CSpec[], cargos: GSpec[]): FreightOrderFormData => ({
  ...BLANK_FORM, direction, ...patch, attachments: attachments.map(mkAtt), containers: containers.map(mkCtr), cargos: cargos.map(mkCargo)
})

export function createEmptyFreightData(direction: FreightDirection): FreightOrderFormData {
  const imp = direction === 'import'
  const cNo = imp ? 'COSU5019901' : 'MSCU8812091'
  return mkSeed(direction, {
    scenarioId: imp ? 'im_predeclare' : 'ex_wh', orderNo: imp ? 'IM-2612-0210' : 'EX-2612-0330',
    customerId: 'CUST-101', customerName: imp ? '宁波中大化工有限公司' : '宁波申洲针织出口事业部',
    inOrderDate: '2026-12-12', packingMode: imp ? '全套委托' : '仓库装柜', revenue: 12000, cost: 7800,
    ...(imp
      ? { ownerUnit: '宁波中大化工有限公司', domesticConsignee: '高新国际供应链宁波分公司', arriveDate: '2026-12-20', lastReturnDate: computeLastReturnDate('2026-12-20', 7) }
      : {
          productionUnit: '宁波申洲针织服饰制造厂', domesticShipper: '高新国际货代（宁波）有限公司', portOfLoading: '宁波港穿山三期（CNNGB）',
          portOfDischarge: '鹿特丹港（NLRTM）', etdDate: '2026-12-22', cutSiAt: '2026-12-20T12:00', cutVgmAt: '2026-12-20T17:00',
          cutPortAt: '2026-12-21T12:00', cutCustomsAt: '2026-12-21T16:00'
        })
  }, [], [[1, cNo, 'NB261201', '穿山港区集装箱码头', imp ? '梅山空箱返场站' : '高新二期拼箱仓', 21.4, 25.2, 420, 62.5, '', '', '', '在途未靠', '']],
  [[1, cNo, imp ? '聚乙烯树脂颗粒' : '高支全棉针织成衣', imp ? 'SABIC / 沙特' : '申洲制造 / 浙江宁波', imp ? 'HDPE-5502' : 'SZ-KNIT-26A', '托盘', imp ? '3901200090' : '6109100021', imp ? '初级形状高密度聚乙烯' : '棉制男式针织T恤', imp ? '0|3|初级形状|比重0.955|白色颗粒' : '0|3|男式|T恤|100%棉|机织非起绒', 'B2612-01', 21.4, 25.2, 420, 62.5, '']])
}

function hydrateOrder(id: number, version: number, orderStatus: FreightOrderStatus, data: FreightOrderFormData, operatorName = '陈若楠', createdAt = '2026-12-12T09:30:00+08:00', updatedAt = '2026-12-18T14:20:00+08:00'): FreightOrderRecord {
  const agg = summarizeContainers(data.containers)
  const profit = data.revenue - data.cost
  const serviceRule = data.packingMode === '仅换单自提'
    ? '签出D/O与单箱提箱码及放行回执即办结（客户自负还空与超期）'
    : data.packingMode === '客户自送'
      ? 'SO及关务放行回执与正式提单交付即办结'
      : data.direction === 'import'
        ? '全套交付（TMS提重入仓回执+还空EIR，不因财务月结阻塞）'
        : '实装离港/正式提单交付即办结（单证交付与海关结关分开管理）'
  return {
    ...cloneFreightFormData(data), id, version, orderStatus, ...agg, profit,
    lastReturnDate: data.direction === 'import' ? computeLastReturnDate(data.shipUnloadingDate || data.arriveDate, data.freeContainerDays) : '',
    profitRatePct: data.revenue > 0 ? Math.round((profit / data.revenue) * 1000) / 10 : 0,
    serviceRule, finance: buildFreightFinance(data.direction, data.scenarioId, data.revenue, data.cost), operatorName, createdAt, updatedAt
  }
}

function makeInitialImportOrders(): FreightOrderRecord[] {
  const s1 = mkSeed('import', {
    scenarioId: 'im_partial', orderNo: 'IM-2612-0188', customerId: 'CUST-001', customerName: '宁波中大化工有限公司',
    inOrderDate: '2026-12-12', blNo: 'COSU6391882410', forwarderBlNo: 'GXNB26120188', customerDocsNo: 'PO-ZD-20261208',
    vesselName: 'COSCO SHIPPING GEMINI', voyageNo: '041W', packingMode: '全套委托', declarationNo: '3104202610018801 / 02',
    customsBroker: '中远海运报关物流（宁波）', customsStatus: '待查验', docStatus: '已换单', revenue: 18500, cost: 11700,
    remark: '5×40HQ 拆2票报关单：第1票箱1~4已放行派车提重；箱5（COSU5019285）海关查验中，12-20逼近免堆期红线。',
    auditComment: '拆单查验仅隔离箱5，箱1~4照常解锁TMS/WMS委托，严防整体阻塞。',
    ownerUnit: '宁波中大化工新材料厂', domesticConsignee: '宁波中大化工有限公司', portZone: '穿山港区集装箱码头',
    arriveDate: '2026-12-16', shipUnloadingDate: '2026-12-16', receiptDate: '2026-12-13',
    changeOrderDate: '2026-12-16', submitOrderDate: '2026-12-15', releaseDate: '2026-12-16', freeContainerDays: 8, lastReturnDate: '2026-12-23'
  }, [
    [1, 'COSU6391882410_电放MBL.pdf', '海运提单', 428, '2026-12-13 10:15'],
    [2, '易港通5箱EIR提箱码_多页.pdf', '海运提单', 960, '2026-12-16 15:10'],
    [3, '第2票箱5查验通知回执.png', '报关单证', 312, '2026-12-17 09:40']
  ], [
    [1, 'COSU5019281', 'CS88121', '穿山港区集装箱码头', '北仑梅山返空站', 22.4, 26.2, 520, 63.2, '2026-12-16', '2026-12-17', '2026-12-18', '已卸船/可提', '第1票#01 已入高新仓'],
    [2, 'COSU5019282', 'CS88122', '穿山港区集装箱码头', '北仑梅山返空站', 22.1, 25.9, 510, 62.0, '2026-12-16', '2026-12-17', '', '已卸船/可提', '第1票#01 已签收POD'],
    [3, 'COSU5019283', 'CS88123', '穿山港区集装箱码头', '北仑梅山返空站', 21.8, 25.6, 500, 61.5, '2026-12-16', '2026-12-17', '2026-12-17', '已还空', '第1票#01 已还空EIR'],
    [4, 'COSU5019284', 'CS88124', '穿山港区集装箱码头', '北仑梅山返空站', 22.5, 26.3, 520, 63.8, '2026-12-16', '', '', '已卸船/可提', '第1票#01 TMS已派车'],
    [5, 'COSU5019285', 'CS88125', '穿山港区集装箱码头', '北仑梅山返空站', 20.6, 24.4, 450, 59.0, '2026-12-16', '', '', '查验冻结', '第2票#02 查验移箱预约中']
  ], [
    [1, 'COSU5019281', '苯乙烯-丁二烯共聚物', 'LG Chem / 韩国', 'SBS-LG411', '托盘', '4002191200', '初级形状热塑性丁苯橡胶', '0|3|初级形状|块状|丁苯橡胶', 'K2612-A1', 88.8, 104.0, 2050, 250.5, '对应第1票报关单箱1~4'],
    [2, 'COSU5019285', '特种化工抗氧剂助剂', 'BASF / 德国', 'IRGANOX-1010', '纸桶', '3812399000', '橡胶或塑料用抗氧制剂', '0|3|抗氧剂|白色粉末|工业级', 'DE2611-C5', 20.6, 24.4, 450, 59.0, '对应第2票报关单（缺FORM E按非优惠先报）']
  ])
  const s2 = mkSeed('import', {
    scenarioId: 'im_predeclare', orderNo: 'IM-2612-0192', customerId: 'CUST-002', customerName: '浙商兴业聚酯进出口有限公司',
    inOrderDate: '2026-12-13', blNo: 'MSCU7721948102', forwarderBlNo: 'GXNB26120192', customerDocsNo: 'ZS-PET-202619',
    vesselName: 'MSC ANNA', voyageNo: 'FE650E', packingMode: '全套委托', declarationNo: '3104202610019201',
    customsBroker: '高新国际关务中心', customsStatus: '已申报', docStatus: '已收单', revenue: 12000, cost: 7800,
    remark: '船舶在途提前申报已受理，收到AN到货通知并预审船代费用，等待12-17靠泊触发进境核税。',
    auditComment: '已核原始舱单与电子代理委托，预排TMS重箱入仓车次。',
    ownerUnit: '浙江兴业化纤原料基地', domesticConsignee: '浙商兴业聚酯进出口有限公司', portZone: '北仑三期码头（NBCT）',
    arriveDate: '2026-12-17', receiptDate: '2026-12-14', submitOrderDate: '2026-12-15', freeContainerDays: 9, lastReturnDate: '2026-12-25'
  }, [[1, 'MSCU7721948102_AN到货通知.pdf', '海运提单', 265, '2026-12-14 16:00'], [2, '单一窗口提前申报回执.pdf', '报关单证', 184, '2026-12-15 09:20']],
  [1, 2, 3].map(i => [i, `MSCU882101${i}`, `MS9910${i}`, '北仑三期码头（NBCT）', '北仑大碶返空点', 24.0, 27.9, 40, 58.0, '', '', '', '在途未靠', '']),
  [[1, 'MSCU8821011', '瓶级聚酯切片（PET）', 'Indorama / 印尼', 'PET-BG80', '吨袋', '3907611000', '聚对苯二甲酸乙二酯切片', '0|3|切片|粘度≥78ml/g|原生', 'ID-261202', 72.0, 83.7, 120, 174.0, '3箱整票提前申报']])
  const s3 = mkSeed('import', {
    scenarioId: 'im_bonded', orderNo: 'IM-2612-0196', customerId: 'CUST-003', customerName: '华峰保税贸易（宁波）有限公司',
    inOrderDate: '2026-12-11', blNo: 'OOLU2738192044', forwarderBlNo: 'GXNB26120196', customerDocsNo: 'HF-BLC-8812',
    vesselName: 'OOCL VALENCIA', voyageNo: '029W', declarationType: '保税', packingMode: '全套委托', declarationNo: 'QD31042026B00196',
    customsBroker: '宁波港兴报关代理有限公司', customsStatus: '已放行', docStatus: '已放行', revenue: 9600, cost: 6100,
    remark: '公用保税仓库核注核放进口，已完成一线核放销账与保税账册入库；WMS实收与保税底账分离。',
    auditComment: '保税保证金 ¥50,000 + 押箱 ¥8,000 单独台账跟踪，不阻塞作业办结。',
    ownerUnit: '宁波梅山公用保税仓库', domesticConsignee: '华峰保税贸易（宁波）有限公司', portZone: '梅山保税港区码头',
    arriveDate: '2026-12-16', shipUnloadingDate: '2026-12-16', receiptDate: '2026-12-12', changeOrderDate: '2026-12-16',
    submitOrderDate: '2026-12-15', releaseDate: '2026-12-16', freeStorageDays: 7, freeContainerDays: 10, lastReturnDate: '2026-12-25'
  }, [[1, '金关二期保税核放单回执.pdf', '报关单证', 210, '2026-12-16 14:15']],
  [1, 2].map(i => [i, `OOLU774210${i}`, `OO6610${i}`, '梅山保税港区码头', '梅山保税堆场', 19.5, 23.2, 380, 56.0, '2026-12-16', '2026-12-17', '2026-12-17', '已还空', '核注单#B01']),
  [[1, 'OOLU7742101', '精密液压伺服阀组', 'Bosch Rexroth / 德国', '4WRPEH-6', '木箱', '8481201000', '油压传动阀', '0|3|液压控制|带电子比例阀|博世力士乐', 'BR-26119', 39.0, 46.4, 760, 112.0, '公用保税账册入库']])
  const s4 = mkSeed('import', {
    scenarioId: 'im_agency', orderNo: 'IM-2612-0201', customerId: 'CUST-004', customerName: '甬港橡塑自提贸易部',
    inOrderDate: '2026-12-12', blNo: 'EGLV142600819201', forwarderBlNo: 'GXNB26120201', customerDocsNo: 'YG-SELF-201',
    vesselName: 'EVER FORTUNE', voyageNo: '128W', packingMode: '仅换单自提', declarationNo: '3104202610020101',
    customsBroker: '浙江外运报关行', customsStatus: '已放行', docStatus: '已放行', revenue: 6800, cost: 3700,
    remark: '无拖车无仓储委托，已将D/O与单箱提箱二维码交付客户自提，自动按自提规则办结。',
    auditComment: '客户签署《自提超期责任确认函》，不再跟踪后续还空节点。',
    ownerUnit: '甬港橡塑制品有限公司', domesticConsignee: '甬港橡塑自提贸易部', portZone: '大榭招商国际码头',
    arriveDate: '2026-12-16', shipUnloadingDate: '2026-12-16', receiptDate: '2026-12-13', changeOrderDate: '2026-12-16',
    submitOrderDate: '2026-12-15', releaseDate: '2026-12-16', freeStorageDays: 4, freeContainerDays: 7, lastReturnDate: '2026-12-22'
  }, [[1, 'D/O提货单及箱码交付回执.pdf', '海运提单', 195, '2026-12-17 09:30']],
  [1, 2].map(i => [i, `EMCU331920${i}`, `EG3320${i}`, '大榭招商国际码头', '客户自还指定堆场', i === 1 ? 17.8 : 17.6, i === 1 ? 20.1 : 19.9, 700, i === 1 ? 27.5 : 27.2, '2026-12-16', '2026-12-17', '', '已卸船/可提', '已交付提箱码', { containerSize: '20GP', deliveryMode: '客户自提' }]),
  [[1, 'EMCU3319201', '天然烟片胶 RSS3', 'Thai Rubber / 泰国', 'RSS-3', '胶包', '4001210000', '天然橡胶烟胶片', '0|3|烟胶片|泰标RSS3', 'TH-26120', 35.4, 40.0, 1400, 54.7, '客户自提']])
  return [
    hydrateOrder(101, 4, 'inspection', s1, '陈若楠', '2026-12-12T09:30:00+08:00', '2026-12-18T14:30:00+08:00'),
    hydrateOrder(102, 2, 'in_progress', s2, '林知远', '2026-12-13T10:00:00+08:00', '2026-12-15T10:00:00+08:00'),
    hydrateOrder(103, 3, 'completed', s3, '周予安', '2026-12-11T08:40:00+08:00', '2026-12-18T10:00:00+08:00'),
    hydrateOrder(104, 2, 'completed', s4, '陈若楠', '2026-12-12T11:20:00+08:00', '2026-12-17T10:05:00+08:00'),
    hydrateOrder(105, 1, 'ready', { ...s1, scenarioId: 'im_partial', orderNo: 'IM-2612-0204', customerName: '盛威国际供应链有限公司', blNo: 'MAEU918273645', vesselName: 'MAERSK EDMONTON', voyageNo: '649W', declarationNo: '3104202610020401', customsStatus: '已放行', docStatus: '已放行', revenue: 14200, cost: 8900, containers: s1.containers.slice(0, 3).map((c, i) => ({ ...c, id: i + 1, containerNo: `MSKU660120${i + 1}`, gateStatus: '已卸船/可提' })) }, '林知远', '2026-12-14T09:10:00+08:00', '2026-12-18T11:30:00+08:00'),
    hydrateOrder(106, 1, 'in_progress', { ...s2, scenarioId: 'im_predeclare', orderNo: 'IM-2612-0206', customerName: '海天精工智能装备股份有限公司', blNo: 'HLCUNBG26120981', vesselName: 'BERLIN EXPRESS', voyageNo: '018W', customsStatus: '待付税', docStatus: '已换单', revenue: 15800, cost: 10200, containers: s2.containers.slice(0, 2) }, '周予安', '2026-12-14T15:00:00+08:00', '2026-12-17T16:40:00+08:00')
  ]
}

function makeInitialExportOrders(): FreightOrderRecord[] {
  const e1 = mkSeed('export', {
    scenarioId: 'ex_wh', orderNo: 'EX-2612-0301', customerId: 'CUST-201', customerName: '宁波申洲针织出口事业部',
    inOrderDate: '2026-12-13', blNo: 'COSU8812031900', bookingNo: 'NB-SO-26120301', forwarderBlNo: 'GXEX26120301', customerDocsNo: 'SZ-EXP-8891',
    vesselName: 'COSCO DENMARK', voyageNo: '015E', packingMode: '仓库装柜', declarationNo: '3101202605030188',
    customsBroker: '中远海运报关物流（宁波）', customsStatus: '已放行', docStatus: '已交单', revenue: 17250, cost: 11350,
    remark: 'WMS/TMS外部装柜回传箱封与实重，5条件全齐已装船，电放提单等待最终交付及ATD+24h结关跟踪。',
    auditComment: '提单签发交付与退税结关分节点跟踪，不合并状态。',
    portZone: '穿山港区集装箱码头', receiptDate: '2026-12-13', submitOrderDate: '2026-12-16', releaseDate: '2026-12-17',
    productionUnit: '宁波申洲针织服饰制造厂', domesticShipper: '高新国际供应链宁波公司', portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '汉堡港（DEHAM）', etdDate: '2026-12-17', atdDate: '2026-12-17',
    cutSiAt: '2026-12-16T12:00', cutVgmAt: '2026-12-16T17:00', cutPortAt: '2026-12-16T20:00', cutCustomsAt: '2026-12-17T10:00'
  }, [[1, 'SO放舱确认书_015E.pdf', 'SO放舱单', 310, '2026-12-14 11:20'], [2, 'WMS装柜实重清单与铅封照.zip', '箱封照片', 2450, '2026-12-15 17:30']], [
    [1, 'COSU8812031', 'SZ26101', '穿山港区集装箱码头', '高新二期出口仓', 16.4, 20.2, 680, 64.5, '2026-12-16', '2026-12-15', '', '已装船', 'WMS装柜+VGM已收', { voyageOverride: '015E' }],
    [2, 'COSU8812032', 'SZ26102', '穿山港区集装箱码头', '高新二期出口仓', 16.1, 19.9, 660, 63.8, '2026-12-16', '2026-12-15', '', '已装船', 'WMS装柜+VGM已收', { voyageOverride: '015E' }]
  ], [[1, 'COSU8812031', '针织运动卫衣套装', '申洲智造 / 浙江宁波', 'SZ-SP2601', '纸箱', '6110200090', '棉制针织套头衫', '0|3|男式|非起绒|100%棉|运动服', 'SZ-B1214', 32.5, 40.1, 1340, 128.3, '仓库装柜出口']])
  const e2 = mkSeed('export', {
    scenarioId: 'ex_factory_pre', orderNo: 'EX-2612-0309', customerId: 'CUST-202', customerName: '海天精工智能装备股份有限公司',
    inOrderDate: '2026-12-13', blNo: 'MSCU4410992801', bookingNo: 'MSC-SO-26120309', forwarderBlNo: 'GXEX26120309', customerDocsNo: 'HT-CNC-309',
    vesselName: 'MSC LAUREN', voyageNo: 'MSC-22W', packingMode: '工厂产装', declarationNo: '3101202605030912',
    customsBroker: '高新国际关务中心', customsStatus: '已申报', docStatus: '已交单', revenue: 21400, cost: 14200,
    remark: '工厂产装+提前报关：箱1已运抵放行且VGM已收；箱2（CMAU6610212）重箱已进港但运抵未入库且VGM待接收回执，触发截VGM前预警。',
    auditComment: '严格区分「重箱已进港」与「海关运抵」及「VGM已提交/已接收」。',
    portZone: '北仑三期码头（NBCT）', receiptDate: '2026-12-13', submitOrderDate: '2026-12-15',
    productionUnit: '海天精工大港工业城工厂', domesticShipper: '海天精工智能装备股份有限公司', portOfLoading: '宁波港北仑三期（CNNGB）',
    portOfDischarge: '洛杉矶港（USLAX）', etdDate: '2026-12-18',
    cutSiAt: '2026-12-16T17:00', cutVgmAt: '2026-12-16T18:00', cutPortAt: '2026-12-17T12:00', cutCustomsAt: '2026-12-17T16:00'
  }, [[1, '工厂产装过磅单_CMAU6610212.jpg', '箱封照片', 512, '2026-12-16 11:10']], [
    [1, 'CMAU6610211', 'HT8801', '北仑三期码头（NBCT）', '北仑海天工厂', 23.8, 27.6, 24, 52.0, '2026-12-16', '2026-12-15', '', '已卸船/可提', '运抵+VGM全齐', { voyageOverride: 'MSC-22W' }],
    [2, 'CMAU6610212', 'HT8802', '北仑三期码头（NBCT）', '北仑海天工厂', 24.2, 28.1, 26, 54.5, '2026-12-16', '2026-12-15', '', '查验冻结', '已进港待运抵与VGM回执', { voyageOverride: 'MSC-22W' }]
  ], [[1, 'CMAU6610211', '五轴联动立式加工中心组件', '海天精工 / 中国宁波', 'VMC-850II', '木箱', '8457101000', '立式加工中心', '0|3|数控|五轴联动|X行程850mm|全新', 'HT-2612M', 48.0, 55.7, 50, 106.5, '提前申报待箱2运抵']])
  const e3 = mkSeed('export', {
    scenarioId: 'ex_roll', orderNo: 'EX-2612-0315', customerId: 'CUST-203', customerName: '雅戈尔集团国际贸易部',
    inOrderDate: '2026-12-14', blNo: 'YMLU901200188', bookingNo: 'YML-SO-26120315', forwarderBlNo: 'GXEX26120315', customerDocsNo: 'YGR-SUIT-315',
    vesselName: 'YM WISDOM', voyageNo: '016E / 017E', packingMode: '仓库装柜', declarationNo: '3101202605031502',
    customsBroker: '浙江外运报关行', customsStatus: '已放行', docStatus: '已放行', revenue: 17100, cost: 12300,
    remark: '部分装船甩柜改配：箱1已装原航次 016E 并签发首票提单；箱2（YMLU9012002）被甩柜改配新航次 017E，绝不覆写箱1航次记录。',
    auditComment: '改配新增换船费单独挂代垫/异常确认单，与基础包干费拆分。',
    portZone: '穿山港区集装箱码头', receiptDate: '2026-12-14', submitOrderDate: '2026-12-16', releaseDate: '2026-12-17',
    productionUnit: '雅戈尔西服智能制造基地', domesticShipper: '雅戈尔集团国际贸易部', portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '东京港（JPTYO）', etdDate: '2026-12-18', atdDate: '2026-12-18',
    cutSiAt: '2026-12-16T12:00', cutVgmAt: '2026-12-16T17:00', cutPortAt: '2026-12-16T20:00', cutCustomsAt: '2026-12-17T10:00'
  }, [[1, '船司部分甩柜改配通知_017E.pdf', 'SO放舱单', 242, '2026-12-19 08:45']], [
    [1, 'YMLU9012001', 'YM1001', '穿山港区集装箱码头', '高新三期保税仓', 14.8, 18.6, 540, 60.0, '2026-12-16', '2026-12-15', '', '已装船', '已随016E离港', { voyageOverride: '016E(原航次)' }],
    [2, 'YMLU9012002', 'YM1002', '穿山港区集装箱码头', '高新三期保税仓', 15.1, 18.9, 550, 61.2, '2026-12-16', '2026-12-15', '', '甩柜改配', '改配017E等待舱单重配', { voyageOverride: '017E(新航次)' }]
  ], [[1, 'YMLU9012001', '全羊毛精纺男装西服', '雅戈尔 / 中国宁波', 'YGR-WOOL-26', '挂装纸箱', '6203110000', '羊毛制男式西服套装', '0|3|男式|西服套装|100%羊毛|梭织', 'YG-2612-01', 29.9, 37.5, 1090, 121.2, '分航次独立装船交付']])
  const e4 = mkSeed('export', {
    scenarioId: 'ex_self', orderNo: 'EX-2612-0322', customerId: 'CUST-204', customerName: '中基宁波集团股份有限公司',
    inOrderDate: '2026-12-13', blNo: 'MSCU441200890', bookingNo: 'MSC-SO-26120322', forwarderBlNo: 'GXEX26120322', customerDocsNo: 'ZJ-SELF-322',
    vesselName: 'MSC NOVA', voyageNo: '018E', packingMode: '客户自送', declarationNo: '3101202605032209',
    customsBroker: '中远海运报关物流（宁波）', customsStatus: '已放行', docStatus: '已放行', revenue: 4600, cost: 2700,
    remark: '仅订舱+报关委托：客户持SO自行提空装柜并自送重箱入闸，已完成正式提单交付及出口退税结关办结。',
    auditComment: '按自送分支自动闭环办结，退税结关回执已推客户门户。',
    portZone: '穿山港区集装箱码头', receiptDate: '2026-12-13', submitOrderDate: '2026-12-16', releaseDate: '2026-12-17',
    productionUnit: '中基合作机电厂', domesticShipper: '中基宁波集团股份有限公司', portOfLoading: '宁波港穿山三期（CNNGB）',
    portOfDischarge: '杰贝阿里港（AEJEA）', etdDate: '2026-12-17', atdDate: '2026-12-17',
    cutSiAt: '2026-12-16T16:00', cutVgmAt: '2026-12-16T17:00', cutPortAt: '2026-12-17T08:30', cutCustomsAt: '2026-12-17T10:00'
  }, [[1, '出口退税结关电子证明.pdf', '报关单证', 168, '2026-12-18 10:10']],
  [[1, 'MSCU4412008', 'ZJ4418', '穿山港区集装箱码头', '客户自提空箱', 20.4, 24.2, 320, 59.0, '2026-12-17', '2026-12-16', '', '已装船', '已装船离港办结', { deliveryMode: '客户自提', voyageOverride: '018E' }]],
  [[1, 'MSCU4412008', '便携式光伏逆变电源', '德业 / 中国宁波', 'SUN-8K-SG01', '托盘', '8504403090', '光伏并网逆变器', '0|3|逆变器|额定功率8KW|家用储能', 'PV-261208', 20.4, 24.2, 320, 59.0, '客户自送重箱']])
  return [
    hydrateOrder(201, 3, 'in_progress', e1, '周予安', '2026-12-13T10:00:00+08:00', '2026-12-17T16:00:00+08:00'),
    hydrateOrder(202, 2, 'exception', e2, '陈若楠', '2026-12-13T11:30:00+08:00', '2026-12-16T14:20:00+08:00'),
    hydrateOrder(203, 4, 'exception', e3, '林知远', '2026-12-14T09:00:00+08:00', '2026-12-19T11:00:00+08:00'),
    hydrateOrder(204, 2, 'completed', e4, '陈若楠', '2026-12-13T14:00:00+08:00', '2026-12-18T10:40:00+08:00'),
    hydrateOrder(205, 1, 'ready', { ...e1, scenarioId: 'ex_wh', orderNo: 'EX-2612-0328', customerName: '盛威国际供应链有限公司', bookingNo: 'COS-SO-26120328', blNo: 'COSU8812032801', vesselName: 'COSCO EUROPE', voyageNo: '094E', declarationType: '保税', revenue: 15600, cost: 10100 }, '周予安', '2026-12-15T09:10:00+08:00', '2026-12-18T15:20:00+08:00')
  ]
}

const historyEntry = (
  id: number, direction: FreightDirection, rowId: number, rowVersion: number,
  operation: RowHistoryEntry['operation'], actorName: string, createdAt: string,
  changes: RowHistoryEntry['changes']
): RowHistoryEntry => ({ id, tableName: tableNameOf(direction), rowId, rowVersion, version: rowVersion, operation, actorName, createdAt, changes })

function makeInitialHistory(orders: FreightOrderRecord[], direction: FreightDirection): Record<string, RowHistoryEntry[]> {
  return Object.fromEntries(orders.map(order => [`${direction}:${order.id}`, [
    historyEntry(order.id * 10 + 2, direction, order.id, order.version, 'update', order.operatorName, order.updatedAt, {
      customsStatus: { before: direction === 'import' ? '已申报' : '已接单', after: order.customsStatus },
      docStatus: { before: '已收单', after: order.docStatus },
      revenue: { before: Math.max(0, order.revenue - (direction === 'import' ? 1200 : 900)), after: order.revenue },
      remark: { before: direction === 'import' ? '单证AI预校验通过，待靠泊核税' : 'SO放舱已确认，等待WMS回传箱封毛重', after: order.remark }
    }),
    historyEntry(order.id * 10 + 1, direction, order.id, 1, 'create', order.operatorName, order.createdAt, {
      orderNo: { after: order.orderNo }, customerName: { after: order.customerName }, blNo: { after: order.blNo },
      containerNorm: { after: order.containerNorm }, declarationType: { after: order.declarationType },
      customsStatus: { after: '已接单' }, revenue: { after: order.revenue }
    })
  ]]))
}

const TRACKED_KEYS: (keyof FreightOrderRecord)[] = [
  'orderNo', 'customerName', 'blNo', 'bookingNo', 'vesselName', 'voyageNo', 'declarationType', 'packingMode',
  'declarationNo', 'customsStatus', 'docStatus', 'orderStatus', 'containerNorm', 'arriveDate', 'etdDate',
  'releaseDate', 'lastReturnDate', 'revenue', 'cost', 'remark'
]

function diffChanges(before: FreightOrderRecord, after: FreightOrderRecord) {
  const changes: Record<string, { before?: any, after?: any }> = {}
  for (const key of TRACKED_KEYS) {
    if (before[key] !== after[key]) changes[String(key)] = { before: before[key] ?? null, after: after[key] ?? null }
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

  const storeOf = (d: FreightDirection) => d === 'export' ? exportOrders : importOrders
  const getOrder = (d: FreightDirection, id: number) => storeOf(d).value.find(item => item.id === id)
  const getOrderHistory = (d: FreightDirection, id: number) => historyMap.value[`${d}:${id}`] ?? []

  function pushHistory(
    direction: FreightDirection, rowId: number, ver: number, op: RowHistoryEntry['operation'],
    now: string, changes: RowHistoryEntry['changes'], seed = 0
  ) {
    const key = `${direction}:${rowId}`
    const entry = historyEntry(Date.now() + seed, direction, rowId, ver, op, '陈若楠', now, changes)
    historyMap.value = { ...historyMap.value, [key]: [entry, ...(historyMap.value[key] ?? [])] }
  }

  function recordDiff(direction: FreightDirection, prev: FreightOrderRecord, next: FreightOrderRecord, now: string, seed = 0) {
    const changes = diffChanges(prev, next)
    if (Object.keys(changes).length) pushHistory(direction, next.id, next.version, 'update', now, changes, seed)
  }

  function createOrder(direction: FreightDirection, data: FreightOrderFormData, status: FreightOrderStatus = 'in_progress'): FreightOrderRecord {
    const id = nextId.value++
    const now = new Date().toISOString()
    const order = hydrateOrder(id, 1, status, { ...data, direction }, '陈若楠', now, now)
    const store = storeOf(direction)
    store.value = [order, ...store.value]
    pushHistory(direction, id, 1, 'create', now, {
      orderNo: { after: order.orderNo }, customerName: { after: order.customerName }, blNo: { after: order.blNo },
      containerNorm: { after: order.containerNorm }, customsStatus: { after: order.customsStatus }, revenue: { after: order.revenue }
    })
    version.value += 1
    return order
  }

  function updateOrder(direction: FreightDirection, id: number, data: FreightOrderFormData, status?: FreightOrderStatus): FreightOrderRecord | undefined {
    const store = storeOf(direction)
    const idx = store.value.findIndex(item => item.id === id)
    if (idx === -1) return undefined
    const prev = store.value[idx]!
    const now = new Date().toISOString()
    const next = hydrateOrder(id, prev.version + 1, status ?? prev.orderStatus, { ...data, direction }, '陈若楠', prev.createdAt, now)
    store.value = store.value.toSpliced(idx, 1, next)
    recordDiff(direction, prev, next, now)
    version.value += 1
    return next
  }

  function batchUpdateStatus(direction: FreightDirection, ids: number[], nextStatus: FreightOrderStatus, customsStatus?: FreightCustomsStatus) {
    const store = storeOf(direction)
    const idSet = new Set(ids)
    const now = new Date().toISOString()
    store.value = store.value.map((item) => {
      if (!idSet.has(item.id)) return item
      const updated = hydrateOrder(item.id, item.version + 1, nextStatus, { ...item, customsStatus: customsStatus ?? item.customsStatus }, '陈若楠', item.createdAt, now)
      recordDiff(direction, item, updated, now, item.id)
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
    statusFilter: Ref<string>,
    quickFacets?: Ref<Record<string, any>>
  ): QuerySource<FreightOrderRecord> & {
    exportAll: (req: QueryRequest, onItem: (item: FreightOrderRecord) => void, signal?: AbortSignal) => Promise<number>
    delete: (id: number) => Promise<void>
    batchDelete: (ids: number[]) => Promise<void>
  } {
    const field = (key: string, type: FieldMetadata['type'], operators: string[]): FieldMetadata => ({
      key, type, nullable: false, filterable: true, sortable: true, readable: true,
      aggregatable: type === 'number', groupable: type === 'string', operators
    })
    const fields: FieldMetadata[] = [
      ...['orderNo', 'blNo'].map(k => field(k, 'string', ['contains', 'eq', 'starts_with'])),
      ...(direction === 'export' ? ['bookingNo'] : []).map(k => field(k, 'string', ['contains', 'eq'])),
      ...['customerName', 'vesselName', 'containerNorm'].map(k => field(k, 'string', ['contains', 'eq'])),
      ...['declarationType', 'packingMode', 'customsStatus', 'orderStatus'].map(k => field(k, 'string', ['eq', 'ne', 'in'])),
      ...['totalGrossWeightT', 'revenue', 'profit'].map(k => field(k, 'number', ['eq', 'gt', 'gte', 'lt', 'lte'])),
      field(direction === 'import' ? 'arriveDate' : 'etdDate', 'string', ['contains', 'gte', 'lte'])
    ]
    const grant = { view: true, create: true, edit: true, filter: true, sort: true, export: true }
    const baseSource = createLocalQuerySource<FreightOrderRecord>({
      resource: `freight-${direction}-orders`,
      rows: () => {
        let list = storeOf(direction).value
        if (statusFilter.value && statusFilter.value !== 'all') {
          list = list.filter(row => row.orderStatus === statusFilter.value)
        }
        const facets = quickFacets?.value
        if (facets) {
          for (const [k, v] of Object.entries(facets)) {
            if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue
            list = Array.isArray(v)
              ? list.filter(row => v.includes((row as Record<string, any>)[k]))
              : list.filter(row => (row as Record<string, any>)[k] === v)
          }
        }
        return list
      },
      fields,
      permissions: {
        resource: `freight-${direction}-orders`, controlled: false, rowControlled: false,
        actions: { view: true, create: true, edit: true, delete: true, export: true },
        columns: Object.fromEntries(fields.map(f => [f.key, grant]))
      }
    })
    return { ...baseSource, delete: async id => deleteOrders(direction, [id]), batchDelete: async ids => deleteOrders(direction, ids) }
  }

  return { importOrders, exportOrders, version, getOrder, getOrderHistory, createOrder, updateOrder, batchUpdateStatus, deleteOrders, createFreightQuerySource }
}
