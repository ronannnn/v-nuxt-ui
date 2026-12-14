export interface WmsSkuRow {
  id: number
  sku: string
  name: string
  spec: string
  batchNo: string
  mfgDate: string
  expDate: string
  expectedQty: number
  receivedQty: number
  damagedQty: number
  unit: string
  unitWeightKg: number
  unitVolumeCbm: number
  binCode: string
}

export type InboundType = 'purchase' | 'return' | 'transfer' | 'production'
export type InboundPriority = 'normal' | 'urgent' | 'crossdock'
export type InboundTempZone = 'ambient' | 'controlled' | 'chilled' | 'frozen'
export type InboundQcPlan = 'full' | 'aql' | 'skip'
export type InboundOrderStatus = 'pending' | 'receiving' | 'qc' | 'completed' | 'hold'

export interface WmsInboundFormData {
  inboundType: InboundType
  inboundNo: string
  sourceOrderNo: string
  warehouse: string
  ownerName: string
  eta: string
  priority: InboundPriority
  tempZone: InboundTempZone
  tempMin: number | null
  tempMax: number | null
  coldChainPreCoolCheck: boolean
  supplierCode: string
  supplierName: string
  carrierName: string
  plateNo: string
  driverName: string
  driverPhone: string
  dockCode: string
  dockWindow: string
  unloadingMethod: string
  qcPlan: InboundQcPlan
  requireBatchExpiry: boolean
  requireSnScan: boolean
  putawayStrategy: string
  variancePolicy: string
  remarks: string
  items: WmsSkuRow[]
}

type SkuTuple = [number, string, string, string, string, string, string, number, number, number, string, number, number, string]
const mkSku = (s: SkuTuple): WmsSkuRow => ({
  id: s[0], sku: s[1], name: s[2], spec: s[3], batchNo: s[4], mfgDate: s[5], expDate: s[6],
  expectedQty: s[7], receivedQty: s[8], damagedQty: s[9], unit: s[10], unitWeightKg: s[11], unitVolumeCbm: s[12], binCode: s[13]
})

export function createStandardPurchaseInboundData(): WmsInboundFormData {
  return {
    inboundType: 'purchase',
    inboundNo: 'WMS-IN-20261206-019',
    sourceOrderNo: 'PO-2026-88412',
    warehouse: 'WH-SH01 华东一号智能仓',
    ownerName: '星河智能供应链有限公司',
    eta: '2026-12-06T14:30',
    priority: 'urgent',
    tempZone: 'ambient',
    tempMin: 15,
    tempMax: 25,
    coldChainPreCoolCheck: false,
    supplierCode: 'SUP-SH-0192',
    supplierName: '苏州精工精密组件制造厂',
    carrierName: '德邦精准快运',
    plateNo: '沪A·9281K',
    driverName: '陈志强',
    driverPhone: '13916204481',
    dockCode: 'DOCK-A03',
    dockWindow: '14:00 - 15:30',
    unloadingMethod: '叉车托盘卸货',
    qcPlan: 'aql',
    requireBatchExpiry: true,
    requireSnScan: false,
    putawayStrategy: '系统智能推荐库位',
    variancePolicy: '严格按单收货',
    remarks: '随车附送纸质质检报告及 12 张国标托盘，优先安排 A 区高架立体库位。',
    items: ([
      [1, 'SKU-IC-4092', '高密度固态电容模组', '48 只 / 防静电箱', 'B261201-A', '2026-11-28', '2028-11-27', 120, 120, 0, '箱', 14.5, 0.08, 'A01-03-02'],
      [2, 'SKU-SRV-8810', '工业总线伺服驱动器', '12 台 / 木箱托盘', 'B261124-C', '2026-11-20', '2029-11-19', 45, 42, 1, '托', 38, 0.36, 'A02-01-04'],
      [3, 'SKU-CBL-1120', '屏蔽拖链高柔性动力线缆', '200m / 盘装', 'B261203-D', '2026-12-01', '2030-11-30', 80, 80, 0, '件', 21, 0.14, 'B01-05-01']
    ] as SkuTuple[]).map(mkSku)
  }
}

export function createColdChainInboundData(): WmsInboundFormData {
  return {
    ...createStandardPurchaseInboundData(),
    inboundType: 'transfer',
    inboundNo: 'WMS-IN-20261206-CC7',
    sourceOrderNo: 'TO-CC-2026-0419',
    warehouse: 'WH-SZ02 华南冷链保税仓',
    ownerName: '华润生物医药冷链事业部',
    priority: 'crossdock',
    tempZone: 'chilled',
    tempMin: 2,
    tempMax: 8,
    coldChainPreCoolCheck: true,
    supplierCode: 'SUP-CC-0084',
    supplierName: '迈瑞冷链生物试剂中心',
    carrierName: '顺丰冷运专车',
    dockCode: 'DOCK-B02',
    qcPlan: 'full',
    requireBatchExpiry: true,
    requireSnScan: true,
    putawayStrategy: 'FIFO 同批号合并冷库',
    remarks: '全程冷链 GPS 温度记录仪随单核验，需月台预冷后 15 分钟内入库。',
    items: ([
      [11, 'BIO-RGT-208', '化学发光免疫检测试剂盒', '2-8°C 保温箱 / 24 盒', 'BIO261202', '2026-12-01', '2027-06-01', 60, 60, 0, '箱', 11.2, 0.09, 'C02-01-03'],
      [12, 'BIO-VAC-512', '冷链生物制剂原液桶', '10L 无菌恒温桶', 'BIO261130', '2026-11-29', '2027-05-29', 24, 24, 0, '件', 16.4, 0.12, 'C02-02-01']
    ] as SkuTuple[]).map(mkSku)
  }
}

export function createEmptyInboundData(): WmsInboundFormData {
  return {
    ...createStandardPurchaseInboundData(),
    inboundType: 'purchase',
    inboundNo: `WMS-IN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 899)}`,
    sourceOrderNo: '',
    warehouse: '',
    ownerName: '',
    eta: '2026-12-06T16:00',
    priority: 'normal',
    tempZone: 'ambient',
    tempMin: 2,
    tempMax: 8,
    coldChainPreCoolCheck: false,
    supplierCode: '',
    supplierName: '',
    carrierName: '',
    plateNo: '',
    driverName: '',
    driverPhone: '',
    dockCode: '',
    remarks: '',
    items: [mkSku([1, 'SKU-STD-101', '', '标准包装', 'B261206-1', '2026-12-01', '2028-12-01', 10, 10, 0, '箱', 12, 0.08, 'A01-01-01'])]
  }
}

export function cloneInboundData(data: WmsInboundFormData): WmsInboundFormData {
  return { ...data, items: data.items.map(row => ({ ...row })) }
}
