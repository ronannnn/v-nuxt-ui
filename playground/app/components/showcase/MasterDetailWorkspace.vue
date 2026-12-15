<script setup lang="ts">
import type { FieldMetadata } from '#v/infra/contracts'
import { createLocalQuerySource } from '#v/infra/local'
import type { ApprovalFlowStep } from '#v/components/feedback/ApprovalFlow.vue'
import type { ActivityFeedItem } from '#v/components/feedback/ActivityFeed.vue'
import { makeField } from '../../composables/useAccessCatalogHelpers'

interface TicketComment {
  id: number
  author: string
  role: string
  time: string
  content: string
  tone?: 'primary' | 'error' | 'neutral'
}

interface ApprovalTicket {
  id: number
  code: string
  title: string
  category: string
  categoryLabel: [string, string]
  priority: 'high' | 'medium' | 'low'
  status: 'pending' | 'approved' | 'rejected'
  requester: string
  department: string
  amount: number
  createdAt: string
  shortTime: string
  unread: boolean
  summary: string
  comments: TicketComment[]
}

const { text, number } = useLibraryLocale()
const toast = useToast()

const drawerOpen = ref(false)
const historyOpen = ref(false)
const triageFilter = ref<'all' | 'pending' | 'done'>('all')

type TicketTuple = [
  number, string, string, string, [string, string],
  ApprovalTicket['priority'], ApprovalTicket['status'],
  string, string, number, string, string, boolean, string, TicketComment[]
]

const rawTickets: TicketTuple[] = [
  [1, 'APR-091', '华东冷链仓温控传感器紧急扩容采购', 'procurement', ['资产采购', 'Procurement'], 'high', 'pending', '周予安', '仓储运营中心', 68500, '2026-12-08 09:40', '09:40', true,
    '上海嘉定冷链 3 号库新增 40 组高精度 LoRa 温湿度探头，保障双十二生鲜波次全链路 2-8℃ 零断链监控，已完成三家合格供应商比价与 SLA 验收标准评审。',
    [
      { id: 1, author: '周予安', role: '发起人', time: '09:40', content: '已完成三家供应商比价，附件含硬件质保 3 年 SLA 指标与嘉定仓安装排期表。', tone: 'neutral' },
      { id: 2, author: '运营主管', role: '初审', time: '10:05', content: '现场探头缺口属实，预算在 Q4 仓配应急专项额度内，建议加快终审。', tone: 'primary' }
    ]],
  [2, 'APR-090', '授予研发中心只读审计日志导出权限', 'access', ['权限申请', 'Access'], 'medium', 'pending', '林知远', '平台研发', 0, '2026-12-08 09:12', '09:12', true,
    '用于 Q4 合规自查与链路耗时回归分析，申请有效期 7 天，仅开放脱敏操作摘要导出并受全局防泄密水印保护。',
    [{ id: 1, author: '林知远', role: '发起人', time: '09:12', content: '仅导出脱敏后的操作摘要字段，不包含手机号与凭证令牌。', tone: 'neutral' }]],
  [3, 'APR-089', '报关单 INB-20261206-002 异常差异核销', 'inbound', ['异常核销', 'Inbound'], 'high', 'pending', '许清和', '关务与质检', 24300, '2026-12-07 17:55', '昨天', false,
    '供应商少发 2 箱冷媒配件，仓库已生成索赔备忘单并与承运商确认签字，申请按实收 18 箱数量先行放行上架。',
    [{ id: 1, author: '许清和', role: '发起人', time: '昨天 17:55', content: '开箱核验照片与异常回执已归档至入库附件库。', tone: 'neutral' }]],
  [4, 'APR-088', 'v0.4.2 生产环境灰度发布窗口申请', 'release', ['发布变更', 'Release'], 'medium', 'approved', '陈若楠', '架构平台组', 0, '2026-12-07 15:20', '昨天', false,
    '升级多布局顶栏与页面级工具栏组件，保持 KeepAlive 路由零重建切换并同步明暗双主题表面层级。',
    [{ id: 1, author: '系统管理员', role: '终审', time: '昨天 16:02', content: '已通过全部单元测试与消费端构建门禁，批准进入 20% 灰度放量。', tone: 'primary' }]],
  [5, 'APR-087', '华南大区年度云资源弹性配额预算追加', 'budget', ['预算调剂', 'Budget'], 'low', 'pending', '苏晚晴', '财务中心', 120000, '2026-12-06 11:30', '12-06', false,
    '为支撑 Q1 峰值波次预测计算节点扩容，从年度结余池进行预算内调剂，不影响部门总预算红线。',
    []],
  [6, 'APR-086', '临时测试账号外部公网白名单开放申请', 'access', ['权限申请', 'Access'], 'high', 'rejected', '陆星野', '应用研发', 0, '2026-12-05 18:10', '12-05', false,
    '申请临时开放非 VPN 环境直连测试集群后台 API 接口。',
    [{ id: 1, author: '安全负责人', role: '安全审核', time: '12-05 18:45', content: '不符合零信任安全基线，请改走堡垒机或 SSO 隧道接入。', tone: 'error' }]]
]

const tickets = ref<ApprovalTicket[]>(
  rawTickets.map(([id, code, title, category, categoryLabel, priority, status, requester, department, amount, createdAt, shortTime, unread, summary, comments]) => ({
    id, code, title, category, categoryLabel, priority, status, requester, department, amount, createdAt, shortTime, unread, summary, comments
  }))
)

const selectedId = ref<number>(1)
const scopedTickets = computed(() => tickets.value.filter((item) => {
  if (triageFilter.value === 'pending') return item.status === 'pending'
  if (triageFilter.value === 'done') return item.status !== 'pending'
  return true
}))

const activeTicket = computed(() => tickets.value.find(t => t.id === selectedId.value) ?? tickets.value[0])

watch(activeTicket, (ticket) => {
  if (ticket) ticket.unread = false
})

const pendingCount = computed(() => tickets.value.filter(t => t.status === 'pending').length)
const doneCount = computed(() => tickets.value.filter(t => t.status !== 'pending').length)

const listFields: FieldMetadata[] = [
  makeField('code', 'string', ['eq', 'contains']),
  makeField('title', 'string', ['contains']),
  { ...makeField('status', 'enum', ['eq', 'in']), enum: ['pending', 'approved', 'rejected'], groupable: true },
  { ...makeField('priority', 'enum', ['eq', 'in']), enum: ['high', 'medium', 'low'], groupable: true },
  makeField('requester', 'string', ['contains']),
  { ...makeField('amount', 'number', ['gte', 'lte', 'between']), aggregatable: true }
]

const ticketSource = computed(() => {
  const scope = triageFilter.value
  return createLocalQuerySource({
    resource: `approval-tickets:${scope}`,
    rows: () => scopedTickets.value,
    fields: listFields
  })
})

function priorityMeta(priority: ApprovalTicket['priority']) {
  if (priority === 'high') {
    return {
      color: 'error' as const,
      icon: 'i-lucide-signal-high',
      textClass: 'text-error',
      label: text('紧急', 'High')
    }
  }
  if (priority === 'medium') {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-signal-medium',
      textClass: 'text-warning',
      label: text('中等', 'Medium')
    }
  }
  return {
    color: 'neutral' as const,
    icon: 'i-lucide-signal-low',
    textClass: 'text-dimmed',
    label: text('常规', 'Low')
  }
}

function statusMeta(status: ApprovalTicket['status']) {
  if (status === 'approved') {
    return { color: 'success' as const, dotClass: 'bg-success', label: text('已通过', 'Approved') }
  }
  if (status === 'rejected') {
    return { color: 'error' as const, dotClass: 'bg-error', label: text('已驳回', 'Rejected') }
  }
  return { color: 'warning' as const, dotClass: 'bg-warning', label: text('待审批', 'Pending') }
}

const approvalSteps = computed<ApprovalFlowStep[]>(() => {
  if (!activeTicket.value) return []
  return [
    { id: 'submit', label: text('发起申请', 'Submitted'), assignee: activeTicket.value.requester, role: activeTicket.value.department, status: 'approved', time: activeTicket.value.createdAt },
    { id: 'review', label: text('部门复核', 'Dept review'), assignee: activeTicket.value.department, status: 'approved' },
    {
      id: 'final',
      label: text('终审归档', 'Final decision'),
      assignee: text('系统管理员', 'Administrator'),
      status: activeTicket.value.status === 'pending' ? 'current' : activeTicket.value.status
    }
  ]
})

const activityItems = computed<ActivityFeedItem[]>(() =>
  (activeTicket.value?.comments ?? []).map(note => ({
    id: note.id,
    author: note.author,
    role: note.role,
    time: note.time,
    content: note.content,
    tone: note.tone
  }))
)

function moveSelection(delta: -1 | 1) {
  const list = scopedTickets.value
  if (!list.length) return
  const idx = list.findIndex(item => item.id === selectedId.value)
  const next = idx === -1 ? 0 : Math.min(list.length - 1, Math.max(0, idx + delta))
  selectedId.value = list[next]!.id
}

function approveCurrent() {
  if (!activeTicket.value) return
  activeTicket.value.status = 'approved'
  activeTicket.value.comments.push({
    id: Date.now(),
    author: text('系统管理员', 'Administrator'),
    role: text('终审', 'Final review'),
    time: text('刚刚', 'Just now'),
    content: text('已核验单据与权限范围，批准通过。', 'Approved after scope verification.'),
    tone: 'primary'
  })
  toast.add({
    title: text(`已通过 ${activeTicket.value.code}`, `Approved ${activeTicket.value.code}`),
    description: activeTicket.value.title,
    icon: 'i-lucide-circle-check',
    color: 'success'
  })
}

function rejectCurrent() {
  if (!activeTicket.value) return
  activeTicket.value.status = 'rejected'
  activeTicket.value.comments.push({
    id: Date.now(),
    author: text('系统管理员', 'Administrator'),
    role: text('终审', 'Final review'),
    time: text('刚刚', 'Just now'),
    content: text('已退回发起人补充材料后重新提交。', 'Returned to requester for additional material.'),
    tone: 'error'
  })
  toast.add({
    title: text(`已驳回 ${activeTicket.value.code}`, `Rejected ${activeTicket.value.code}`),
    description: activeTicket.value.title,
    icon: 'i-lucide-circle-x',
    color: 'warning'
  })
}

function reopenCurrent() {
  if (!activeTicket.value) return
  activeTicket.value.status = 'pending'
  activeTicket.value.comments.push({
    id: Date.now(),
    author: text('系统管理员', 'Administrator'),
    role: text('流转控制', 'Workflow'),
    time: text('刚刚', 'Just now'),
    content: text('已重新打开该审批单，恢复为待审批状态。', 'Ticket reopened and returned to pending queue.'),
    tone: 'neutral'
  })
}

function submitComment(content: string) {
  const body = content.trim()
  if (!body || !activeTicket.value) return
  activeTicket.value.comments.push({
    id: Date.now(),
    author: text('系统管理员', 'Administrator'),
    role: text('批注', 'Reviewer'),
    time: text('刚刚', 'Just now'),
    content: body,
    tone: 'neutral'
  })
}

defineShortcuts({
  arrowup: {
    usingInput: false,
    handler: () => moveSelection(-1)
  },
  arrowdown: {
    usingInput: false,
    handler: () => moveSelection(1)
  },
  a: {
    usingInput: false,
    handler: () => {
      if (activeTicket.value?.status === 'pending') approveCurrent()
    }
  },
  r: {
    usingInput: false,
    handler: () => {
      if (activeTicket.value?.status === 'pending') rejectCurrent()
    }
  }
})

const ticketHistory = computed(() => {
  if (!activeTicket.value) return []
  return [
    {
      id: 2,
      tableName: 'approval_tickets',
      rowId: activeTicket.value.id,
      operation: 'update',
      actorName: activeTicket.value.requester,
      version: 2,
      createdAt: '2026-12-08T09:40:00Z',
      changes: { status: { before: 'pending', after: activeTicket.value.status } }
    },
    {
      id: 1,
      tableName: 'approval_tickets',
      rowId: activeTicket.value.id,
      operation: 'create',
      actorName: activeTicket.value.requester,
      version: 1,
      createdAt: '2026-12-07T16:15:00Z'
    }
  ]
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProSplitWorkspace
      v-model:mobile-list-open="drawerOpen"
      :default-size="32"
      :min-size="26"
      :max-size="42"
      :mobile-title="text('审批收件箱', 'Approval inbox')"
      :mobile-trigger-label="text('审批列表', 'Inbox list')"
    >
      <template #mobile-bar>
        <div
          v-if="activeTicket"
          class="flex items-center gap-1.5 text-xs text-muted"
        >
          <span class="font-mono font-medium text-highlighted">{{ activeTicket.code }}</span>
          <UBadge
            :color="statusMeta(activeTicket.status).color"
            variant="subtle"
            size="xs"
          >
            {{ statusMeta(activeTicket.status).label }}
          </UBadge>
        </div>
      </template>

      <template #list>
        <ProResourceList
          v-model="selectedId"
          :source="ticketSource"
          settings-key="showcase:master-detail-tickets"
          :search-fields="['code', 'title', 'requester']"
          :placeholder="text('搜索单号、标题或发起人...', 'Search code, title or requester...')"
          :filter-choices="{
            status: [
              { value: 'pending', label: text('待审批', 'Pending') },
              { value: 'approved', label: text('已通过', 'Approved') },
              { value: 'rejected', label: text('已驳回', 'Rejected') }
            ],
            priority: [
              { value: 'high', label: text('紧急', 'High') },
              { value: 'medium', label: text('中等', 'Medium') },
              { value: 'low', label: text('常规', 'Low') }
            ]
          }"
          surface-class="border-0 bg-muted/20 dark:bg-muted/15"
          list-class="!grid-cols-1 !gap-0 !p-0 divide-y divide-default/70"
          :compact-pagination="true"
          :auto-select-first="true"
          @select="drawerOpen = false"
        >
          <template #subheader>
            <div class="flex shrink-0 items-center justify-between gap-2 border-b border-default bg-muted/20 px-3 py-1.5">
              <div class="flex items-center gap-1">
                <UButton
                  v-for="item in [
                    { value: 'all' as const, label: text('全部', 'All'), count: tickets.length },
                    { value: 'pending' as const, label: text('待审批', 'Pending'), count: pendingCount },
                    { value: 'done' as const, label: text('已处理', 'Resolved'), count: doneCount }
                  ]"
                  :key="item.value"
                  size="xs"
                  :color="triageFilter === item.value ? 'primary' : 'neutral'"
                  :variant="triageFilter === item.value ? 'soft' : 'ghost'"
                  @click="triageFilter = item.value"
                >
                  <span>{{ item.label }}</span>
                  <span class="ms-1 text-[11px] opacity-70 tabular-nums">{{ item.count }}</span>
                </UButton>
              </div>
              <span class="hidden items-center gap-1 text-[10px] text-dimmed xl:inline-flex">
                <UKbd value="↑" size="sm" variant="subtle" />
                <UKbd value="↓" size="sm" variant="subtle" />
              </span>
            </div>
          </template>

          <template #card="{ item, active, select, onKeydown }">
            <div
              role="button"
              tabindex="0"
              :aria-pressed="active"
              class="group relative flex cursor-pointer flex-col gap-1.5 border-s-2 px-3.5 py-3 transition-colors outline-none focus-visible:bg-muted/45"
              :class="active
                ? 'border-primary bg-primary/[0.055] dark:bg-primary/[0.09]'
                : 'border-transparent hover:bg-muted/35'"
              @click="select"
              @keydown="onKeydown"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5">
                  <UIcon
                    :name="priorityMeta(item.priority).icon"
                    class="size-3.5 shrink-0"
                    :class="priorityMeta(item.priority).textClass"
                  />
                  <span
                    v-if="item.unread"
                    class="size-1.5 shrink-0 rounded-full bg-primary"
                  />
                  <p
                    class="truncate text-[13px] leading-5 text-highlighted"
                    :class="item.unread || active ? 'font-semibold' : 'font-medium'"
                  >
                    {{ item.title }}
                  </p>
                </div>
                <span class="shrink-0 text-[11px] text-dimmed tabular-nums">{{ item.shortTime }}</span>
              </div>

              <div class="flex items-center justify-between gap-2 ps-5 text-xs">
                <div class="flex min-w-0 items-center gap-1.5 text-muted">
                  <UAvatar :alt="item.requester" size="3xs" />
                  <span class="truncate">{{ item.requester }}</span>
                  <span class="text-dimmed">·</span>
                  <span class="shrink-0 font-mono text-[11px] text-dimmed">{{ item.code }}</span>
                </div>

                <div class="flex shrink-0 items-center gap-2">
                  <span
                    v-if="item.amount > 0"
                    class="font-mono text-[11px] font-medium text-toned tabular-nums"
                  >
                    {{ number(item.amount, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }) }}
                  </span>
                  <span class="inline-flex items-center gap-1.5 text-[11px] text-muted">
                    <span class="size-1.5 rounded-full" :class="statusMeta(item.status).dotClass" />
                    <span>{{ statusMeta(item.status).label }}</span>
                  </span>
                </div>
              </div>
            </div>
          </template>
        </ProResourceList>
      </template>

      <template #detail>
        <div v-if="activeTicket" class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
          <!-- 44px Linear Action Header -->
          <header class="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-default bg-default px-4 sm:px-6">
            <div class="flex min-w-0 items-center gap-2">
              <ProCopyableText :value="activeTicket.code" always-show-icon />
              <span class="text-dimmed">/</span>
              <span class="truncate text-xs text-muted">{{ text(...activeTicket.categoryLabel) }}</span>
              <UBadge
                :color="statusMeta(activeTicket.status).color"
                variant="subtle"
                size="xs"
                class="ms-1"
              >
                {{ statusMeta(activeTicket.status).label }}
              </UBadge>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <UTooltip :text="text('查看流转审计历史', 'View audit history')">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-lucide-history"
                  :aria-label="text('查看流转审计历史', 'View audit history')"
                  @click="historyOpen = true"
                />
              </UTooltip>

              <ProButtonConfirm
                v-if="activeTicket.status === 'pending'"
                :button="{ size: 'xs', color: 'neutral', variant: 'outline', label: text('驳回 (R)', 'Reject (R)') }"
                :confirm-button="{ size: 'xs', color: 'error', label: text('确认驳回', 'Confirm reject') }"
                :complete-button="{ size: 'xs', label: text('已驳回', 'Rejected') }"
                @confirm="rejectCurrent"
              />
              <UButton
                v-if="activeTicket.status === 'pending'"
                size="xs"
                color="primary"
                icon="i-lucide-check"
                :label="text('通过审批', 'Approve')"
                @click="approveCurrent"
              >
                <template #trailing>
                  <UKbd value="A" size="sm" variant="subtle" />
                </template>
              </UButton>
              <UButton
                v-else
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-rotate-ccw"
                :label="text('重新打开', 'Reopen')"
                @click="reopenCurrent"
              />
            </div>
          </header>

          <!-- Editorial Detail Canvas -->
          <ProScrollArea class="min-h-0 flex-1" viewport-class="px-5 py-6 sm:px-8" :enable-horizontal="false">
            <div class="mx-auto max-w-3xl space-y-6">
              <!-- Title & Requester Byline -->
              <div class="space-y-2.5">
                <h2 class="text-lg font-semibold tracking-tight text-highlighted">
                  {{ activeTicket.title }}
                </h2>
                <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <UAvatar :alt="activeTicket.requester" size="2xs" />
                  <span class="font-medium text-highlighted">{{ activeTicket.requester }}</span>
                  <span class="text-dimmed">·</span>
                  <span>{{ activeTicket.department }}</span>
                  <span class="text-dimmed">·</span>
                  <span class="tabular-nums">{{ text('提交于', 'Submitted') }} {{ activeTicket.createdAt }}</span>
                </div>
              </div>

              <!-- 4-Column Hairline Metadata Strip -->
              <dl class="grid grid-cols-2 divide-y divide-default overflow-hidden rounded-lg border border-default bg-muted/20 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div class="px-3.5 py-2.5">
                  <dt class="text-[11px] text-dimmed">
                    {{ text('审批状态', 'Status') }}
                  </dt>
                  <dd class="mt-1 flex items-center gap-1.5 text-xs font-medium text-highlighted">
                    <span class="size-2 rounded-full" :class="statusMeta(activeTicket.status).dotClass" />
                    <span>{{ statusMeta(activeTicket.status).label }}</span>
                  </dd>
                </div>
                <div class="px-3.5 py-2.5">
                  <dt class="text-[11px] text-dimmed">
                    {{ text('优先级', 'Priority') }}
                  </dt>
                  <dd class="mt-1 flex items-center gap-1.5 text-xs font-medium text-highlighted">
                    <UIcon :name="priorityMeta(activeTicket.priority).icon" class="size-3.5" :class="priorityMeta(activeTicket.priority).textClass" />
                    <span>{{ priorityMeta(activeTicket.priority).label }}</span>
                  </dd>
                </div>
                <div class="px-3.5 py-2.5">
                  <dt class="text-[11px] text-dimmed">
                    {{ text('涉及金额', 'Amount') }}
                  </dt>
                  <dd class="mt-1 text-xs font-medium text-highlighted tabular-nums">
                    {{ activeTicket.amount > 0
                      ? number(activeTicket.amount, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })
                      : text('非财务单据', 'Non-financial') }}
                  </dd>
                </div>
                <div class="px-3.5 py-2.5">
                  <dt class="text-[11px] text-dimmed">
                    {{ text('业务分类', 'Category') }}
                  </dt>
                  <dd class="mt-1 text-xs font-medium text-highlighted">
                    {{ text(...activeTicket.categoryLabel) }}
                  </dd>
                </div>
              </dl>

              <!-- Summary Prose -->
              <div class="space-y-2">
                <h3 class="text-xs font-medium text-dimmed">
                  {{ text('申请摘要', 'Summary') }}
                </h3>
                <p class="text-sm leading-6 text-toned">
                  {{ activeTicket.summary }}
                </p>
              </div>

              <!-- Horizontal Approval Chain -->
              <div class="space-y-3 border-t border-default pt-5">
                <h3 class="text-xs font-medium text-dimmed">
                  {{ text('审批节点进度', 'Approval stages') }}
                </h3>
                <ProApprovalFlow :steps="approvalSteps" />
              </div>

              <!-- Unified Activity Feed & Reply Composer -->
              <div class="space-y-3 border-t border-default pt-5">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-medium text-dimmed">
                    {{ text('协作沟通与流转记录', 'Activity & discussion') }}
                  </h3>
                  <span class="text-[11px] text-dimmed tabular-nums">{{ activityItems.length }}</span>
                </div>
                <ProActivityFeed
                  :items="activityItems"
                  :quick-replies="[
                    text('同意，按预算执行', 'Approved within budget'),
                    text('请补充供应商比价单', 'Please attach vendor quotes')
                  ]"
                  @submit="submitComment"
                />
              </div>
            </div>
          </ProScrollArea>
        </div>
      </template>
    </ProSplitWorkspace>

    <ProRowHistoryDrawer
      v-model:open="historyOpen"
      :entries="ticketHistory"
      :field-labels="{ status: text('审批状态', 'Status') }"
    />
  </div>
</template>
