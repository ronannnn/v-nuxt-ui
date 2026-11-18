<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import * as z from 'zod'
import SettingsSection from '~/components/dashboard/settings/Section.vue'
import SettingsRow from '~/components/dashboard/settings/Row.vue'

definePageMeta({ layout: 'examples', validate: route => ['general', 'members', 'notifications', 'security'].includes(String(route.params.section)) })
const route = useRoute()
const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const theme = useTheme()
const colorMode = useColorMode()
const toast = useToast()
const section = computed(() => String(route.params.section))
const user = useCookie<number>('v-demo-user', { default: () => 1 })
const role = useCookie<string>('v-demo-role', { default: () => 'admin' })
const profile = useLocalStorage(`v:demo-profile:${user.value}`, { name: 'Demo Admin', email: 'admin@example.com', bio: '' })
const draft = ref({ ...profile.value })
const profileSchema = z.object({ name: z.string().trim().min(1).max(100), email: z.email(), bio: z.string().max(300) })
function saveProfile() {
  profile.value = { ...draft.value }
  toast.add({ title: text('个人资料已保存', 'Profile saved'), color: 'success' })
}
const notifications = useLocalStorage(`v:demo-notifications:${user.value}`, { email: true, desktop: false, digest: false, product: true, security: true })
const security = useLocalStorage(`v:demo-security:${user.value}`, { sessionMinutes: 30, loginNotice: true })
function saved() {
  toast.add({ title: text('设置已保存到当前浏览器', 'Settings saved in this browser'), color: 'success' })
}
const channelRows = computed(() => [
  { key: 'email' as const, label: text('邮件', 'Email'), description: text('接收工作区的每日邮件摘要。', 'Receive a daily email digest.') },
  { key: 'desktop' as const, label: text('桌面', 'Desktop'), description: text('接收桌面通知。', 'Receive desktop notifications.') }
])
const accountRows = computed(() => [
  { key: 'digest' as const, label: text('每周摘要', 'Weekly digest'), description: text('每周接收团队与业务活动概览。', 'Receive a weekly digest of activity.') },
  { key: 'product' as const, label: text('产品更新', 'Product updates'), description: text('接收新功能与产品更新。', 'Receive new features and product updates.') },
  { key: 'security' as const, label: text('重要更新', 'Important updates'), description: text('接收安全修复、维护和账户变更等重要通知。', 'Receive security fixes, maintenance and account notices.') }
])
const mail = ref({ version: 1, enabled: false, recipients: 'admin@example.com', health: true, sync: true, circuit: true, queue: false, toolChange: false, recovery: true, queueSeconds: 60, repeatSeconds: 3600, recoverySeconds: 60 })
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
const mailDirty = computed(() => JSON.stringify(mail.value) !== mailSaved.value)
const mailSchema = z.object({
  enabled: z.boolean(), recipients: z.string().refine(value => value.split(/[,;\n]/).map(v => v.trim()).filter(Boolean).every(v => z.email().safeParse(v).success), text('请输入有效邮箱，以逗号分隔', 'Enter valid emails separated by commas')).refine(value => value.trim().length > 0, text('至少填写一个收件人', 'At least one recipient is required')),
  queueSeconds: z.coerce.number().int().min(5).max(86400), repeatSeconds: z.coerce.number().int().min(60).max(604800), recoverySeconds: z.coerce.number().int().min(0).max(86400)
})
async function mailRequest(method: 'GET' | 'PUT' | 'POST', body?: unknown) {
  return await $fetch<{ data: typeof mail.value }>('/api/settings/mail', { method, body: body as any, headers: { 'X-Demo-User': String(user.value), 'X-Demo-Role': role.value } })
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
watch(section, (value) => {
  if (value === 'notifications' && !mailLoaded.value) void loadMail()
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
    toast.add({ title: text('Mock 邮件测试成功', 'Mock mail test passed'), description: text('已验证已保存的收件人与通知配置，未发送真实邮件。', 'Saved configuration validated. No real email was sent.'), color: 'success' })
  } catch (error) {
    mailError.value = mailErrorMessage(error)
  } finally {
    mailBusy.value = false
  }
}
const eventRows = computed(() => [
  { key: 'health' as const, label: text('健康异常', 'Health alerts'), description: text('服务连续健康检查失败时通知。', 'Notify when health checks fail.') },
  { key: 'sync' as const, label: text('同步失败', 'Sync failures'), description: text('数据或配置同步失败时通知。', 'Notify when synchronization fails.') },
  { key: 'circuit' as const, label: text('熔断开启', 'Circuit opened'), description: text('服务触发熔断保护时通知。', 'Notify when a circuit breaker opens.') },
  { key: 'queue' as const, label: text('持续排队', 'Queue delays'), description: text('等待时间达到阈值时通知。', 'Notify when queue time exceeds the threshold.') },
  { key: 'toolChange' as const, label: text('版本更新', 'Version changes'), description: text('服务能力或工具版本变化时通知。', 'Notify when a service or tool version changes.') },
  { key: 'recovery' as const, label: text('恢复通知', 'Recovery notices'), description: text('服务恢复稳定后发送恢复提醒。', 'Notify when the service has recovered.') }
])
</script>

<template>
  <div v-if="section === 'general'" class="mx-auto w-full max-w-3xl space-y-12 px-5 py-10 sm:px-8">
    <SettingsSection :title="text('个人资料', 'Profile')" :description="text('设置你的姓名、邮箱与个人简介。', 'Manage your name, email and bio.')">
      <UForm
        :schema="profileSchema"
        :state="draft"
        class="space-y-5 py-6"
        @submit="saveProfile"
      >
        <UFormField name="name" :label="text('姓名', 'Name')" required>
          <UInput v-model="draft.name" class="w-full" />
        </UFormField>
        <UFormField name="email" :label="text('邮箱', 'Email')" required>
          <UInput v-model="draft.email" type="email" class="w-full" />
        </UFormField>
        <UFormField name="bio" :label="text('个人简介', 'Bio')">
          <UTextarea v-model="draft.bio" class="w-full" :rows="3" />
        </UFormField>
        <div class="flex justify-end">
          <UButton type="submit" :label="text('保存资料', 'Save profile')" />
        </div>
      </UForm>
    </SettingsSection>
    <SettingsSection :title="text('外观偏好', 'Appearance')" :description="text('设置适合自己的工作环境。', 'Make the workspace yours.')">
      <SettingsRow :label="text('主题模式', 'Theme')" :description="text('浅色、深色或跟随系统。', 'Light, dark or system appearance.')">
        <USelect v-model="colorMode.preference" :items="[{ label: text('浅色', 'Light'), value: 'light' }, { label: text('深色', 'Dark'), value: 'dark' }, { label: text('跟随系统', 'System'), value: 'system' }]" :aria-label="text('主题模式', 'Theme')" />
      </SettingsRow>
      <SettingsRow :label="text('品牌色', 'Accent color')">
        <USelect v-model="theme.primary.value" :items="['sky', 'emerald', 'blue', 'violet', 'rose', 'orange']" :aria-label="text('品牌色', 'Accent color')" />
      </SettingsRow>
      <SettingsRow :label="text('界面语言', 'Language')">
        <USelect
          :model-value="locale"
          :items="[{ label: '简体中文', value: 'zh-CN' }, { label: 'English', value: 'en' }]"
          :aria-label="text('界面语言', 'Language')"
          @update:model-value="setLocale($event as 'zh-CN' | 'en')"
        />
      </SettingsRow>
    </SettingsSection>
  </div>
  <div v-else-if="section === 'members'" class="flex min-h-0 flex-1 flex-col">
    <DashboardResourceManager resource="users" embedded />
  </div>
  <div v-else-if="section === 'notifications'" class="mx-auto w-full max-w-3xl space-y-12 px-5 py-10 sm:px-8">
    <SettingsSection :title="text('通知渠道', 'Notification channels')" :description="text('希望通过哪些方式接收通知？', 'Where can we notify you?')">
      <SettingsRow
        v-for="item in channelRows"
        :key="item.key"
        :label="item.label"
        :description="item.description"
      >
        <USwitch v-model="notifications[item.key]" :aria-label="item.label" @update:model-value="saved" />
      </SettingsRow>
    </SettingsSection>
    <SettingsSection :title="text('账户更新', 'Account updates')" :description="text('接收与你相关的产品动态。', 'Receive updates about your workspace.')">
      <SettingsRow
        v-for="item in accountRows"
        :key="item.key"
        :label="item.label"
        :description="item.description"
      >
        <USwitch v-model="notifications[item.key]" :aria-label="item.label" @update:model-value="saved" />
      </SettingsRow>
    </SettingsSection>
    <USeparator />
    <UAlert
      v-if="mailError"
      color="error"
      variant="soft"
      :title="text('邮件设置操作未完成', 'Mail settings could not be completed')"
      :description="mailError"
    />
    <div v-if="mailLoading" class="flex justify-center py-6">
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
    </div>
    <UForm
      v-else-if="mailLoaded"
      :schema="mailSchema"
      :state="mail"
      class="space-y-12"
      @submit="saveMail"
    >
      <SettingsSection :title="text('工作区邮件通知', 'Workspace mail notifications')" :description="text('全局告警邮件设置 · Mock 环境，仅保存配置。', 'Global alert settings · Mock environment; configuration only.')">
        <SettingsRow :label="text('邮件通知总开关', 'Enable email alerts')" :description="text('关闭后暂停全部工作区告警邮件。', 'Pause all workspace alert emails when disabled.')">
          <USwitch v-model="mail.enabled" :disabled="mailBusy" :aria-label="text('邮件通知总开关', 'Enable email alerts')" />
        </SettingsRow>
        <UFormField
          class="py-5"
          name="recipients"
          :label="text('收件人', 'Recipients')"
          :description="text('多个邮箱以逗号分隔。', 'Separate multiple emails with commas.')"
          required
        >
          <UTextarea
            v-model="mail.recipients"
            :rows="2"
            class="w-full mt-2"
            :disabled="mailBusy"
          />
        </UFormField>
      </SettingsSection>
      <SettingsSection :title="text('通知事件', 'Alert events')" :description="text('选择需要关注的服务变化。', 'Choose which changes need your attention.')">
        <SettingsRow
          v-for="item in eventRows"
          :key="item.key"
          :label="item.label"
          :description="item.description"
        >
          <USwitch v-model="mail[item.key]" :disabled="!mail.enabled || mailBusy" :aria-label="item.label" />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection :title="text('提醒策略', 'Alert delivery')" :description="text('控制持续异常、重复提醒与恢复通知的频率。', 'Control queue delays, repeated alerts and recovery notifications.')">
        <SettingsRow :label="text('排队持续阈值', 'Queue threshold')" :description="text('持续排队多久后触发通知，单位：秒。', 'Seconds of queuing before an alert.')">
          <UFormField name="queueSeconds">
            <UInput
              v-model.number="mail.queueSeconds"
              type="number"
              :min="5"
              :max="86400"
              class="w-28"
              :disabled="mailBusy"
              :aria-label="text('排队持续阈值', 'Queue threshold')"
            />
          </UFormField>
        </SettingsRow>
        <SettingsRow :label="text('重复提醒间隔', 'Repeat interval')" :description="text('同一异常两次提醒的间隔，单位：秒。', 'Seconds between reminders for the same issue.')">
          <UFormField name="repeatSeconds">
            <UInput
              v-model.number="mail.repeatSeconds"
              type="number"
              :min="60"
              :max="604800"
              class="w-28"
              :disabled="mailBusy"
              :aria-label="text('重复提醒间隔', 'Repeat interval')"
            />
          </UFormField>
        </SettingsRow>
        <SettingsRow :label="text('恢复稳定时间', 'Recovery delay')" :description="text('恢复后持续稳定多久再通知，单位：秒。', 'Seconds of stability before a recovery notice.')">
          <UFormField name="recoverySeconds">
            <UInput
              v-model.number="mail.recoverySeconds"
              type="number"
              :min="0"
              :max="86400"
              class="w-28"
              :disabled="mailBusy"
              :aria-label="text('恢复稳定时间', 'Recovery delay')"
            />
          </UFormField>
        </SettingsRow>
        <template #footer>
          <UButton
            color="neutral"
            variant="outline"
            :disabled="mailDirty || mailBusy || !mail.enabled"
            :label="text('测试邮件（Mock）', 'Test email (Mock)')"
            @click="testMail"
          /><UButton
            type="submit"
            :disabled="!mailDirty"
            :loading="mailBusy"
            :label="text('保存邮件设置', 'Save mail settings')"
          />
        </template>
      </SettingsSection>
    </UForm>
    <UButton
      v-if="mailError"
      color="neutral"
      variant="outline"
      :label="mailLoaded ? text('重新加载已保存配置', 'Reload saved settings') : text('重新加载', 'Retry')"
      @click="loadMail"
    />
  </div>
  <div v-else class="mx-auto w-full max-w-3xl space-y-12 px-5 py-10 sm:px-8">
    <SettingsSection :title="text('账户安全', 'Account security')" :description="text('管理登录提醒与本地会话偏好。示例环境不修改真实登录凭据。', 'Manage login notices and local session preferences. This demo does not change login credentials.')">
      <SettingsRow :label="text('登录提醒', 'Login notices')" :description="text('在新设备登录时提醒。', 'Notify when a new device signs in.')">
        <USwitch v-model="security.loginNotice" :aria-label="text('登录提醒', 'Login notices')" @update:model-value="saved" />
      </SettingsRow>
      <SettingsRow :label="text('自动锁定', 'Auto lock')" :description="text('会话超时偏好；Mock 环境不执行自动锁定。', 'Session timeout preference; auto lock is not enforced in this Mock.')">
        <USelect
          v-model="security.sessionMinutes"
          :items="[{ label: '15 min', value: 15 }, { label: '30 min', value: 30 }, { label: '60 min', value: 60 }]"
          :aria-label="text('自动锁定', 'Auto lock')"
          @update:model-value="saved"
        />
      </SettingsRow>
    </SettingsSection>
    <SettingsSection :title="text('当前会话', 'Current session')" :description="text('当前浏览器的示例身份。', 'Demo identity for this browser.')">
      <SettingsRow :label="`Mock · User #${role === 'viewer' ? 48 : user}`" :description="text('当前设备 · 本地开发环境', 'This device · Local development')">
        <UBadge color="success" variant="subtle">
          {{ text('当前会话', 'Current') }}
        </UBadge>
      </SettingsRow>
    </SettingsSection>
  </div>
</template>
