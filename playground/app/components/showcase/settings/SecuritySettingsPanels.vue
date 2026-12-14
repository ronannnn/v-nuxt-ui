<script setup lang="ts">
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'

interface ApiTokenEntry {
  id: string
  name: string
  secret: string
  scope: string
  created: string
}

defineProps<{
  section: 'security' | 'sessions' | 'tokens' | 'webhooks'
  savedSnapshot: Record<string, any>
}>()

const draft = defineModel<Record<string, any>>('draft', { required: true })
const securityPrefs = defineModel<{ sessionMinutes: number, loginNotice: boolean }>('securityPrefs', { required: true })

const emit = defineEmits<{
  'saved-pref': []
}>()

const { text } = useLibraryLocale()
const app = useApp()
const toast = useToast()

const activeSessions = ref([
  { id: 'cur', device: 'MacBook Pro · Chrome 131', location: 'Shanghai, CN · 192.168.1.24', active: true, time: text('当前活跃', 'Active now') },
  { id: 's2', device: 'iPhone 16 Pro · Safari', location: 'Shanghai, CN · 10.22.4.18', active: false, time: text('2 小时前', '2h ago') },
  { id: 's3', device: 'Windows Workstation · Edge', location: 'Suzhou, CN · 10.18.9.55', active: false, time: text('昨天 18:40', 'Yesterday') }
])

function revokeSession(id: string) {
  activeSessions.value = activeSessions.value.filter(s => s.id !== id)
  toast.add({ title: text('已强制下线该设备会话', 'Session signed out'), color: 'neutral' })
}

const apiTokens = ref<ApiTokenEntry[]>([
  { id: 'tk-1', name: 'WMS Warehouse Webhook', secret: 'vnui_live_9f2a8b104c98e1c81e', scope: 'inbound:write', created: '2026-11-18' },
  { id: 'tk-2', name: 'CI Audit Exporter', secret: 'vnui_live_3c71d29e88f012a40b', scope: 'audit:read', created: '2026-10-04' }
])
const newTokenModalOpen = ref(false)
const newTokenName = ref('')
const newTokenScope = ref('inbound:read')
const createdTokenSecret = ref('')

const tokenScopeItems = [
  { value: 'inbound:read', label: 'inbound:read' },
  { value: 'inbound:write', label: 'inbound:write' },
  { value: 'orders:export', label: 'orders:export' },
  { value: 'audit:read', label: 'audit:read' }
]

const retentionItems = computed(() => [
  { value: '30', label: text('30 天', '30d') },
  { value: '90', label: text('90 天', '90d') },
  { value: '180', label: text('180 天', '180d') },
  { value: '365', label: text('365 天', '365d') }
])

function createApiToken() {
  const label = newTokenName.value.trim() || text('未命名令牌', 'Untitled token')
  const raw = `vnui_live_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`
  apiTokens.value.unshift({
    id: `tk-${Date.now()}`,
    name: label,
    secret: raw,
    scope: newTokenScope.value,
    created: '2026-12-07'
  })
  createdTokenSecret.value = raw
  newTokenName.value = ''
  toast.add({ title: text('个人访问令牌已创建', 'Personal access token created'), color: 'success' })
}

function revokeApiToken(id: string) {
  apiTokens.value = apiTokens.value.filter(t => t.id !== id)
  toast.add({ title: text('访问令牌已吊销', 'Token revoked'), color: 'neutral' })
}
</script>

<template>
  <!-- Authentication & Security Policies -->
  <div v-if="section === 'security'" class="space-y-6">
    <SettingsSection
      :title="text('账户与锁屏偏好', 'Account security')"
      :description="text('管理屏幕锁定与新设备登录提醒。', 'Manage screen lock and login alert preferences.')"
    >
      <SettingsRow
        :label="text('屏幕锁定', 'Screen lock')"
        :description="text('临时离开工位时立即锁定当前界面（快捷键 Alt+L）。', 'Lock the workspace immediately when stepping away (Alt+L).')"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          icon="i-lucide-lock"
          :label="text('立即锁屏', 'Lock now')"
          @click="app.lockScreen()"
        />
      </SettingsRow>
      <SettingsRow
        :label="text('登录提醒', 'Login notices')"
        :description="text('在新设备登录时提醒。', 'Notify when a new device signs in.')"
      >
        <USwitch
          v-model="securityPrefs.loginNotice"
          :aria-label="text('登录提醒', 'Login notices')"
          @update:model-value="emit('saved-pref')"
        />
      </SettingsRow>
    </SettingsSection>

    <SettingsSection
      :title="text('身份认证策略', 'Authentication policies')"
      :description="text('控制单点登录、双因素校验与 IP 访问白名单。', 'Enforce SSO, MFA, session expiration and IP allowlist.')"
    >
      <SettingsRow :label="text('强制企业 SSO 登录', 'Enforce Enterprise SSO')">
        <USwitch v-model="draft.enforceSso" :aria-label="text('强制企业 SSO 登录', 'Enforce SSO')" />
      </SettingsRow>
      <SettingsRow :label="text('敏感操作开启 MFA', 'Require MFA for exports')">
        <USwitch v-model="draft.requireMfa" :aria-label="text('敏感操作开启 MFA', 'Require MFA')" />
      </SettingsRow>
      <SettingsRow
        :label="text('会话有效期（分钟）', 'Session lifetime (minutes)')"
        :description="`${draft.sessionMinutes} ${text('分钟无操作自动锁定', 'min idle lock')}`"
      >
        <div class="flex w-52 items-center gap-3">
          <USlider
            v-model="draft.sessionMinutes"
            :min="15"
            :max="240"
            :step="15"
            class="flex-1"
          />
          <span class="w-10 text-right font-mono text-xs tabular-nums">{{ draft.sessionMinutes }}m</span>
        </div>
      </SettingsRow>
      <div class="space-y-2 py-4">
        <p class="text-sm font-medium text-highlighted">
          {{ text('允许接入的 CIDR 网段', 'Allowed CIDR ranges') }}
        </p>
        <UInputTags v-model="draft.ipAllowlist" size="sm" class="w-full" />
      </div>
    </SettingsSection>
  </div>

  <!-- Active Sessions -->
  <div v-else-if="section === 'sessions'" class="space-y-6">
    <SettingsSection :title="text('已登录终端', 'Signed-in devices')">
      <SettingsRow
        v-for="s in activeSessions"
        :key="s.id"
        :label="s.device"
        :description="`${s.location} · ${s.time}`"
      >
        <UBadge
          v-if="s.active"
          color="success"
          variant="subtle"
        >
          {{ text('当前设备', 'Current') }}
        </UBadge>
        <UButton
          v-else
          size="xs"
          color="error"
          variant="ghost"
          :label="text('强制下线', 'Sign out')"
          @click="revokeSession(s.id)"
        />
      </SettingsRow>
    </SettingsSection>
  </div>

  <!-- API Tokens -->
  <div v-else-if="section === 'tokens'" class="space-y-6">
    <SettingsSection :title="text('访问令牌列表', 'Issued tokens')">
      <template #actions>
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-plus"
          :label="text('新建令牌', 'New token')"
          @click="() => { createdTokenSecret = ''; newTokenModalOpen = true }"
        />
      </template>
      <SettingsRow
        v-for="tk in apiTokens"
        :key="tk.id"
        :label="tk.name"
        :description="`${tk.scope} · ${tk.created}`"
      >
        <div class="flex flex-wrap items-center gap-2">
          <ProSensitiveText :value="tk.secret" mask-strategy="middle" />
          <UButton
            size="xs"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            :label="text('吊销', 'Revoke')"
            @click="revokeApiToken(tk.id)"
          />
        </div>
      </SettingsRow>
      <div
        v-if="!apiTokens.length"
        class="py-6 text-center text-xs text-muted"
      >
        {{ text('暂无有效 API 令牌', 'No active API tokens') }}
      </div>
    </SettingsSection>

    <UModal
      v-model:open="newTokenModalOpen"
      :title="text('创建个人访问令牌', 'Create personal access token')"
      :ui="{ content: 'sm:max-w-md' }"
    >
      <template #body>
        <div
          v-if="createdTokenSecret"
          class="space-y-3"
        >
          <UAlert
            color="success"
            variant="soft"
            :title="text('令牌创建成功（仅展示一次）', 'Token created (shown once)')"
          />
          <div class="flex items-center justify-between rounded-lg border border-default bg-muted/40 px-3 py-2 text-xs">
            <ProSensitiveText :value="createdTokenSecret" default-visible mask-strategy="middle" />
          </div>
        </div>
        <div
          v-else
          class="space-y-4"
        >
          <UFormField :label="text('令牌用途名称', 'Token name')">
            <UInput v-model="newTokenName" class="w-full" :placeholder="text('例如：ERP 同步任务', 'e.g. ERP Sync Job')" />
          </UFormField>
          <UFormField :label="text('授权作用域', 'Scope')">
            <UToggleGroup
              v-model="newTokenScope"
              :items="tokenScopeItems"
              size="xs"
              color="neutral"
              active-color="neutral"
              active-variant="outline"
              class="w-full flex-wrap gap-0.5 rounded-md bg-muted p-0.5 font-mono"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :label="createdTokenSecret ? text('关闭', 'Close') : text('取消', 'Cancel')"
            @click="newTokenModalOpen = false"
          />
          <UButton
            v-if="!createdTokenSecret"
            size="sm"
            color="primary"
            :label="text('生成令牌', 'Generate token')"
            @click="createApiToken"
          />
        </div>
      </template>
    </UModal>
  </div>

  <!-- Webhooks & Live Configuration Diff -->
  <div v-else class="space-y-6">
    <SettingsSection
      :title="text('数据保留与回调开关', 'Retention & webhook endpoint')"
      :description="text('定义审计日志保存周期并测试回调通道。', 'Configure retention window and webhook delivery.')"
    >
      <SettingsRow :label="text('启用订单事件回调', 'Enable order webhook')">
        <div class="flex items-center gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            :label="text('发送测试 Ping', 'Test ping')"
            @click="toast.add({ title: text('Webhook Ping 200 OK', 'Webhook Ping 200 OK'), color: 'success' })"
          />
          <USwitch v-model="draft.webhookActive" :aria-label="text('启用订单事件回调', 'Enable order webhook')" />
        </div>
      </SettingsRow>
      <SettingsRow :label="text('审计日志保留天数', 'Audit retention (days)')">
        <UToggleGroup
          v-model="draft.retentionDays"
          :items="retentionItems"
          size="xs"
          color="neutral"
          active-color="neutral"
          active-variant="outline"
          class="gap-0.5 rounded-md bg-muted p-0.5 tabular-nums"
        />
      </SettingsRow>
    </SettingsSection>

    <SettingsSection
      variant="plain"
      unboxed
      :title="text('配置变更差异对比', 'Live configuration diff')"
      :description="text('使用 ProDiffViewer 支持并排对照、合并视图与仅看差异切换。', 'Live unified/split diff between saved snapshot and current draft.')"
    >
      <ProDiffViewer
        :old-value="savedSnapshot"
        :new-value="draft"
        mode="split"
      />
    </SettingsSection>
  </div>
</template>
