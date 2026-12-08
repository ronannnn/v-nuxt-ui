<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'

const { text } = useLibraryLocale()
const toast = useToast()

type CategoryKey = 'general' | 'security' | 'alerts' | 'webhooks'
const activeCategory = ref<CategoryKey>('general')

const defaultConfig = {
  workspaceName: 'Veken Cloud Workspace',
  domainSlug: 'veken-ops',
  timezone: 'Asia/Shanghai',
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
  retentionDays: 90,
  webhookActive: true
}

const savedSnapshot = ref(JSON.parse(JSON.stringify(defaultConfig)))
const draft = ref(JSON.parse(JSON.stringify(defaultConfig)))

const dirtyKeysCount = computed(() =>
  Object.keys(defaultConfig).filter(key =>
    JSON.stringify(draft.value[key]) !== JSON.stringify(savedSnapshot.value[key])
  ).length
)
const isDirty = computed(() => dirtyKeysCount.value > 0)

const categories = computed<NavigationMenuItem[]>(() => [
  {
    label: text('品牌与工作区', 'Branding & workspace'),
    icon: 'i-lucide-building',
    active: activeCategory.value === 'general',
    onSelect: () => {
      activeCategory.value = 'general'
    }
  },
  {
    label: text('安全与访问', 'Security & access'),
    icon: 'i-lucide-shield-check',
    active: activeCategory.value === 'security',
    onSelect: () => {
      activeCategory.value = 'security'
    }
  },
  {
    label: text('告警与定时', 'Alerts & schedules'),
    icon: 'i-lucide-bell-ring',
    active: activeCategory.value === 'alerts',
    onSelect: () => {
      activeCategory.value = 'alerts'
    }
  },
  {
    label: text('Webhook 与审计', 'Webhooks & diff'),
    icon: 'i-lucide-webhook',
    active: activeCategory.value === 'webhooks',
    onSelect: () => {
      activeCategory.value = 'webhooks'
    }
  }
])

const tokens = ref([
  { id: 'tk-1', name: 'WMS Cold-Chain Sync', prefix: 'vnui_live_91bc••••••44e2', scope: 'inbound:write' },
  { id: 'tk-2', name: 'BI Warehouse Readonly', prefix: 'vnui_live_38aa••••••90c1', scope: 'orders:read' }
])
const newTokenName = ref('')
const lastCreatedSecret = ref('')

function generateToken() {
  const label = newTokenName.value.trim() || text('自动化任务令牌', 'Automation token')
  const secret = `vnui_live_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`
  tokens.value.unshift({
    id: `tk-${Date.now()}`,
    name: label,
    prefix: `${secret.slice(0, 14)}••••••${secret.slice(-4)}`,
    scope: 'inbound:write'
  })
  lastCreatedSecret.value = secret
  newTokenName.value = ''
  toast.add({ title: text('访问令牌已生成', 'Access token created'), color: 'success' })
}

function revokeToken(id: string) {
  tokens.value = tokens.value.filter(t => t.id !== id)
  toast.add({ title: text('令牌已吊销', 'Token revoked'), color: 'neutral' })
}

function resetDraft() {
  draft.value = JSON.parse(JSON.stringify(savedSnapshot.value))
}

function saveChanges() {
  savedSnapshot.value = JSON.parse(JSON.stringify(draft.value))
  toast.add({ title: text('复杂设置模板已保存（演示）', 'Settings saved (demo)'), icon: 'i-lucide-circle-check', color: 'success' })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default lg:flex-row">
    <!-- Category Sidebar -->
    <aside class="w-full shrink-0 border-b border-default bg-muted/20 p-3 lg:w-56 lg:border-e lg:border-b-0">
      <div class="mb-2 hidden px-2.5 lg:block">
        <p class="text-xs font-semibold text-highlighted">
          {{ text('多分组设置控制台', 'Settings console') }}
        </p>
        <p class="text-[11px] text-muted">
          {{ text('支持实时差异与未保存拦截', 'Live diff & dirty-bar pattern') }}
        </p>
      </div>

      <UNavigationMenu
        :items="categories"
        orientation="vertical"
        class="hidden lg:block"
      />

      <div class="flex items-center gap-1.5 overflow-x-auto lg:hidden">
        <UButton
          v-for="(cat, idx) in [
            { key: 'general', label: text('品牌工作区', 'Branding'), icon: 'i-lucide-building' },
            { key: 'security', label: text('安全访问', 'Security'), icon: 'i-lucide-shield-check' },
            { key: 'alerts', label: text('告警定时', 'Alerts'), icon: 'i-lucide-bell-ring' },
            { key: 'webhooks', label: text('Webhook', 'Webhooks'), icon: 'i-lucide-webhook' }
          ]"
          :key="cat.key ?? idx"
          size="xs"
          :icon="cat.icon"
          :color="activeCategory === cat.key ? 'primary' : 'neutral'"
          :variant="activeCategory === cat.key ? 'soft' : 'ghost'"
          :label="cat.label"
          class="shrink-0"
          @click="activeCategory = cat.key as CategoryKey"
        />
      </div>
    </aside>

    <!-- Main Form Area -->
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <ProScrollArea class="min-h-0 flex-1" viewport-class="p-5 sm:p-6">
        <div v-if="activeCategory === 'general'" class="mx-auto max-w-3xl space-y-6">
          <SettingsSection
            :title="text('工作区基础配置', 'Workspace profile')"
            :description="text('统一管理租户名称、访问域名与默认时区。', 'Configure tenant identity, domain slug and regional defaults.')"
          >
            <SettingsRow :label="text('工作区名称', 'Workspace name')">
              <UInput v-model="draft.workspaceName" size="sm" class="w-60" />
            </SettingsRow>
            <SettingsRow :label="text('二级域名标识', 'Domain slug')">
              <UInput v-model="draft.domainSlug" size="sm" class="w-60 font-mono" />
            </SettingsRow>
            <SettingsRow :label="text('默认业务时区', 'Timezone')">
              <USelect
                v-model="draft.timezone"
                size="sm"
                class="w-60"
                :items="['Asia/Shanghai', 'UTC', 'America/Los_Angeles', 'Europe/London']"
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
            <div class="py-3">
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

        <div v-else-if="activeCategory === 'security'" class="mx-auto max-w-3xl space-y-6">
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
            <div class="space-y-2 py-3.5">
              <p class="text-sm font-medium text-highlighted">
                {{ text('允许接入的 CIDR 网段', 'Allowed CIDR ranges') }}
              </p>
              <UInputTags v-model="draft.ipAllowlist" size="sm" class="w-full" />
            </div>
          </SettingsSection>

          <SettingsSection
            :title="text('个人访问令牌管理', 'API access tokens')"
            :description="text('快速签发或吊销集成令牌。', 'Issue or revoke scoped integration tokens.')"
          >
            <template #actions>
              <div class="flex items-center gap-2">
                <UInput
                  v-model="newTokenName"
                  size="xs"
                  :placeholder="text('输入新令牌用途...', 'New token name...')"
                  class="w-40"
                />
                <UButton
                  size="xs"
                  color="primary"
                  variant="soft"
                  icon="i-lucide-plus"
                  :label="text('生成', 'Issue')"
                  @click="generateToken"
                />
              </div>
            </template>

            <div v-if="lastCreatedSecret" class="py-3">
              <UAlert color="success" variant="soft" :title="`${text('新密钥（仅展示一次）：', 'New secret: ')}${lastCreatedSecret}`" />
            </div>

            <SettingsRow
              v-for="tk in tokens"
              :key="tk.id"
              :label="tk.name"
              :description="`${tk.prefix} · ${tk.scope}`"
            >
              <UButton
                size="xs"
                color="error"
                variant="ghost"
                :label="text('吊销', 'Revoke')"
                @click="revokeToken(tk.id)"
              />
            </SettingsRow>
          </SettingsSection>
        </div>

        <div v-else-if="activeCategory === 'alerts'" class="mx-auto max-w-3xl space-y-6">
          <SettingsSection
            :title="text('告警通知通道', 'Alert channels')"
            :description="text('按严重等级分流至不同通信渠道。', 'Route operational alerts across channels.')"
          >
            <SettingsRow :label="text('邮件告警', 'Email notifications')">
              <USwitch v-model="draft.notifyEmail" :aria-label="text('邮件告警', 'Email notifications')" />
            </SettingsRow>
            <SettingsRow :label="text('Webhook 事件推送', 'Webhook push')">
              <USwitch v-model="draft.notifyWebhook" :aria-label="text('Webhook 事件推送', 'Webhook push')" />
            </SettingsRow>
            <SettingsRow :label="text('Slack / 飞书群通知', 'Chat channel')">
              <USwitch v-model="draft.notifySlack" :aria-label="text('Slack / 飞书群通知', 'Chat channel')" />
            </SettingsRow>
            <SettingsRow :label="text('排队告警阈值（秒）', 'Queue threshold (sec)')">
              <UInputNumber
                v-model="draft.queueAlertThreshold"
                size="sm"
                :min="10"
                :max="3600"
                class="w-36 tabular-nums"
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            :title="text('周期汇总 Cron 调度', 'Scheduled digest Cron')"
            :description="text('使用 ProCronInput 可视化编排发送周期。', 'Visual Cron builder via ProCronInput.')"
          >
            <div class="py-4">
              <ProCronInput v-model="draft.digestCron" />
            </div>
          </SettingsSection>
        </div>

        <div v-else class="mx-auto max-w-3xl space-y-6">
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
              <USelect
                v-model="draft.retentionDays"
                size="sm"
                class="w-36 tabular-nums"
                :items="[
                  { label: '30 天', value: 30 },
                  { label: '90 天', value: 90 },
                  { label: '180 天', value: 180 },
                  { label: '365 天', value: 365 }
                ]"
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            :title="text('配置变更差异对比', 'Live configuration diff')"
            :description="text('使用 ProJsonViewer 实时预览待保存草稿与已生效快照的差异。', 'Real-time JSON diff between saved snapshot and draft.')"
          >
            <div class="py-4">
              <ProJsonViewer :old-value="savedSnapshot" :new-value="draft" />
            </div>
          </SettingsSection>
        </div>
      </ProScrollArea>

      <!-- Dirty State Action Bar -->
      <div
        v-if="isDirty"
        class="flex shrink-0 items-center justify-between gap-3 border-t border-default bg-elevated/50 px-5 py-2.5"
      >
        <div class="flex items-center gap-2 text-xs text-highlighted">
          <span class="size-2 rounded-full bg-warning" />
          <span class="font-medium tabular-nums">
            {{ text(`检测到 ${dirtyKeysCount} 项未保存变更`, `${dirtyKeysCount} unsaved change(s)`) }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            :label="text('还原更改', 'Reset')"
            @click="resetDraft"
          />
          <UButton
            size="xs"
            color="primary"
            :label="text('保存配置', 'Save settings')"
            @click="saveChanges"
          />
        </div>
      </div>
    </div>
  </div>
</template>
