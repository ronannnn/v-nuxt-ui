<script setup lang="ts">
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date'
import { createReusableTemplate } from '@vueuse/core'
import type { DateValue } from 'reka-ui'
import type { ActivityFeedItem } from '#v/components/feedback/ActivityFeed.vue'
import type { ApprovalFlowStep } from '#v/components/feedback/ApprovalFlow.vue'
import type { DescriptionItem } from '#v/components/data/DescriptionList.vue'
import type { EditableSubtableColumn } from '#v/components/data/EditableSubtable.vue'
import type { RowHistoryEntry } from '#v/infra/contracts'
import type { AsyncSelectCombinedValue, DateShortcut } from '#v/types'

const { text } = useLibraryLocale()
const toast = useToast()
const workspace = useWorkspace()
const commandOpen = useState<boolean>('v-demo-command-open', () => false)

const [DefineCardHeader, ReuseCardHeader] = createReusableTemplate<{ title: string, component: string }>()

// Column 1 (Odd -> Scrolls Up): KPIStrip, QuickFilterBar, CronInput, Watermark, DatePicker + Calendar
const demoKpis = computed(() => [
  {
    key: 'orders',
    label: text('本月清关', 'Clearances'),
    value: '1,284',
    delta: '+14%',
    trend: 'up' as const,
    sparkline: [42, 48, 45, 56, 63, 70, 79],
    sparklineColor: 'success' as const
  },
  {
    key: 'sla',
    label: text('准点率', 'On-Time SLA'),
    value: '97.4%',
    delta: '+1.8%',
    trend: 'up' as const,
    sparkline: [93, 94, 95, 95, 96, 97, 97],
    sparklineColor: 'primary' as const
  },
  {
    key: 'exceptions',
    label: text('查验预警', 'Alerts'),
    value: '6',
    delta: '-3',
    trend: 'down' as const,
    sparkline: [14, 12, 11, 9, 8, 7, 6],
    sparklineColor: 'warning' as const
  },
  {
    key: 'duty',
    label: text('待付税费', 'Duties'),
    value: '¥184K',
    delta: text('已锁汇', 'Hedged'),
    trend: 'flat' as const,
    sparkline: [210, 198, 205, 192, 188, 185, 184],
    sparklineColor: 'neutral' as const
  }
])

const kitTab = ref('all')
const kitFilters = ref<Record<string, any>>({ mode: 'sea' })
const kitSearch = ref('')
const kitTabs = computed(() => [
  { value: 'all', label: text('全部', 'All'), count: 128 },
  { value: 'pending', label: text('待放行', 'Pending'), count: 14 },
  { value: 'exception', label: text('异常', 'Alert'), count: 3 }
])
const kitFacets = computed(() => [
  {
    key: 'mode',
    label: text('运输方式', 'Mode'),
    icon: 'i-lucide-ship',
    options: [
      { label: text('海运整箱', 'Sea FCL'), value: 'sea' },
      { label: text('空运专线', 'Air Express'), value: 'air' }
    ]
  },
  {
    key: 'tags',
    label: text('单证状态', 'Docs'),
    icon: 'i-lucide-tags',
    multiple: true,
    options: [
      { label: text('提单已签收', 'BL Signed'), value: 'bl_signed' },
      { label: text('税单已确认', 'Tax Confirmed'), value: 'tax_ok' }
    ]
  }
])

const cronExpr = ref('0 9 * * 1')
const showWatermarkDemo = ref(true)
const calendarDate = shallowRef(new CalendarDate(2026, 12, 8))
const pickedDate = shallowRef<DateValue>()
const dateShortcuts = computed<DateShortcut[]>(() => [
  { label: text('今天', 'Today'), dateFn: () => today(getLocalTimeZone()) },
  { label: text('7 天后', '+7d'), dateFn: () => today(getLocalTimeZone()).add({ days: 7 }) }
])

// Column 2 (Even -> Scrolls Down): DiffViewer, SensitiveText/CopyableText, ApprovalFlow, DescriptionList, CircleProgress + BreakdownList
const kitDiffOld = {
  incoterm: 'FOB Ningbo',
  packages: 24,
  grossWeightKg: 4850,
  hsReviewed: false
}
const kitDiffNew = {
  incoterm: 'CIF Hamburg',
  packages: 28,
  grossWeightKg: 5120,
  hsReviewed: true
}
const approvalSteps = computed<ApprovalFlowStep[]>(() => [
  { id: 's1', label: text('接单初审', 'Intake'), assignee: '周予安', role: text('制单', 'Doc'), status: 'approved', time: '09:15' },
  { id: 's2', label: text('海关查验', 'Customs'), assignee: '许清和', role: text('关务', 'Broker'), status: 'current', time: '10:30' },
  { id: 's3', label: text('放行结关', 'Release'), assignee: '陈若楠', role: text('放行', 'Gate'), status: 'pending' }
])

const blSummary = {
  orderNo: 'IMP-202612-084',
  blNo: 'COSU6391820410',
  vessel: 'COSCO UNIVERSE / 048E',
  containerSpec: '2×40HQ · 5,120 KG',
  dutyPaid: true
}
const blDescItems = computed<DescriptionItem<typeof blSummary>[]>(() => [
  { key: 'orderNo', label: text('货代单号', 'Order No.') },
  { key: 'blNo', label: text('海运提单', 'MBL No.') },
  { key: 'vessel', label: text('船名航次', 'Vessel') },
  { key: 'containerSpec', label: text('箱型毛重', 'Containers') },
  { key: 'dutyPaid', label: text('税费核销', 'Duty Paid') }
])

const goalPercent = ref(78)
const channelMix = computed(() => [
  { label: text('海运整箱 (FCL)', 'Sea FCL'), value: 642, color: 'var(--ui-primary)' },
  { label: text('空运快件 (Air)', 'Air Express'), value: 218, color: 'var(--ui-success)' },
  { label: text('保税港区直拨', 'Bonded Zone'), value: 140, color: 'var(--ui-info)' }
])

// Column 3 (Odd -> Scrolls Up): ActivityFeed, FileUploader + AttachmentList, JsonViewer, EditableSubtable, Tree/Async + Overlays Hub
const feedItems = ref<ActivityFeedItem[]>([
  { id: 1, author: '许清和', role: '关务合规', time: '09:42', content: '已完成 HS 8504.40 功率规格复核与税则核对。', kind: 'event', tone: 'success' },
  { id: 2, author: '陈若楠', role: '操作主管', time: '10:15', content: '船司 D/O 换单凭证已上传，待口岸放行回执。', kind: 'comment', tone: 'primary' }
])
function handleFeedSubmit(content: string) {
  feedItems.value = [
    ...feedItems.value,
    { id: Date.now(), author: '当前操作员', role: '运营', time: '刚刚', content, kind: 'comment', tone: 'primary' }
  ]
}

const kitAttachments = ref([
  {
    id: 'att-bl',
    name: 'COSU6391820410-BL.txt',
    size: 4280,
    type: 'text/plain',
    status: 'done' as const,
    uploadedAt: '10:24',
    textPreview: 'BILL OF LADING\nCarrier: COSCO SHIPPING\nB/L No.: COSU6391820410\nPOL: CNNGB\nPOD: DEHAM\nPackages: 28 CTNS / 5,120 KG'
  },
  {
    id: 'att-inv',
    name: 'Commercial-Invoice-2026.json',
    size: 1840,
    type: 'application/json',
    status: 'done' as const,
    uploadedAt: '10:28',
    textPreview: '{\n  "invoiceNo": "CI-2026-0891",\n  "currency": "USD",\n  "totalAmount": 68420.00\n}'
  }
])
const kitPreviewOpen = ref(false)
const kitPreviewIndex = ref(0)
function openKitPreview(item: { id: string }) {
  const idx = kitAttachments.value.findIndex(att => att.id === item.id)
  kitPreviewIndex.value = idx >= 0 ? idx : 0
  kitPreviewOpen.value = true
}

const manifestJson = {
  orderNo: 'IMP-202612-084',
  blNo: 'COSU6391820410',
  customs: { port: 'CNNGB', mode: 'General Trade', status: 'Released' },
  containers: ['40HQ × 2', '20GP × 1'],
  grossWeightKg: 5120
}

const subtableColumns = computed<EditableSubtableColumn[]>(() => [
  { key: 'size', label: text('箱型', 'Size'), type: 'select', width: '108px', options: [{ label: '40HQ', value: '40HQ' }, { label: '20GP', value: '20GP' }], required: true },
  { key: 'qty', label: text('箱量', 'Qty'), type: 'number', width: '88px', min: 1, max: 99, sum: true, align: 'right' }
])
const subtableRows = ref<Record<string, any>[]>([
  { size: '40HQ', qty: 2 },
  { size: '20GP', qty: 1 }
])

const issueModule = ref<string | number>('table')
const moduleTree = computed(() => [
  {
    value: 'layout',
    label: text('多布局外壳', 'Layout shell'),
    icon: 'i-lucide-panel-top',
    children: [
      { value: 'tabs', label: text('多页签栏', 'LayoutTabs') },
      { value: 'toolbar', label: text('页面工具栏', 'PageToolbar') }
    ]
  },
  {
    value: 'table',
    label: text('数据表格', 'Resource table'),
    icon: 'i-lucide-table-2',
    children: [
      { value: 'filter', label: text('高级查询器', 'Query filter AST') },
      { value: 'export', label: text('流式导出', 'NDJSON / CSV export') }
    ]
  },
  { value: 'access', label: text('权限中心', 'Access control'), icon: 'i-lucide-shield-check' }
])
const selectedMembers = ref<AsyncSelectCombinedValue>({ values: [], extraModels: [] })

const confirmCount = ref(0)
const toastSamples = computed(() => [
  { color: 'success' as const, icon: 'i-lucide-circle-check', label: text('成功', 'Success'), title: text('操作执行成功', 'Action succeeded'), description: text('所有变更已实时同步至工作区。', 'Changes synced to workspace.') },
  { color: 'info' as const, icon: 'i-lucide-info', label: text('信息', 'Info'), title: text('后台任务排队中', 'Background job queued'), description: text('预计耗时 12 秒，完成后自动通知。', 'Estimated completion in 12s.') },
  { color: 'warning' as const, icon: 'i-lucide-triangle-alert', label: text('警告', 'Warning'), title: text('接近配额阈值提醒', 'Approaching quota limit'), description: text('当前窗口已占用 88% API 配额。', '88% of current window quota used.') },
  { color: 'error' as const, icon: 'i-lucide-circle-x', label: text('错误', 'Error'), title: text('请求校验未通过', 'Validation failed'), description: text('请检查必填字段或稍后重试。', 'Check required fields and retry.') }
])

// Root Overlay Modals & Drawers State
const kitExportOpen = ref(false)
const kitBatchOpen = ref(false)
const kitConflictOpen = ref(false)
const kitDetailOpen = ref(false)
const kitImportOpen = ref(false)
const kitHistoryOpen = ref(false)
const kitShortcutOpen = ref(false)
const kitUnsavedDirty = ref(false)

const kitTasks = ref([
  { id: 't1', label: 'IMP-202604-001', detail: text('报关单校验通过', 'Customs validation OK'), status: 'success' as const },
  { id: 't2', label: 'IMP-202604-002', detail: text('税号归类复核超时', 'HS code review timeout'), status: 'failed' as const, error: text('HS 8504.40 需补充功率规格', 'Power rating required') },
  { id: 't3', label: 'IMP-202604-003', detail: text('电子口岸回执同步中', 'Syncing customs receipt...'), status: 'running' as const }
])

const demoHistoryEntries: RowHistoryEntry[] = [
  {
    id: 101,
    tableName: 'freight-import-orders',
    rowId: 84,
    version: 3,
    operation: 'update',
    actorName: '陈若楠',
    createdAt: '2026-12-08T10:25:00Z',
    changes: {
      customsStatus: { before: '已申报', after: '已放行' },
      incoterm: { before: 'FOB Ningbo', after: 'CIF Hamburg' }
    }
  },
  {
    id: 100,
    tableName: 'freight-import-orders',
    rowId: 84,
    version: 1,
    operation: 'create',
    actorName: '周予安',
    createdAt: '2026-12-08T08:10:00Z',
    changes: {
      orderNo: { after: 'IMP-202612-084' }
    }
  }
]

const shortcutGroups = computed(() => [
  {
    title: text('全局导航', 'Global Navigation'),
    items: [
      { keys: ['⌘', 'K'], label: text('打开命令面板', 'Open command palette') },
      { keys: ['/'], label: text('聚焦当前搜索框', 'Focus search input') }
    ]
  },
  {
    title: text('单据工作流', 'Document Workflow'),
    items: [
      { keys: ['⌘', 'S'], label: text('保存当前草稿', 'Save draft') },
      { keys: ['⌥', 'L'], label: text('安全锁屏', 'Lock screen') }
    ]
  }
])

function handleKitExport(payload: { format: string, scope: string, columns: string[] }) {
  kitExportOpen.value = false
  toast.add({
    title: text('导出任务已创建', 'Export job queued'),
    description: `${payload.format.toUpperCase()} · ${payload.scope} · ${payload.columns.length} cols`,
    icon: 'i-lucide-download',
    color: 'success'
  })
}

function retryFailedKitTasks() {
  kitTasks.value = kitTasks.value.map(t => (t.status === 'failed' ? { ...t, status: 'success' as const, error: undefined, detail: text('重试通过', 'Retry passed') } : t))
}

async function handleDemoImport(rows: Record<string, any>[]) {
  kitImportOpen.value = false
  toast.add({
    title: text(`已校验导入 ${rows.length} 条记录`, `Imported ${rows.length} row(s)`),
    icon: 'i-lucide-file-spreadsheet',
    color: 'success'
  })
}

const overlayTriggers = computed(() => [
  { label: text('导出弹窗', 'ExportModal'), icon: 'i-lucide-download', fn: () => {
    kitExportOpen.value = true
  } },
  { label: text('批量任务', 'BatchTask'), icon: 'i-lucide-list-checks', fn: () => {
    kitBatchOpen.value = true
  } },
  { label: text('409 冲突', 'Conflict'), icon: 'i-lucide-git-compare', fn: () => {
    kitConflictOpen.value = true
  } },
  { label: text('详情抽屉', 'DetailDrawer'), icon: 'i-lucide-panel-right', fn: () => {
    kitDetailOpen.value = true
  } },
  { label: text('CSV 导入', 'ImportModal'), icon: 'i-lucide-file-up', fn: () => {
    kitImportOpen.value = true
  } },
  { label: text('变更历史', 'RowHistory'), icon: 'i-lucide-history', fn: () => {
    kitHistoryOpen.value = true
  } },
  { label: text('快捷键', 'ShortcutHelp'), icon: 'i-lucide-keyboard', fn: () => {
    kitShortcutOpen.value = true
  } },
  { label: text('命令面板', 'Command'), icon: 'i-lucide-terminal', fn: () => {
    commandOpen.value = true
  } },
  {
    label: kitUnsavedDirty.value ? text('收起保存条', 'Hide Bar') : text('未保存条', 'UnsavedBar'),
    icon: 'i-lucide-save',
    active: kitUnsavedDirty.value,
    fn: () => {
      kitUnsavedDirty.value = !kitUnsavedDirty.value
    }
  }
])
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/20 dark:bg-default">
    <DefineCardHeader v-slot="{ title, component }">
      <div class="flex items-center justify-between gap-2">
        <h3 class="truncate text-xs font-semibold text-highlighted">
          {{ title }}
        </h3>
        <span class="shrink-0 font-mono text-[10px] text-dimmed">
          {{ component }}
        </span>
      </div>
    </DefineCardHeader>

    <ProScrollArea class="min-h-0 flex-1" :enable-horizontal="false">
      <div class="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-start gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
        <div class="flex min-w-0 flex-col gap-4">
          <!-- 1. KPI Strip + Sparkline -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('核心业务指标条', 'KPI Metrics & Sparklines')" component="ProKpiStrip" />
            <ProKpiStrip
              :items="demoKpis.slice(0, 3)"
              :columns="1"
              interactive
              @select="item => toast.add({ title: item.label, description: String(item.value), icon: 'i-lucide-bar-chart-3', color: 'info' })"
            />
          </div>

          <!-- 2. QuickFilterBar -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('多维快捷筛选', 'Quick Filter Bar')" component="ProQuickFilterBar" />
            <ProQuickFilterBar
              v-model:active-tab="kitTab"
              v-model:filters="kitFilters"
              v-model:search="kitSearch"
              :tabs="kitTabs"
              :facets="kitFacets"
              searchable
            />
          </div>

          <!-- 3. CronInput -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('周期调度编排', 'Cron Scheduler')" component="ProCronInput" />
            <ProCronInput v-model="cronExpr" />
          </div>

          <!-- 4. Watermark -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('主题自适应防泄密水印', 'Watermark Engine')" component="ProWatermark" />
            <div class="h-28 overflow-hidden rounded-lg border border-default bg-muted/25">
              <ProWatermark :text="['V-Nuxt-UI', 'Confidential']" :disabled="!showWatermarkDemo">
                <div class="relative z-10 flex size-full flex-col justify-between p-3">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-medium text-highlighted">{{ text('受控画布实时预览', 'Protected canvas') }}</span>
                    <USwitch
                      v-model="showWatermarkDemo"
                      size="xs"
                      :aria-label="text('开关水印', 'Toggle watermark')"
                    />
                  </div>
                  <p class="text-[11px] text-muted">
                    {{ text('自适应浅暗色表面层级与斜向防截屏文本。', 'Adaptive diagonal pattern across light and dark surfaces.') }}
                  </p>
                </div>
              </ProWatermark>
            </div>
          </div>

          <!-- 5. Calendar & ProDatePicker -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('业务日期与快捷区间', 'Calendar & DatePicker')" component="ProDatePicker" />
            <div class="flex justify-center">
              <UCalendar v-model="calendarDate" size="sm" />
            </div>
            <div class="border-t border-default pt-3">
              <ProDatePicker
                v-model="pickedDate"
                :shortcuts="dateShortcuts"
                :placeholder="text('快捷选择业务日期', 'Pick date with shortcuts')"
                class="w-full"
              />
            </div>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-4">
          <!-- 1. DiffViewer -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('结构化变更对比', 'Structured Diff')" component="ProDiffViewer" />
            <ProDiffViewer
              :old-value="kitDiffOld"
              :new-value="kitDiffNew"
              :title="text('订单条款变更', 'Order Clause Diff')"
              mode="unified"
              max-height="210px"
            />
          </div>

          <!-- 2. CopyableText & SensitiveText -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('单号复制与敏感脱敏', 'Copyable & Sensitive')" component="ProSensitiveText" />
            <div class="grid grid-cols-1 gap-2.5 rounded-lg border border-default bg-muted/15 p-3">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="shrink-0 text-muted">{{ text('提单号', 'MBL No.') }}</span>
                <ProCopyableText value="COSU6391820410" mono always-show-icon />
              </div>
              <div class="flex items-center justify-between gap-2 border-t border-default/60 pt-2 text-xs">
                <span class="shrink-0 text-muted">{{ text('API 密钥', 'API Secret') }}</span>
                <ProSensitiveText value="vk_live_9f4b8c2a7d1e3b5c9f01" mask-strategy="middle" copyable />
              </div>
              <div class="flex items-center justify-between gap-2 border-t border-default/60 pt-2 text-xs">
                <span class="shrink-0 text-muted">{{ text('联系电话', 'Phone') }}</span>
                <ProSensitiveText value="13812345678" mask-strategy="phone" copyable />
              </div>
            </div>
          </div>

          <!-- 3. ApprovalFlow -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('单据多级审批流', 'Approval Workflow')" component="ProApprovalFlow" />
            <ProApprovalFlow :steps="approvalSteps" />
          </div>

          <!-- 4. DescriptionList -->
          <div class="space-y-2 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('结构化单证详情清单', 'Description List')" component="ProDescriptionList" />
            <ProDescriptionList
              :data="blSummary"
              :items="blDescItems"
              :columns="1"
            />
          </div>

          <!-- 5. CircleProgress & BreakdownList -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('进度环形图与占比分布', 'Progress & Breakdown')" component="ProCircleProgress" />
            <div class="flex flex-col items-center gap-2 pt-1">
              <ProCircleProgress
                :text="`${goalPercent}%`"
                text-color="primary"
                :stroke-width="3"
                :arcs="[{ percent: goalPercent, color: 'primary' }]"
                class="size-24"
              />
              <USlider
                v-model="goalPercent"
                :min="0"
                :max="100"
                :aria-label="text('调整完成度', 'Adjust percentage')"
              />
            </div>
            <div class="border-t border-default pt-3">
              <ProBreakdownList :items="channelMix" :label="text('运输渠道占比', 'Channel mix')" />
            </div>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-4 md:col-span-2 xl:col-span-1">
          <!-- 1. ActivityFeed -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('协作动态与快速回复', 'Activity Feed')" component="ProActivityFeed" />
            <ProActivityFeed
              :items="feedItems"
              :quick-replies="[text('已核验放行', 'Verified'), text('补充提单附件', 'Attach MBL')]"
              @submit="handleFeedSubmit"
            />
          </div>

          <!-- 2. FileUploader & AttachmentList -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('单证上传与附件预览', 'Uploader & Attachments')" component="ProFileUploader" />
            <ProFileUploader v-model="kitAttachments" />
            <ProAttachmentList
              :items="kitAttachments"
              compact
              @preview="openKitPreview"
              @remove="item => { kitAttachments = kitAttachments.filter(a => a.id !== item.id) }"
            />
          </div>

          <!-- 3. JsonViewer -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('报文 JSON 检查器', 'JSON Inspector')" component="ProJsonViewer" />
            <ProJsonViewer
              :value="manifestJson"
              :title="text('电子口岸申报报文', 'Customs Manifest')"
              max-height="190px"
            />
          </div>

          <!-- 4. EditableSubtable -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('行内可编辑箱型子表', 'Editable Subtable')" component="ProEditableSubtable" />
            <ProEditableSubtable
              v-model="subtableRows"
              :columns="subtableColumns"
              :create-row="() => ({ size: '40HQ', qty: 1 })"
              :reorderable="false"
            />
          </div>

          <!-- 5. Tree/Async Select + Interactive Overlays Hub -->
          <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
            <ReuseCardHeader :title="text('选择器与企业级弹窗套件', 'Selectors & Interactive Kit')" component="ProTreeSelect" />
            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ProTreeSelect v-model="issueModule" :items="moduleTree" size="sm" />
              <ProAsyncSelect
                v-model="selectedMembers"
                :source="workspace.resource('users')"
                :search-fields="['nickname', 'username']"
                label-field="nickname"
                value-field="id"
                multiple
                :placeholder="text('搜索成员...', 'Search members...')"
              />
            </div>

            <div class="flex flex-wrap items-center gap-1.5 border-t border-default pt-2.5">
              <ProButtonConfirm
                :button="{ size: 'xs', label: text('重置缓存', 'Reset'), icon: 'i-lucide-rotate-ccw', variant: 'outline' }"
                :confirm-button="{ size: 'xs', label: text('再次点击确认', 'Confirm') }"
                :complete-button="{ size: 'xs', label: text('完成', 'Done') }"
                @confirm="confirmCount++"
              />
              <UButton
                v-for="t in toastSamples"
                :key="t.color"
                size="xs"
                :color="t.color"
                variant="soft"
                :icon="t.icon"
                :label="t.label"
                @click="toast.add({ title: t.title, description: t.description, icon: t.icon, color: t.color })"
              />
            </div>

            <ProTruncateTooltip
              :text="text('ProTruncateTooltip 自动识别单行文本溢出并在悬停时展示完整描述。', 'ProTruncateTooltip detects single-line truncation and reveals full text on hover.')"
              class="text-xs text-muted"
            />

            <div class="grid grid-cols-2 gap-1.5 border-t border-default pt-2.5">
              <UButton
                v-for="item in overlayTriggers"
                :key="item.label"
                size="xs"
                :color="item.active ? 'warning' : 'neutral'"
                :variant="item.active ? 'soft' : 'outline'"
                :icon="item.icon"
                :label="item.label"
                class="justify-start"
                @click="item.fn"
              />
            </div>
          </div>
        </div>
      </div>
    </ProScrollArea>

    <ProUnsavedBar
      :dirty="kitUnsavedDirty"
      :change-count="3"
      position="sticky"
      @save="() => { kitUnsavedDirty = false; toast.add({ title: text('变更已保存', 'Changes saved'), icon: 'i-lucide-check', color: 'success' }) }"
      @discard="kitUnsavedDirty = false"
    />

    <!-- Enterprise Overlays -->
    <ProDocumentPreview
      v-model:open="kitPreviewOpen"
      :items="kitAttachments"
      :initial-index="kitPreviewIndex"
    />

    <ProExportModal
      v-model:open="kitExportOpen"
      :total-count="1284"
      :selected-count="18"
      :columns="[
        { key: 'orderNo', label: text('订单号', 'Order No.') },
        { key: 'blNo', label: text('提单号', 'B/L No.') },
        { key: 'customer', label: text('客户名称', 'Customer') },
        { key: 'amount', label: text('申报金额', 'Amount'), defaultSelected: false }
      ]"
      @export="handleKitExport"
    />

    <ProBatchTaskCenter
      v-model:open="kitBatchOpen"
      :tasks="kitTasks"
      @retry-failed="retryFailedKitTasks"
      @clear="kitTasks = []"
    />

    <ProVersionConflictDialog
      v-model:open="kitConflictOpen"
      :local-draft="{ customsStatus: '已申报', packages: 28, remark: '优先审结放行' }"
      :remote-row="{ customsStatus: '已放行', packages: 28, remark: '电子口岸自动核放' }"
      :field-labels="{ customsStatus: text('报关状态', 'Customs status'), packages: text('总件数', 'Packages'), remark: text('备注', 'Remarks') }"
      @use-remote="() => { kitConflictOpen = false; toast.add({ title: text('已采纳云端最新版本', 'Loaded remote version'), color: 'info' }) }"
      @overwrite-remote="() => { kitConflictOpen = false; toast.add({ title: text('已使用本地草稿覆盖提交', 'Overwrote with local draft'), color: 'warning' }) }"
    />

    <ProDetailDrawer
      v-model:open="kitDetailOpen"
      :title="text('货代单证抽屉详情', 'Freight Order Details')"
      :description="blSummary.vessel"
      :data="blSummary"
      :items="blDescItems"
    />

    <ProImportModal
      v-model:open="kitImportOpen"
      :title="text('批量 CSV 单证导入', 'Import Orders from CSV')"
      :columns="[
        { key: 'orderNo', label: text('货代单号', 'Order No.'), required: true },
        { key: 'blNo', label: text('提单号', 'B/L No.'), required: true },
        { key: 'customerName', label: text('客户名称', 'Customer') }
      ]"
      :on-import="handleDemoImport"
    />

    <ProRowHistoryDrawer
      v-model:open="kitHistoryOpen"
      :record-label="blSummary.orderNo"
      :entries="demoHistoryEntries"
      :field-labels="{ customsStatus: text('报关状态', 'Customs status'), incoterm: text('成交方式', 'Incoterm'), orderNo: text('货代单号', 'Order No.') }"
    />

    <ProShortcutHelp
      v-model:open="kitShortcutOpen"
      :groups="shortcutGroups"
      :enable-question-key="false"
    />
  </div>
</template>
