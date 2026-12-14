<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import type { ContentNavigationLink } from '@nuxt/ui'
import * as z from 'zod'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'

type SectionKey
  = | 'profile'
    | 'appearance'
    | 'workspace'
    | 'channels'
    | 'mail'
    | 'alerts'
    | 'security'
    | 'sessions'
    | 'tokens'
    | 'webhooks'

const VALID_SECTIONS: readonly SectionKey[] = [
  'profile',
  'appearance',
  'workspace',
  'channels',
  'mail',
  'alerts',
  'security',
  'sessions',
  'tokens',
  'webhooks'
]

function normalizeSection(raw?: string): SectionKey {
  if (raw && (VALID_SECTIONS as readonly string[]).includes(raw)) return raw as SectionKey
  if (raw === 'general') return 'profile'
  if (raw === 'notifications') return 'mail'
  return 'profile'
}

const props = defineProps<{
  initialSection?: string
}>()

const { text } = useLibraryLocale()
const toast = useToast()
const route = useRoute()
const router = useRouter()

const activeSection = ref<SectionKey>(normalizeSection(props.initialSection))
watch(() => props.initialSection, (next) => {
  if (next) activeSection.value = normalizeSection(next)
})

function selectSection(next: SectionKey) {
  activeSection.value = next
  if (route.path === '/examples/components' && route.query.tab === 'settings') {
    void router.replace({ query: { tab: 'settings', section: next } })
  }
}

const searchTerm = ref('')
const filterInput = useTemplateRef('filterInput')
const navigationKey = computed(() => searchTerm.value.trim() ? 'filtered' : 'unfiltered')

defineShortcuts({
  '/': {
    usingInput: false,
    handler: () => {
      filterInput.value?.inputRef?.focus()
    }
  }
})

interface SectionNavItem {
  key: SectionKey
  zh: string
  en: string
  keywords: string
}

const navSchema: Array<{ path: string, zh: string, en: string, items: SectionNavItem[] }> = [
  {
    path: '#group-account',
    zh: '个人与工作区',
    en: 'Account & Workspace',
    items: [
      { key: 'profile', zh: '个人资料', en: 'Profile', keywords: 'name email bio 姓名 邮箱 简介' },
      { key: 'appearance', zh: '外观与语言', en: 'Appearance', keywords: 'theme dark light color primary neutral font icon radius layout breadcrumb animation locale 主题 颜色 主色 中性色 字体 图标 圆角 布局 标签 面包屑 语言' },
      { key: 'workspace', zh: '常规与工作区', en: 'General & workspace', keywords: 'general watermark maintenance domain export dir density 常规 品牌 水印 域名 时区 导出 密度 维护' }
    ]
  },
  {
    path: '#group-notifications',
    zh: '通知与告警',
    en: 'Notifications & Alerts',
    items: [
      { key: 'channels', zh: '个人通知偏好', en: 'Preferences', keywords: 'desktop digest email 桌面 摘要 更新' },
      { key: 'mail', zh: '工作区邮件服务', en: 'Mail service', keywords: 'smtp recipients health queue 409 收件人 告警 邮件' },
      { key: 'alerts', zh: '告警通道与定时', en: 'Alerts & Cron', keywords: 'slack webhook cron schedule 通道 定时' }
    ]
  },
  {
    path: '#group-security',
    zh: '安全与集成',
    en: 'Security & Integrations',
    items: [
      { key: 'security', zh: '账户与认证策略', en: 'Authentication', keywords: 'sso mfa lock cidr session 锁屏 白名单 会话' },
      { key: 'sessions', zh: '活跃会话设备', en: 'Active sessions', keywords: 'device browser chrome safari 设备 下线' },
      { key: 'tokens', zh: '访问令牌 (API Keys)', en: 'API tokens', keywords: 'token key secret scope 密钥 令牌' },
      { key: 'webhooks', zh: 'Webhook 与变更对比', en: 'Webhooks & diff', keywords: 'ping json diff audit retention 回调 差异 审计' }
    ]
  }
]

const filteredNavigation = computed<ContentNavigationLink[]>(() => {
  const q = searchTerm.value.trim().toLowerCase()
  return navSchema
    .map((group) => {
      const matched = group.items.filter(item =>
        !q
        || item.zh.toLowerCase().includes(q)
        || item.en.toLowerCase().includes(q)
        || item.keywords.toLowerCase().includes(q)
      )
      return {
        title: text(group.zh, group.en),
        path: group.path,
        children: matched.map(item => ({
          title: text(item.zh, item.en),
          path: '',
          active: activeSection.value === item.key,
          onClick: () => selectSection(item.key)
        }))
      }
    })
    .filter(group => group.children.length > 0)
})

const matchedSectionCount = computed(() =>
  filteredNavigation.value.reduce((sum, group) => sum + (group.children?.length ?? 0), 0)
)

const mobileSectionOptions = computed(() =>
  navSchema.flatMap(group =>
    group.items.map(item => ({
      value: item.key,
      label: `${text(group.zh, group.en)} · ${text(item.zh, item.en)}`
    }))
  )
)

const sectionMetaMap = computed<Record<SectionKey, { title: string, desc: string }>>(() => ({
  profile: {
    title: text('个人资料', 'Profile'),
    desc: text('管理你在工作区显示的姓名、联系邮箱与个人简介。', 'Manage your workspace name, contact email and short bio.')
  },
  appearance: {
    title: text('外观与偏好设置', 'Appearance & preferences'),
    desc: text('与右上角「偏好设置」抽屉实时双向同步，自定义配色、圆角、壳层布局及动效。', 'Bidirectionally synced with the Preferences drawer for theme colors, radius, layouts and motion.')
  },
  workspace: {
    title: text('常规与工作区', 'General & workspace'),
    desc: text('统一配置默认导出目录、展示密度、工作区标识与防泄密水印。', 'Configure export paths, table density, workspace identity and security watermarks.')
  },
  channels: {
    title: text('个人通知偏好', 'Notification preferences'),
    desc: text('控制日常摘要、桌面提醒与账户产品动态接收方式。', 'Control daily email digests, desktop notifications and workspace updates.')
  },
  mail: {
    title: text('工作区邮件服务', 'Workspace mail service'),
    desc: text('全局告警邮件配置，实时同步 /api/settings/mail（含 409 版本并发控制）。', 'Global alert settings persisted to /api/settings/mail with 409 optimistic locking.')
  },
  alerts: {
    title: text('告警通道与定时', 'Alerts & schedules'),
    desc: text('按通道分流异常告警并可视化编排周期调度表达式。', 'Route operational alerts across channels and customize scheduled Cron digests.')
  },
  security: {
    title: text('账户与认证策略', 'Account & authentication policies'),
    desc: text('管理屏幕锁定、登录提醒、企业 SSO / MFA 要求及网络访问白名单。', 'Manage screen lock, login alerts, Enterprise SSO / MFA enforcement and CIDR rules.')
  },
  sessions: {
    title: text('活跃会话设备', 'Active sessions'),
    desc: text('查看已登录当前工作区账号的终端会话并随时强制下线。', 'Review signed-in browsers or mobile devices and revoke inactive sessions.')
  },
  tokens: {
    title: text('个人访问令牌 (API Keys)', 'Personal access tokens'),
    desc: text('签发及管理用于自动化脚本或外部 WMS Webhook 的作用域令牌。', 'Issue and manage scoped integration keys for scripts and WMS webhooks.')
  },
  webhooks: {
    title: text('Webhook 与变更对比', 'Webhooks & configuration diff'),
    desc: text('配置订单事件回调、审计日志留存周期并实时核对未保存的配置差异。', 'Configure event webhooks, audit retention windows and inspect live diffs.')
  }
}))

// --- 1. Profile & Local Preferences ---
const user = useCookie<number>('v-demo-user', { default: () => 1 })
const role = useCookie<string>('v-demo-role', { default: () => 'admin' })
const profile = useLocalStorage(`v:demo-profile:${user.value}`, { name: 'Demo Admin', email: 'admin@example.com', bio: '' })
const profileDraft = ref({ ...profile.value })
const profileDirty = computed(() => JSON.stringify(profileDraft.value) !== JSON.stringify(profile.value))
const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email(),
  bio: z.string().max(300)
})

function resetProfileDraft() {
  profileDraft.value = { ...profile.value }
}

function saveProfile() {
  profile.value = { ...profileDraft.value }
  toast.add({ title: text('个人资料已保存', 'Profile saved'), color: 'success' })
}

const notifications = useLocalStorage(`v:demo-notifications:${user.value}`, {
  email: true,
  desktop: false,
  digest: false,
  product: true,
  security: true
})
const securityPrefs = useLocalStorage(`v:demo-security:${user.value}`, { sessionMinutes: 30, loginNotice: true })

function savedBrowserPref() {
  toast.add({ title: text('设置已保存到当前浏览器', 'Settings saved in this browser'), color: 'success' })
}

// --- 2. Workspace General Config & Diff Console ---
const defaultConfig = {
  workspaceName: 'Veken Cloud Workspace',
  domainSlug: 'veken-ops',
  exportDir: '~/Documents/Exports/Veken',
  exportHandler: 'xlsx' as 'xlsx' | 'csv' | 'preview',
  timezone: 'Asia/Shanghai',
  startupView: 'last' as 'last' | 'workbench' | 'showcase',
  keepTabsAlive: true,
  defaultWideView: false,
  preventSleepOnExport: true,
  tableDensity: 'comfortable' as 'compact' | 'comfortable' | 'relaxed',
  defaultPageSize: '20',
  autoArchiveDays: '90',
  compressHistory: true,
  validationSpeed: 'standard' as 'fast' | 'standard' | 'strict',
  watermarkEnabled: true,
  maintenanceMode: false,
  enforceSso: true,
  requireMfa: true,
  sessionMinutes: 60,
  ipAllowlist: ['10.22.0.0/16', '192.168.1.0/24'],
  notifyEmail: true,
  notifyWebhook: true,
  notifySlack: false,
  queueAlertThreshold: 120,
  digestCron: '0 9 * * 1',
  retentionDays: '90',
  webhookActive: true
}

const savedSnapshot = ref(JSON.parse(JSON.stringify(defaultConfig)))
const draft = ref(JSON.parse(JSON.stringify(defaultConfig)))
const exportDirPopoverOpen = ref(false)
const exportDirPresets = [
  '~/Documents/Exports/Veken',
  '~/Downloads/Freight-Reports',
  '/Volumes/Shared/WMS-Archive'
]

const dirtyKeysCount = computed(() =>
  Object.keys(defaultConfig).filter(key =>
    JSON.stringify(draft.value[key]) !== JSON.stringify(savedSnapshot.value[key])
  ).length
)
const isDraftDirty = computed(() => dirtyKeysCount.value > 0)

function resetDraft() {
  draft.value = JSON.parse(JSON.stringify(savedSnapshot.value))
}

function saveChanges() {
  savedSnapshot.value = JSON.parse(JSON.stringify(draft.value))
  toast.add({ title: text('工作区配置已保存（演示）', 'Workspace settings saved (demo)'), icon: 'i-lucide-circle-check', color: 'success' })
}

interface WorkspaceControlRow {
  key: keyof typeof defaultConfig
  kind: 'toggle' | 'switch'
  label: string
  description?: string
  items?: Array<{ value: string, label: string, icon?: string }>
  groupClass?: string
}

const workspaceControlRows = computed<WorkspaceControlRow[]>(() => [
  {
    key: 'exportHandler',
    kind: 'toggle',
    label: text('默认报表打开方式', 'Default report handler'),
    description: text('导出后自动采用的格式与预览行为', 'Preferred format when opening exported tables.'),
    items: [
      { value: 'xlsx', label: 'Excel', icon: 'i-lucide-file-spreadsheet' },
      { value: 'csv', label: 'CSV', icon: 'i-lucide-file-text' },
      { value: 'preview', label: text('在线预览', 'Preview'), icon: 'i-lucide-eye' }
    ]
  },
  {
    key: 'timezone',
    kind: 'toggle',
    label: text('默认业务时区', 'Timezone'),
    description: text('用于统一换算船期 ETA、进境滞报基准与日志时间', 'Normalizes vessel ETA, customs cutoffs and audit logs.'),
    items: [
      { value: 'Asia/Shanghai', label: text('上海', 'Shanghai') },
      { value: 'UTC', label: 'UTC' },
      { value: 'America/Los_Angeles', label: text('洛杉矶', 'LA') },
      { value: 'Europe/London', label: text('伦敦', 'London') }
    ]
  },
  {
    key: 'startupView',
    kind: 'toggle',
    label: text('启动默认界面', 'Startup view'),
    description: text('选择重新打开应用时优先展示的内容页签', 'Initial screen shown after signing in to workspace.'),
    items: [
      { value: 'last', label: text('上次打开', 'Last open') },
      { value: 'workbench', label: text('工作台', 'Dashboard') },
      { value: 'showcase', label: text('示例中心', 'Showcase') }
    ]
  },
  { key: 'keepTabsAlive', kind: 'switch', label: text('保留多页签常驻缓存', 'Keep open tabs cached') },
  { key: 'defaultWideView', kind: 'switch', label: text('默认使用宽屏内容视图', 'Default wide workspace view') },
  { key: 'preventSleepOnExport', kind: 'switch', label: text('批量导出时防止系统休眠', 'Prevent sleep during exports') },
  {
    key: 'tableDensity',
    kind: 'toggle',
    label: text('表格默认密度', 'Default table density'),
    items: [
      { value: 'compact', label: text('紧凑', 'Compact') },
      { value: 'comfortable', label: text('标准', 'Default') },
      { value: 'relaxed', label: text('宽松', 'Relaxed') }
    ]
  },
  {
    key: 'defaultPageSize',
    kind: 'toggle',
    label: text('默认每页加载条数', 'Default page size'),
    groupClass: 'tabular-nums',
    items: ['10', '20', '50', '100'].map(v => ({ value: v, label: v }))
  },
  {
    key: 'autoArchiveDays',
    kind: 'toggle',
    label: text('自动归档过期草稿', 'Auto-archive inactive drafts'),
    items: [
      { value: '7', label: text('7 天', '7d') },
      { value: '30', label: text('30 天', '30d') },
      { value: '90', label: text('90 天', '90d') },
      { value: 'never', label: text('永不', 'Never') }
    ]
  },
  { key: 'compressHistory', kind: 'switch', label: text('压缩本地保存的变更历史', 'Compress local change history') },
  {
    key: 'validationSpeed',
    kind: 'toggle',
    label: text('表单校验与响应档位', 'Validation strictness'),
    items: [
      { value: 'fast', label: text('极速', 'Fast') },
      { value: 'standard', label: text('标准', 'Standard') },
      { value: 'strict', label: text('严谨', 'Strict') }
    ]
  }
])

// --- 3. Live /api/settings/mail Integration ---
const mail = ref({
  version: 1,
  enabled: false,
  recipients: 'admin@example.com',
  health: true,
  sync: true,
  circuit: true,
  queue: false,
  toolChange: false,
  recovery: true,
  queueSeconds: 60,
  repeatSeconds: 3600,
  recoverySeconds: 60
})
const mailSaved = ref('')
const mailLoading = ref(false)
const mailBusy = ref(false)
const mailError = ref('')
const mailLoaded = ref(false)

function mailErrorMessage(error: unknown) {
  const status = (error as { statusCode?: number }).statusCode
  if (status === 409) return text('设置已被更新，请重新加载已保存配置后再修改。', 'Settings have changed. Reload the saved configuration before editing.')
  if (status === 403) return text('当前身份没有管理工作区邮件配置的权限。', 'Your current identity cannot manage workspace mail settings.')
  if (status === 400) return text('请检查收件人邮箱与提醒策略后重试。', 'Check recipients and alert delivery settings, then try again.')
  return text('暂时无法连接，请稍后重试。', 'Unable to connect. Please try again.')
}

const mailDirty = computed(() => mailLoaded.value && JSON.stringify(mail.value) !== mailSaved.value)

async function mailRequest(method: 'GET' | 'PUT' | 'POST', body?: Record<string, unknown>) {
  return await $fetch<{ data: typeof mail.value }>('/api/settings/mail', {
    method,
    body,
    headers: { 'X-Demo-User': String(user.value), 'X-Demo-Role': role.value }
  })
}

async function loadMail() {
  mailLoading.value = true
  mailError.value = ''
  try {
    const result = await mailRequest('GET')
    mail.value = result.data
    mailSaved.value = JSON.stringify(mail.value)
    mailLoaded.value = true
  } catch (error) {
    mailError.value = mailErrorMessage(error)
  } finally {
    mailLoading.value = false
  }
}

watch(activeSection, (value) => {
  if (value === 'mail' && !mailLoaded.value) void loadMail()
}, { immediate: true })

async function saveMail() {
  mailBusy.value = true
  mailError.value = ''
  try {
    const result = await mailRequest('PUT', mail.value)
    mail.value = result.data
    mailSaved.value = JSON.stringify(mail.value)
    toast.add({ title: text('邮件通知设置已保存', 'Mail settings saved'), color: 'success' })
  } catch (error) {
    mailError.value = mailErrorMessage(error)
  } finally {
    mailBusy.value = false
  }
}

async function testMail() {
  mailBusy.value = true
  mailError.value = ''
  try {
    await mailRequest('POST')
    toast.add({
      title: text('Mock 邮件测试成功', 'Mock mail test passed'),
      description: text('已验证已保存的收件人与通知配置，未发送真实邮件。', 'Saved configuration validated. No real email was sent.'),
      color: 'success'
    })
  } catch (error) {
    mailError.value = mailErrorMessage(error)
  } finally {
    mailBusy.value = false
  }
}

const showWorkspaceDirtyBar = computed(() =>
  ['workspace', 'alerts', 'security', 'webhooks'].includes(activeSection.value) && isDraftDirty.value
)

const isAnyDirty = computed(() =>
  (activeSection.value === 'profile' && profileDirty.value)
  || (activeSection.value === 'mail' && mailDirty.value)
  || showWorkspaceDirtyBar.value
)

function handleDiscardActive() {
  if (activeSection.value === 'profile') resetProfileDraft()
  else if (activeSection.value === 'mail') void loadMail()
  else resetDraft()
}

function handleSaveActive() {
  if (activeSection.value === 'profile') saveProfile()
  else if (activeSection.value === 'mail') void saveMail()
  else saveChanges()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default lg:flex-row">
    <!-- Left Docs-style ContentNavigation Aside -->
    <aside class="hidden w-60 shrink-0 flex-col border-e border-default bg-default lg:flex">
      <div class="space-y-1.5 p-3 pb-2">
        <UInput
          ref="filterInput"
          v-model="searchTerm"
          size="sm"
          variant="soft"
          icon="i-lucide-search"
          :placeholder="text('全量检索设置...', 'Search settings...')"
          class="w-full"
        >
          <template #trailing>
            <UButton
              v-if="searchTerm"
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-x"
              @click="searchTerm = ''"
            />
            <UKbd
              v-else
              value="/"
              variant="subtle"
              class="bg-transparent text-muted ring-muted"
            />
          </template>
        </UInput>
        <p
          v-if="searchTerm.trim()"
          class="px-1 text-[11px] tabular-nums text-muted"
        >
          {{ text(`命中 ${matchedSectionCount} 个相关分组`, `${matchedSectionCount} matching section(s)`) }}
        </p>
      </div>

      <ProScrollArea
        class="min-h-0 flex-1"
        viewport-class="px-4 pt-2 pb-5"
        :enable-horizontal="false"
      >
        <UContentNavigation
          v-if="filteredNavigation.length"
          :key="navigationKey"
          :collapsible="false"
          :navigation="filteredNavigation"
          highlight
          :ui="{
            trigger: 'cursor-default',
            link: 'cursor-pointer'
          }"
        />
        <div
          v-else
          class="py-8 text-center text-xs text-muted"
        >
          {{ text('未找到匹配的设置项', 'No matching settings') }}
        </div>
      </ProScrollArea>
    </aside>

    <!-- Mobile / Tablet Compact Switcher -->
    <div class="flex shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-4 py-2 lg:hidden">
      <span class="text-xs font-medium text-muted">{{ text('设置分组', 'Section') }}</span>
      <USelect
        :model-value="activeSection"
        size="xs"
        class="w-60"
        :items="mobileSectionOptions"
        @update:model-value="val => selectSection(val as SectionKey)"
      />
    </div>

    <!-- Main Bordered Settings Canvas on Subtle Backdrop -->
    <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/25 dark:bg-default">
      <ProScrollArea
        class="min-h-0 flex-1"
        viewport-class="px-5 py-6 pb-20 sm:px-8"
        :enable-horizontal="false"
      >
        <div class="mx-auto w-full max-w-3xl space-y-7">
          <header class="space-y-1">
            <h1 class="text-lg font-semibold tracking-tight text-highlighted sm:text-xl">
              {{ sectionMetaMap[activeSection].title }}
            </h1>
            <p class="text-xs leading-5 text-muted sm:text-sm">
              {{ sectionMetaMap[activeSection].desc }}
            </p>
          </header>

          <!-- 1. Profile -->
          <div v-if="activeSection === 'profile'" class="space-y-6">
            <SettingsSection
              :title="text('基本信息', 'Basic profile')"
              :description="text('用于在表格审批记录与通知中心标识操作人身份。', 'Displayed in table audit history and workspace activity feeds.')"
            >
              <UForm
                :schema="profileSchema"
                :state="profileDraft"
                class="space-y-5 py-5"
                @submit="saveProfile"
              >
                <UFormField name="name" :label="text('姓名', 'Name')" required>
                  <UInput v-model="profileDraft.name" class="w-full" />
                </UFormField>
                <UFormField name="email" :label="text('邮箱', 'Email')" required>
                  <UInput v-model="profileDraft.email" type="email" class="w-full" />
                </UFormField>
                <UFormField name="bio" :label="text('个人简介', 'Bio')">
                  <UTextarea v-model="profileDraft.bio" class="w-full" :rows="3" />
                </UFormField>
                <div class="flex justify-end">
                  <UButton type="submit" :label="text('保存资料', 'Save profile')" />
                </div>
              </UForm>
            </SettingsSection>
          </div>

          <!-- 2. Appearance, Layout & General (Dogfooded ThemeEditor) -->
          <div v-else-if="activeSection === 'appearance'" class="space-y-6">
            <ProLayoutThemeEditor embedded />
          </div>

          <!-- 3. General & Workspace -->
          <div v-else-if="activeSection === 'workspace'" class="space-y-7">
            <SettingsSection
              :title="text('常规与工作区配置', 'General & workspace preferences')"
              :description="text('配置组织标识、默认导出位置及日常操作习惯。', 'Configure workspace identity, default export paths and everyday behavior.')"
            >
              <template #actions>
                <UButton
                  to="/examples/manage/organization"
                  size="xs"
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-building-2"
                  :label="text('组织与成员管理', 'Organization & members')"
                />
              </template>

              <SettingsRow
                :label="text('工作区名称', 'Workspace name')"
                :description="text('显示在浏览器标题与防泄密水印签名中', 'Displayed in browser titles and workspace watermarks.')"
              >
                <UInput v-model="draft.workspaceName" size="sm" class="w-60" />
              </SettingsRow>

              <SettingsRow
                :label="text('二级域名标识', 'Domain slug')"
                :description="text('用于生成工作区专属访问前缀与回调地址', 'Used for workspace subdomain routing and callback URLs.')"
              >
                <UInput v-model="draft.domainSlug" size="sm" class="w-60 font-mono" />
              </SettingsRow>

              <SettingsRow
                :label="text('默认导出文件夹', 'Default export directory')"
                :description="text('选择批量下载报关单据与台账表格的本地目标路径', 'Destination directory for batch exports and logistics sheets.')"
              >
                <div class="flex items-center gap-2">
                  <span class="max-w-48 truncate font-mono text-xs text-muted">{{ draft.exportDir }}</span>
                  <UPopover v-model:open="exportDirPopoverOpen" :content="{ align: 'end', sideOffset: 6 }">
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="outline"
                      :label="text('更改', 'Change')"
                    />
                    <template #content>
                      <div class="w-72 space-y-2.5 p-3">
                        <p class="text-xs font-medium text-highlighted">
                          {{ text('选择常用路径或自定义', 'Choose preset or custom path') }}
                        </p>
                        <div class="space-y-1">
                          <button
                            v-for="presetDir in exportDirPresets"
                            :key="presetDir"
                            type="button"
                            class="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left font-mono text-[11px] transition-colors hover:bg-muted"
                            :class="draft.exportDir === presetDir ? 'bg-primary/10 text-primary' : 'text-muted'"
                            @click="() => { draft.exportDir = presetDir; exportDirPopoverOpen = false }"
                          >
                            <span class="truncate">{{ presetDir }}</span>
                            <UIcon v-if="draft.exportDir === presetDir" name="i-lucide-check" class="size-3.5 shrink-0" />
                          </button>
                        </div>
                        <UInput
                          v-model="draft.exportDir"
                          size="xs"
                          class="w-full font-mono"
                          :placeholder="text('输入自定义路径...', 'Custom path...')"
                        />
                      </div>
                    </template>
                  </UPopover>
                </div>
              </SettingsRow>

              <SettingsRow
                v-for="row in workspaceControlRows"
                :key="row.key"
                :label="row.label"
                :description="row.description"
              >
                <UToggleGroup
                  v-if="row.kind === 'toggle'"
                  v-model="draft[row.key]"
                  :items="row.items"
                  size="xs"
                  color="neutral"
                  active-color="neutral"
                  active-variant="outline"
                  class="gap-0.5 rounded-md bg-muted p-0.5"
                  :class="row.groupClass"
                />
                <USwitch
                  v-else
                  v-model="draft[row.key]"
                  :aria-label="row.label"
                />
              </SettingsRow>
            </SettingsSection>

            <SettingsSection
              :title="text('防泄密水印与维护模式', 'Watermark & maintenance')"
              :description="text('修改水印开关后可直接在下方实时预览。', 'Toggle watermark below for an instant canvas preview.')"
            >
              <SettingsRow :label="text('启用全局防泄密水印', 'Global watermark')">
                <USwitch v-model="draft.watermarkEnabled" :aria-label="text('启用全局防泄密水印', 'Global watermark')" />
              </SettingsRow>
              <div class="py-3.5">
                <div class="h-24 overflow-hidden rounded-lg border border-default bg-muted/25">
                  <ProWatermark :text="[draft.workspaceName, 'Preview']" :disabled="!draft.watermarkEnabled">
                    <div class="relative z-10 flex size-full flex-col justify-between p-3">
                      <p class="text-xs font-medium text-highlighted">
                        {{ draft.workspaceName }}
                      </p>
                      <p class="text-[11px] text-muted">
                        {{ text('工作区表格与报表将自动继承当前水印签名。', 'Tables and detail drawers inherit this watermark signature.') }}
                      </p>
                    </div>
                  </ProWatermark>
                </div>
              </div>
              <SettingsRow
                :label="text('维护只读模式', 'Read-only maintenance')"
                :description="text('开启后仅允许只读查询，冻结写入接口。', 'Freeze write endpoints while keeping read queries available.')"
              >
                <USwitch v-model="draft.maintenanceMode" color="warning" :aria-label="text('维护只读模式', 'Read-only maintenance')" />
              </SettingsRow>
            </SettingsSection>
          </div>

          <!-- 4-6. Notifications, Mail & Alerts -->
          <ShowcaseSettingsNotificationSettingsPanels
            v-else-if="activeSection === 'channels' || activeSection === 'mail' || activeSection === 'alerts'"
            v-model:notifications="notifications"
            v-model:draft="draft"
            v-model:mail="mail"
            :section="activeSection"
            :mail-dirty="mailDirty"
            :mail-loading="mailLoading"
            :mail-busy="mailBusy"
            :mail-error="mailError"
            :mail-loaded="mailLoaded"
            @saved-pref="savedBrowserPref"
            @save-mail="saveMail"
            @test-mail="testMail"
            @load-mail="loadMail"
          />

          <!-- 7-10. Security, Sessions, Tokens & Webhooks -->
          <ShowcaseSettingsSecuritySettingsPanels
            v-else
            v-model:draft="draft"
            v-model:security-prefs="securityPrefs"
            :section="activeSection"
            :saved-snapshot="savedSnapshot"
            @saved-pref="savedBrowserPref"
          />
        </div>
      </ProScrollArea>

      <ProUnsavedBar
        :dirty="isAnyDirty"
        :saving="mailBusy"
        :change-count="showWorkspaceDirtyBar ? dirtyKeysCount : undefined"
        :show-diff-button="showWorkspaceDirtyBar && activeSection !== 'webhooks'"
        position="sticky"
        @diff="selectSection('webhooks')"
        @discard="handleDiscardActive"
        @save="handleSaveActive"
      />
    </div>
  </div>
</template>
