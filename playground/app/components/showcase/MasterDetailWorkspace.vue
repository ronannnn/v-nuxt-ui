<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import type { SplitterItem } from '@nuxt/ui'
import type { FieldMetadata } from '#v/infra/contracts'
import { createLocalQuerySource } from '#v/infra/local'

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

const [DefineListPane, ReuseListPane] = createReusableTemplate()
const [DefineDetailPane, ReuseDetailPane] = createReusableTemplate()

const splitterActive = ref(true)
onActivated(() => {
  splitterActive.value = true
})
onDeactivated(() => {
  splitterActive.value = false
})

const splitItems: SplitterItem[] = [
  { id: 'tickets-list', slot: 'list', defaultSize: 32, minSize: 26, maxSize: 42 },
  { id: 'tickets-detail', slot: 'detail', minSize: 50 }
]

const drawerOpen = ref(false)
const historyOpen = ref(false)
const commentText = ref('')
const triageFilter = ref<'all' | 'pending' | 'done'>('all')

const tickets = ref<ApprovalTicket[]>([
  {
    id: 1,
    code: 'APR-091',
    title: '华东冷链仓温控传感器紧急扩容采购',
    category: 'procurement',
    categoryLabel: ['资产采购', 'Procurement'],
    priority: 'high',
    status: 'pending',
    requester: '周予安',
    department: '仓储运营中心',
    amount: 68500,
    createdAt: '2026-12-08 09:40',
    shortTime: '09:40',
    unread: true,
    summary: '上海嘉定冷链 3 号库新增 40 组高精度 LoRa 温湿度探头，保障双十二生鲜波次全链路 2-8℃ 零断链监控，已完成三家合格供应商比价与 SLA 验收标准评审。',
    comments: [
      { id: 1, author: '周予安', role: '发起人', time: '09:40', content: '已完成三家供应商比价，附件含硬件质保 3 年 SLA 指标与嘉定仓安装排期表。', tone: 'neutral' },
      { id: 2, author: '运营主管', role: '初审', time: '10:05', content: '现场探头缺口属实，预算在 Q4 仓配应急专项额度内，建议加快终审。', tone: 'primary' }
    ]
  },
  {
    id: 2,
    code: 'APR-090',
    title: '授予研发中心只读审计日志导出权限',
    category: 'access',
    categoryLabel: ['权限申请', 'Access'],
    priority: 'medium',
    status: 'pending',
    requester: '林知远',
    department: '平台研发',
    amount: 0,
    createdAt: '2026-12-08 09:12',
    shortTime: '09:12',
    unread: true,
    summary: '用于 Q4 合规自查与链路耗时回归分析，申请有效期 7 天，仅开放脱敏操作摘要导出并受全局防泄密水印保护。',
    comments: [
      { id: 1, author: '林知远', role: '发起人', time: '09:12', content: '仅导出脱敏后的操作摘要字段，不包含手机号与凭证令牌。', tone: 'neutral' }
    ]
  },
  {
    id: 3,
    code: 'APR-089',
    title: '报关单 INB-20261206-002 异常差异核销',
    category: 'inbound',
    categoryLabel: ['异常核销', 'Inbound'],
    priority: 'high',
    status: 'pending',
    requester: '许清和',
    department: '关务与质检',
    amount: 24300,
    createdAt: '2026-12-07 17:55',
    shortTime: '昨天',
    unread: false,
    summary: '供应商少发 2 箱冷媒配件，仓库已生成索赔备忘单并与承运商确认签字，申请按实收 18 箱数量先行放行上架。',
    comments: [
      { id: 1, author: '许清和', role: '发起人', time: '昨天 17:55', content: '开箱核验照片与异常回执已归档至入库附件库。', tone: 'neutral' }
    ]
  },
  {
    id: 4,
    code: 'APR-088',
    title: 'v0.4.2 生产环境灰度发布窗口申请',
    category: 'release',
    categoryLabel: ['发布变更', 'Release'],
    priority: 'medium',
    status: 'approved',
    requester: '陈若楠',
    department: '架构平台组',
    amount: 0,
    createdAt: '2026-12-07 15:20',
    shortTime: '昨天',
    unread: false,
    summary: '升级多布局顶栏与页面级工具栏组件，保持 KeepAlive 路由零重建切换并同步明暗双主题表面层级。',
    comments: [
      { id: 1, author: '系统管理员', role: '终审', time: '昨天 16:02', content: '已通过全部单元测试与消费端构建门禁，批准进入 20% 灰度放量。', tone: 'primary' }
    ]
  },
  {
    id: 5,
    code: 'APR-087',
    title: '华南大区年度云资源弹性配额预算追加',
    category: 'budget',
    categoryLabel: ['预算调剂', 'Budget'],
    priority: 'low',
    status: 'pending',
    requester: '苏晚晴',
    department: '财务中心',
    amount: 120000,
    createdAt: '2026-12-06 11:30',
    shortTime: '12-06',
    unread: false,
    summary: '为支撑 Q1 峰值波次预测计算节点扩容，从年度结余池进行预算内调剂，不影响部门总预算红线。',
    comments: []
  },
  {
    id: 6,
    code: 'APR-086',
    title: '临时测试账号外部公网白名单开放申请',
    category: 'access',
    categoryLabel: ['权限申请', 'Access'],
    priority: 'high',
    status: 'rejected',
    requester: '陆星野',
    department: '应用研发',
    amount: 0,
    createdAt: '2026-12-05 18:10',
    shortTime: '12-05',
    unread: false,
    summary: '申请临时开放非 VPN 环境直连测试集群后台 API 接口。',
    comments: [
      { id: 1, author: '安全负责人', role: '安全审核', time: '12-05 18:45', content: '不符合零信任安全基线，请改走堡垒机或 SSO 隧道接入。', tone: 'error' }
    ]
  }
])

const selectedId = ref<number>(1)
const activeTicket = computed(() => tickets.value.find(t => t.id === selectedId.value) ?? tickets.value[0])

watch(activeTicket, (ticket) => {
  if (ticket) ticket.unread = false
})

const pendingCount = computed(() => tickets.value.filter(t => t.status === 'pending').length)
const doneCount = computed(() => tickets.value.filter(t => t.status !== 'pending').length)

const listFields: FieldMetadata[] = [
  { key: 'code', type: 'string', nullable: false, operators: ['eq', 'contains'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'title', type: 'string', nullable: false, operators: ['contains'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'status', type: 'enum', enum: ['pending', 'approved', 'rejected'], nullable: false, operators: ['eq', 'in'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: true },
  { key: 'priority', type: 'enum', enum: ['high', 'medium', 'low'], nullable: false, operators: ['eq', 'in'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: true },
  { key: 'requester', type: 'string', nullable: false, operators: ['contains'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'amount', type: 'number', nullable: false, operators: ['gte', 'lte', 'between'], readable: true, filterable: true, sortable: true, aggregatable: true, groupable: false }
]

const ticketSource = computed(() => {
  const scope = triageFilter.value
  return createLocalQuerySource({
    resource: `approval-tickets:${scope}`,
    rows: () => tickets.value.filter((item) => {
      if (scope === 'pending') return item.status === 'pending'
      if (scope === 'done') return item.status !== 'pending'
      return true
    }),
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
    return {
      color: 'success' as const,
      dotClass: 'bg-success',
      label: text('已通过', 'Approved')
    }
  }
  if (status === 'rejected') {
    return {
      color: 'error' as const,
      dotClass: 'bg-error',
      label: text('已驳回', 'Rejected')
    }
  }
  return {
    color: 'warning' as const,
    dotClass: 'bg-warning',
    label: text('待审批', 'Pending')
  }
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

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.add({ title: text(`已复制单号 ${code}`, `Copied ${code}`), icon: 'i-lucide-copy-check', color: 'neutral' })
  } catch {
    toast.add({ title: code, icon: 'i-lucide-hash', color: 'neutral' })
  }
}

function submitComment(preset?: string) {
  const body = (preset ?? commentText.value).trim()
  if (!body || !activeTicket.value) return
  activeTicket.value.comments.push({
    id: Date.now(),
    author: text('系统管理员', 'Administrator'),
    role: text('批注', 'Reviewer'),
    time: text('刚刚', 'Just now'),
    content: body,
    tone: 'neutral'
  })
  if (!preset) commentText.value = ''
}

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
    <DefineListPane>
      <ProResourceList
        v-model="selectedId"
        :source="ticketSource"
        settings-key="showcase:master-detail-tickets"
        :search-fields="['code', 'title', 'requester']"
        placeholder="搜索单号、标题或发起人..."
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
        surface-class="border-0 bg-default"
        list-class="!grid-cols-1 !gap-0 !p-0 divide-y divide-default/70"
        :compact-pagination="true"
        :auto-select-first="true"
        @select="drawerOpen = false"
      >
        <template #subheader>
          <div class="flex shrink-0 items-center gap-1 border-b border-default bg-muted/20 px-3 py-1.5">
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
    </DefineListPane>

    <DefineDetailPane>
      <div v-if="activeTicket" class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
        <!-- 44px Linear Action Header -->
        <header class="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-default bg-default px-4 sm:px-6">
          <div class="flex min-w-0 items-center gap-2">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-panel-left-open"
              class="lg:hidden"
              :aria-label="text('切换审批列表', 'Open inbox list')"
              @click="drawerOpen = true"
            />
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted transition-colors hover:bg-muted hover:text-highlighted"
              :title="text('点击复制单号', 'Click to copy')"
              @click="copyCode(activeTicket.code)"
            >
              <span>{{ activeTicket.code }}</span>
              <UIcon name="i-lucide-copy" class="size-3 text-dimmed" />
            </button>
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
              :button="{ size: 'xs', color: 'neutral', variant: 'outline', label: text('驳回', 'Reject') }"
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
            />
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
        <ProScrollArea class="min-h-0 flex-1" viewport-class="px-5 py-6 sm:px-8">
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

            <!-- Horizontal Workflow Stage Strip -->
            <div class="space-y-2.5 border-t border-default pt-5">
              <h3 class="text-xs font-medium text-dimmed">
                {{ text('审批节点进度', 'Approval stages') }}
              </h3>
              <div class="grid grid-cols-3 gap-2">
                <div
                  v-for="(stage, idx) in [
                    { title: text('发起申请', 'Submitted'), actor: activeTicket.requester, state: 'done' },
                    { title: text('部门复核', 'Dept review'), actor: activeTicket.department, state: 'done' },
                    {
                      title: text('终审归档', 'Final decision'),
                      actor: text('系统管理员', 'Administrator'),
                      state: activeTicket.status === 'pending' ? 'current' : activeTicket.status
                    }
                  ]"
                  :key="idx"
                  class="flex items-center gap-2 rounded-lg border px-3 py-2"
                  :class="stage.state === 'current'
                    ? 'border-primary/40 bg-primary/[0.04]'
                    : 'border-default bg-default'"
                >
                  <UIcon
                    :name="stage.state === 'done' || stage.state === 'approved'
                      ? 'i-lucide-circle-check-big'
                      : stage.state === 'rejected'
                        ? 'i-lucide-circle-x'
                        : 'i-lucide-clock-3'"
                    class="size-4 shrink-0"
                    :class="stage.state === 'done' || stage.state === 'approved'
                      ? 'text-success'
                      : stage.state === 'rejected'
                        ? 'text-error'
                        : 'text-primary'"
                  />
                  <div class="min-w-0">
                    <p class="truncate text-xs font-medium text-highlighted">
                      {{ stage.title }}
                    </p>
                    <p class="truncate text-[11px] text-dimmed">
                      {{ stage.actor }}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <!-- Vertical Hairline Activity & Comments Timeline -->
            <div class="space-y-4 border-t border-default pt-5">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-medium text-dimmed">
                  {{ text('协作沟通与流转记录', 'Activity') }}
                </h3>
                <span class="text-[11px] text-dimmed tabular-nums">{{ activeTicket.comments.length }}</span>
              </div>

              <div v-if="activeTicket.comments.length" class="relative space-y-5 ps-5 before:absolute before:inset-y-1.5 before:start-2 before:w-px before:bg-border">
                <div
                  v-for="note in activeTicket.comments"
                  :key="note.id"
                  class="relative space-y-1.5"
                >
                  <span
                    class="absolute top-1 -start-[17px] flex size-3.5 items-center justify-center rounded-full border border-default bg-default"
                  >
                    <span
                      class="size-1.5 rounded-full"
                      :class="note.tone === 'primary' ? 'bg-success' : note.tone === 'error' ? 'bg-error' : 'bg-accented'"
                    />
                  </span>

                  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div class="flex items-center gap-2">
                      <UAvatar :alt="note.author" size="3xs" />
                      <span class="font-medium text-highlighted">{{ note.author }}</span>
                      <span class="text-[11px] text-dimmed">{{ note.role }}</span>
                    </div>
                    <span class="text-[11px] text-dimmed tabular-nums">{{ note.time }}</span>
                  </div>

                  <p class="rounded-lg border border-default/80 bg-muted/25 px-3.5 py-2.5 text-xs leading-5 text-toned">
                    {{ note.content }}
                  </p>
                </div>
              </div>

              <UEmpty
                v-else
                icon="i-lucide-message-square-dashed"
                :title="text('暂无审批讨论', 'No activity yet')"
                :description="text('可在下方输入批注或直接使用快捷回复模版。', 'Add a comment below or pick a quick template.')"
                class="py-6"
              />
            </div>
          </div>
        </ProScrollArea>

        <!-- Refined Bottom Reply Composer -->
        <div class="shrink-0 border-t border-default bg-default px-4 py-3 sm:px-6">
          <div class="mx-auto max-w-3xl rounded-xl border border-default bg-muted/20 p-2.5 transition-colors focus-within:border-primary/60 focus-within:bg-default">
            <UTextarea
              v-model="commentText"
              :rows="2"
              autoresize
              :maxrows="4"
              size="sm"
              variant="none"
              :placeholder="text('输入审核批注或沟通意见...', 'Leave a comment or review decision...')"
              class="w-full"
              @keydown.meta.enter="submitComment()"
              @keydown.ctrl.enter="submitComment()"
            />

            <div class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-default/70 pt-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <UButton
                  v-for="preset in [
                    text('同意，按预算执行', 'Approved within budget'),
                    text('请补充供应商比价单', 'Please attach vendor quotes')
                  ]"
                  :key="preset"
                  size="xs"
                  color="neutral"
                  variant="soft"
                  :label="preset"
                  @click="submitComment(preset)"
                />
              </div>

              <div class="flex items-center gap-2">
                <span class="hidden items-center gap-0.5 text-[11px] text-dimmed sm:inline-flex">
                  <UKbd value="meta" size="sm" />
                  <UKbd value="enter" size="sm" />
                </span>
                <UButton
                  size="xs"
                  color="primary"
                  icon="i-lucide-send"
                  :disabled="!commentText.trim()"
                  :label="text('发送批注', 'Comment')"
                  @click="submitComment()"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </DefineDetailPane>

    <!-- Desktop Split Pane -->
    <div class="hidden min-h-0 flex-1 lg:flex">
      <USplitter
        :items="splitItems"
        :disabled="!splitterActive"
        :ui="{
          root: 'h-full min-h-0 flex-1',
          panel: 'flex min-h-0 flex-col overflow-hidden',
          handle: 'bg-border w-px hover:bg-primary/50 transition-colors'
        }"
      >
        <template #list>
          <ReuseListPane />
        </template>
        <template #detail>
          <ReuseDetailPane />
        </template>
      </USplitter>
    </div>

    <!-- Mobile Master-Detail Fallback -->
    <div class="flex min-h-0 flex-1 flex-col lg:hidden">
      <ReuseDetailPane />
      <USlideover
        v-model:open="drawerOpen"
        side="left"
        :title="text('审批收件箱', 'Approval inbox')"
        :ui="{ content: 'w-80 max-w-[85vw] p-0' }"
      >
        <template #body>
          <div class="flex h-full flex-col overflow-hidden">
            <ReuseListPane />
          </div>
        </template>
      </USlideover>
    </div>

    <ProRowHistoryDrawer
      v-model:open="historyOpen"
      :entries="ticketHistory"
      :field-labels="{ status: text('审批状态', 'Status') }"
    />
  </div>
</template>
