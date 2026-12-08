<script setup lang="ts">
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date'
import type { DateValue } from 'reka-ui'
import type { AsyncSelectCombinedValue, DateShortcut } from '#v/types'

const { text } = useLibraryLocale()
const toast = useToast()
const workspace = useWorkspace()
const commandOpen = useState<boolean>('v-demo-command-open', () => false)

// Column 1 state
const demoEmail = ref('')
const userQuery = ref('')
const demoUsers = [
  { name: '陈若楠', handle: 'ruonanchen', role: '架构师' },
  { name: '林知远', handle: 'zhiyuan', role: '产品经理' },
  { name: '周予安', handle: 'yuanzhou', role: '前端工程' }
]
const filteredUsers = computed(() => {
  const q = userQuery.value.trim().toLowerCase()
  if (!q) return demoUsers
  return demoUsers.filter(u => u.name.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q))
})
const calendarDate = shallowRef(new CalendarDate(2026, 12, 8))
const pickedDate = shallowRef<DateValue>()
const dateShortcuts = computed<DateShortcut[]>(() => [
  { label: text('今天', 'Today'), dateFn: () => today(getLocalTimeZone()) },
  { label: text('7 天后', '+7d'), dateFn: () => today(getLocalTimeZone()).add({ days: 7 }) }
])
const notifPrefs = reactive({
  transactions: true,
  security: true,
  marketing: false
})

// Column 2 state
const transferAmount = ref(1200)
const fromAccount = ref('main')
const toAccount = ref('savings')
const inviteEmailA = ref('alex@example.com')
const inviteRoleA = ref('editor')
const inviteEmailB = ref('sam@example.com')
const inviteRoleB = ref('viewer')
const selectedMembers = ref<AsyncSelectCombinedValue>({ values: [], extraModels: [] })
const inviteLink = 'https://app.v-nuxt-ui.dev/invite/x8f2k'
const weeklyBars = [
  { day: 'Mon', val: 58, count: '52.4K' },
  { day: 'Tue', val: 72, count: '61.8K' },
  { day: 'Wed', val: 48, count: '44.1K' },
  { day: 'Thu', val: 86, count: '69.2K' },
  { day: 'Fri', val: 68, count: '58.9K' },
  { day: 'Sat', val: 94, count: '74.3K' },
  { day: 'Sun', val: 76, count: '57.5K' }
]
const activeBar = ref(5)
const confirmCount = ref(0)

// Column 3 state
const issueTitle = ref('')
const issueSeverity = ref('medium')
const issueModule = ref<string | number>('table')
const issueSteps = ref('')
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
  {
    value: 'access',
    label: text('权限中心', 'Access control'),
    icon: 'i-lucide-shield-check'
  }
])
const goalPercent = ref(80)
const shortcutRows = computed(() => [
  { label: text('全局命令', 'Search'), keys: ['⌘', 'K'] },
  { label: text('快捷跳转', 'Quick actions'), keys: ['⌘', 'J'] },
  { label: text('锁屏保护', 'Lock screen'), keys: ['⌥', 'L'] }
])

// Column 4 state
const showWatermarkDemo = ref(true)
const watermarkDismissed = ref(false)
const authTab = ref('account')
const accountForm = reactive({ name: '陈若楠', username: 'ruonanchen' })
const passwordForm = reactive({ current: '', next: '' })
const contributorAvatars = [
  { alt: 'Ruonan' },
  { alt: 'Zhiyuan' },
  { alt: 'Yuanzhou' },
  { alt: 'Qinghe' },
  { alt: 'Wanqing' }
]

async function copyInvite() {
  try {
    await navigator.clipboard.writeText(inviteLink)
    toast.add({ title: text('邀请链接已复制', 'Invite link copied'), icon: 'i-lucide-circle-check', color: 'success' })
  } catch {
    toast.add({ title: text('请手动复制链接', 'Copy manually'), icon: 'i-lucide-triangle-alert', color: 'warning' })
  }
}

function submitIssue() {
  toast.add({
    title: text('问题反馈已记录', 'Issue logged'),
    description: issueTitle.value.trim() || text('未命名工单（仅本地演示）', 'Untitled demo ticket'),
    icon: 'i-lucide-circle-check',
    color: 'success'
  })
  issueTitle.value = ''
  issueSteps.value = ''
}
</script>

<template>
  <ProScrollArea class="min-h-0 flex-1 bg-muted/25 dark:bg-default" :enable-horizontal="false">
    <div class="grid grid-cols-1 items-start gap-3.5 p-4 md:grid-cols-2 xl:grid-cols-4">
      <!-- Column 1 -->
      <div class="flex flex-col gap-3.5">
        <div class="space-y-3.5 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <UFormField
            :label="text('工作邮箱', 'Your email')"
            :description="text('仅用于接收系统通知与告警。', 'We will never share your email.')"
            required
          >
            <UInput
              v-model="demoEmail"
              icon="i-lucide-mail"
              size="sm"
              placeholder="name@company.com"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="text('全局检索', 'Search')">
            <button
              type="button"
              class="flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-default bg-default px-2.5 text-xs text-muted transition-colors hover:bg-muted/40"
              @click="commandOpen = true"
            >
              <span class="flex min-w-0 items-center gap-1.5">
                <UIcon name="i-lucide-search" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ text('搜索组件、页面或命令...', 'Search docs & pages...') }}</span>
              </span>
              <span class="flex shrink-0 items-center gap-0.5">
                <UKbd value="meta" size="sm" />
                <UKbd value="K" size="sm" />
              </span>
            </button>
          </UFormField>
        </div>

        <div class="overflow-hidden rounded-xl border border-default bg-default shadow-2xs">
          <div class="border-b border-default p-2.5">
            <UInput
              v-model="userQuery"
              icon="i-lucide-search"
              size="sm"
              variant="none"
              :placeholder="text('筛选成员与快捷操作...', 'Search users and actions...')"
              class="w-full"
            >
              <template v-if="userQuery" #trailing>
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  icon="i-lucide-x"
                  @click="userQuery = ''"
                />
              </template>
            </UInput>
          </div>

          <div class="p-2">
            <p class="px-2 py-1 text-[11px] font-medium text-dimmed">
              {{ text('团队成员', 'Users') }}
            </p>
            <button
              v-for="u in filteredUsers"
              :key="u.handle"
              type="button"
              class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60"
              @click="toast.add({ title: `${u.name} · @${u.handle}`, description: u.role, icon: 'i-lucide-user-round', color: 'neutral' })"
            >
              <UAvatar :alt="u.name" size="2xs" />
              <span class="font-medium text-highlighted">{{ u.name }}</span>
              <span class="truncate text-dimmed">@{{ u.handle }}</span>
            </button>

            <div class="my-1.5 border-t border-default" />

            <button
              v-for="act in [
                { icon: 'i-lucide-file-plus-2', label: text('新建入库单', 'New inbound order'), key: 'N', to: '/examples/inbound/new' },
                { icon: 'i-lucide-shield-check', label: text('配置权限策略', 'Manage policies'), key: 'P', to: '/examples/manage/policies' },
                { icon: 'i-lucide-sliders-horizontal', label: text('打开系统设置', 'System settings'), key: 'S', to: '/examples/settings' }
              ]"
              :key="act.label"
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-muted transition-colors hover:bg-muted/60 hover:text-highlighted"
              @click="navigateTo(act.to)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <UIcon :name="act.icon" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ act.label }}</span>
              </span>
              <span class="flex shrink-0 items-center gap-0.5">
                <UKbd value="meta" size="sm" />
                <UKbd :value="act.key" size="sm" />
              </span>
            </button>
          </div>
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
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

        <div class="rounded-xl border border-default bg-default p-4 shadow-2xs">
          <h3 class="text-sm font-semibold text-highlighted">
            {{ text('通知开关', 'Notifications') }}
          </h3>
          <p class="mt-0.5 text-xs text-muted">
            {{ text('即时生效的通道订阅控制。', 'Choose what alerts reach you.') }}
          </p>
          <div class="mt-3.5 space-y-3">
            <div
              v-for="item in [
                { key: 'transactions' as const, title: text('单据流转提醒', 'Order alerts'), desc: text('入库签收、出库与退单动态', 'Inbound & settlement updates') },
                { key: 'security' as const, title: text('权限变更告警', 'Security alerts'), desc: text('策略赋权与敏感导出审计', 'Policy edits & export audits') },
                { key: 'marketing' as const, title: text('版本更新播报', 'Release digest'), desc: text('组件库发版与最佳实践周报', 'Library releases & weekly tips') }
              ]"
              :key="item.key"
              class="flex items-center justify-between gap-3"
            >
              <div class="flex min-w-0 items-start gap-2.5">
                <USwitch v-model="notifPrefs[item.key]" :aria-label="item.title" class="mt-0.5" />
                <div class="min-w-0">
                  <p class="text-xs font-medium text-highlighted">
                    {{ item.title }}
                  </p>
                  <p class="text-[11px] text-muted">
                    {{ item.desc }}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Column 2 -->
      <div class="flex flex-col gap-3.5">
        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('资金划转', 'Transfer funds') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('多账户即时调拨与数值步进。', 'Move budget across workspace accounts.') }}
            </p>
          </div>

          <UFormField :label="text('划转金额 (CNY)', 'Amount')">
            <UInputNumber
              v-model="transferAmount"
              size="sm"
              :min="100"
              :step="100"
              class="w-full tabular-nums"
            />
          </UFormField>

          <UFormField :label="text('转出账户', 'From')">
            <USelect
              v-model="fromAccount"
              size="sm"
              class="w-full"
              :items="[
                { label: text('企业基本户 · 8402', 'Main Checking · 8402'), value: 'main' },
                { label: text('研发专项户 · 3109', 'R&D Account · 3109'), value: 'rd' }
              ]"
            />
          </UFormField>

          <UFormField :label="text('转入账户', 'To')">
            <USelect
              v-model="toAccount"
              size="sm"
              class="w-full"
              :items="[
                { label: text('高收益备付金 · 1192', 'Reserve Savings · 1192'), value: 'savings' },
                { label: text('仓储结算户 · 5021', 'Logistics · 5021'), value: 'wms' }
              ]"
            />
          </UFormField>

          <div class="space-y-1 border-t border-default pt-2.5 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-muted">{{ text('预计到账', 'Estimated arrival') }}</span>
              <span class="font-medium text-highlighted">{{ text('实时到账', 'Today') }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">{{ text('转账手续费', 'Transaction fee') }}</span>
              <span class="font-medium text-highlighted tabular-nums">¥0.00</span>
            </div>
          </div>

          <UButton
            block
            size="sm"
            color="primary"
            :label="text(`确认划转 ¥${transferAmount.toLocaleString()}`, `Confirm transfer ¥${transferAmount.toLocaleString()}`)"
            @click="toast.add({ title: text('资金划转已提交', 'Transfer submitted'), description: text(`已受理 ¥${transferAmount.toLocaleString()} 划转指令`, `Queued transfer of ¥${transferAmount.toLocaleString()}`), icon: 'i-lucide-circle-check', color: 'success' })"
          />
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('邀请团队成员', 'Invite your team') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('批量邀约并支持远程成员异步检索。', 'Add members or pick from the directory.') }}
            </p>
          </div>

          <div class="grid grid-cols-[1fr_6.5rem] gap-2">
            <UInput v-model="inviteEmailA" size="sm" />
            <USelect
              v-model="inviteRoleA"
              size="sm"
              :items="[
                { label: text('编辑者', 'Editor'), value: 'editor' },
                { label: text('管理员', 'Admin'), value: 'admin' }
              ]"
            />
            <UInput v-model="inviteEmailB" size="sm" />
            <USelect
              v-model="inviteRoleB"
              size="sm"
              :items="[
                { label: text('只读', 'Viewer'), value: 'viewer' },
                { label: text('编辑者', 'Editor'), value: 'editor' }
              ]"
            />
          </div>

          <UFormField :label="text('或从组织目录异步检索', 'Or select existing users (ProAsyncSelect)')">
            <ProAsyncSelect
              v-model="selectedMembers"
              :source="workspace.resource('users')"
              :search-fields="['nickname', 'username']"
              label-field="nickname"
              value-field="id"
              multiple
              :placeholder="text('搜索成员...', 'Search members...')"
            />
          </UFormField>

          <div class="flex items-center gap-1.5">
            <UInput
              :model-value="inviteLink"
              readonly
              size="sm"
              class="min-w-0 flex-1 font-mono text-xs"
            />
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              square
              icon="i-lucide-copy"
              :aria-label="text('复制链接', 'Copy link')"
              @click="copyInvite"
            />
          </div>

          <UButton
            block
            size="sm"
            color="neutral"
            :label="text('发送邀请', 'Send invites')"
            @click="toast.add({ title: text('邀请邮件已加入发送队列', 'Invites queued'), icon: 'i-lucide-send', color: 'success' })"
          />
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div class="flex items-start justify-between gap-2">
            <div>
              <p class="text-xs font-medium text-muted">
                {{ text('周访问与接口调用', 'Visitors') }}
              </p>
              <p class="mt-0.5 text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
                418.2K
              </p>
            </div>
            <UBadge
              color="primary"
              variant="soft"
              size="xs"
              class="tabular-nums"
            >
              +10%
            </UBadge>
          </div>

          <div class="flex h-24 items-end gap-1.5 pt-2">
            <UTooltip
              v-for="(bar, idx) in weeklyBars"
              :key="bar.day"
              :text="`${bar.day}: ${bar.count}`"
            >
              <button
                type="button"
                class="group flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1"
                @click="activeBar = idx"
              >
                <span
                  class="w-full rounded-t-md transition-colors"
                  :class="activeBar === idx ? 'bg-primary' : 'bg-primary/75 group-hover:bg-primary'"
                  :style="{ height: `${bar.val}%` }"
                />
                <span class="text-[10px] text-dimmed">{{ bar.day }}</span>
              </button>
            </UTooltip>
          </div>
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-highlighted">{{ text('二次确认与提示', 'Confirm & toasts') }}</span>
            <UBadge
              color="neutral"
              variant="subtle"
              size="xs"
              class="tabular-nums"
            >
              {{ text('已确认', 'Confirmed') }} {{ confirmCount }}
            </UBadge>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <ProButtonConfirm
              :button="{ size: 'xs', label: text('重置缓存', 'Reset cache'), icon: 'i-lucide-rotate-ccw', variant: 'outline' }"
              :confirm-button="{ size: 'xs', label: text('再次点击确认', 'Click to confirm') }"
              :complete-button="{ size: 'xs', label: text('完成', 'Done') }"
              @confirm="confirmCount++"
            />
            <UButton
              size="xs"
              color="success"
              variant="soft"
              icon="i-lucide-circle-check"
              :label="text('成功', 'Success')"
              @click="toast.add({ title: text('操作执行成功', 'Action succeeded'), description: text('所有变更已实时同步至工作区。', 'Changes synced to workspace.'), icon: 'i-lucide-circle-check', color: 'success' })"
            />
            <UButton
              size="xs"
              color="info"
              variant="soft"
              icon="i-lucide-info"
              :label="text('信息', 'Info')"
              @click="toast.add({ title: text('后台任务排队中', 'Background job queued'), description: text('预计耗时 12 秒，完成后自动通知。', 'Estimated completion in 12s.'), icon: 'i-lucide-info', color: 'info' })"
            />
            <UButton
              size="xs"
              color="warning"
              variant="soft"
              icon="i-lucide-triangle-alert"
              :label="text('警告', 'Warning')"
              @click="toast.add({ title: text('接近配额阈值提醒', 'Approaching quota limit'), description: text('当前窗口已占用 88% API 配额。', '88% of current window quota used.'), icon: 'i-lucide-triangle-alert', color: 'warning' })"
            />
            <UButton
              size="xs"
              color="error"
              variant="soft"
              icon="i-lucide-circle-x"
              :label="text('错误', 'Error')"
              @click="toast.add({ title: text('请求校验未通过', 'Validation failed'), description: text('请检查必填字段或稍后重试。', 'Check required fields and retry.'), icon: 'i-lucide-circle-x', color: 'error' })"
            />
          </div>
          <ProTruncateTooltip
            :text="text('ProTruncateTooltip 自动识别单行文本溢出并在悬停时展示完整描述。', 'ProTruncateTooltip detects single-line truncation and reveals full text on hover.')"
            class="text-xs text-muted"
          />
        </div>
      </div>

      <!-- Column 3 -->
      <div class="flex flex-col gap-3.5">
        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('提交问题单', 'Report a bug') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('集成树形模块选择器与结构化描述。', 'Structured triage with ProTreeSelect.') }}
            </p>
          </div>

          <UFormField :label="text('问题标题', 'Title')">
            <UInput
              v-model="issueTitle"
              size="sm"
              :placeholder="text('一句话概括遇到的现象...', 'Brief description of the issue')"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-2">
            <UFormField :label="text('严重程度', 'Severity')">
              <USelect
                v-model="issueSeverity"
                size="sm"
                class="w-full"
                :items="[
                  { label: text('高优', 'High'), value: 'high' },
                  { label: text('中等', 'Medium'), value: 'medium' },
                  { label: text('低优', 'Low'), value: 'low' }
                ]"
              />
            </UFormField>
            <UFormField :label="text('所属模块', 'Component')">
              <ProTreeSelect
                v-model="issueModule"
                :items="moduleTree"
                size="sm"
              />
            </UFormField>
          </div>

          <UFormField :label="text('复现步骤', 'Steps to reproduce')">
            <UTextarea
              v-model="issueSteps"
              :rows="3"
              size="sm"
              :placeholder="text('1. 打开页面... 2. 点击筛选... 3. 观察结果', '1. Go to... 2. Click on... 3. See error')"
              class="w-full"
            />
          </UFormField>

          <div class="flex items-center justify-between gap-2 pt-1">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-paperclip"
              :label="text('上传附件', 'Attach file')"
              @click="toast.add({ title: text('已模拟附加诊断快照', 'Diagnostic snapshot attached'), icon: 'i-lucide-paperclip', color: 'neutral' })"
            />
            <UButton
              size="xs"
              color="primary"
              variant="soft"
              :label="text('提交工单', 'Submit bug')"
              @click="submitIssue"
            />
          </div>
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('季度交付目标', 'Delivery goal') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('拖动下方滑块实时预览环形进度。', 'Drag slider to preview ProCircleProgress.') }}
            </p>
          </div>

          <div class="flex flex-col items-center py-2">
            <ProCircleProgress
              :text="`${goalPercent}%`"
              text-color="primary"
              :stroke-width="3"
              :arcs="[{ percent: goalPercent, color: 'primary' }]"
              class="size-28"
            />
            <p class="mt-2 text-lg font-semibold text-highlighted tabular-nums">
              ¥{{ Math.round(goalPercent * 300).toLocaleString() }}
            </p>
            <p class="text-[11px] text-dimmed tabular-nums">
              {{ text(`目标总额 ¥30,000`, `Target ¥30,000`) }}
            </p>
          </div>

          <USlider
            v-model="goalPercent"
            :min="0"
            :max="100"
            :aria-label="text('调整完成度', 'Adjust goal percentage')"
          />

          <div class="flex items-center justify-between border-t border-default pt-2.5 text-xs">
            <span class="text-muted">{{ text('预计达成节点', 'Projected finish') }}</span>
            <span class="font-medium text-highlighted tabular-nums">2026-12</span>
          </div>
        </div>

        <div class="space-y-3.5 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('里程碑进度', 'Milestone targets') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('2026 年度核心工程指标追踪。', 'Active milestones for 2026.') }}
            </p>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-medium tracking-wide text-dimmed uppercase">{{ text('基础设施自动化', 'INFRA COVERAGE') }}</span>
              <span class="text-muted tabular-nums">65%</span>
            </div>
            <p class="text-base font-semibold text-highlighted tabular-nums">
              420,000 ops/d
            </p>
            <UProgress :model-value="65" size="sm" />
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-medium tracking-wide text-dimmed uppercase">{{ text('单据无纸化归档', 'WMS ARCHIVE') }}</span>
              <span class="text-muted tabular-nums">32%</span>
            </div>
            <p class="text-base font-semibold text-highlighted tabular-nums">
              85,000 docs
            </p>
            <UProgress :model-value="32" size="sm" />
          </div>
        </div>

        <div class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              {{ text('快捷键与语义状态', 'Shortcuts & badges') }}
            </h3>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('内置键盘导航与主题语义令牌。', 'Keyboard bindings and semantic colors.') }}
            </p>
          </div>

          <div class="space-y-1.5">
            <div
              v-for="row in shortcutRows"
              :key="row.label"
              class="flex items-center justify-between text-xs"
            >
              <span class="text-muted">{{ row.label }}</span>
              <div class="flex items-center gap-1">
                <UKbd
                  v-for="k in row.keys"
                  :key="k"
                  :value="k"
                  size="sm"
                />
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5 border-t border-default pt-2.5">
            <UBadge
              v-for="color in (['primary', 'success', 'warning', 'error', 'info', 'neutral'] as const)"
              :key="color"
              :color="color"
              variant="subtle"
              size="xs"
            >
              {{ color }}
            </UBadge>
          </div>
        </div>
      </div>

      <!-- Column 4 -->
      <div class="flex flex-col gap-3.5">
        <div class="flex flex-col items-center rounded-xl border border-default bg-default px-4 py-6 text-center shadow-2xs">
          <div class="flex size-10 items-center justify-center rounded-full bg-muted/70 text-muted">
            <UIcon name="i-lucide-landmark" class="size-5" />
          </div>
          <h3 class="mt-3 text-sm font-semibold text-highlighted">
            {{ text('关联仓储结算账户', 'Connect settlement bank') }}
          </h3>
          <p class="mt-1 text-xs leading-5 text-muted">
            {{ text('绑定企业收款主体后可自动核销入库结算单据。', 'Link your account to automate inbound settlement payouts.') }}
          </p>
          <UButton
            size="sm"
            color="primary"
            variant="soft"
            icon="i-lucide-plug-zap"
            class="mt-4"
            :label="text('启用自动核销', 'Set up payouts')"
            @click="toast.add({ title: text('已进入账户绑定向导（演示）', 'Bank connection wizard opened'), icon: 'i-lucide-plug-zap', color: 'primary' })"
          />
        </div>

        <div
          v-if="!watermarkDismissed"
          class="space-y-3 rounded-xl border border-default bg-default p-4 shadow-2xs"
        >
          <div class="flex items-start gap-3">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UIcon name="i-lucide-shield-alert" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('安全水印引擎就绪', 'Watermark Engine Plus') }}
              </h3>
              <p class="mt-1 text-xs leading-5 text-muted">
                {{ text('支持明暗主题自适应斜向防泄密水印与全局审计日志追溯。', 'Theme-adaptive canvas watermark for sensitive workspaces and tables.') }}
              </p>
            </div>
          </div>

          <div class="h-24 overflow-hidden rounded-lg border border-default bg-muted/25">
            <ProWatermark :text="['V-Nuxt-UI', 'Confidential']" :disabled="!showWatermarkDemo">
              <div class="relative z-10 flex size-full flex-col justify-between p-3">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-highlighted">{{ text('受控画布预览', 'Protected canvas') }}</span>
                  <USwitch v-model="showWatermarkDemo" size="xs" :aria-label="text('开关水印', 'Toggle watermark')" />
                </div>
                <p class="text-[11px] text-muted">
                  {{ text('切换开关或主题色实时预览水印效果。', 'Toggle switch or theme color to preview.') }}
                </p>
              </div>
            </ProWatermark>
          </div>

          <div class="flex items-center justify-end gap-2">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :label="text('暂不提示', 'Dismiss')"
              @click="watermarkDismissed = true"
            />
            <UButton
              to="/docs/components/watermark"
              size="xs"
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-arrow-right"
              :label="text('查看文档', 'Learn more')"
            />
          </div>
        </div>

        <div class="space-y-3.5 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <UTabs
            v-model="authTab"
            size="sm"
            variant="pill"
            :items="[
              { label: text('账号资料', 'Account'), value: 'account', icon: 'i-lucide-user-round' },
              { label: text('修改密码', 'Password'), value: 'password', icon: 'i-lucide-lock' }
            ]"
          />

          <div v-if="authTab === 'account'" class="space-y-3">
            <UFormField :label="text('显示名称', 'Name')">
              <UInput v-model="accountForm.name" size="sm" class="w-full" />
            </UFormField>
            <UFormField :label="text('登录用户名', 'Username')">
              <UInput v-model="accountForm.username" size="sm" class="w-full font-mono" />
            </UFormField>
          </div>

          <div v-else class="space-y-3">
            <UFormField :label="text('当前密码', 'Current password')">
              <UInput
                v-model="passwordForm.current"
                type="password"
                size="sm"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="text('新密码', 'New password')">
              <UInput
                v-model="passwordForm.next"
                type="password"
                size="sm"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>

        <div class="space-y-4 rounded-xl border border-default bg-default p-4 shadow-2xs">
          <div>
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ text('活跃协作者', 'Contributors') }}
              </h3>
              <UBadge
                color="neutral"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              >
                312
              </UBadge>
            </div>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('由工程团队与社区共同维护。', 'Built by engineering & community.') }}
            </p>
            <div class="mt-3 flex items-center gap-2">
              <UAvatarGroup size="sm" :max="5">
                <UAvatar v-for="c in contributorAvatars" :key="c.alt" :alt="c.alt" />
              </UAvatarGroup>
              <span class="text-xs text-dimmed tabular-nums">+307</span>
            </div>
          </div>

          <div class="border-t border-default pt-4 text-center">
            <h4 class="text-sm font-semibold text-highlighted">
              {{ text('快捷登录入口', 'Login') }}
            </h4>
            <p class="mt-0.5 text-xs text-muted">
              {{ text('支持企业 SSO 与单点登录协议。', 'Enter your credentials to access your account.') }}
            </p>
            <div class="mt-3 space-y-2">
              <UButton
                block
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-shield-check"
                :label="text('企业 SSO 单点登录', 'Continue with Enterprise SSO')"
                @click="navigateTo('/login/pwd')"
              />
              <UButton
                block
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-key-round"
                :label="text('密码登录页示例', 'Open Login Template')"
                @click="navigateTo('/login/pwd')"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </ProScrollArea>
</template>
