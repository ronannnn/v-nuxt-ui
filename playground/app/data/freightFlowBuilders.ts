import type {
  FlowLaneGraphData,
  FlowLaneNode,
  FlowPartyOption,
  FlowTimeMarker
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
  profit: {
    revenue: number
    cost: number
    margin: number
    ratePct: number
  }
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
  im_root: ['customer'],
  im_e0: ['customer'],
  im_e1: [],
  im_e1_miss: ['customer'],
  im_e2: ['carrier', 'customer'],
  im_e3a: ['carrier'],
  im_e3b: ['carrier', 'customer'],
  im_e4: ['carrier'],
  im_e5: ['carrier'],
  im_e6: ['carrier'],
  im_e7: ['carrier', 'port'],
  im_e8: ['port'],
  im_c0: ['customs'],
  im_c1: ['customs'],
  im_c2: ['customs', 'customer'],
  im_c3: ['customs'],
  im_c4: ['customs'],
  im_c4_ret: ['customs'],
  im_c5: ['customs'],
  im_c5_ins: ['customs', 'port'],
  im_c5_ciq: ['customs'],
  im_c6: ['customs'],
  im_gate: ['carrier', 'port', 'customs'],
  im_t1: ['wms', 'tms'],
  im_t2: ['port', 'tms'],
  im_t3: ['wms', 'tms', 'customer'],
  im_t4_dmg: ['tms', 'customer'],
  im_t4: ['carrier', 'tms'],
  im_t_self: ['customer'],
  im_done: ['customer'],

  ex_root: ['customer'],
  ex_b0: ['customer'],
  ex_b1: ['carrier', 'customer'],
  ex_b2: ['carrier', 'customer'],
  ex_b2_chg: ['carrier', 'customer'],
  ex_b3: ['carrier'],
  ex_g0: ['carrier', 'wms', 'tms'],
  ex_g1: ['port', 'tms'],
  ex_g1_chg: ['carrier', 'port', 'tms'],
  ex_g2: ['wms', 'tms', 'customer'],
  ex_g_self: ['customer'],
  ex_g3: ['port'],
  ex_g4: ['port', 'tms'],
  ex_d0: ['customer'],
  ex_d1: [],
  ex_d2: ['carrier'],
  ex_d3: ['carrier', 'port'],
  ex_d4_rej: ['carrier'],
  ex_d4: ['carrier', 'port'],
  ex_d5: ['carrier', 'customer'],
  ex_d5_mod: ['carrier', 'customer'],
  ex_c0: ['customs'],
  ex_c1: ['customs', 'customer'],
  ex_c2: ['customs'],
  ex_c3: ['customs'],
  ex_c3_ret: ['customs', 'customer'],
  ex_c4: ['port', 'customs'],
  ex_c5_ins: ['port', 'customs'],
  ex_c5: ['customs'],
  ex_gate: ['carrier', 'port', 'customs'],
  ex_t1: ['carrier', 'port'],
  ex_roll_br: ['carrier', 'customs'],
  ex_t3: ['carrier', 'customer'],
  ex_t4: ['customs', 'customer'],
  ex_done: ['customer']
}

const PARTIES: FlowPartyOption[] = [
  { id: 'all', label: '全部视图', color: '#0f2236' },
  { id: 'carrier', label: '船司·船代', color: '#1e3a5f' },
  { id: 'port', label: '港口·码头', color: '#0284c7' },
  { id: 'customs', label: '海关', color: '#0d9488' },
  { id: 'customer', label: '客户·工厂', color: '#7c3aed' },
  { id: 'wms', label: 'WMS仓库', color: '#d97706' },
  { id: 'tms', label: 'TMS运输', color: '#0b6e8a' }
]

function nd(cfg: Partial<FlowLaneNode> & Pick<FlowLaneNode, 'id' | 'lane' | 'x' | 'y' | 'title'>): FlowLaneNode {
  return {
    laneName: '',
    subtitle: '',
    timeLabel: '',
    status: 'pending',
    role: '货代操作',
    prereqs: [],
    parties: NODE_PARTIES[cfg.id] ?? [],
    inputFrom: '上游系统',
    input: '',
    output: '',
    system: '高新货代系统',
    ...cfg
  }
}

function tm(cfg: Partial<FlowTimeMarker> & Pick<FlowTimeMarker, 'id' | 'kind' | 'x' | 'title' | 'timeLabel'>): FlowTimeMarker {
  return {
    level: 1,
    align: 'right',
    status: 'done',
    targets: [],
    parties: [],
    input: '',
    output: '',
    system: '船期日历 / 规则引擎',
    ...cfg
  }
}

function applyDynamicStatusOverride(
  graph: FlowLaneGraphData,
  overrides?: FreightFlowOverrides
): FlowLaneGraphData {
  if (!overrides?.orderStatus) return graph
  if (overrides.orderStatus === 'completed') {
    if (graph.trunkNodes?.length) {
      const last = graph.trunkNodes[graph.trunkNodes.length - 1]
      if (last && last.id.endsWith('_done')) {
        last.status = 'done'
        last.subtitle = '已办结交付'
      }
    }
  } else if (overrides.orderStatus === 'draft') {
    for (const lane of graph.lanes) {
      for (const node of lane.nodes) {
        if (node.status === 'done' && !node.id.endsWith('0')) {
          node.status = 'pending'
        }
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

  const root = nd({
    id: 'im_root',
    lane: 'root',
    laneName: '入口',
    x: 72,
    y: 244,
    title: '进口接单建档',
    subtitle: isBond ? '公用保税仓' : (isAgency ? '仅换单报关' : '一般贸易'),
    timeLabel: '12-12 09:30',
    status: 'done',
    role: '进口客服',
    inputFrom: '客户',
    input: '进口委托书 + 服务范围 + 贸易/提单类型 + 境外启运港信息',
    output: '生成主单后分叉并行（双业务线并行推进，顶部时间轴按真实先后拉开）',
    system: '高新货代系统（AI识别邮件草稿）'
  })

  const timeMarkers: FlowTimeMarker[] = [
    tm({
      id: 'im_tm_atd',
      kind: 'schedule',
      level: 1,
      x: 265,
      title: 'ATD 启运',
      timeLabel: '实 12-12 22:00',
      status: 'done',
      targets: ['im_e0'],
      parties: ['carrier'],
      input: '船公司实际离泊开船报文 ATD + 中转港动态（接单后同步登记追踪）',
      output: '锁定在途海运轨迹与后续 ETA 滚动基准',
      system: '海港数据 / 船司订阅'
    }),
    tm({
      id: 'im_rm_3d',
      kind: 'reminder',
      level: 2,
      x: 455,
      title: 'ETA前3天·核单预申',
      timeLabel: isPre ? '已触发 12-14' : '已触发 12-13',
      status: 'done',
      targets: ['im_e1', 'im_c3'],
      input: '触发规则：距离最新 ETA ≤ 3 天（提前量支持按客户/商品配置）',
      output: '推送提醒：单证复核齐备并推动符合条件的提前报关准备',
      system: '预警规则引擎'
    }),
    tm({
      id: 'im_rm_1d',
      kind: 'reminder',
      level: 1,
      x: 785,
      title: 'ETA前1天·核换单委托',
      timeLabel: '实 12-15 08:00',
      status: 'done',
      targets: ['im_e4', 'im_c2'],
      input: '触发规则：距离最新 ETA ≤ 1 天（72/48/24h 阶梯提醒可配）',
      output: '催办确认正本/电放状态、核清船代账单与网签电子代理委托',
      system: '预警规则引擎'
    }),
    tm({
      id: 'im_tm_an',
      kind: 'deadline',
      level: 2,
      x: 895,
      title: 'AN 到货通知',
      timeLabel: isPre ? '实 12-14 16:00' : '实 12-15 11:00',
      status: 'done',
      targets: ['im_e4'],
      parties: ['carrier'],
      input: '船代发送的到货通知书 AN（常先于船舶实际到港前收到）',
      output: '驱动「获取船代费用账单」开展换单核费待办',
      system: '邮件AI识别 + 船代协同',
      risk: '红线：到货通知 AN 不可直接当作船舶实际到港 ATA 依据。'
    }),
    tm({
      id: 'im_tm_eta',
      kind: 'schedule',
      level: 1,
      x: 1030,
      title: isPre ? 'ETA 预计到港' : 'ETA/ATA 到港',
      timeLabel: isPre ? `预 ${overrides?.arriveDate?.slice(5) || '12-17'} 06:40` : `实 ${overrides?.arriveDate?.slice(5) || '12-16'} 06:40`,
      status: isPre ? 'waiting' : 'done',
      targets: ['im_e6'],
      parties: ['carrier', 'port'],
      input: '原始 ETA 与最新预计/实际抵港锚地报文 ATA（滚动更新）',
      output: 'ETA 变动时自动重算提醒，到港 ATA 后与申报进境、靠泊分别记录',
      system: '航运聚合 + 宁波海港EDI',
      risk: '支持船期延误/改港滚动重算；ATA 不直接作为滞报金起算日。'
    }),
    tm({
      id: 'im_tm_entry',
      kind: 'deadline',
      level: 2,
      x: 1195,
      title: '申报进境(滞报基准)',
      timeLabel: isPre ? '预 12-17 08:20' : '实 12-16 08:20',
      status: isPre ? 'pending' : 'done',
      targets: ['im_c5'],
      parties: ['customs', 'port'],
      input: '海关「运输工具申报进境」正式回执时间',
      output: '解锁在途提前申报的正式核税放行，并精确起算14日滞报期限',
      system: '单一窗口 + 预警中心',
      risk: '滞报金严格按「运输工具申报进境日」起算，不用 ATA 或卸船日代替。'
    }),
    tm({
      id: 'im_tm_berth',
      kind: 'schedule',
      level: 1,
      x: 1350,
      title: '船舶靠泊',
      timeLabel: isPre ? '预 12-17 10:00' : '实 12-16 10:10',
      status: isPre ? 'pending' : 'done',
      targets: ['im_e8'],
      parties: ['port'],
      input: '海港靠泊泊位与码头实际作业计划',
      output: '确认实际卸船码头（匹配码头免堆规则）',
      system: '海港EDI / 易港通'
    }),
    tm({
      id: 'im_tm_unload',
      kind: 'deadline',
      level: 2,
      x: 1545,
      title: '逐箱实际卸船',
      timeLabel: isPre ? '预 12-17 18:00' : '实 12-16 14:40',
      status: isPre ? 'pending' : 'done',
      targets: ['im_gate'],
      parties: ['port'],
      input: '每一只集装箱实际落地卸船回执时间（支持部分卸船）',
      output: '逐箱点亮提箱门禁「① 已卸船」，分别核对免堆/免箱起算日',
      system: '宁波海港EDI',
      risk: '不得将整船卸船日当成所有滞港/滞箱费统一起算日。'
    }),
    tm({
      id: 'im_rl_free',
      kind: 'redline',
      level: 1,
      x: 1960,
      title: '免堆/免箱前24h',
      timeLabel: isPre ? '预免堆 12-22' : (isPartial ? '箱5逼近12-20' : '限前已核'),
      status: isPartial ? 'blocked' : 'in_progress',
      targets: ['im_t2', 'im_t4'],
      parties: ['carrier', 'port'],
      input: '红线规则：距码头免堆或船司免用箱截止不足 24h',
      output: isPartial ? '警告：箱5查验冻结中，12-20到期将产生¥450/天滞箱堆存费' : '驱动优先排车提重/还空止算超期费',
      system: 'D&D 免期试算引擎'
    }),
    tm({
      id: 'im_rl_late',
      kind: 'redline',
      level: 2,
      align: 'left',
      x: 2335,
      title: '进境+14天·滞报红线',
      timeLabel: isPre ? '待进境锁定' : '红线 12-30',
      status: isPre ? 'pending' : 'in_progress',
      targets: ['im_c6'],
      parties: ['customs'],
      input: '红线规则：运输工具申报进境日 + 14 天法定免滞报期限',
      output: isPartial ? '箱1~4已放行免滞报；箱5查验中严防关联拖延' : '监控全部报关单是否如期申报放行',
      system: '单一窗口 + 滞报预警'
    })
  ]

  const exNodes: FlowLaneNode[] = [
    nd({
      id: 'im_e0',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 310,
      y: 172,
      title: '收集贸易与海运单证',
      subtitle: isPartial ? '缺FORM E·余件齐' : '全套单证齐备',
      timeLabel: '实 12-13 10:30',
      status: 'done',
      role: '单证员',
      prereqs: ['im_root'],
      inputFrom: '客户',
      input: '提单、发票、箱单、合同、原产地证及监管证件清单',
      output: '写入统一单证池（多线直接复用，不重复上传）',
      system: '统一单证中心'
    }),
    nd({
      id: 'im_e1',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 455,
      y: 172,
      title: 'AI 单证交叉校验',
      subtitle: '分别判换单/报关齐备',
      timeLabel: '实 12-13 14:20',
      status: 'done',
      role: '单证+AI',
      prereqs: ['im_e0'],
      inputFrom: '统一单证池',
      input: '件数/毛重/箱封/品名差异比对（区分必需件/可后补件）',
      output: '分别输出「换单资料齐备」与「报关资料齐备」结论',
      system: 'AI校验引擎 + 人工确认',
      risk: 'AI 仅提示差异并标红，最终由人工拍板确认。'
    }),
    nd({
      id: 'im_e1_miss',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 575,
      y: 250,
      title: '缺件/原产地证暂缓',
      subtitle: isPartial ? '缺FORM E·按非优惠先报' : '未触发(单证全齐)',
      timeLabel: isPartial ? '处理中 12-13' : '未触发',
      status: isPartial ? 'in_progress' : 'untriggered',
      role: '单证+客户',
      prereqs: ['im_e1'],
      inputFrom: '单证校验差异',
      input: '原产地证FORM E延迟原因及客户方案确认',
      output: '走「非优惠税率先行申报/担保后补」而不卡死报关',
      system: '统一单证中心',
      risk: isPartial ? '缺可后补单证时，支持客户选择等待补证、非优惠先报或担保放行。' : ''
    }),
    nd({
      id: 'im_e2',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 700,
      y: 172,
      title: '确认M/HBL及放货方式',
      subtitle: '电放+MBL直换',
      timeLabel: '实 12-14 09:40',
      status: 'done',
      role: '换单操作',
      prereqs: isPartial ? ['im_e1', 'im_e1_miss'] : ['im_e1'],
      inputFrom: '客户/船代',
      input: 'MBL与HBL签发关系 + 正本/电放/SWB方式',
      output: '确定实际换单签发路径（不写死二级代理再换船东）',
      system: '高新货代系统'
    }),
    nd({
      id: 'im_e3a',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 865,
      y: 172,
      title: '电放/SWB放货核实',
      subtitle: '电放指令已核对',
      timeLabel: '实 12-14 14:20',
      status: 'done',
      role: '换单操作',
      prereqs: ['im_e2'],
      inputFrom: '船公司/代理',
      input: '电放保函或电子放货状态查询',
      output: '确认船司侧电放生效状态',
      system: '船代协同平台'
    }),
    nd({
      id: 'im_e3b',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 865,
      y: 250,
      title: '正本提单背书交单',
      subtitle: '备选支线(本单走电放)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '单证+换单',
      prereqs: ['im_e2'],
      inputFrom: '客户正本提单',
      input: '收正本提单、查收货人背书并快递/柜台交单',
      output: '完成正本回收交接核验',
      system: '线下交单 / 船代'
    }),
    nd({
      id: 'im_e4',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 1045,
      y: 172,
      title: '获取船代费用账单',
      subtitle: isPre ? '提前核费预审中' : '港杂账单已核',
      timeLabel: isPre ? '实 12-15 09:00' : '实 12-15 15:20',
      status: 'done',
      role: '换单操作',
      prereqs: ['im_e3a', 'im_tm_an'],
      prereqMeta: {
        im_tm_an: { kind: 'conditional', reason: '顶部时间锚点「AN到货通知」到达后核对船代港杂账单；部分船司允许到港前核费' }
      },
      inputFrom: '船代平台 + AN时间点',
      input: '换单费、港杂、THC等账单（AI核对费率防重）',
      output: '确认船代应付金额',
      system: '船代平台 + 费用核对'
    }),
    nd({
      id: 'im_e5',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 1195,
      y: 172,
      title: '结费/授信提换单',
      subtitle: isPre ? '预审中·待船到港' : '已结费提交换单',
      timeLabel: isPre ? '处理中 12-15' : '实 12-16 09:30',
      status: isPre ? 'in_progress' : 'done',
      role: '换单+财务',
      prereqs: ['im_e4'],
      inputFrom: '财务付款/授信',
      input: '水单凭证或月结授信确认 + 换单委托',
      output: isPre ? '完成费用预审，依船司规则等待正式签发' : '向船代正式发起换单申请',
      system: '船代平台 + 银企支付',
      risk: '[待业务确认] 各船司允许未到港提前正式换单的范围。'
    }),
    nd({
      id: 'im_e6',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 1340,
      y: 172,
      title: '船代审核签发 D/O',
      subtitle: isPre ? '待到港签D/O' : 'D/O 已签发',
      timeLabel: isPre ? '待前置' : '实 12-16 11:00',
      status: isPre ? 'pending' : 'done',
      role: '船代',
      prereqs: ['im_e5'],
      inputFrom: '船代审核',
      input: '电子/纸质D/O提货单（记有效期与延期规则）',
      output: '取得D/O凭证（D/O ≠ 海关放行，也不等同可提箱）',
      system: '船代平台'
    }),
    nd({
      id: 'im_e7',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 1475,
      y: 172,
      title: '船方放货确认',
      subtitle: isPre ? '待放货授权' : '船方已放货',
      timeLabel: isPre ? '待前置' : '实 12-16 13:20',
      status: isPre ? 'pending' : 'done',
      role: '换单操作',
      prereqs: ['im_e6'],
      inputFrom: '船公司/港口',
      input: '电子放货授权报文',
      output: '点亮逐箱门禁「② 船方放货」',
      system: '海港/船司平台'
    }),
    nd({
      id: 'im_e8',
      lane: 'exchange',
      laneName: '单证与换单',
      x: 1610,
      y: 172,
      title: '获取单箱EIR提箱码',
      subtitle: isPre ? '未取提箱码' : `${boxTotal}/${boxTotal} 箱码就绪`,
      timeLabel: isPre ? '待前置' : '实 12-16 15:10',
      status: isPre ? 'pending' : 'done',
      role: '港区操作',
      prereqs: ['im_e7'],
      inputFrom: '宁波易港通',
      input: '设备使用授权EIR + 多页提箱二维码PDF',
      output: 'AI拆码按箱绑定，点亮「④ 设备EIR」「⑤ 港区无限制」',
      system: '宁波易港通 + AI拆码',
      risk: '[待业务确认] 易港通二维码类型(C-08)及有效期内延期/撤销规则。'
    })
  ]

  const cusNodes: FlowLaneNode[] = [
    nd({
      id: 'im_c0',
      lane: 'customs',
      laneName: '报关报检',
      x: 510,
      y: 334,
      title: '归类HS与申报要素',
      subtitle: 'AI预归类·人工拍板',
      timeLabel: '实 12-13 17:00',
      status: 'done',
      role: '报关员',
      prereqs: ['im_root', 'im_e1'],
      prereqMeta: {
        im_e1: { kind: 'hard', reason: '贸易发票/箱单交叉核清后，才能核实商品HS编码与申报要素' }
      },
      inputFrom: '单证池 + AI草稿',
      input: '货物品名、规格型号、材质、税则号与原产地规则',
      output: '确定报关商品归类与要素（含优惠/非优惠税率判定）',
      system: '货代关务台 + AI归类建议'
    }),
    nd({
      id: 'im_c1',
      lane: 'customs',
      laneName: '报关报检',
      x: 660,
      y: 334,
      title: '监管条件与许可证审核',
      subtitle: isBond ? '公用保税账册核对' : '检验检疫要求已核',
      timeLabel: '实 12-14 10:30',
      status: 'done',
      role: '报关员',
      prereqs: ['im_c0'],
      inputFrom: 'HS监管条件',
      input: '3C/两用物项/动植检/入境检验检疫条件校验',
      output: '明确是否涉检验检疫(CIQ)及所需许可证件',
      system: '单一窗口规则库'
    }),
    nd({
      id: 'im_c2',
      lane: 'customs',
      laneName: '报关报检',
      x: 815,
      y: 334,
      title: '原始舱单与电子委托',
      subtitle: '已匹配·电子委托完成',
      timeLabel: '实 12-14 14:00',
      status: 'done',
      role: '报关员',
      prereqs: ['im_c1'],
      inputFrom: '单一窗口 + 客户',
      input: '原始舱单件重箱号核对 + 客户网签代理报关电子委托',
      output: '完成申报合规前置（舱单任务不统一命名为24h核对）',
      system: '中国国际贸易单一窗口',
      risk: '硬逻辑：电子委托未完成、原始舱单未匹配前，严禁进入正式申报。'
    }),
    nd({
      id: 'im_c3',
      lane: 'customs',
      laneName: '报关报检',
      x: 965,
      y: 334,
      title: isBond ? '保税核注与报关申报' : (isPre ? '在途提前申报发送' : '复核与正式申报发送'),
      subtitle: isPre ? '提前申报已受理' : (isPartial ? '拆2票报关单申报' : '已正式申报'),
      timeLabel: isPre ? '实 12-15 09:20' : '实 12-15 16:30',
      status: 'done',
      role: '报关员',
      prereqs: ['im_c2'],
      inputFrom: '单证池 + 报关草单',
      input: '选择提前/正常/两步申报模式，人工确认发送海关',
      output: isBond ? '公用保税仓核注清单与核放单已发' : '取得海关接收申报回执',
      system: isBond ? '金关二期保税系统' : '单一窗口（人工拍板发送）',
      risk: isBond ? '[待业务确认] 公用保税仓/BLC/综保区何时必须缴保证金及8号章规则。' : '不将船实际到港或换单完成设为统一前置，在途可提前申报。'
    }),
    nd({
      id: 'im_c4',
      lane: 'customs',
      laneName: '报关报检',
      x: 1115,
      y: 334,
      title: '海关审单',
      subtitle: isPre ? '提前单待进境触发' : '审单通过·待下步',
      timeLabel: isPre ? '处理中 12-15' : '实 12-16 09:50',
      status: isPre ? 'in_progress' : 'done',
      role: '海关系统',
      prereqs: ['im_c3'],
      inputFrom: '单一窗口回执',
      input: '海关专业审单 / 审价 / 归类指令',
      output: '分支判别：正常核税放行 / 退单重报 / 查验 / 涉检',
      system: '单一窗口'
    }),
    nd({
      id: 'im_c4_ret',
      lane: 'customs',
      laneName: '报关报检',
      x: 1215,
      y: 410,
      title: '退单修改及重报',
      subtitle: '备选支线(本单未发生)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '报关员',
      prereqs: ['im_c4'],
      inputFrom: '海关退单回执',
      input: '退单原因定位（申报要素/件重/规格不符）及改单重发',
      output: '修正后重新提交海关审单',
      system: '单一窗口'
    }),
    nd({
      id: 'im_c5',
      lane: 'customs',
      laneName: '报关报检',
      x: 1330,
      y: 334,
      title: isBond ? '保税免税核对/担保' : '税款核定与缴税',
      subtitle: isPre ? '待进境后核税' : (isPartial ? '第1票(箱1~4)税放' : '电子税款已缴'),
      timeLabel: isPre ? '待进境' : '实 12-16 12:30',
      status: isPre ? 'waiting' : 'done',
      role: '报关+财务',
      prereqs: ['im_c4', 'im_tm_entry'],
      prereqMeta: {
        im_tm_entry: { kind: 'conditional', reason: '顶部口岸锚点「申报进境」到达后方触发核税、查验与放行（支持在途提前报关）' }
      },
      inputFrom: '单一窗口税单 + 进境锚点',
      input: '核定关税/增值税或担保保函（代垫税款与收入分记）',
      output: '完成税费缴纳回执',
      system: '单一窗口 + 银企直连'
    }),
    nd({
      id: 'im_c5_ins',
      lane: 'customs',
      laneName: '报关报检',
      x: 1415,
      y: 410,
      title: '海关查验(预约移箱)',
      subtitle: isPartial ? '箱5查验中·不阻箱1~4' : '未触发(无查验)',
      timeLabel: isPartial ? '查验中 12-18' : '未触发',
      status: isPartial ? 'blocked' : 'untriggered',
      role: '现场查验员',
      prereqs: ['im_c4'],
      inputFrom: '第2票查验指令',
      input: '查验预约 + 通知场站移箱开箱 + AI整理查验资料',
      output: isPartial ? '箱5处于查验隔离，绝不阻断已放行箱1~4' : '无',
      system: '查验场站 + 异常中心',
      risk: isPartial ? '海关查验与检验检疫(CIQ)分开管理；仅阻断受查验关联箱。' : ''
    }),
    nd({
      id: 'im_c5_ciq',
      lane: 'customs',
      laneName: '报关报检',
      x: 1540,
      y: 410,
      title: '检验检疫(CIQ取样)',
      subtitle: '备选支线(非本单必经)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '报关+商检',
      prereqs: ['im_c4'],
      inputFrom: 'CIQ 监管指令',
      input: '口岸抽样送检、检疫消杀或补充监管证明',
      output: '取得检验检疫放行指令（独立于海关人工查验）',
      system: '单一窗口 CIQ'
    }),
    nd({
      id: 'im_c6',
      lane: 'customs',
      laneName: '报关报检',
      x: 1635,
      y: 334,
      title: '取得海关放行回执',
      subtitle: isPre ? '待到港放行' : (isPartial ? '4/5 箱放行(#01)' : '整票海关放行'),
      timeLabel: isPre ? '预 12-17 19:00' : (isPartial ? '部分 12-16' : '实 12-16 15:40'),
      status: isPre ? 'pending' : (isPartial ? 'in_progress' : 'done'),
      role: '报关员',
      prereqs: isPartial ? ['im_c5', 'im_c5_ins'] : ['im_c5'],
      inputFrom: '单一窗口',
      input: '各报关单放行电子回执 + 后续结关跟踪',
      output: isPartial ? '箱1~4点亮门禁「③ 海关放行」，箱5待查验完结' : '全票点亮门禁「③ 海关放行」（放行≠结关）',
      system: '单一窗口'
    })
  ]

  const gateChecklist = isPre
    ? [
        { label: '卸船', value: `0/${boxTotal}`, status: 'missing' as const },
        { label: '放货', value: '待D/O', status: 'missing' as const },
        { label: '放行', value: '已预申', status: 'partial' as const },
        { label: 'EIR', value: '未取', status: 'missing' as const },
        { label: '港限', value: '无', status: 'ok' as const }
      ]
    : isPartial
      ? [
          { label: '卸船', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '放货', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '放行', value: `${Math.max(1, boxTotal - 1)}/${boxTotal}`, status: 'partial' as const },
          { label: 'EIR', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '港限', value: '无', status: 'ok' as const }
        ]
      : [
          { label: '卸船', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '放货', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '放行', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: 'EIR', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
          { label: '港限', value: '无', status: 'ok' as const }
        ]

  const gateNode = nd({
    id: 'im_gate',
    lane: 'trunk',
    laneName: '门禁与外部交付',
    x: 1735,
    y: 244,
    isGate: true,
    title: '提箱 5 条件门禁',
    subtitle: isPre ? `0/${boxTotal} 待到港` : (isPartial ? `${boxTotal - 1}/${boxTotal} 可提 · 1箱阻断` : '全箱可提'),
    timeLabel: isPre ? '待到港' : '按箱放行',
    status: isPre ? 'pending' : (isPartial ? 'in_progress' : 'done'),
    role: '系统门禁引擎',
    prereqs: ['im_tm_unload', 'im_e8', 'im_c6'],
    inputFrom: '两线+卸船时间点合流',
    input: '逐箱核验：已卸船 + 船方放货 + 海关放行 + EIR授权 + 港区无限制',
    output: isPartial ? '已放行箱立刻解锁下游委托；查验箱隔离等待查验放行' : '逐箱触发下游交付分支（外部委托 vs 客户自提）',
    system: '高新货代门禁引擎'
  })

  const doneRule = overrides?.serviceRule || (
    isAgency
      ? '签出D/O与单箱提箱码及放行回执即办结（客户自负还空与超期）'
      : isBond
        ? '保税仓签收及一线核放销账完成'
        : '全套交付（TMS提重入仓回执+还空EIR，不因财务月结阻塞）'
  )

  const trunkNodes: FlowLaneNode[] = [
    nd({
      id: 'im_t1',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 1885,
      y: 244,
      title: '下发TMS/WMS外部委托',
      subtitle: isAgency ? '未触发(客户自提)' : (isPre ? '已预生成委托' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已下发` : '已发委托')),
      timeLabel: isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-16 16:00'),
      status: isAgency ? 'untriggered' : (isPre ? 'pending' : (isPartial ? 'in_progress' : 'done')),
      role: '货代操作(发委)',
      prereqs: ['im_gate'],
      inputFrom: '可提箱清单',
      input: '向高新TMS发提重/还空委托，向高新WMS发入仓收货预告',
      output: '移交外部执行（拆箱/理货/排车全在WMS/TMS完成，货代不重造）',
      system: '高新货代 -> TMS / WMS'
    }),
    nd({
      id: 'im_t2',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 2025,
      y: 244,
      title: '回传重箱出港 EIR',
      subtitle: isAgency ? '未触发(客户自提)' : (isPre ? '待提箱出场' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已出港` : `${boxTotal}/${boxTotal} 箱已出港`)),
      timeLabel: isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-17 09:10'),
      status: isAgency ? 'untriggered' : (isPre ? 'pending' : (isPartial ? 'in_progress' : 'done')),
      role: 'TMS回传',
      prereqs: ['im_t1'],
      inputFrom: '高新TMS',
      input: '司机进港提箱与闸口重箱出场 EIR 实绩时间',
      output: '止算码头堆存费（Demurrage按实出闸时间核对）',
      system: '高新TMS -> 货代'
    }),
    nd({
      id: 'im_t3',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 2165,
      y: 244,
      title: isBond ? '回传保税签收/核放' : '回传签收POD/入仓',
      subtitle: isAgency ? '未触发(客户自提)' : (isPre ? '待送达签收' : (isPartial ? `${boxTotal - 1}/${boxTotal} 箱已签收` : `${boxTotal}/${boxTotal} 已签收`)),
      timeLabel: isAgency ? '未触发' : (isPre ? '预 12-18' : '实 12-17 15:20'),
      status: isAgency ? 'untriggered' : (isPre ? 'pending' : (isPartial ? 'in_progress' : 'done')),
      role: 'WMS/TMS回传',
      prereqs: ['im_t2'],
      parties: isBond ? ['wms', 'tms', 'customer', 'customs'] : ['wms', 'tms', 'customer'],
      inputFrom: '高新WMS / 客户签收',
      input: '入仓签收单或客户工厂直送POD（WMS实收与保税底账核扣分离）',
      output: '更新货代物流交付里程碑（具体拆箱与库内理货归WMS）',
      system: 'WMS / TMS -> 货代'
    }),
    nd({
      id: 'im_t4_dmg',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 2235,
      y: 332,
      title: '箱损/修洗箱争议处理',
      subtitle: '备选支线(本单无损)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '调度+异常结算',
      prereqs: ['im_t3'],
      inputFrom: '堆场验箱反馈',
      input: '3件套破损照片、修洗箱批单、判责（高新/车队/客户）',
      output: '确认额外修洗箱费用归属后再关闭异常',
      system: '异常中心 + 费用台账',
      risk: '[待业务确认] 修箱3件套照标准与额外箱损判责。'
    }),
    nd({
      id: 'im_t4',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 2300,
      y: 244,
      title: '空箱还场与还空 EIR',
      subtitle: isAgency ? '未触发(客户自提)' : (isPre ? `0/${boxTotal} 待还` : (isPartial ? '3/5 已还空' : `${boxTotal}/${boxTotal} 已还空`)),
      timeLabel: isAgency ? '未触发' : (isPre ? '预 12-20' : (isPartial ? '处理中 12-18' : '实 12-17 17:40')),
      status: isAgency ? 'untriggered' : (isPre ? 'pending' : (isPartial ? 'in_progress' : 'done')),
      role: 'TMS回传',
      prereqs: ['im_t3'],
      inputFrom: '堆场 + TMS',
      input: '还空预约与有效还空交接单 EIR 回执',
      output: '止算船司超期用箱费 Detention（触发押箱费核退条件）',
      system: '高新TMS + 堆场反馈'
    }),
    nd({
      id: 'im_t_self',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 1960,
      y: 410,
      title: '交付提箱码·客户自提',
      subtitle: isAgency ? 'D/O与箱码已交客户' : '备选支线(全套走委托)',
      timeLabel: isAgency ? '实 12-17 09:30' : '未触发',
      status: isAgency ? 'done' : 'untriggered',
      role: '进口客服',
      prereqs: ['im_gate'],
      inputFrom: '放货与放行凭证',
      input: '向客户交付D/O、单箱提箱码及放行回执（不建TMS/WMS委托）',
      output: '由客户自行提空/还空并明确超期滞箱责任归属',
      system: '客户门户 / 微信通知'
    }),
    nd({
      id: 'im_done',
      lane: 'trunk',
      laneName: '门禁与外部交付',
      x: 2405,
      y: 244,
      title: '作业办结',
      subtitle: isAgency ? '已按自提办结' : (isPre ? '待交付办结' : (isPartial ? '待箱5放行还空' : '已满足办结')),
      timeLabel: isAgency ? '实 12-17 10:00' : (isPre ? '预 12-21' : (isPartial ? '进行中' : '实 12-18 09:00')),
      status: isAgency || isBond ? 'done' : 'pending',
      role: '系统自动判定',
      prereqs: [isAgency ? 'im_t_self' : 'im_t4'],
      inputFrom: '委托交付包',
      input: doneRule,
      output: '作业办结与财务对账/退押独立推进（欠款或押金未退不阻塞作业办结）',
      system: '高新货代系统'
    })
  ]

  const graph: FlowLaneGraphData = {
    viewWidth: 2480,
    viewHeight: 495,
    timeline: {
      startDate: '2026-12-09',
      endDate: '2027-01-03',
      currentDate: isPre ? '2026-12-15' : (isPartial ? '2026-12-18' : '2026-12-20'),
      defaultScale: 'day'
    },
    root,
    timeMarkers,
    parties: PARTIES,
    stages: [
      { name: '① 接单', x1: 0, x2: 136 },
      { name: '② 单证核对与在途预申', x1: 136, x2: 1005 },
      { name: '③ 换单与报关放行', x1: 1005, x2: 1680 },
      { name: isAgency ? '④ 门禁与自提交付' : '④ 门禁与外部交付', x1: 1680, x2: 2350 },
      { name: '⑤ 办结', x1: 2350, x2: 2480 }
    ],
    lanes: [
      { id: 'exchange', name: '单证与换单', color: '#2563eb', y: 172, nodes: exNodes },
      { id: 'customs', name: '报关报检', color: '#0d9488', y: 334, nodes: cusNodes }
    ],
    gateNode,
    gateChecklist,
    gateCardTitle: '合流前逐箱 5 条件直览（点击定位财务/状态）',
    trunkNodes,
    extraNodes: [],
    edges: [
      ['im_root', 'im_e0'], ['im_e0', 'im_e1'], ['im_e1', 'im_e2'],
      ['im_e1', 'im_e1_miss'], ['im_e1_miss', 'im_e2'],
      ['im_e2', 'im_e3a'], ['im_e3a', 'im_e4'],
      ['im_e2', 'im_e3b'], ['im_e3b', 'im_e4'],
      ['im_e4', 'im_e5'], ['im_e5', 'im_e6'], ['im_e6', 'im_e7'], ['im_e7', 'im_e8'], ['im_e8', 'im_gate'],
      ['im_root', 'im_c0'], ['im_c0', 'im_c1'], ['im_c1', 'im_c2'], ['im_c2', 'im_c3'], ['im_c3', 'im_c4'],
      ['im_c4', 'im_c5'], ['im_c4', 'im_c4_ret'], ['im_c4_ret', 'im_c5'],
      ['im_c5', 'im_c6'], ['im_c4', 'im_c5_ins'], ['im_c5_ins', 'im_c6'],
      ['im_c4', 'im_c5_ciq'], ['im_c5_ciq', 'im_c6'], ['im_c6', 'im_gate'],
      ['im_gate', 'im_t1'], ['im_t1', 'im_t2'], ['im_t2', 'im_t3'], ['im_t3', 'im_t4'], ['im_t4', 'im_done'],
      ['im_t3', 'im_t4_dmg'], ['im_t4_dmg', 'im_t4'],
      ['im_gate', 'im_t_self'], ['im_t_self', 'im_done']
    ],
    crossLinks: [
      { from: 'im_e1', to: 'im_c0', kind: 'hard', label: '单证核清→归类申报' }
    ]
  }

  return applyDynamicStatusOverride(graph, overrides)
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

  const root = nd({
    id: 'ex_root',
    lane: 'root',
    laneName: '入口',
    x: 72,
    y: 390,
    title: '出口接单与启动',
    subtitle: isSelf ? '仅订舱+报关' : (isFacPre ? '工厂产装' : '外部装柜委托'),
    timeLabel: '12-13 10:00',
    status: 'done',
    role: '出口客服',
    inputFrom: '客户',
    input: '出口订舱委托书 + 贸易条款与服务范围',
    output: '建立主单后分出 4 条纯业务泳道（5大截点与船期提醒挂载顶部时间轴）',
    system: '高新货代系统（AI识邮件）'
  })

  const timeMarkers: FlowTimeMarker[] = [
    tm({
      id: 'ex_tm_so',
      kind: 'schedule',
      level: 1,
      x: 745,
      title: 'SO 五截点锁定',
      timeLabel: '实 12-14 11:20',
      status: 'done',
      targets: ['ex_b3', 'ex_c1'],
      parties: ['carrier'],
      input: '船公司 SO 放舱确认回传：Booking No、ETD 与 5 大截止时间基线',
      output: '锁定顶部截点标尺时间与改船联动重算基准',
      system: '船司官网 + AI识SO'
    }),
    tm({
      id: 'ex_rm_si',
      kind: 'reminder',
      level: 2,
      x: 955,
      title: '截SI前24h·催毛重',
      timeLabel: '实 12-15 12:00',
      status: 'done',
      targets: ['ex_g2', 'ex_d2'],
      input: '触发规则：距截 SI ≤ 24h',
      output: '提醒督促WMS/TMS/客户回传实装箱号、铅封号与毛重底数',
      system: '预警规则引擎'
    }),
    tm({
      id: 'ex_tm_csi',
      kind: 'deadline',
      level: 1,
      x: 1125,
      title: '截 SI 截止',
      timeLabel: isSelf ? '限 12-16 16:00' : (isFacPre ? '限 12-16 17:00' : '限 12-16 12:00'),
      status: 'done',
      targets: ['ex_d2', 'ex_d5'],
      parties: ['carrier'],
      input: '船司规定提交提单补料 SI 的最晚截止时间',
      output: '倒逼补料核对按时提交，防止漏发致延迟出单',
      system: '船司截点日历'
    }),
    tm({
      id: 'ex_rm_port',
      kind: 'reminder',
      level: 2,
      x: 1235,
      title: '截港前12h·核进港运抵',
      timeLabel: isFacPre ? '已触发·箱2缺VGM' : '实 12-16 08:00',
      status: isFacPre ? 'in_progress' : 'done',
      targets: ['ex_g4', 'ex_c4'],
      input: '触发规则：距截港 ≤ 12h（提前排查进港与运抵报文差异）',
      output: '防「已进港未运抵」卡关；督促重箱如期入闸',
      system: '预警规则引擎'
    }),
    tm({
      id: 'ex_tm_cvgm',
      kind: 'deadline',
      level: 1,
      x: 1340,
      title: '截 VGM 截止',
      timeLabel: isFacPre ? '临近 12-16 18:00' : '限 12-16 17:00',
      status: isFacPre ? 'in_progress' : 'done',
      targets: ['ex_d3', 'ex_d4'],
      parties: ['carrier', 'port'],
      input: 'SOLAS 与码头规定的逐箱核实总重 VGM 截止时间',
      output: isFacPre ? '箱2 VGM 已交待接收，超时未收将直接阻断装船' : '全部集装箱在截点前完成 VGM 接收',
      system: '船司 / 易港通截点'
    }),
    tm({
      id: 'ex_tm_cport',
      kind: 'deadline',
      level: 2,
      x: 1450,
      title: '截港/重箱截进',
      timeLabel: isFacPre ? '限 12-17 12:00' : '限 12-16 20:00',
      status: 'done',
      targets: ['ex_g4'],
      parties: ['port'],
      input: '码头开港至重箱最晚进港截闸时间',
      output: '校验全箱重箱进港是否如期入场并推送运抵',
      system: '宁波港截点同步'
    }),
    tm({
      id: 'ex_rl_cus',
      kind: 'redline',
      level: 1,
      x: 1525,
      title: '截关前6h·防甩柜',
      timeLabel: isFacPre ? '预警 12-17 10:00' : (isRoll ? '箱2已超截甩柜' : '12-17 04:00'),
      status: isRoll || isFacPre ? 'blocked' : 'done',
      targets: ['ex_c5', 'ex_gate', 'ex_roll_br'],
      parties: ['carrier', 'customs'],
      input: '红线规则：距截关 ≤ 6h 仍有未放行或未收VGM箱',
      output: isRoll ? '箱2触发甩柜改配017E分支；箱1保持原航次016E不动' : '守住截关前全箱海关放行与配载绿灯',
      system: '预警规则引擎 + 异常中心'
    }),
    tm({
      id: 'ex_tm_ccus',
      kind: 'deadline',
      level: 2,
      x: 1640,
      title: '截关/截放行',
      timeLabel: isFacPre ? '限 12-17 16:00' : '限 12-17 10:00',
      status: isFacPre ? 'in_progress' : 'done',
      targets: ['ex_c5', 'ex_gate'],
      parties: ['customs', 'port'],
      input: '海关放行回执传回码头的最晚截止时间',
      output: isFacPre ? '箱2提前申报待运抵放行，逼近截关时点' : '全票在截关前获得海关放行与配载放行资格',
      system: '单一窗口 + 码头配载'
    }),
    tm({
      id: 'ex_tm_etd',
      kind: 'schedule',
      level: 1,
      x: 1765,
      title: 'ETD 预计开船',
      timeLabel: isRoll ? '016E:12-18 22:00' : (isFacPre ? `预 ${overrides?.etdDate?.slice(5) || '12-18'} 22:00` : `实基准 ${overrides?.etdDate?.slice(5) || '12-17'} 15:00`),
      status: isFacPre ? 'pending' : 'done',
      targets: ['ex_t1'],
      parties: ['carrier'],
      input: '当前有效航次预计离泊开航时间 ETD（甩柜箱2同步记新航次017E ETD）',
      output: '驱动码头配载计划核对（满足装船条件≠必然装船）',
      system: '船司动态 / 航运数据'
    }),
    tm({
      id: 'ex_tm_atd',
      kind: 'schedule',
      level: 2,
      x: 1935,
      title: 'ATD 实际离港',
      timeLabel: isRoll ? '实 12-18 23:00' : (isFacPre ? '预 12-18 22:00' : '实 12-17 15:30'),
      status: isFacPre ? 'pending' : 'done',
      targets: ['ex_t3', 'ex_t4'],
      parties: ['carrier', 'port'],
      input: '海港与船司实际离泊开航报文 ATD',
      output: '支撑洁净舱单核销结关；正式提单签发按承运人规则不与ATD死绑',
      system: '海港EDI + 船司动态'
    }),
    tm({
      id: 'ex_rm_bl',
      kind: 'reminder',
      level: 1,
      x: 2110,
      title: 'ATD后24h·盯提单结关',
      timeLabel: isSelf ? '已核销结关' : (isWh ? '待结关跟踪' : '预 12-19'),
      status: isSelf ? 'done' : 'waiting',
      targets: ['ex_t3', 'ex_t4'],
      input: '触发规则：实际离港 ATD 后 24h',
      output: '分别催办正式提单签发交付与出口退税结关状态核对',
      system: '预警规则引擎'
    })
  ]

  const bkgNodes: FlowLaneNode[] = [
    nd({
      id: 'ex_b0',
      lane: 'booking',
      laneName: '订舱管理',
      x: 308,
      y: 154,
      title: '审核委托与货品属性',
      subtitle: '品名/危险品已核',
      timeLabel: '实 12-13 11:20',
      status: 'done',
      role: '出口客服',
      prereqs: ['ex_root'],
      inputFrom: '客户',
      input: '箱型箱量、起运/目的港、普货/冷危/超重属性确认',
      output: '锁定可订舱货物属性与服务范围',
      system: '高新货代系统'
    }),
    nd({
      id: 'ex_b1',
      lane: 'booking',
      laneName: '订舱管理',
      x: 448,
      y: 154,
      title: '查船期运价与报价',
      subtitle: '已确认客户报价',
      timeLabel: '实 12-13 15:00',
      status: 'done',
      role: '航线/销售',
      prereqs: ['ex_b0'],
      inputFrom: '船司运价/船期',
      input: '匹配目标航次、运价有效期与舱位状态',
      output: '取得客户报价确认，允许提交订舱',
      system: '航运数据 / 报价台'
    }),
    nd({
      id: 'ex_b2',
      lane: 'booking',
      laneName: '订舱管理',
      x: 588,
      y: 154,
      title: '提交订舱与船司审核',
      subtitle: '已提交申请',
      timeLabel: '实 12-13 17:40',
      status: 'done',
      role: '订舱操作',
      prereqs: ['ex_b1'],
      inputFrom: '客户委托确认',
      input: '向船公司或订舱代理发送订舱申请',
      output: '等待船司审核放舱（或触发补料/改船分支）',
      system: '船司官网 / DCSA Booking'
    }),
    nd({
      id: 'ex_b2_chg',
      lane: 'booking',
      laneName: '订舱管理',
      x: 658,
      y: 222,
      title: '补料/拒单/改船航次',
      subtitle: '备选支线(一次放舱)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '订舱+客服',
      prereqs: ['ex_b2'],
      inputFrom: '船司拒绝/减箱反馈',
      input: '舱位不足、运价变动、增减箱、改船名航次重报',
      output: '更新新航次并自动刷新顶部五截点标尺',
      system: '船司官网 + 异常中心'
    }),
    nd({
      id: 'ex_b3',
      lane: 'booking',
      laneName: '订舱管理',
      x: 745,
      y: 154,
      title: '确认SO并锁定截点',
      subtitle: isRoll ? '箱2改配017E·原SO有效' : 'SO已放舱·录5截点',
      timeLabel: '实 12-14 11:20',
      status: 'done',
      role: '订舱操作',
      prereqs: ['ex_b2'],
      inputFrom: '船司SO放舱单',
      input: 'Booking No + 截SI/VGM/港/关/放行5大截点',
      output: '跨线解锁「箱货提空委托」与「预配舱单」，点亮门禁「① 订舱有效」',
      system: '船司官网 + AI识SO'
    })
  ]

  const cargoNodes: FlowLaneNode[] = [
    nd({
      id: 'ex_g0',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 835,
      y: 308,
      title: '发提空/装柜外部委托',
      subtitle: isSelf ? '未触发(客户自送)' : '已发TMS/WMS委托',
      timeLabel: isSelf ? '未触发' : '实 12-14 15:00',
      status: isSelf ? 'untriggered' : 'done',
      role: '货代操作(发委)',
      prereqs: ['ex_b3'],
      prereqMeta: { ex_b3: { kind: 'hard', reason: '取得SO放箱授权后，才能向TMS/WMS发提空与装柜外部委托' } },
      inputFrom: 'SO放箱授权',
      input: '将提空授权与装柜要求委派至高新TMS/WMS执行',
      output: '外部执行派车/装柜（具体装柜理货作业归WMS/TMS）',
      system: '高新货代 -> TMS / WMS'
    }),
    nd({
      id: 'ex_g1',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 965,
      y: 308,
      title: '回传空箱 EIR',
      subtitle: isSelf ? '未触发(客户自送)' : `${boxTotal}/${boxTotal} 箱已提空`,
      timeLabel: isSelf ? '未触发' : '实 12-15 09:40',
      status: isSelf ? 'untriggered' : 'done',
      role: 'TMS回传',
      prereqs: ['ex_g0'],
      inputFrom: '高新TMS',
      input: '堆场提空时间、箱况检查结果与空箱EIR交接回执',
      output: '起算出口用箱免费期并登记原始箱号',
      system: '易港通 + 高新TMS'
    }),
    nd({
      id: 'ex_g1_chg',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 1035,
      y: 376,
      title: '箱损换箱/换铅封',
      subtitle: '备选支线(箱况正常)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '调度+异常',
      prereqs: ['ex_g1'],
      inputFrom: '堆场/查验换封',
      input: '坏箱退换新箱号、超重重装或查验后更换铅封',
      output: '保留新旧箱封号历史并联动SI/预录修改',
      system: '异常中心 + 单证池'
    }),
    nd({
      id: 'ex_g2',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 1110,
      y: 308,
      title: '回传实装箱封与毛重',
      subtitle: isSelf ? '未触发(客户自送)' : '实装毛重已收',
      timeLabel: isSelf ? '未触发' : '实 12-15 17:30',
      status: isSelf ? 'untriggered' : 'done',
      role: 'WMS/TMS回传',
      prereqs: ['ex_g1'],
      inputFrom: isFacPre ? 'TMS工厂回传' : '高新WMS回传',
      input: '实装件重、铅封号、核实皮重+货物系固毛重底数',
      output: '跨线触发准确 SI 补料与逐箱 VGM 计算（内部装柜归WMS）',
      system: 'WMS / TMS -> 货代'
    }),
    nd({
      id: 'ex_g_self',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 875,
      y: 376,
      title: '客户自提装柜反馈箱封',
      subtitle: isSelf ? '已收客户箱封毛重' : '备选支线(非自送)',
      timeLabel: isSelf ? '实 12-16 14:00' : '未触发',
      status: isSelf ? 'done' : 'untriggered',
      role: '客户(跟踪)',
      prereqs: ['ex_b3'],
      prereqMeta: { ex_b3: { kind: 'hard', reason: '客户持SO自提空箱装柜后反馈真实箱封毛重' } },
      inputFrom: '客户',
      input: '客户自提空装柜后回传箱号、铅封号与实称毛重',
      output: '不派内部TMS/WMS，直接供给VGM与进港预录',
      system: '外部协同节点'
    }),
    nd({
      id: 'ex_g3',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 1245,
      y: 308,
      title: '港区预录与进港预约',
      subtitle: '已过预录核对',
      timeLabel: isSelf ? '实 12-16 17:00' : '实 12-16 09:00',
      status: 'done',
      role: '港区操作',
      prereqs: [isSelf ? 'ex_g_self' : 'ex_g2'],
      inputFrom: '实装箱封号',
      input: '向易港通发送港区预录（检验箱封号与超重规则）',
      output: '获取重箱进港预约号（异常预录则阻断进港）',
      system: '宁波易港通'
    }),
    nd({
      id: 'ex_g4',
      lane: 'cargo',
      laneName: '箱货与进港',
      x: 1375,
      y: 308,
      title: '重箱实际进港回执',
      subtitle: isFacPre ? `${boxTotal}/${boxTotal} 已进港(待运抵)` : `${boxTotal}/${boxTotal} 已进港`,
      timeLabel: isFacPre ? '实 12-16 11:00' : (isSelf ? '实 12-17 08:30' : '实 12-16 13:20'),
      status: 'done',
      role: '港区+TMS',
      prereqs: ['ex_g3'],
      inputFrom: '码头闸口',
      input: '重箱实际通过港口卡口进场时间',
      output: '点亮门禁「② 重箱进港」并跨线触发海关运抵（进港≠运抵）',
      system: '海港EDI / 易港通'
    })
  ]

  const docNodes: FlowLaneNode[] = [
    nd({
      id: 'ex_d0',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 308,
      y: 468,
      title: '收集贸易单证(并行)',
      subtitle: '接单即与订舱同步',
      timeLabel: '实 12-13 13:00',
      status: 'done',
      role: '单证员',
      prereqs: ['ex_root'],
      inputFrom: '客户',
      input: '外贸合同、商业发票、装箱单及客户提单要求',
      output: '接单后立即准备单证，无需苦等SO放舱',
      system: '统一单证中心'
    }),
    nd({
      id: 'ex_d1',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 465,
      y: 468,
      title: '统一单证池AI核对',
      subtitle: '已生成可用版本池',
      timeLabel: '实 12-13 16:00',
      status: 'done',
      role: '单证+AI',
      prereqs: ['ex_d0'],
      inputFrom: '单证文件',
      input: 'AI校验合同/发票/箱单金额件重一致性',
      output: '沉淀供报关与SI共用的版本化单证对象（不重复传）',
      system: 'AI校验引擎 + 单证中心'
    }),
    nd({
      id: 'ex_d2',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1165,
      y: 468,
      title: '汇总实装与 SI 提交',
      subtitle: `${boxTotal}/${boxTotal} SI补料已提交`,
      timeLabel: isSelf ? '实 12-16 15:20' : '实 12-16 10:30',
      status: 'done',
      role: '单证操作',
      prereqs: ['ex_d1', isSelf ? 'ex_g_self' : 'ex_g2'],
      prereqMeta: {
        ex_g2: { kind: 'hard', reason: '须收到WMS/TMS回传实装箱封与毛重后方能提报准确SI' },
        ex_g_self: { kind: 'hard', reason: '须拿到客户反馈的箱封毛重后才能提报SI' }
      },
      inputFrom: '实装数据+单证池',
      input: '复核品名/唛头/收发通/箱封号与截SI时效',
      output: '向船司提交提单补料 SI 并分流至 VGM 与 Draft BL',
      system: '船司官网 / EDI'
    }),
    nd({
      id: 'ex_d3',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1305,
      y: 468,
      title: '逐箱 VGM 提交',
      subtitle: 'VGM已提交',
      timeLabel: isFacPre ? '实 12-16 13:00' : '实 12-16 14:40',
      status: 'done',
      role: '单证操作',
      prereqs: ['ex_d2'],
      inputFrom: '逐箱核实总重',
      input: '逐箱提交货物+包装+系固+皮重总重及核实方法',
      output: '等待船司/码头确认接收（已提交 ≠ 已接收）',
      system: '船司平台 / 易港通',
      risk: '红线：VGM已提交 ≠ 已被船司/码头接收确认。'
    }),
    nd({
      id: 'ex_d4_rej',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1380,
      y: 404,
      title: 'VGM 退回重报',
      subtitle: '备选支线(本单合规)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '单证操作',
      prereqs: ['ex_d3'],
      inputFrom: '船司退回报文',
      input: '超箱限、与闸口磅重偏差过大退回修改重提',
      output: '核对磅差后重新发送VGM',
      system: '船司官网 / 异常中心'
    }),
    nd({
      id: 'ex_d4',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1460,
      y: 468,
      title: 'VGM 接收确认',
      subtitle: isFacPre ? '1/2 已收 · 箱2待回执' : 'VGM 已接收',
      timeLabel: isFacPre ? '待反馈 12-16' : '实 12-16 16:20',
      status: isFacPre ? 'in_progress' : 'done',
      role: '港区+单证',
      prereqs: ['ex_d3'],
      inputFrom: '船司/码头回执',
      input: '逐箱 VGM 接收成功确认回执',
      output: isFacPre ? '箱1已收；箱2未接收直接阻断箱2装船条件' : '全箱点亮装船门禁「⑤ VGM已接收」',
      system: '海港EDI / 船司'
    }),
    nd({
      id: 'ex_d5',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1255,
      y: 536,
      title: 'Draft BL 草稿确认',
      subtitle: isWh ? '草稿已核对' : '草稿确认完成',
      timeLabel: isFacPre ? '实 12-16 14:00' : '实 12-17 10:30',
      status: 'done',
      role: '单证+客户',
      prereqs: ['ex_d2'],
      inputFrom: '船司提单草稿',
      input: '客户核对并签回 MBL/HBL 草稿（可在装船前完成）',
      output: '锁定提单版本，待实际装船后签发正式提单',
      system: '船司平台 + 客户确认'
    }),
    nd({
      id: 'ex_d5_mod',
      lane: 'docs',
      laneName: '单证与VGM',
      x: 1410,
      y: 536,
      title: '提单改单/拆并单',
      subtitle: '备选支线(草稿直过)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '单证+客服',
      prereqs: ['ex_d5'],
      inputFrom: '客户修改请求',
      input: '提单拆分/合并/重签，改单后须由客户重新确认',
      output: '保留所有提单修改历史版本与改单费账单',
      system: '统一单证中心'
    })
  ]

  const cusNodes: FlowLaneNode[] = [
    nd({
      id: 'ex_c0',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 588,
      y: 616,
      title: '出口归类与监管核查',
      subtitle: 'HS/要素/商检已核',
      timeLabel: '实 12-14 11:00',
      status: 'done',
      role: '报关员',
      prereqs: ['ex_root', 'ex_d1'],
      prereqMeta: { ex_d1: { kind: 'hard', reason: '贸易单证核对通过后即可并行启动出口商品归类，不等SO放舱' } },
      inputFrom: '单证池 + 规则库',
      input: '确定出口商品HS归类、申报要素及出口许可证/商检条件',
      output: '完成申报前合规准备',
      system: '货代关务台 + AI归类建议'
    }),
    nd({
      id: 'ex_c1',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 835,
      y: 616,
      title: '预配舱单与电子委托',
      subtitle: '已匹配·电子委托完成',
      timeLabel: '实 12-15 11:00',
      status: 'done',
      role: '报关员',
      prereqs: ['ex_c0', 'ex_b3'],
      prereqMeta: { ex_b3: { kind: 'hard', reason: '取得SO放舱Booking号与船名航次后方能匹配预配舱单' } },
      inputFrom: '单一窗口 + 客户',
      input: '查询预配舱单件重箱号 + 客户网签电子代理报关委托',
      output: '满足出口申报前全部授权与舱单条件',
      system: '中国国际贸易单一窗口'
    }),
    nd({
      id: 'ex_c2',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 990,
      y: 616,
      title: isFacPre ? '出口提前报关发送' : '出口制单复核申报',
      subtitle: isFacPre ? '进港前提前申报受理' : '已正式申报',
      timeLabel: isFacPre ? '实 12-15 15:40' : '实 12-16 14:30',
      status: 'done',
      role: '报关员',
      prereqs: ['ex_c1'],
      inputFrom: '单证池 + 归类要素',
      input: '人工复核报关单（不将重箱进港设为所有申报统一前置）',
      output: '取得海关受理申报回执',
      system: '单一窗口（人工确认发单）'
    }),
    nd({
      id: 'ex_c3',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 1140,
      y: 616,
      title: '海关审单',
      subtitle: isFacPre ? '已受理·待运抵放行' : '审单通过',
      timeLabel: isFacPre ? '处理中 12-16' : '实 12-16 15:10',
      status: isFacPre ? 'in_progress' : 'done',
      role: '海关系统',
      prereqs: ['ex_c2'],
      inputFrom: '单一窗口',
      input: '计算机/人工审单指令（正常等运抵放行 / 退单 / 查验）',
      output: '推动下游运抵匹配或异常处理',
      system: '单一窗口'
    }),
    nd({
      id: 'ex_c3_ret',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 1245,
      y: 690,
      title: '退单改单/出口退关',
      subtitle: '备选支线(本单未发生)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '报关+客服',
      prereqs: ['ex_c3'],
      inputFrom: '海关退单/客户退关',
      input: '删改报关单；退关则同步联动舱单、码头与拖车退运',
      output: '闭环处理异常单证并记责任成本',
      system: '单一窗口 + 异常中心'
    }),
    nd({
      id: 'ex_c4',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 1405,
      y: 616,
      title: '取得海关运抵报告',
      subtitle: isFacPre ? '箱1运抵 · 箱2待回' : '运抵报告已确认',
      timeLabel: isFacPre ? '处理中 12-16' : '实 12-16 16:00',
      status: isFacPre ? 'in_progress' : 'done',
      role: '码头+报关',
      prereqs: ['ex_c3', 'ex_g4'],
      prereqMeta: { ex_g4: { kind: 'hard', reason: '重箱实际进港后码头才向海关触发运抵报文（重箱进港 ≠ 海关运抵）' } },
      inputFrom: '码头场站',
      input: '码头向海关发送的逐箱运抵报文确认',
      output: isFacPre ? '箱1已运抵；箱2进港后运抵尚未到库' : '满足海关放行核心运抵前提',
      system: '海港EDI -> 单一窗口',
      risk: '红线：重箱已进港 ≠ 海关已运抵，二者必须拆分管理。'
    }),
    nd({
      id: 'ex_c5_ins',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 1475,
      y: 690,
      title: '出口查验/换封处置',
      subtitle: '备选支线(本单无查验)',
      timeLabel: '未触发',
      status: 'untriggered',
      role: '现场查验员',
      prereqs: ['ex_c4'],
      inputFrom: '查验通知',
      input: '开箱查验、商检抽查及查验后换铅封联动改单/改预录',
      output: '查验完结后放行受影响集装箱',
      system: '查验场站 + 异常中心'
    }),
    nd({
      id: 'ex_c5',
      lane: 'customs',
      laneName: '报关与运抵',
      x: 1535,
      y: 616,
      title: '取得海关放行回执',
      subtitle: isFacPre ? '箱1放行 · 箱2待运抵' : '全票海关放行',
      timeLabel: isFacPre ? '部分 12-16' : '实 12-17 09:10',
      status: isFacPre ? 'in_progress' : 'done',
      role: '报关员',
      prereqs: ['ex_c4'],
      inputFrom: '单一窗口',
      input: '海关无纸化放行电子回执',
      output: '点亮装船门禁「④ 海关放行」（注意：放行≠装船≠结关）',
      system: '单一窗口'
    })
  ]

  const gateChecklist = isFacPre
    ? [
        { label: '订舱', value: '有效', status: 'ok' as const },
        { label: '进港', value: '2/2', status: 'ok' as const },
        { label: '运抵', value: '1/2', status: 'partial' as const },
        { label: '放行', value: '1/2', status: 'partial' as const },
        { label: 'VGM', value: '1/2', status: 'missing' as const }
      ]
    : [
        { label: '订舱', value: '有效', status: 'ok' as const },
        { label: '进港', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
        { label: '运抵', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
        { label: '放行', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const },
        { label: 'VGM', value: `${boxTotal}/${boxTotal}`, status: 'ok' as const }
      ]

  const gateNode = nd({
    id: 'ex_gate',
    lane: 'trunk',
    laneName: '配载签单与办结',
    x: 1625,
    y: 390,
    isGate: true,
    title: '装船 5 条件门禁',
    subtitle: isFacPre ? '1/2 可装 · 箱2受阻' : '条件全齐',
    timeLabel: isFacPre ? '部分就绪' : '全箱就绪',
    status: isFacPre ? 'in_progress' : 'done',
    role: '港区配载门禁',
    prereqs: ['ex_b3', 'ex_g4', 'ex_d4', 'ex_c5'],
    inputFrom: '4 条业务泳道合流',
    input: '逐箱校验：订舱有效 + 重箱进港 + 运抵确认 + 海关放行 + VGM接收',
    output: isFacPre ? '箱1进入码头配载计划；箱2受阻隔离' : '全部集装箱具备配载装船资格（满足条件≠已装船）',
    system: '码头配载 + 货代门禁'
  })

  const doneRule = overrides?.serviceRule || (
    isRoll
      ? '双航次全部装船交付完成（绝不覆写箱1原航次）'
      : isSelf
        ? 'SO及关务放行回执与正式提单交付即办结'
        : '实装离港/正式提单交付即办结（单证交付与海关结关分开管理）'
  )

  const trunkNodes: FlowLaneNode[] = [
    nd({
      id: 'ex_t1',
      lane: 'trunk',
      laneName: '配载签单与办结',
      x: 1765,
      y: 390,
      title: '码头配载与实际装船',
      subtitle: isRoll ? '箱1已装016E · 箱2被甩' : (isFacPre ? '待截港配载' : '全箱已装船'),
      timeLabel: isRoll ? '实 12-18 20:00' : (isFacPre ? '预 12-18' : '实 12-17 14:30'),
      status: isRoll ? 'in_progress' : (isFacPre ? 'pending' : 'done'),
      role: '出口+船务',
      prereqs: ['ex_gate'],
      inputFrom: '海港配载与装船清单',
      input: '码头配载计划 vs 逐箱实装上船确认',
      output: isRoll ? '箱1锁定原航次 016E（绝不被甩柜改配覆写）' : '触发已装船，支撑签发已装船提单',
      system: '海港EDI / 船司动态'
    }),
    nd({
      id: 'ex_roll_br',
      lane: 'trunk',
      laneName: '配载签单与办结',
      x: 1905,
      y: 486,
      title: '部分甩柜改配(箱2→017E)',
      subtitle: isRoll ? '仅改配箱2 · 保留箱1航次' : '备选支线(全箱已装)',
      timeLabel: isRoll ? '处理中 12-19' : '未触发',
      status: isRoll ? 'blocked' : 'untriggered',
      role: '出口+关务',
      prereqs: ['ex_t1'],
      inputFrom: '船司甩柜通知',
      input: '仅针对被甩箱2重新订舱017E，并复核SI/VGM/舱单改配',
      output: isRoll ? '箱1保持016E不动，独立追踪箱2改配重装进度与费用' : '无',
      system: '船司+单一窗口+异常中心',
      risk: isRoll ? '[待业务确认] 部分甩柜后原报关单删改及预配舱单改配操作口径。' : ''
    }),
    nd({
      id: 'ex_t3',
      lane: 'trunk',
      laneName: '配载签单与办结',
      x: 1935,
      y: 390,
      title: '正式提单签发交付',
      subtitle: isWh ? '电放待交付' : (isRoll ? '箱1提单已出·箱2待改' : (isFacPre ? '待装船签发' : '正式提单已交付')),
      timeLabel: isWh ? '处理中 12-17' : (isFacPre ? '预 12-19' : '实 12-18 09:30'),
      status: isWh ? 'in_progress' : (isFacPre ? 'pending' : (isRoll ? 'in_progress' : 'done')),
      role: '单证操作',
      prereqs: ['ex_t1', 'ex_d5', 'ex_tm_atd'],
      prereqMeta: {
        ex_d5: { kind: 'hard', reason: '须Draft BL草稿由客户确认并满足承运人装船签发条件后交付正本/电放/SWB' },
        ex_tm_atd: { kind: 'conditional', reason: '顶部时间锚点「ATD实际离港」按承运人/电放规则触发正式签单，非所有类型提单都硬等ATD' }
      },
      inputFrom: '已确认Draft+装船回执',
      input: '正本提单快递交接 或 电放/SWB/电子提单放货交付',
      output: '提单交付客户（与海关结关严格拆开，绝不合并）',
      system: '船司平台 + 客户门户'
    }),
    nd({
      id: 'ex_t4',
      lane: 'trunk',
      laneName: '配载签单与办结',
      x: 2085,
      y: 390,
      title: '海关结关状态跟踪',
      subtitle: isFacPre ? '待装船离港结关' : (isSelf ? '已结关可退税' : '等待结关回执'),
      timeLabel: isSelf ? '实 12-18 10:10' : '预 12-19',
      status: isSelf ? 'done' : (isWh ? 'waiting' : 'pending'),
      role: '报关员',
      prereqs: ['ex_t1', 'ex_tm_atd'],
      prereqMeta: {
        ex_tm_atd: { kind: 'hard', reason: '顶部时间锚点「ATD实际离港」且核销清洁舱单后方产生正式结关回执' }
      },
      inputFrom: '单一窗口结关回执 + ATD锚点',
      input: '船舶实际离境并核销清洁舱单后的正式结关状态',
      output: '交付客户出口退税报关单结关证明（独立于提单签发）',
      system: '单一窗口'
    }),
    nd({
      id: 'ex_done',
      lane: 'trunk',
      laneName: '配载签单与办结',
      x: 2215,
      y: 390,
      title: '作业办结',
      subtitle: isRoll ? '待箱2改配装船' : (isSelf ? '已按委托办结' : '待交付与收口'),
      timeLabel: isSelf ? '实 12-18 10:40' : '预 12-19',
      status: isSelf ? 'done' : 'pending',
      role: '系统自动判定',
      prereqs: isRoll ? ['ex_t3', 'ex_roll_br'] : ['ex_t3', 'ex_t4'],
      inputFrom: '服务组合规则',
      input: doneRule,
      output: '业务办结与财务对账结算相互解耦',
      system: '高新货代系统'
    })
  ]

  const graph: FlowLaneGraphData = {
    viewWidth: 2300,
    viewHeight: 755,
    timeline: {
      startDate: '2026-12-09',
      endDate: '2027-01-02',
      currentDate: isFacPre ? '2026-12-16' : (isWh ? '2026-12-17' : '2026-12-18'),
      defaultScale: 'day'
    },
    root,
    timeMarkers,
    parties: PARTIES,
    stages: [
      { name: '① 接单', x1: 0, x2: 136 },
      { name: '② 放舱与单证备货', x1: 136, x2: 785 },
      { name: '③ 提空进港与报关VGM', x1: 785, x2: 1565 },
      { name: '④ 配载装船', x1: 1565, x2: 1875 },
      { name: '⑤ 签单结关与办结', x1: 1875, x2: 2300 }
    ],
    lanes: [
      { id: 'booking', name: '订舱管理', color: '#1e3a5f', y: 154, nodes: bkgNodes },
      { id: 'cargo', name: '箱货与进港', color: '#0284c7', y: 308, waitCross: true, nodes: cargoNodes },
      { id: 'docs', name: '单证与VGM', color: '#2563eb', y: 468, nodes: docNodes },
      { id: 'customs', name: '报关与运抵', color: '#0d9488', y: 616, nodes: cusNodes }
    ],
    gateNode,
    gateChecklist,
    gateCardTitle: '装船前逐箱 5 条件直览（点击定位财务/状态）',
    trunkNodes,
    extraNodes: [],
    edges: [
      ['ex_root', 'ex_b0'], ['ex_b0', 'ex_b1'], ['ex_b1', 'ex_b2'], ['ex_b2', 'ex_b3'],
      ['ex_b2', 'ex_b2_chg'], ['ex_b2_chg', 'ex_b3'], ['ex_b3', 'ex_gate'],
      ['ex_g0', 'ex_g1'], ['ex_g1', 'ex_g2'], ['ex_g1', 'ex_g1_chg'], ['ex_g1_chg', 'ex_g2'],
      ['ex_g2', 'ex_g3'], ['ex_g_self', 'ex_g3'], ['ex_g3', 'ex_g4'], ['ex_g4', 'ex_gate'],
      ['ex_root', 'ex_d0'], ['ex_d0', 'ex_d1'], ['ex_d1', 'ex_d2'],
      ['ex_d2', 'ex_d3'], ['ex_d3', 'ex_d4'], ['ex_d3', 'ex_d4_rej'], ['ex_d4_rej', 'ex_d4'], ['ex_d4', 'ex_gate'],
      ['ex_d2', 'ex_d5'], ['ex_d5', 'ex_d5_mod'],
      ['ex_root', 'ex_c0'], ['ex_c0', 'ex_c1'], ['ex_c1', 'ex_c2'], ['ex_c2', 'ex_c3'],
      ['ex_c3', 'ex_c4'], ['ex_c3', 'ex_c3_ret'], ['ex_c3_ret', 'ex_c5'],
      ['ex_c4', 'ex_c5'], ['ex_c4', 'ex_c5_ins'], ['ex_c5_ins', 'ex_c5'], ['ex_c5', 'ex_gate'],
      ['ex_gate', 'ex_t1'], ['ex_t1', 'ex_t3'], ['ex_t3', 'ex_t4'], ['ex_t4', 'ex_done'],
      ['ex_t1', 'ex_roll_br'], ['ex_roll_br', 'ex_done']
    ],
    crossLinks: [
      { from: 'ex_d1', to: 'ex_c0', kind: 'hard', label: '单证核对→出口归类' },
      { from: 'ex_b3', to: isSelf ? 'ex_g_self' : 'ex_g0', kind: 'hard', label: 'SO放舱→箱货提空委托' },
      { from: 'ex_b3', to: 'ex_c1', kind: 'hard', label: 'Booking号→预配舱单' },
      { from: isSelf ? 'ex_g_self' : 'ex_g2', to: 'ex_d2', kind: 'hard', label: '实装箱封毛重→SI/VGM' },
      { from: 'ex_g4', to: 'ex_c4', kind: 'hard', label: '重箱进港→海关运抵' },
      { from: 'ex_d5', to: 'ex_t3', kind: 'hard', label: 'Draft BL确认→正式提单' }
    ]
  }

  return applyDynamicStatusOverride(graph, overrides)
}

export function buildFreightFinance(
  direction: 'import' | 'export',
  scenarioId: FreightImportScenarioId | FreightExportScenarioId,
  revenue: number,
  cost: number
): FreightFinanceSummary {
  const margin = revenue - cost
  const ratePct = revenue > 0 ? Math.round((margin / revenue) * 1000) / 10 : 0
  const fmtMoney = (n: number) => `¥${n.toLocaleString('en-US')}`

  if (direction === 'import') {
    const isPartial = scenarioId === 'im_partial'
    const isPre = scenarioId === 'im_predeclare'
    const isBond = scenarioId === 'im_bonded'
    const summary = isPartial
      ? `预计毛利 ${fmtMoney(margin)} (${ratePct}%) · 含查验预计追加费`
      : `预计毛利 ${fmtMoney(margin)} (${ratePct}%) · 与作业办结解耦`

    return {
      summary,
      lines: [
        {
          key: 'ar',
          name: '应收管理',
          status: isPartial ? `部分确认 ${fmtMoney(revenue)}` : `账单草稿 ${fmtMoney(revenue)}`,
          detail: '按包干+实际查验追加计算（锁单后调整走审批）',
          icon: 'i-lucide-arrow-down-left'
        },
        {
          key: 'ap',
          name: '应付管理',
          status: `对账中 ${fmtMoney(cost)}`,
          detail: '船代费/拖车费/查验场站费独立核销',
          icon: 'i-lucide-arrow-up-right'
        },
        {
          key: 'advance',
          name: '代垫管理',
          status: isPre ? '待进境缴税' : '已代垫海关税款',
          detail: '与经营收入分开挂账，实报实销核回',
          icon: 'i-lucide-wallet'
        },
        {
          key: 'deposit',
          name: '押金与保证金',
          status: isBond ? '押箱¥8,000 + 保金¥50,000' : '押箱费待还空核退',
          detail: '退押周期独立于业务办结，超期触发财务预警',
          icon: 'i-lucide-shield-check'
        }
      ],
      profit: { revenue, cost, margin, ratePct }
    }
  }

  const isRoll = scenarioId === 'ex_roll'
  const isSelf = scenarioId === 'ex_self'
  const summary = isRoll
    ? `预计毛利 ${fmtMoney(margin)} (${ratePct}%) · 含甩柜改配成本`
    : `预计毛利 ${fmtMoney(margin)} (${ratePct}%) · 随节点实时重算`

  return {
    summary,
    lines: [
      {
        key: 'ar',
        name: '应收管理',
        status: isSelf ? `已确认对账 ${fmtMoney(revenue)}` : `按实装更新 ${fmtMoney(revenue)}`,
        detail: '订舱/拖车/港杂/改配按实际责任方确认',
        icon: 'i-lucide-arrow-down-left'
      },
      {
        key: 'ap',
        name: '应付管理',
        status: `已计入成本 ${fmtMoney(cost)}`,
        detail: '船司账单与拖车账单AI查重后核对',
        icon: 'i-lucide-arrow-up-right'
      },
      {
        key: 'advance',
        name: '代垫管理',
        status: isRoll ? '甩柜改配费待客户确认' : '代垫港杂按实报实销',
        detail: '甩柜改配新增成本单独记归属，不混入基础包干',
        icon: 'i-lucide-wallet'
      },
      {
        key: 'deposit',
        name: '押金与保证金',
        status: '提空免押（协议客户）',
        detail: '如需押箱保证金则独立台账跟踪退还',
        icon: 'i-lucide-shield-check'
      }
    ],
    profit: { revenue, cost, margin, ratePct }
  }
}

export function buildFreightFlowData(
  direction: 'import' | 'export',
  scenarioId: FreightImportScenarioId | FreightExportScenarioId,
  overrides?: FreightFlowOverrides
): FlowLaneGraphData {
  if (direction === 'export') {
    return buildExportFreightFlow(scenarioId as FreightExportScenarioId, overrides)
  }
  return buildImportFreightFlow(scenarioId as FreightImportScenarioId, overrides)
}
