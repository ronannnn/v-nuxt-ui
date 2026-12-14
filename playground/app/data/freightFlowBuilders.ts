import type {
  FlowLaneGraphData,
  FlowLaneNode,
  FlowLaneStatus,
  FlowPartyOption,
  FlowPrereqMeta,
  FlowTimeMarker,
  FlowTimeMarkerKind
} from '#v/types/flowLane'

export type FreightImportScenarioId = 'im_partial' | 'im_predeclare' | 'im_bonded' | 'im_agency'
export type FreightExportScenarioId = 'ex_wh' | 'ex_factory_pre' | 'ex_roll' | 'ex_self'

export interface FreightFinanceLine {
  key: 'ar' | 'ap' | 'advance' | 'deposit'
  name: string
  status: string
  detail: string
  icon: string
}

export interface FreightFinanceSummary {
  summary: string
  lines: FreightFinanceLine[]
  profit: { revenue: number, cost: number, margin: number, ratePct: number }
}

export interface FreightFlowOverrides {
  orderNo?: string
  orderStatus?: 'draft' | 'in_progress' | 'inspection' | 'ready' | 'completed' | 'exception'
  customsStatus?: string
  arriveDate?: string
  etdDate?: string
  totalContainers?: number
  serviceRule?: string
}

const NODE_PARTIES: Record<string, string[]> = {
  im_root: ['customer'], im_e0: ['customer'], im_e1: [], im_e1_miss: ['customer'],
  im_e2: ['carrier', 'customer'], im_e3a: ['carrier'], im_e3b: ['carrier', 'customer'],
  im_e4: ['carrier'], im_e5: ['carrier'], im_e6: ['carrier'], im_e7: ['carrier', 'port'], im_e8: ['port'],
  im_c0: ['customs'], im_c1: ['customs'], im_c2: ['customs', 'customer'], im_c3: ['customs'],
  im_c4: ['customs'], im_c4_ret: ['customs'], im_c5: ['customs'], im_c5_ins: ['customs', 'port'],
  im_c5_ciq: ['customs'], im_c6: ['customs'], im_gate: ['carrier', 'port', 'customs'],
  im_t1: ['wms', 'tms'], im_t2: ['port', 'tms'], im_t3: ['wms', 'tms', 'customer'],
  im_t4_dmg: ['tms', 'customer'], im_t4: ['carrier', 'tms'], im_t_self: ['customer'], im_done: ['customer'],
  ex_root: ['customer'], ex_b0: ['customer'], ex_b1: ['carrier', 'customer'],
  ex_b2: ['carrier', 'customer'], ex_b2_chg: ['carrier', 'customer'], ex_b3: ['carrier'],
  ex_g0: ['carrier', 'wms', 'tms'], ex_g1: ['port', 'tms'], ex_g1_chg: ['carrier', 'port', 'tms'],
  ex_g2: ['wms', 'tms', 'customer'], ex_g_self: ['customer'], ex_g3: ['port'], ex_g4: ['port', 'tms'],
  ex_d0: ['customer'], ex_d1: [], ex_d2: ['carrier'], ex_d3: ['carrier', 'port'],
  ex_d4_rej: ['carrier'], ex_d4: ['carrier', 'port'], ex_d5: ['carrier', 'customer'], ex_d5_mod: ['carrier', 'customer'],
  ex_c0: ['customs'], ex_c1: ['customs', 'customer'], ex_c2: ['customs'], ex_c3: ['customs'],
  ex_c3_ret: ['customs', 'customer'], ex_c4: ['port', 'customs'], ex_c5_ins: ['port', 'customs'], ex_c5: ['customs'],
  ex_gate: ['carrier', 'port', 'customs'], ex_t1: ['carrier', 'port'], ex_roll_br: ['carrier', 'customs'],
  ex_t3: ['carrier', 'customer'], ex_t4: ['customs', 'customer'], ex_done: ['customer']
}

const PARTIES: FlowPartyOption[] = ([
  ['all', '全部视图', '#0f2236'], ['carrier', '船司·船代', '#1e3a5f'], ['port', '港口·码头', '#0284c7'],
  ['customs', '海关', '#0d9488'], ['customer', '客户·工厂', '#7c3aed'], ['wms', 'WMS仓库', '#d97706'], ['tms', 'TMS运输', '#0b6e8a']
] as const).map(([id, label, color]) => ({ id, label, color }))

type NodeTuple = [string, string, string, string, FlowLaneStatus, string, string[], string, string, string, string?, string?, Record<string, FlowPrereqMeta>?, string[]?, boolean?]
type MarkerTuple = [string, FlowTimeMarkerKind, string, string, FlowLaneStatus, string[], string[], string, string, string?, string?]

const mkNode = (lane: string, laneName: string, s: NodeTuple): FlowLaneNode => ({
  id: s[0], lane, laneName, title: s[1], subtitle: s[2], timeLabel: s[3], status: s[4], role: s[5], prereqs: s[6],
  parties: s[13] ?? NODE_PARTIES[s[0]] ?? [], inputFrom: s[7], input: s[8], output: s[9], system: s[10] || '高新货代系统',
  ...(s[11] ? { risk: s[11] } : {}), ...(s[12] ? { prereqMeta: s[12] } : {}), ...(s[14] ? { isGate: s[14] } : {})
})
const mkNodes = (lane: string, laneName: string, specs: NodeTuple[]) => specs.map(spec => mkNode(lane, laneName, spec))
const mkMarkers = (specs: MarkerTuple[]): FlowTimeMarker[] => specs.map(([id, kind, title, timeLabel, status, targets, parties, input, output, system, risk]) => ({
  id, kind, title, timeLabel, status, targets, parties, input, output, system: system || '船期日历 / 规则引擎', ...(risk ? { risk } : {})
}))

const IMPORT_STAGE_DEFS: Array<{ id: string, name: string, ids: string[] }> = [
  { id: 'im_s1', name: '① 接单与启运', ids: ['im_root', 'im_tm_atd'] },
  {
    id: 'im_s2',
    name: '② 在途单证与预申',
    ids: ['im_rm_3d', 'im_e0', 'im_e1', 'im_e1_miss', 'im_e2', 'im_e3a', 'im_e3b', 'im_c0', 'im_c1', 'im_c2', 'im_rm_1d', 'im_tm_an', 'im_e4', 'im_c3']
  },
  {
    id: 'im_s3',
    name: '③ 到港换单与报关',
    ids: ['im_tm_eta', 'im_tm_entry', 'im_tm_berth', 'im_tm_unload', 'im_e5', 'im_e6', 'im_e7', 'im_e8', 'im_c4', 'im_c4_ret', 'im_c5', 'im_c5_ins', 'im_c5_ciq', 'im_c6']
  },
  {
    id: 'im_s4',
    name: '④ 提箱门禁与交付',
    ids: ['im_gate', 'im_t1', 'im_t2', 'im_t3', 'im_t4_dmg', 'im_t4', 'im_t_self', 'im_done', 'im_rl_free', 'im_rl_late']
  }
]

const EXPORT_STAGE_DEFS: Array<{ id: string, name: string, ids: string[] }> = [
  { id: 'ex_s1', name: '① 接单与订舱放舱', ids: ['ex_root', 'ex_b0', 'ex_b1', 'ex_b2', 'ex_b2_chg', 'ex_b3', 'ex_d0', 'ex_d1', 'ex_c0', 'ex_tm_so'] },
  {
    id: 'ex_s2',
    name: '② 箱货进港与单证VGM',
    ids: ['ex_g0', 'ex_g1', 'ex_g1_chg', 'ex_g2', 'ex_g_self', 'ex_g3', 'ex_g4', 'ex_d2', 'ex_d3', 'ex_d4_rej', 'ex_d4', 'ex_d5', 'ex_d5_mod', 'ex_rm_si', 'ex_tm_csi', 'ex_rm_port', 'ex_tm_cvgm', 'ex_tm_cport']
  },
  {
    id: 'ex_s3',
    name: '③ 报关放行与装船门禁',
    ids: ['ex_c1', 'ex_c2', 'ex_c3', 'ex_c3_ret', 'ex_c4', 'ex_c5_ins', 'ex_c5', 'ex_rl_cus', 'ex_tm_ccus', 'ex_gate']
  },
  { id: 'ex_s4', name: '④ 配载离港与签单办结', ids: ['ex_tm_etd', 'ex_t1', 'ex_roll_br', 'ex_tm_atd', 'ex_t3', 'ex_t4', 'ex_rm_bl', 'ex_done'] }
]

function applyStageMetadata(
  graph: FlowLaneGraphData,
  defs: Array<{ id: string, name: string, ids: string[] }>
): FlowLaneGraphData {
  const stageById = new Map<string, string>()
  for (const def of defs) {
    for (const itemId of def.ids) stageById.set(itemId, def.id)
  }
  const tagNode = (node: FlowLaneNode) => {
    const sid = stageById.get(node.id)
    if (sid) node.stageId = sid
  }
  tagNode(graph.root)
  for (const lane of graph.lanes) lane.nodes.forEach(tagNode)
  if (graph.gateNode) tagNode(graph.gateNode)
  graph.trunkNodes?.forEach(tagNode)
  graph.extraNodes?.forEach(tagNode)
  for (const marker of graph.timeMarkers ?? []) {
    const sid = stageById.get(marker.id)
    if (sid) marker.stageId = sid
  }
  graph.stages = defs.map(({ id, name }) => ({ id, name }))
  return graph
}

function applyDynamicStatusOverride(graph: FlowLaneGraphData, overrides?: FreightFlowOverrides): FlowLaneGraphData {
  if (!overrides?.orderStatus) return graph
  if (overrides.orderStatus === 'completed' && graph.trunkNodes?.length) {
    const last = graph.trunkNodes[graph.trunkNodes.length - 1]
    if (last && last.id.endsWith('_done')) {
      last.status = 'done'
      last.subtitle = '已办结交付'
    }
  } else if (overrides.orderStatus === 'draft') {
    for (const lane of graph.lanes) {
      for (const node of lane.nodes) {
        if (node.status === 'done' && !node.id.endsWith('0')) node.status = 'pending'
      }
    }
    if (graph.gateNode) {
      graph.gateNode.status = 'pending'
      graph.gateNode.subtitle = '草稿待核单'
    }
  }
  return graph
}

export function buildImportFreightFlow(
  scenarioId: FreightImportScenarioId = 'im_partial',
  overrides?: FreightFlowOverrides
): FlowLaneGraphData {
  const isPartial = scenarioId === 'im_partial'
  const isPre = scenarioId === 'im_predeclare'
  const isBond = scenarioId === 'im_bonded'
  const isAgency = scenarioId === 'im_agency'
  const boxTotal = overrides?.totalContainers ?? (isPartial ? 5 : (isPre ? 3 : 2))

  const root = mkNode('root', '入口', [
    'im_root', '进口接单建档', isBond ? '公用保税仓' : (isAgency ? '仅换单报关' : '一般贸易'),
    '12-12 09:30', 'done', '进口客服', [], '客户',
    '进口委托书 + 服务范围 + 贸易/提单类型 + 境外启运港信息',
    '生成主单后分叉并行（双业务线并行推进，顶部时间轴按真实先后拉开）',
    '高新货代系统（AI识别邮件草稿）'
  ])

  const timeMarkers = mkMarkers([
    ['im_tm_atd', 'schedule', 'ATD 启运', '实 12-12 22:00', 'done', ['im_e0'], ['carrier'], '船公司实际离泊开船报文 ATD + 中转港动态（接单后同步登记追踪）', '锁定在途海运轨迹与后续 ETA 滚动基准', '海港数据 / 船司订阅'],
    ['im_rm_3d', 'reminder', 'ETA前3天·核单预申', isPre ? '已触发 12-14' : '已触发 12-13', 'done', ['im_e1', 'im_c3'], [], '触发规则：距离最新 ETA ≤ 3 天（提前量支持按客户/商品配置）', '推送提醒：单证复核齐备并推动符合条件的提前报关准备', '预警规则引擎'],
    ['im_rm_1d', 'reminder', 'ETA前1天·核换单委托', '实 12-15 08:00', 'done', ['im_e4', 'im_c2'], [], '触发规则：距离最新 ETA ≤ 1 天（72/48/24h 阶梯提醒可配）', '催办确认正本/电放状态、核清船代账单与网签电子代理委托', '预警规则引擎'],
    ['im_tm_an', 'deadline', 'AN 到货通知', isPre ? '实 12-14 16:00' : '实 12-15 11:00', 'done', ['im_e4'], ['carrier'], '船代发送的到货通知书 AN（常先于船舶实际到港前收到）', '驱动「获取船代费用账单」开展换单核费待办', '邮件AI识别 + 船代协同', '红线：到货通知 AN 不可直接当作船舶实际到港 ATA 依据。'],
    ['im_tm_eta', 'schedule', isPre ? 'ETA 预计到港' : 'ETA/ATA 到港', isPre ? `预 ${overrides?.arriveDate?.slice(5) || '12-17'} 06:40` : `实 ${overrides?.arriveDate?.slice(5) || '12-16'} 06:40`, isPre ? 'waiting' : 'done', ['im_e6'], ['carrier', 'port'], '原始 ETA 与最新预计/实际抵港锚地报文 ATA（滚动更新）', 'ETA 变动时自动重算提醒，到港 ATA 后与申报进境、靠泊分别记录', '航运聚合 + 宁波海港EDI', '支持船期延误/改港滚动重算；ATA 不直接作为滞报金起算日。'],
    ['im_tm_entry', 'deadline', '申报进境(滞报基准)', isPre ? '预 12-17 08:20' : '实 12-16 08:20', isPre ? 'pending' : 'done', ['im_c5'], ['customs', 'port'], '海关「运输工具申报进境」正式回执时间', '解锁在途提前申报的正式核税放行，并精确起算14日滞报期限', '单一窗口 + 预警中心', '滞报金严格按「运输工具申报进境日」起算，不用 ATA 或卸船日代替。'],
    ['im_tm_berth', 'schedule', '船舶靠泊', isPre ? '预 12-17 10:00' : '实 12-16 10:10', isPre ? 'pending' : 'done', ['im_e8'], ['port'], '海港靠泊泊位与码头实际作业计划', '确认实际卸船码头（匹配码头免堆规则）', '海港EDI / 易港通'],
    ['im_tm_unload', 'deadline', '逐箱实际卸船', isPre ? '预 12-17 18:00' : '实 12-16 14:40', isPre ? 'pending' : 'done', ['im_gate'], ['port'], '每一只集装箱实际落地卸船回执时间（支持部分卸船）', '逐箱点亮提箱门禁「① 已卸船」，分别核对免堆/免箱起算日', '宁波海港EDI', '不得将整船卸船日当成所有滞港/滞箱费统一起算日。'],
    ['im_rl_free', 'redline', '免堆/免箱前24h', isPre ? '预免堆 12-22' : (isPartial ? '箱5逼近12-20' : '限前已核'), isPartial ? 'blocked' : 'in_progress', ['im_t2', 'im_t4'], ['carrier', 'port'], '红线规则：距码头免堆或船司免用箱截止不足 24h', isPartial ? '警告：箱5查验冻结中，12-20到期将产生¥450/天滞箱堆存费' : '驱动优先排车提重/还空止算超期费', 'D&D 免期试算引擎'],
    ['im_rl_late', 'redline', '进境+14天·滞报红线', isPre ? '待进境锁定' : '红线 12-30', isPre ? 'pending' : 'in_progress', ['im_c6'], ['customs'], '红线规则：运输工具申报进境日 + 14 天法定免滞报期限', isPartial ? '箱1~4已放行免滞报；箱5查验中严防关联拖延' : '监控全部报关单是否如期申报放行', '单一窗口 + 滞报预警']
  ])

  const exNodes = mkNodes('exchange', '换单', [
    ['im_e2', '确认M/HBL及放货方式', '电放+MBL直换', '实 12-14 09:40', 'done', '换单操作', ['im_root'], '客户/船代', 'MBL与HBL签发关系 + 正本/电放/SWB方式 + 电子换单委托书', '确定实际换单签发路径（提单与委托书并行直换）'],
    ['im_e3a', '电放/SWB放货核实', '电放指令已核对', '实 12-14 14:20', 'done', '换单操作', ['im_e2'], '船公司/代理', '电放保函或电子放货状态查询', '确认船司侧电放生效状态', '船代协同平台'],
    ['im_e3b', '正本提单背书交单', '备选支线(本单走电放)', '未触发', 'untriggered', '单证+换单', ['im_e2'], '客户正本提单', '收正本提单、查收货人背书并快递/柜台交单', '完成正本回收交接核验', '线下交单 / 船代'],
    ['im_e4', '获取船代费用账单', isPre ? '提前核费预审中' : '港杂账单已核', isPre ? '实 12-15 09:00' : '实 12-15 15:20', 'done', '换单操作', ['im_e3a', 'im_tm_an'], '船代平台 + AN时间点', '换单费、港杂、THC等账单（AI核对费率防重）', '确认船代应付金额', '船代平台 + 费用核对', undefined, { im_tm_an: { kind: 'conditional', reason: '左侧时间锚点「AN到货通知」到达后核对船代港杂账单；部分船司允许到港前核费' } }],
    ['im_e5', '结费/授信提换单', isPre ? '预审中·待船到港' : '已结费提交换单', isPre ? '处理中 12-15' : '实 12-16 09:30', isPre ? 'in_progress' : 'done', '换单+财务', ['im_e4'], '财务付款/授信', '水单凭证或月结授信确认 + 换单委托', isPre ? '完成费用预审，依船司规则等待正式签发' : '向船代正式发起换单申请', '船代平台 + 银企支付', '[待业务确认] 各船司允许未到港提前正式换单的范围。'],
    ['im_e6', '船代审核签发 D/O', isPre ? '待到港签D/O' : 'D/O 已签发', isPre ? '待前置' : '实 12-16 11:00', isPre ? 'pending' : 'done', '船代', ['im_e5'], '船代审核', '电子/纸质D/O提货单（记有效期与延期规则）', '取得D/O凭证（D/O ≠ 海关放行，也不等同可提箱）', '船代平台'],
    ['im_e7', '船方放货确认', isPre ? '待放货授权' : '船方已放货', isPre ? '待前置' : '实 12-16 13:20', isPre ? 'pending' : 'done', '换单操作', ['im_e6'], '船公司/港口', '电子放货授权报文', '点亮逐箱门禁「② 船方放货」', '海港/船司平台'],
    ['im_e8', '获取单箱EIR提箱码', isPre ? '未取提箱码' : `${boxTotal}/${boxTotal} 箱码就绪`, isPre ? '待前置' : '实 12-16 15:10', isPre ? 'pending' : 'done', '港区操作', ['im_e7'], '宁波易港通', '设备使用授权EIR + 多页提箱二维码PDF', 'AI拆码按箱绑定，点亮「④ 设备EIR」「⑤ 港区无限制」', '宁波易港通 + AI拆码', '[待业务确认] 易港通二维码类型(C-08)及有效期内延期/撤销规则。']
  ])

  const cusNodes = mkNodes('customs', '报关', [
    ['im_e0', '收集贸易与报关单证', isPartial ? '缺FORM E·余件齐' : '全套单证齐备', '实 12-13 10:30', 'done', '单证员', ['im_root'], '客户', '发票、箱单、合同、原产地证及监管证件清单', '写入统一报关单证池（供归类与制单复用）', '统一单证中心'],
    ['im_e1', 'AI 单证交叉校验', '核对报关资料齐备', '实 12-13 14:20', 'done', '单证+AI', ['im_e0'], '统一单证池', '件数/毛重/箱封/品名差异比对（区分必需件/可后补件）', '输出报关资料齐备与差异风险结论', 'AI校验引擎 + 人工确认', 'AI 仅提示差异并标红，最终由人工拍板确认。'],
    ['im_e1_miss', '缺件/原产地证暂缓', isPartial ? '缺FORM E·按非优惠先报' : '未触发(单证全齐)', isPartial ? '处理中 12-13' : '未触发', isPartial ? 'in_progress' : 'untriggered', '单证+客户', ['im_e1'], '单证校验差异', '原产地证FORM E延迟原因及客户方案确认', '走「非优惠税率先行申报/担保后补」而不卡死报关', '统一单证中心', isPartial ? '缺可后补单证时，支持客户选择等待补证、非优惠先报或担保放行。' : ''],
    ['im_c0', '归类HS与申报要素', 'AI预归类·人工拍板', '实 12-13 17:00', 'done', '报关员', isPartial ? ['im_e1', 'im_e1_miss'] : ['im_e1'], '单证池 + AI草稿', '货物品名、规格型号、材质、税则号与原产地规则', '确定报关商品归类与要素（含优惠/非优惠税率判定）', '货代关务台 + AI归类建议', undefined, { im_e1: { kind: 'hard', reason: '贸易发票/箱单交叉核清后，才能核实商品HS编码与申报要素' } }],
    ['im_c1', '监管条件与许可证审核', isBond ? '公用保税账册核对' : '检验检疫要求已核', '实 12-14 10:30', 'done', '报关员', ['im_c0'], 'HS监管条件', '3C/两用物项/动植检/入境检验检疫条件校验', '明确是否涉检验检疫(CIQ)及所需许可证件', '单一窗口规则库'],
    ['im_c2', '原始舱单与电子委托', '已匹配·电子委托完成', '实 12-14 14:00', 'done', '报关员', ['im_c1'], '单一窗口 + 客户', '原始舱单件重箱号核对 + 客户网签代理报关电子委托', '完成申报合规前置（舱单任务不统一命名为24h核对）', '中国国际贸易单一窗口', '硬逻辑：电子委托未完成、原始舱单未匹配前，严禁进入正式申报。'],
    ['im_c3', isBond ? '保税核注与报关申报' : (isPre ? '在途提前申报发送' : '复核与正式申报发送'), isPre ? '提前申报已受理' : (isPartial ? '拆2票报关单申报' : '已正式申报'), isPre ? '实 12-15 09:20' : '实 12-15 16:30', 'done', '报关员', ['im_c2'], '单证池 + 报关草单', '选择提前/正常/两步申报模式，人工确认发送海关', isBond ? '公用保税仓核注清单与核放单已发' : '取得海关接收申报回执', isBond ? '金关二期保税系统' : '单一窗口（人工拍板发送）', isBond ? '[待业务确认] 公用保税仓/BLC/综保区何时必须缴保证金及8号章规则。' : '不将船实际到港或换单完成设为统一前置，在途可提前申报。'],
    ['im_c4', '海关审单', isPre ? '提前单待进境触发' : '审单通过·待下步', isPre ? '处理中 12-15' : '实 12-16 09:50', isPre ? 'in_progress' : 'done', '海关系统', ['im_c3'], '单一窗口回执', '海关专业审单 / 审价 / 归类指令', '分支判别：正常核税放行 / 退单重报 / 查验 / 涉检', '单一窗口'],
    ['im_c4_ret', '退单修改及重报', '备选支线(本单未发生)', '未触发', 'untriggered', '报关员', ['im_c4'], '海关退单回执', '退单原因定位（申报要素/件重/规格不符）及改单重发', '修正后重新提交海关审单', '单一窗口'],
    ['im_c5', isBond ? '保税免税核对/担保' : '税款核定与缴税', isPre ? '待进境后核税' : (isPartial ? '第1票(箱1~4)税放' : '电子税款已缴'), isPre ? '待进境' : '实 12-16 12:30', isPre ? 'waiting' : 'done', '报关+财务', ['im_c4', 'im_tm_entry'], '单一窗口税单 + 进境锚点', '核定关税/增值税或担保保函（代垫税款与收入分记）', '完成税费缴纳回执', '单一窗口 + 银企直连', undefined, { im_tm_entry: { kind: 'conditional', reason: '左侧口岸锚点「申报进境」到达后方触发核税、查验与放行（支持在途提前报关）' } }],
    ['im_c5_ins', '海关查验(预约移箱)', isPartial ? '箱5查验中·不阻箱1~4' : '未触发(无查验)', isPartial ? '查验中 12-18' : '未触发', isPartial ? 'blocked' : 'untriggered', '现场查验员', ['im_c4'], '第2票查验指令', '查验预约 + 通知场站移箱开箱 + AI整理查验资料', isPartial ? '箱5处于查验隔离，绝不阻断已放行箱1~4' : '无', '查验场站 + 异常中心', isPartial ? '海关查验与检验检疫(CIQ)分开管理；仅阻断受查验关联箱。' : ''],
    ['im_c5_ciq', '检验检疫(CIQ取样)', '备选支线(非本单必经)', '未触发', 'untriggered', '报关+商检', ['im_c4'], 'CIQ 监管指令', '口岸抽样送检、检疫消杀或补充监管证明', '取得检验检疫放行指令（独立于海关人工查验）', '单一窗口 CIQ'],
    ['im_c6', '取得海关放行回执', isPre ? '待到港放行' : (isPartial ? '4/5 箱放行(#01)' : '整票海关放行'), isPre ? '预 12-17 19:00' : (isPartial ? '部分 12-16' : '实 12-16 15:40'), isPre ? 'pending' : (isPartial ? 'in_progress' : 'done'), '报关员', isPartial ? ['im_c5', 'im_c5_ins'] : ['im_c5'], '单一窗口', '各报关单放行电子回执 + 后续结关跟踪', isPartial ? '箱1~4点亮门禁「③ 海关放行」，箱5待查验完结' : '全票点亮门禁「③ 海关放行」（放行≠结关）', '单一窗口']
  ])

  const mkGate = (rows: Array<[string, string, 'ok' | 'partial' | 'missing']>) => rows.map(([label, value, status]) => ({ label, value, status }))
  const gateChecklist = mkGate(isPre
    ? [['卸船', `0/${boxTotal}`, 'missing'], ['放货', '待D/O', 'missing'], ['放行', '已预申', 'partial'], ['EIR', '未取', 'missing'], ['港限', '无', 'ok']]
    : [['卸船', `${boxTotal}/${boxTotal}`, 'ok'], ['放货', `${boxTotal}/${boxTotal}`, 'ok'], ['放行', isPartial ? `${Math.max(1, boxTotal - 1)}/${boxTotal}` : `${boxTotal}/${boxTotal}`, isPartial ? 'partial' : 'ok'], ['EIR', `${boxTotal}/${boxTotal}`, 'ok'], ['港限', '无', 'ok']])

  const gateNode = mkNode('trunk', '门禁与外部交付', [
    'im_gate', '提箱 5 条件门禁',
    isPre ? `0/${boxTotal} 待到港` : (isPartial ? `${boxTotal - 1}/${boxTotal} 可提 · 1箱阻断` : '全箱可提'),
    isPre ? '待到港' : '按箱放行', isPre ? 'pending' : (isPartial ? 'in_progress' : 'done'),
    '系统门禁引擎', ['im_tm_unload', 'im_e8', 'im_c6'], '两线+卸船时间点合流',
    '逐箱核验：已卸船 + 船方放货 + 海关放行 + EIR授权 + 港区无限制',
    isPartial ? '已放行箱立刻解锁下游委托；查验箱隔离等待查验放行' : '逐箱触发下游交付分支（外部委托 vs 客户自提）',
    '高新货代门禁引擎', undefined, undefined, undefined, true
  ])

  const doneRule = overrides?.serviceRule || (
    isAgency
      ? '签出D/O与单箱提箱码及放行回执即办结（客户自负还空与超期）'
      : (isBond ? '保税仓签收及一线核放销账完成' : '全套交付（TMS提重入仓回执+还空EIR，不因财务月结阻塞）')
  )
  const delStatus: FlowLaneStatus = isAgency ? 'untriggered' : (isPre ? 'pending' : (isPartial ? 'in_progress' : 'done'))

  const trunkNodes = mkNodes('trunk', '门禁与外部交付', [
    ['im_t1', '下发TMS/WMS外部委托', isAgency ? '未触发(客户自提)' : (isPre ? '已预生成委托' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已下发` : '已发委托')), isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-16 16:00'), delStatus, '货代操作(发委)', ['im_gate'], '可提箱清单', '向高新TMS发提重/还空委托，向高新WMS发入仓收货预告', '移交外部执行（拆箱/理货/排车全在WMS/TMS完成，货代不重造）', '高新货代 -> TMS / WMS'],
    ['im_t2', '回传重箱出港 EIR', isAgency ? '未触发(客户自提)' : (isPre ? '待提箱出场' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已出港` : `${boxTotal}/${boxTotal} 箱已出港`)), isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-17 09:10'), delStatus, 'TMS回传', ['im_t1'], '高新TMS', '司机进港提箱与闸口重箱出场 EIR 实绩时间', '止算码头堆存费（Demurrage按实出闸时间核对）', '高新TMS -> 货代'],
    ['im_t3', isBond ? '回传保税签收/核放' : '回传签收POD/入仓', isAgency ? '未触发(客户自提)' : (isPre ? '待送达签收' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已签收` : `${boxTotal}/${boxTotal} 已签收`)), isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-17 15:20'), delStatus, 'WMS/TMS回传', ['im_t2'], '高新WMS / 客户签收', '入仓签收单或客户工厂直送POD（WMS实收与保税底账核扣分离）', '更新货代物流交付里程碑（具体拆箱与库内理货归WMS）', 'WMS / TMS -> 货代', undefined, undefined, isBond ? ['wms', 'tms', 'customer', 'customs'] : ['wms', 'tms', 'customer']],
    ['im_t4_dmg', '箱损/修洗箱争议处理', '备选支线(本单无损)', '未触发', 'untriggered', '调度+异常结算', ['im_t3'], '堆场验箱反馈', '3件套破损照片、修洗箱批单、判责（高新/车队/客户）', '确认额外修洗箱费用归属后再关闭异常', '异常中心 + 费用台账', '[待业务确认] 修箱3件套照标准与额外箱损判责。'],
    ['im_t4', '空箱还场与还空 EIR', isAgency ? '未触发(客户自提)' : (isPre ? `0/${boxTotal} 待还` : (isPartial ? '3/5 已还空' : `${boxTotal}/${boxTotal} 已还空`)), isAgency ? '未触发' : (isPre ? '预 12-20' : (isPartial ? '处理中 12-18' : '实 12-17 17:40')), delStatus, 'TMS回传', ['im_t3'], '堆场 + TMS', '还空预约与有效还空交接单 EIR 回执', '止算船司超期用箱费 Detention（触发押箱费核退条件）', '高新TMS + 堆场反馈'],
    ['im_t_self', '交付提箱码·客户自提', isAgency ? 'D/O与箱码已交客户' : '备选支线(全套走委托)', isAgency ? '实 12-17 09:30' : '未触发', isAgency ? 'done' : 'untriggered', '进口客服', ['im_gate'], '放货与放行凭证', '向客户交付D/O、单箱提箱码及放行回执（不建TMS/WMS委托）', '由客户自行提空/还空并明确超期滞箱责任归属', '客户门户 / 微信通知'],
    ['im_done', '作业办结', isAgency ? '已按自提办结' : (isPre ? '待交付办结' : (isPartial ? '待箱5放行还空' : '已满足办结')), isAgency ? '实 12-17 10:00' : (isPre ? '预 12-21' : (isPartial ? '进行中' : '实 12-18 09:00')), isAgency || isBond ? 'done' : 'pending', '系统自动判定', [isAgency ? 'im_t_self' : 'im_t4'], '委托交付包', doneRule, '作业办结与财务对账/退押独立推进（欠款或押金未退不阻塞作业办结）']
  ])

  return applyDynamicStatusOverride(applyStageMetadata({
    timeline: {
      startDate: '2026-12-09',
      endDate: '2027-01-03',
      currentDate: isPre ? '2026-12-15' : (isPartial ? '2026-12-18' : '2026-12-20'),
      defaultScale: 'day'
    },
    root,
    timeMarkers,
    parties: PARTIES,
    lanes: [
      { id: 'exchange', name: '换单', color: '#2563eb', nodes: exNodes },
      { id: 'customs', name: '报关', color: '#0d9488', nodes: cusNodes }
    ],
    gateNode,
    gateChecklist,
    gateCardTitle: '合流前逐箱 5 条件直览（点击定位财务/状态）',
    trunkNodes,
    extraNodes: []
  }, IMPORT_STAGE_DEFS), overrides)
}

export function buildExportFreightFlow(
  scenarioId: FreightExportScenarioId = 'ex_wh',
  overrides?: FreightFlowOverrides
): FlowLaneGraphData {
  const isWh = scenarioId === 'ex_wh'
  const isFacPre = scenarioId === 'ex_factory_pre'
  const isRoll = scenarioId === 'ex_roll'
  const isSelf = scenarioId === 'ex_self'
  const boxTotal = overrides?.totalContainers ?? (isSelf ? 1 : 2)

  const root = mkNode('root', '入口', [
    'ex_root', '出口接单与启动', isSelf ? '仅订舱+报关' : (isFacPre ? '工厂产装' : '外部装柜委托'),
    '12-13 10:00', 'done', '出口客服', [], '客户',
    '出口订舱委托书 + 贸易条款与服务范围',
    '建立主单后分出 4 条纯业务泳道（5大截点与船期提醒挂载顶部时间轴）', '高新货代系统（AI识邮件）'
  ])

  const timeMarkers = mkMarkers([
    ['ex_tm_so', 'schedule', 'SO 五截点锁定', '实 12-14 11:20', 'done', ['ex_b3', 'ex_c1'], ['carrier'], '船公司 SO 放舱确认回传：Booking No、ETD 与 5 大截止时间基线', '锁定顶部截点标尺时间与改船联动重算基准', '船司官网 + AI识SO'],
    ['ex_rm_si', 'reminder', '截SI前24h·催毛重', '实 12-15 12:00', 'done', ['ex_g2', 'ex_d2'], [], '触发规则：距截 SI ≤ 24h', '提醒督促WMS/TMS/客户回传实装箱号、铅封号与毛重底数', '预警规则引擎'],
    ['ex_tm_csi', 'deadline', '截 SI 截止', isSelf ? '限 12-16 16:00' : (isFacPre ? '限 12-16 17:00' : '限 12-16 12:00'), 'done', ['ex_d2', 'ex_d5'], ['carrier'], '船司规定提交提单补料 SI 的最晚截止时间', '倒逼补料核对按时提交，防止漏发致延迟出单', '船司截点日历'],
    ['ex_rm_port', 'reminder', '截港前12h·核进港运抵', isFacPre ? '已触发·箱2缺VGM' : '实 12-16 08:00', isFacPre ? 'in_progress' : 'done', ['ex_g4', 'ex_c4'], [], '触发规则：距截港 ≤ 12h（提前排查进港与运抵报文差异）', '防「已进港未运抵」卡关；督促重箱如期入闸', '预警规则引擎'],
    ['ex_tm_cvgm', 'deadline', '截 VGM 截止', isFacPre ? '临近 12-16 18:00' : '限 12-16 17:00', isFacPre ? 'in_progress' : 'done', ['ex_d3', 'ex_d4'], ['carrier', 'port'], 'SOLAS 与码头规定的逐箱核实总重 VGM 截止时间', isFacPre ? '箱2 VGM 已交待接收，超时未收将直接阻断装船' : '全部集装箱在截点前完成 VGM 接收', '船司 / 易港通截点'],
    ['ex_tm_cport', 'deadline', '截港/重箱截进', isFacPre ? '限 12-17 12:00' : '限 12-16 20:00', 'done', ['ex_g4'], ['port'], '码头开港至重箱最晚进港截闸时间', '校验全箱重箱进港是否如期入场并推送运抵', '宁波港截点同步'],
    ['ex_rl_cus', 'redline', '截关前6h·防甩柜', isFacPre ? '预警 12-17 10:00' : (isRoll ? '箱2已超截甩柜' : '12-17 04:00'), isRoll || isFacPre ? 'blocked' : 'done', ['ex_c5', 'ex_gate', 'ex_roll_br'], ['carrier', 'customs'], '红线规则：距截关 ≤ 6h 仍有未放行或未收VGM箱', isRoll ? '箱2触发甩柜改配017E分支；箱1保持原航次016E不动' : '守住截关前全箱海关放行与配载绿灯', '预警规则引擎 + 异常中心'],
    ['ex_tm_ccus', 'deadline', '截关/截放行', isFacPre ? '限 12-17 16:00' : '限 12-17 10:00', isFacPre ? 'in_progress' : 'done', ['ex_c5', 'ex_gate'], ['customs', 'port'], '海关放行回执传回码头的最晚截止时间', isFacPre ? '箱2提前申报待运抵放行，逼近截关时点' : '全票在截关前获得海关放行与配载放行资格', '单一窗口 + 码头配载'],
    ['ex_tm_etd', 'schedule', 'ETD 预计开船', isRoll ? '016E:12-18 22:00' : (isFacPre ? `预 ${overrides?.etdDate?.slice(5) || '12-18'} 22:00` : `实基准 ${overrides?.etdDate?.slice(5) || '12-17'} 15:00`), isFacPre ? 'pending' : 'done', ['ex_t1'], ['carrier'], '当前有效航次预计离泊开航时间 ETD（甩柜箱2同步记新航次017E ETD）', '驱动码头配载计划核对（满足装船条件≠必然装船）', '船司动态 / 航运数据'],
    ['ex_tm_atd', 'schedule', 'ATD 实际离港', isRoll ? '实 12-18 23:00' : (isFacPre ? '预 12-18 22:00' : '实 12-17 15:30'), isFacPre ? 'pending' : 'done', ['ex_t3', 'ex_t4'], ['carrier', 'port'], '海港与船司实际离泊开航报文 ATD', '支撑洁净舱单核销结关；正式提单签发按承运人规则不与ATD死绑', '海港EDI + 船司动态'],
    ['ex_rm_bl', 'reminder', 'ATD后24h·盯提单结关', isSelf ? '已核销结关' : (isWh ? '待结关跟踪' : '预 12-19'), isSelf ? 'done' : 'waiting', ['ex_t3', 'ex_t4'], [], '触发规则：实际离港 ATD 后 24h', '分别催办正式提单签发交付与出口退税结关状态核对', '预警规则引擎']
  ])

  const bkgNodes = mkNodes('booking', '订舱管理', [
    ['ex_b0', '审核委托与货品属性', '品名/危险品已核', '实 12-13 11:20', 'done', '出口客服', ['ex_root'], '客户', '箱型箱量、起运/目的港、普货/冷危/超重属性确认', '锁定可订舱货物属性与服务范围'],
    ['ex_b1', '查船期运价与报价', '已确认客户报价', '实 12-13 15:00', 'done', '航线/销售', ['ex_b0'], '船司运价/船期', '匹配目标航次、运价有效期与舱位状态', '取得客户报价确认，允许提交订舱', '航运数据 / 报价台'],
    ['ex_b2', '提交订舱与船司审核', '已提交申请', '实 12-13 17:40', 'done', '订舱操作', ['ex_b1'], '客户委托确认', '向船公司或订舱代理发送订舱申请', '等待船司审核放舱（或触发补料/改船分支）', '船司官网 / DCSA Booking'],
    ['ex_b2_chg', '补料/拒单/改船航次', '备选支线(一次放舱)', '未触发', 'untriggered', '订舱+客服', ['ex_b2'], '船司拒绝/减箱反馈', '舱位不足、运价变动、增减箱、改船名航次重报', '更新新航次并自动刷新顶部五截点标尺', '船司官网 + 异常中心'],
    ['ex_b3', '确认SO并锁定截点', isRoll ? '箱2改配017E·原SO有效' : 'SO已放舱·录5截点', '实 12-14 11:20', 'done', '订舱操作', ['ex_b2'], '船司SO放舱单', 'Booking No + 截SI/VGM/港/关/放行5大截点', '跨线解锁「箱货提空委托」与「预配舱单」，点亮门禁「① 订舱有效」', '船司官网 + AI识SO']
  ])

  const cargoNodes = mkNodes('cargo', '箱货与进港', [
    ['ex_g0', '发提空/装柜外部委托', isSelf ? '未触发(客户自送)' : '已发TMS/WMS委托', isSelf ? '未触发' : '实 12-14 15:00', isSelf ? 'untriggered' : 'done', '货代操作(发委)', ['ex_b3'], 'SO放箱授权', '将提空授权与装柜要求委派至高新TMS/WMS执行', '外部执行派车/装柜（具体装柜理货作业归WMS/TMS）', '高新货代 -> TMS / WMS', undefined, { ex_b3: { kind: 'hard', reason: '取得SO放箱授权后，才能向TMS/WMS发提空与装柜外部委托' } }],
    ['ex_g1', '回传空箱 EIR', isSelf ? '未触发(客户自送)' : `${boxTotal}/${boxTotal} 箱已提空`, isSelf ? '未触发' : '实 12-15 09:40', isSelf ? 'untriggered' : 'done', 'TMS回传', ['ex_g0'], '高新TMS', '堆场提空时间、箱况检查结果与空箱EIR交接回执', '起算出口用箱免费期并登记原始箱号', '易港通 + 高新TMS'],
    ['ex_g1_chg', '箱损换箱/换铅封', '备选支线(箱况正常)', '未触发', 'untriggered', '调度+异常', ['ex_g1'], '堆场/查验换封', '坏箱退换新箱号、超重重装或查验后更换铅封', '保留新旧箱封号历史并联动SI/预录修改', '异常中心 + 单证池'],
    ['ex_g2', '回传实装箱封与毛重', isSelf ? '未触发(客户自送)' : '实装毛重已收', isSelf ? '未触发' : '实 12-15 17:30', isSelf ? 'untriggered' : 'done', 'WMS/TMS回传', ['ex_g1'], isFacPre ? 'TMS工厂回传' : '高新WMS回传', '实装件重、铅封号、核实皮重+货物系固毛重底数', '跨线触发准确 SI 补料与逐箱 VGM 计算（内部装柜归WMS）', 'WMS / TMS -> 货代'],
    ['ex_g_self', '客户自提装柜反馈箱封', isSelf ? '已收客户箱封毛重' : '备选支线(非自送)', isSelf ? '实 12-16 14:00' : '未触发', isSelf ? 'done' : 'untriggered', '客户(跟踪)', ['ex_b3'], '客户', '客户自提空装柜后回传箱号、铅封号与实称毛重', '不派内部TMS/WMS，直接供给VGM与进港预录', '外部协同节点', undefined, { ex_b3: { kind: 'hard', reason: '客户持SO自提空箱装柜后反馈真实箱封毛重' } }],
    ['ex_g3', '港区预录与进港预约', '已过预录核对', isSelf ? '实 12-16 17:00' : '实 12-16 09:00', 'done', '港区操作', [isSelf ? 'ex_g_self' : 'ex_g2'], '实装箱封号', '向易港通发送港区预录（检验箱封号与超重规则）', '获取重箱进港预约号（异常预录则阻断进港）', '宁波易港通'],
    ['ex_g4', '重箱实际进港回执', isFacPre ? `${boxTotal}/${boxTotal} 已进港(待运抵)` : `${boxTotal}/${boxTotal} 已进港`, isFacPre ? '实 12-16 11:00' : (isSelf ? '实 12-17 08:30' : '实 12-16 13:20'), 'done', '港区+TMS', ['ex_g3'], '码头闸口', '重箱实际通过港口卡口进场时间', '点亮门禁「② 重箱进港」并跨线触发海关运抵（进港≠运抵）', '海港EDI / 易港通']
  ])

  const docNodes = mkNodes('docs', '单证与VGM', [
    ['ex_d0', '收集贸易单证(并行)', '接单即与订舱同步', '实 12-13 13:00', 'done', '单证员', ['ex_root'], '客户', '外贸合同、商业发票、装箱单及客户提单要求', '接单后立即准备单证，无需苦等SO放舱', '统一单证中心'],
    ['ex_d1', '统一单证池AI核对', '已生成可用版本池', '实 12-13 16:00', 'done', '单证+AI', ['ex_d0'], '单证文件', 'AI校验合同/发票/箱单金额件重一致性', '沉淀供报关与SI共用的版本化单证对象（不重复传）', 'AI校验引擎 + 单证中心'],
    ['ex_d2', '汇总实装与 SI 提交', `${boxTotal}/${boxTotal} SI补料已提交`, isSelf ? '实 12-16 15:20' : '实 12-16 10:30', 'done', '单证操作', ['ex_d1', isSelf ? 'ex_g_self' : 'ex_g2'], '实装数据+单证池', '复核品名/唛头/收发通/箱封号与截SI时效', '向船司提交提单补料 SI 并分流至 VGM 与 Draft BL', '船司官网 / EDI', undefined, { ex_g2: { kind: 'hard', reason: '须收到WMS/TMS回传实装箱封与毛重后方能提报准确SI' }, ex_g_self: { kind: 'hard', reason: '须拿到客户反馈的箱封毛重后才能提报SI' } }],
    ['ex_d3', '逐箱 VGM 提交', 'VGM已提交', isFacPre ? '实 12-16 13:00' : '实 12-16 14:40', 'done', '单证操作', ['ex_d2'], '逐箱核实总重', '逐箱提交货物+包装+系固+皮重总重及核实方法', '等待船司/码头确认接收（已提交 ≠ 已接收）', '船司平台 / 易港通', '红线：VGM已提交 ≠ 已被船司/码头接收确认。'],
    ['ex_d4_rej', 'VGM 退回重报', '备选支线(本单合规)', '未触发', 'untriggered', '单证操作', ['ex_d3'], '船司退回报文', '超箱限、与闸口磅重偏差过大退回修改重提', '核对磅差后重新发送VGM', '船司官网 / 异常中心'],
    ['ex_d4', 'VGM 接收确认', isFacPre ? '1/2 已收 · 箱2待回执' : 'VGM 已接收', isFacPre ? '待反馈 12-16' : '实 12-16 16:20', isFacPre ? 'in_progress' : 'done', '港区+单证', ['ex_d3'], '船司/码头回执', '逐箱 VGM 接收成功确认回执', isFacPre ? '箱1已收；箱2未接收直接阻断箱2装船条件' : '全箱点亮装船门禁「⑤ VGM已接收」', '海港EDI / 船司'],
    ['ex_d5', 'Draft BL 草稿确认', isWh ? '草稿已核对' : '草稿确认完成', isFacPre ? '实 12-16 14:00' : '实 12-17 10:30', 'done', '单证+客户', ['ex_d2'], '船司提单草稿', '客户核对并签回 MBL/HBL 草稿（可在装船前完成）', '锁定提单版本，待实际装船后签发正式提单', '船司平台 + 客户确认'],
    ['ex_d5_mod', '提单改单/拆并单', '备选支线(草稿直过)', '未触发', 'untriggered', '单证+客服', ['ex_d5'], '客户修改请求', '提单拆分/合并/重签，改单后须由客户重新确认', '保留所有提单修改历史版本与改单费账单', '统一单证中心']
  ])

  const cusNodes = mkNodes('customs', '报关与运抵', [
    ['ex_c0', '出口归类与监管核查', 'HS/要素/商检已核', '实 12-14 11:00', 'done', '报关员', ['ex_root', 'ex_d1'], '单证池 + 规则库', '确定出口商品HS归类、申报要素及出口许可证/商检条件', '完成申报前合规准备', '货代关务台 + AI归类建议', undefined, { ex_d1: { kind: 'hard', reason: '贸易单证核对通过后即可并行启动出口商品归类，不等SO放舱' } }],
    ['ex_c1', '预配舱单与电子委托', '已匹配·电子委托完成', '实 12-15 11:00', 'done', '报关员', ['ex_c0', 'ex_b3'], '单一窗口 + 客户', '查询预配舱单件重箱号 + 客户网签电子代理报关委托', '满足出口申报前全部授权与舱单条件', '中国国际贸易单一窗口', undefined, { ex_b3: { kind: 'hard', reason: '取得SO放舱Booking号与船名航次后方能匹配预配舱单' } }],
    ['ex_c2', isFacPre ? '出口提前报关发送' : '出口制单复核申报', isFacPre ? '进港前提前申报受理' : '已正式申报', isFacPre ? '实 12-15 15:40' : '实 12-16 14:30', 'done', '报关员', ['ex_c1'], '单证池 + 归类要素', '人工复核报关单（不将重箱进港设为所有申报统一前置）', '取得海关受理申报回执', '单一窗口（人工确认发单）'],
    ['ex_c3', '海关审单', isFacPre ? '已受理·待运抵放行' : '审单通过', isFacPre ? '处理中 12-16' : '实 12-16 15:10', isFacPre ? 'in_progress' : 'done', '海关系统', ['ex_c2'], '单一窗口', '计算机/人工审单指令（正常等运抵放行 / 退单 / 查验）', '推动下游运抵匹配或异常处理', '单一窗口'],
    ['ex_c3_ret', '退单改单/出口退关', '备选支线(本单未发生)', '未触发', 'untriggered', '报关+客服', ['ex_c3'], '海关退单/客户退关', '删改报关单；退关则同步联动舱单、码头与拖车退运', '闭环处理异常单证并记责任成本', '单一窗口 + 异常中心'],
    ['ex_c4', '取得海关运抵报告', isFacPre ? '箱1运抵 · 箱2待回' : '运抵报告已确认', isFacPre ? '处理中 12-16' : '实 12-16 16:00', isFacPre ? 'in_progress' : 'done', '码头+报关', ['ex_c3', 'ex_g4'], '码头场站', '码头向海关发送的逐箱运抵报文确认', isFacPre ? '箱1已运抵；箱2进港后运抵尚未到库' : '满足海关放行核心运抵前提', '海港EDI -> 单一窗口', '红线：重箱已进港 ≠ 海关已运抵，二者必须拆分管理。', { ex_g4: { kind: 'hard', reason: '重箱实际进港后码头才向海关触发运抵报文（重箱进港 ≠ 海关运抵）' } }],
    ['ex_c5_ins', '出口查验/换封处置', '备选支线(本单无查验)', '未触发', 'untriggered', '现场查验员', ['ex_c4'], '查验通知', '开箱查验、商检抽查及查验后换铅封联动改单/改预录', '查验完结后放行受影响集装箱', '查验场站 + 异常中心'],
    ['ex_c5', '取得海关放行回执', isFacPre ? '箱1放行 · 箱2待运抵' : '全票海关放行', isFacPre ? '部分 12-16' : '实 12-17 09:10', isFacPre ? 'in_progress' : 'done', '报关员', ['ex_c4'], '单一窗口', '海关无纸化放行电子回执', '点亮装船门禁「④ 海关放行」（注意：放行≠装船≠结关）', '单一窗口']
  ])

  const mkGate = (rows: Array<[string, string, 'ok' | 'partial' | 'missing']>) => rows.map(([label, value, status]) => ({ label, value, status }))
  const gateChecklist = mkGate(isFacPre
    ? [['订舱', '有效', 'ok'], ['进港', '2/2', 'ok'], ['运抵', '1/2', 'partial'], ['放行', '1/2', 'partial'], ['VGM', '1/2', 'missing']]
    : [['订舱', '有效', 'ok'], ['进港', `${boxTotal}/${boxTotal}`, 'ok'], ['运抵', `${boxTotal}/${boxTotal}`, 'ok'], ['放行', `${boxTotal}/${boxTotal}`, 'ok'], ['VGM', `${boxTotal}/${boxTotal}`, 'ok']])

  const gateNode = mkNode('trunk', '配载签单与办结', [
    'ex_gate', '装船 5 条件门禁', isFacPre ? '1/2 可装 · 箱2受阻' : '条件全齐',
    isFacPre ? '部分就绪' : '全箱就绪', isFacPre ? 'in_progress' : 'done',
    '港区配载门禁', ['ex_b3', 'ex_g4', 'ex_d4', 'ex_c5'], '4 条业务泳道合流',
    '逐箱校验：订舱有效 + 重箱进港 + 运抵确认 + 海关放行 + VGM接收',
    isFacPre ? '箱1进入码头配载计划；箱2受阻隔离' : '全部集装箱具备配载装船资格（满足条件≠已装船）',
    '码头配载 + 货代门禁', undefined, undefined, undefined, true
  ])

  const doneRule = overrides?.serviceRule || (
    isRoll
      ? '双航次全部装船交付完成（绝不覆写箱1原航次）'
      : (isSelf ? 'SO及关务放行回执与正式提单交付即办结' : '实装离港/正式提单交付即办结（单证交付与海关结关分开管理）')
  )

  const trunkNodes = mkNodes('trunk', '配载签单与办结', [
    ['ex_t1', '码头配载与实际装船', isRoll ? '箱1已装016E · 箱2被甩' : (isFacPre ? '待截港配载' : '全箱已装船'), isRoll ? '实 12-18 20:00' : (isFacPre ? '预 12-18' : '实 12-17 14:30'), isRoll ? 'in_progress' : (isFacPre ? 'pending' : 'done'), '出口+船务', ['ex_gate'], '海港配载与装船清单', '码头配载计划 vs 逐箱实装上船确认', isRoll ? '箱1锁定原航次 016E（绝不被甩柜改配覆写）' : '触发已装船，支撑签发已装船提单', '海港EDI / 船司动态'],
    ['ex_roll_br', '部分甩柜改配(箱2→017E)', isRoll ? '仅改配箱2 · 保留箱1航次' : '备选支线(全箱已装)', isRoll ? '处理中 12-19' : '未触发', isRoll ? 'blocked' : 'untriggered', '出口+关务', ['ex_t1'], '船司甩柜通知', '仅针对被甩箱2重新订舱017E，并复核SI/VGM/舱单改配', isRoll ? '箱1保持016E不动，独立追踪箱2改配重装进度与费用' : '无', '船司+单一窗口+异常中心', isRoll ? '[待业务确认] 部分甩柜后原报关单删改及预配舱单改配操作口径。' : ''],
    ['ex_t3', '正式提单签发交付', isWh ? '电放待交付' : (isRoll ? '箱1提单已出·箱2待改' : (isFacPre ? '待装船签发' : '正式提单已交付')), isWh ? '处理中 12-17' : (isFacPre ? '预 12-19' : '实 12-18 09:30'), isWh ? 'in_progress' : (isFacPre ? 'pending' : (isRoll ? 'in_progress' : 'done')), '单证操作', ['ex_t1', 'ex_d5', 'ex_tm_atd'], '已确认Draft+装船回执', '正本提单快递交接 或 电放/SWB/电子提单放货交付', '提单交付客户（与海关结关严格拆开，绝不合并）', '船司平台 + 客户门户', undefined, { ex_d5: { kind: 'hard', reason: '须Draft BL草稿由客户确认并满足承运人装船签发条件后交付正本/电放/SWB' }, ex_tm_atd: { kind: 'conditional', reason: '顶部时间锚点「ATD实际离港」按承运人/电放规则触发正式签单，非所有类型提单都硬等ATD' } }],
    ['ex_t4', '海关结关状态跟踪', isFacPre ? '待装船离港结关' : (isSelf ? '已结关可退税' : '等待结关回执'), isSelf ? '实 12-18 10:10' : '预 12-19', isSelf ? 'done' : (isWh ? 'waiting' : 'pending'), '报关员', ['ex_t1', 'ex_tm_atd'], '单一窗口结关回执 + ATD锚点', '船舶实际离境并核销清洁舱单后的正式结关状态', '交付客户出口退税报关单结关证明（独立于提单签发）', '单一窗口', undefined, { ex_tm_atd: { kind: 'hard', reason: '顶部时间锚点「ATD实际离港」且核销清洁舱单后方产生正式结关回执' } }],
    ['ex_done', '作业办结', isRoll ? '待箱2改配装船' : (isSelf ? '已按委托办结' : '待交付与收口'), isSelf ? '实 12-18 10:40' : '预 12-19', isSelf ? 'done' : 'pending', '系统自动判定', isRoll ? ['ex_t3', 'ex_roll_br'] : ['ex_t3', 'ex_t4'], '服务组合规则', doneRule, '业务办结与财务对账结算相互解耦']
  ])

  return applyDynamicStatusOverride(applyStageMetadata({
    timeline: {
      startDate: '2026-12-09',
      endDate: '2027-01-02',
      currentDate: isFacPre ? '2026-12-16' : (isWh ? '2026-12-17' : '2026-12-18'),
      defaultScale: 'day'
    },
    root,
    timeMarkers,
    parties: PARTIES,
    lanes: [
      { id: 'booking', name: '订舱管理', color: '#1e3a5f', nodes: bkgNodes },
      { id: 'cargo', name: '箱货与进港', color: '#0284c7', nodes: cargoNodes },
      { id: 'docs', name: '单证与VGM', color: '#2563eb', nodes: docNodes },
      { id: 'customs', name: '报关与运抵', color: '#0d9488', nodes: cusNodes }
    ],
    gateNode,
    gateChecklist,
    gateCardTitle: '装船前逐箱 5 条件直览（点击定位财务/状态）',
    trunkNodes,
    extraNodes: []
  }, EXPORT_STAGE_DEFS), overrides)
}

export function buildFreightFinance(
  direction: 'import' | 'export',
  scenarioId: FreightImportScenarioId | FreightExportScenarioId,
  revenue: number,
  cost: number
): FreightFinanceSummary {
  const margin = revenue - cost
  const ratePct = revenue > 0 ? Math.round((margin / revenue) * 1000) / 10 : 0
  const fmt = (n: number) => `¥${n.toLocaleString('en-US')}`
  const isPartial = scenarioId === 'im_partial', isPre = scenarioId === 'im_predeclare'
  const isBond = scenarioId === 'im_bonded', isRoll = scenarioId === 'ex_roll', isSelf = scenarioId === 'ex_self'
  const mk = (rows: Array<[FreightFinanceLine['key'], string, string, string, string]>): FreightFinanceLine[] =>
    rows.map(([key, name, status, detail, icon]) => ({ key, name, status, detail, icon }))

  const lines = direction === 'import'
    ? mk([
        ['ar', '应收管理', isPartial ? `部分确认 ${fmt(revenue)}` : `账单草稿 ${fmt(revenue)}`, '按包干+实际查验追加计算（锁单后调整走审批）', 'i-lucide-arrow-down-left'],
        ['ap', '应付管理', `对账中 ${fmt(cost)}`, '船代费/拖车费/查验场站费独立核销', 'i-lucide-arrow-up-right'],
        ['advance', '代垫管理', isPre ? '待进境缴税' : '已代垫海关税款', '与经营收入分开挂账，实报实销核回', 'i-lucide-wallet'],
        ['deposit', '押金与保证金', isBond ? '押箱¥8,000 + 保金¥50,000' : '押箱费待还空核退', '退押周期独立于业务办结，超期触发财务预警', 'i-lucide-shield-check']
      ])
    : mk([
        ['ar', '应收管理', isSelf ? `已确认对账 ${fmt(revenue)}` : `按实装更新 ${fmt(revenue)}`, '订舱/拖车/港杂/改配按实际责任方确认', 'i-lucide-arrow-down-left'],
        ['ap', '应付管理', `已计入成本 ${fmt(cost)}`, '船司账单与拖车账单AI查重后核对', 'i-lucide-arrow-up-right'],
        ['advance', '代垫管理', isRoll ? '甩柜改配费待客户确认' : '代垫港杂按实报实销', '甩柜改配新增成本单独记归属，不混入基础包干', 'i-lucide-wallet'],
        ['deposit', '押金与保证金', '提空免押（协议客户）', '如需押箱保证金则独立台账跟踪退还', 'i-lucide-shield-check']
      ])

  const tag = direction === 'import'
    ? (isPartial ? '含查验预计追加费' : '与作业办结解耦')
    : (isRoll ? '含甩柜改配成本' : '随节点实时重算')
  return { summary: `预计毛利 ${fmt(margin)} (${ratePct}%) · ${tag}`, lines, profit: { revenue, cost, margin, ratePct } }
}

export function buildFreightFlowData(
  direction: 'import' | 'export',
  scenarioId: FreightImportScenarioId | FreightExportScenarioId,
  overrides?: FreightFlowOverrides
): FlowLaneGraphData {
  return direction === 'export'
    ? buildExportFreightFlow(scenarioId as FreightExportScenarioId, overrides)
    : buildImportFreightFlow(scenarioId as FreightImportScenarioId, overrides)
}
