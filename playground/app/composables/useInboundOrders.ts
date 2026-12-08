import type { Ref } from 'vue'
import type { Filter, QueryMetadata, QueryRequest, ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'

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

export interface InboundOrderRecord extends WmsInboundFormData {
  id: number
  status: InboundOrderStatus
  skuCount: number
  expectedQty: number
  receivedQty: number
  totalWeightKg: number
  totalVolumeCbm: number
  updatedAt: string
}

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
    items: [
      {
        id: 1,
        sku: 'SKU-IC-4092',
        name: '高密度固态电容模组',
        spec: '48 只 / 防静电箱',
        batchNo: 'B261201-A',
        mfgDate: '2026-11-28',
        expDate: '2028-11-27',
        expectedQty: 120,
        receivedQty: 120,
        damagedQty: 0,
        unit: '箱',
        unitWeightKg: 14.5,
        unitVolumeCbm: 0.08,
        binCode: 'A01-03-02'
      },
      {
        id: 2,
        sku: 'SKU-SRV-8810',
        name: '工业总线伺服驱动器',
        spec: '12 台 / 木箱托盘',
        batchNo: 'B261124-C',
        mfgDate: '2026-11-20',
        expDate: '2029-11-19',
        expectedQty: 45,
        receivedQty: 42,
        damagedQty: 1,
        unit: '托',
        unitWeightKg: 38,
        unitVolumeCbm: 0.36,
        binCode: 'A02-01-04'
      },
      {
        id: 3,
        sku: 'SKU-CBL-1120',
        name: '屏蔽拖链高柔性动力线缆',
        spec: '200m / 盘装',
        batchNo: 'B261203-D',
        mfgDate: '2026-12-01',
        expDate: '2030-11-30',
        expectedQty: 80,
        receivedQty: 80,
        damagedQty: 0,
        unit: '件',
        unitWeightKg: 21,
        unitVolumeCbm: 0.14,
        binCode: 'B01-05-01'
      }
    ]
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
    items: [
      {
        id: 11,
        sku: 'BIO-RGT-208',
        name: '化学发光免疫检测试剂盒',
        spec: '2-8°C 保温箱 / 24 盒',
        batchNo: 'BIO261202',
        mfgDate: '2026-12-01',
        expDate: '2027-06-01',
        expectedQty: 60,
        receivedQty: 60,
        damagedQty: 0,
        unit: '箱',
        unitWeightKg: 11.2,
        unitVolumeCbm: 0.09,
        binCode: 'C02-01-03'
      },
      {
        id: 12,
        sku: 'BIO-VAC-512',
        name: '冷链生物制剂原液桶',
        spec: '10L 无菌恒温桶',
        batchNo: 'BIO261130',
        mfgDate: '2026-11-29',
        expDate: '2027-05-29',
        expectedQty: 24,
        receivedQty: 24,
        damagedQty: 0,
        unit: '件',
        unitWeightKg: 16.4,
        unitVolumeCbm: 0.12,
        binCode: 'C02-02-01'
      }
    ]
  }
}

export function createEmptyInboundData(): WmsInboundFormData {
  return {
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
    dockWindow: '14:00 - 15:30',
    unloadingMethod: '叉车托盘卸货',
    qcPlan: 'aql',
    requireBatchExpiry: true,
    requireSnScan: false,
    putawayStrategy: '系统智能推荐库位',
    variancePolicy: '严格按单收货',
    remarks: '',
    items: [
      {
        id: 1,
        sku: 'SKU-STD-101',
        name: '',
        spec: '标准包装',
        batchNo: 'B261206-1',
        mfgDate: '2026-12-01',
        expDate: '2028-12-01',
        expectedQty: 10,
        receivedQty: 10,
        damagedQty: 0,
        unit: '箱',
        unitWeightKg: 12,
        unitVolumeCbm: 0.08,
        binCode: 'A01-01-01'
      }
    ]
  }
}

export function cloneInboundData(data: WmsInboundFormData): WmsInboundFormData {
  return {
    ...data,
    items: data.items.map(row => ({ ...row }))
  }
}

function summarizeOrder(id: number, data: WmsInboundFormData, status: InboundOrderStatus): InboundOrderRecord {
  let expectedQty = 0
  let receivedQty = 0
  let totalWeightKg = 0
  let totalVolumeCbm = 0
  for (const row of data.items) {
    expectedQty += Number(row.expectedQty) || 0
    receivedQty += Number(row.receivedQty) || 0
    const count = (Number(row.receivedQty) || 0) + (Number(row.damagedQty) || 0)
    totalWeightKg += count * (Number(row.unitWeightKg) || 0)
    totalVolumeCbm += count * (Number(row.unitVolumeCbm) || 0)
  }
  return {
    ...cloneInboundData(data),
    id,
    status,
    skuCount: data.items.length,
    expectedQty,
    receivedQty,
    totalWeightKg: Math.round(totalWeightKg * 10) / 10,
    totalVolumeCbm: Math.round(totalVolumeCbm * 100) / 100,
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ')
  }
}

function seedInboundOrders(): InboundOrderRecord[] {
  const std = createStandardPurchaseInboundData()
  const cold = createColdChainInboundData()
  return [
    summarizeOrder(1, std, 'receiving'),
    summarizeOrder(2, cold, 'qc'),
    summarizeOrder(3, {
      ...std,
      inboundType: 'return',
      inboundNo: 'WMS-IN-20261206-R04',
      sourceOrderNo: 'RMA-2026-3109',
      warehouse: 'WH-BJ03 华北前置仓',
      ownerName: '云帆数字医疗装备有限公司',
      priority: 'normal',
      supplierCode: 'SUP-BJ-0411',
      supplierName: '华北终端退货集散中心',
      carrierName: '京东物流专车',
      plateNo: '京B·7712Q',
      driverName: '刘建国',
      driverPhone: '13601189230',
      dockCode: 'DOCK-A01',
      qcPlan: 'full',
      putawayStrategy: '异常挂起待质检审批',
      items: std.items.slice(0, 2).map((row, idx) => ({ ...row, id: 21 + idx, receivedQty: row.expectedQty }))
    }, 'completed'),
    summarizeOrder(4, {
      ...std,
      inboundType: 'production',
      inboundNo: 'WMS-IN-20261206-P11',
      sourceOrderNo: 'MO-2026-9902',
      warehouse: 'WH-SH01 华东一号智能仓',
      ownerName: '青禾精密工业有限公司',
      priority: 'urgent',
      tempZone: 'controlled',
      supplierCode: 'PLT-SH-002',
      supplierName: '松江三号总装工厂',
      carrierName: '厂内短驳无人车',
      plateNo: '沪D·AGV08',
      driverName: '周晓宇',
      dockCode: 'DOCK-A02',
      items: std.items.map((row, idx) => ({ ...row, id: 31 + idx, receivedQty: row.expectedQty }))
    }, 'completed'),
    summarizeOrder(5, {
      ...cold,
      inboundType: 'purchase',
      inboundNo: 'WMS-IN-20261206-F08',
      sourceOrderNo: 'PO-2026-77210',
      warehouse: 'WH-SZ02 华南冷链保税仓',
      ownerName: '鲜境进口生鲜集采中心',
      tempZone: 'frozen',
      tempMin: -22,
      tempMax: -18,
      supplierName: '智利海运冷链保税贸易商',
      carrierName: '中冷国际冷链',
      plateNo: '粤B·4021C',
      dockCode: 'DOCK-B01',
      items: cold.items.map((row, idx) => ({ ...row, id: 41 + idx, receivedQty: Math.max(0, row.expectedQty - 2), damagedQty: 2 }))
    }, 'hold'),
    summarizeOrder(6, {
      ...std,
      inboundType: 'transfer',
      inboundNo: 'WMS-IN-20261205-T22',
      sourceOrderNo: 'TO-2026-5501',
      warehouse: 'WH-BJ03 华北前置仓',
      ownerName: '星河智能供应链有限公司',
      supplierName: '华东一号区域调拨中心',
      carrierName: '跨越速运陆运专线',
      plateNo: '沪C·5109M',
      dockCode: 'DOCK-B06',
      items: std.items.slice(1, 3).map((row, idx) => ({ ...row, id: 51 + idx, receivedQty: 0 }))
    }, 'pending'),
    summarizeOrder(7, {
      ...std,
      inboundType: 'purchase',
      inboundNo: 'WMS-IN-20261205-015',
      sourceOrderNo: 'PO-2026-88103',
      warehouse: 'WH-SH01 华东一号智能仓',
      ownerName: '澄明光学科技有限公司',
      supplierName: '宁波精密光学玻璃制品厂',
      carrierName: '安能物流整车',
      plateNo: '浙B·6631N',
      dockCode: 'DOCK-A03',
      items: [
        { ...std.items[0]!, id: 61, sku: 'OPT-LENS-702', name: '镀膜非球面光学镜片组', expectedQty: 90, receivedQty: 90, binCode: 'A04-02-01' }
      ]
    }, 'completed'),
    summarizeOrder(8, {
      ...cold,
      inboundType: 'purchase',
      inboundNo: 'WMS-IN-20261205-C18',
      sourceOrderNo: 'PO-2026-87904',
      warehouse: 'WH-SZ02 华南冷链保税仓',
      ownerName: '华润生物医药冷链事业部',
      tempZone: 'chilled',
      tempMin: 2,
      tempMax: 8,
      supplierName: '深圳坪山疫苗包材中心',
      carrierName: '顺丰冷运专车',
      plateNo: '粤B·8104L',
      dockCode: 'DOCK-B02',
      items: cold.items.map((row, idx) => ({ ...row, id: 71 + idx, receivedQty: 0 }))
    }, 'pending')
  ]
}

function matchesLocalFilter(row: Record<string, any>, filter?: Filter): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matchesLocalFilter(row, f))
  if ('or' in filter) return filter.or.some(f => matchesLocalFilter(row, f))
  if ('not' in filter) return !matchesLocalFilter(row, filter.not)
  if (!('field' in filter)) return true
  const val = row[filter.field]
  const fv = 'value' in filter ? filter.value : undefined
  if (filter.op === 'eq') return val === fv
  if (filter.op === 'ne') return val !== fv
  if (filter.op === 'gt') return Number(val) > Number(fv)
  if (filter.op === 'gte') return Number(val) >= Number(fv)
  if (filter.op === 'lt') return Number(val) < Number(fv)
  if (filter.op === 'lte') return Number(val) <= Number(fv)
  if (filter.op === 'in') return Array.isArray(fv) && fv.includes(val)
  if (filter.op === 'not_in') return Array.isArray(fv) && !fv.includes(val)
  if (filter.op === 'contains') return String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'not_contains') return !String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'starts_with') return String(val ?? '').toLowerCase().startsWith(String(fv ?? '').toLowerCase())
  if (filter.op === 'ends_with') return String(val ?? '').toLowerCase().endsWith(String(fv ?? '').toLowerCase())
  return true
}

function makeField(key: string, type: QueryMetadata['fields'][number]['type'], operators: string[], sortable = true): QueryMetadata['fields'][number] {
  return {
    key,
    type,
    nullable: false,
    operators,
    aggregates: [],
    readable: true,
    filterable: true,
    sortable,
    aggregatable: false,
    groupable: false
  }
}

export function useInboundOrders() {
  const orders = useState<InboundOrderRecord[]>('v-demo-inbound-orders', seedInboundOrders)
  const version = useState<number>('v-demo-inbound-version', () => 0)
  const nextId = useState<number>('v-demo-inbound-next-id', () => 100)

  function getOrder(id: number): InboundOrderRecord | undefined {
    return orders.value.find(item => item.id === id)
  }

  function createOrder(data: WmsInboundFormData, status: InboundOrderStatus = 'receiving'): InboundOrderRecord {
    const id = nextId.value++
    const created = summarizeOrder(id, data, status)
    orders.value = [created, ...orders.value]
    version.value += 1
    return created
  }

  function updateOrder(id: number, data: WmsInboundFormData, status?: InboundOrderStatus): InboundOrderRecord | undefined {
    const idx = orders.value.findIndex(item => item.id === id)
    if (idx === -1) return undefined
    const existing = orders.value[idx]!
    const nextStatus = status ?? existing.status
    const updated = summarizeOrder(id, data, nextStatus)
    orders.value = orders.value.toSpliced(idx, 1, updated)
    version.value += 1
    return updated
  }

  function deleteOrders(ids: number[]) {
    const idSet = new Set(ids)
    orders.value = orders.value.filter(item => !idSet.has(item.id))
    version.value += 1
  }

  function createInboundQuerySource(statusFilter: Ref<string>): QuerySource<InboundOrderRecord> & {
    delete: (id: number) => Promise<void>
    batchDelete: (ids: number[]) => Promise<void>
  } {
    return {
      query: async (req: QueryRequest) => {
        const base = statusFilter.value && statusFilter.value !== 'all'
          ? orders.value.filter(item => item.status === statusFilter.value)
          : orders.value
        const list = req.filter ? base.filter(r => matchesLocalFilter(r, req.filter)) : [...base]
        if (req.sort?.length) {
          list.sort((a, b) => {
            for (const s of req.sort!) {
              const av = (a as Record<string, any>)[s.field] ?? ''
              const bv = (b as Record<string, any>)[s.field] ?? ''
              if (av === bv) continue
              const cmp = av > bv ? 1 : -1
              return s.direction === 'desc' ? -cmp : cmp
            }
            return 0
          })
        }
        const size = req.page?.size ?? 10
        const rawPage = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
        const maxPage = Math.max(1, Math.ceil(list.length / size))
        const page = Math.min(Math.max(1, rawPage), maxPage)
        const start = (page - 1) * size
        const items = list.slice(start, start + size)
        return {
          items,
          total: req.includeTotal ? list.length : undefined,
          pageInfo: { hasMore: start + items.length < list.length, size, number: page }
        }
      },
      metadata: async () => ({
        fields: [
          makeField('inboundNo', 'string', ['contains', 'eq', 'starts_with']),
          makeField('inboundType', 'string', ['eq', 'ne', 'in']),
          makeField('warehouse', 'string', ['contains', 'eq']),
          makeField('supplierName', 'string', ['contains', 'eq']),
          makeField('tempZone', 'string', ['eq', 'ne', 'in']),
          makeField('receivedQty', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte']),
          makeField('totalWeightKg', 'number', ['eq', 'gt', 'gte', 'lt', 'lte']),
          makeField('status', 'string', ['eq', 'ne', 'in']),
          makeField('eta', 'string', ['contains', 'gte', 'lte'])
        ],
        relations: [],
        paginationModes: ['offset'],
        maxPageSize: 100
      }),
      permissions: async (): Promise<ResourcePermission> => {
        const grant = { view: true, create: true, edit: true, filter: true, sort: true, export: true }
        return {
          resource: 'inbound-orders',
          controlled: false,
          rowControlled: false,
          actions: { view: true, create: true, edit: true, delete: true, export: true },
          columns: {
            inboundNo: grant,
            inboundType: grant,
            warehouse: grant,
            supplierName: grant,
            tempZone: grant,
            receivedQty: grant,
            totalWeightKg: grant,
            status: grant,
            eta: grant
          }
        }
      },
      delete: async (id: number) => {
        deleteOrders([id])
      },
      batchDelete: async (ids: number[]) => {
        deleteOrders(ids)
      }
    }
  }

  return {
    orders,
    version,
    getOrder,
    createOrder,
    updateOrder,
    deleteOrders,
    createInboundQuerySource
  }
}
