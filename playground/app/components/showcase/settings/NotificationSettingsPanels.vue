<script setup lang="ts">
import * as z from 'zod'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'

interface MailState {
  version: number
  enabled: boolean
  recipients: string
  health: boolean
  sync: boolean
  circuit: boolean
  queue: boolean
  toolChange: boolean
  recovery: boolean
  queueSeconds: number
  repeatSeconds: number
  recoverySeconds: number
}

defineProps<{
  section: 'channels' | 'mail' | 'alerts'
  mailDirty: boolean
  mailLoading: boolean
  mailBusy: boolean
  mailError: string
  mailLoaded: boolean
}>()

const notifications = defineModel<Record<'email' | 'desktop' | 'digest' | 'product' | 'security', boolean>>('notifications', { required: true })
const draft = defineModel<Record<string, any>>('draft', { required: true })
const mail = defineModel<MailState>('mail', { required: true })

const emit = defineEmits<{
  'saved-pref': []
  'save-mail': []
  'test-mail': []
  'load-mail': []
}>()

const { text } = useLibraryLocale()

const channelRows = computed(() => [
  { key: 'email' as const, label: text('邮件', 'Email'), description: text('接收工作区的每日邮件摘要。', 'Receive a daily email digest.') },
  { key: 'desktop' as const, label: text('桌面', 'Desktop'), description: text('接收桌面通知。', 'Receive desktop notifications.') }
])

const accountRows = computed(() => [
  { key: 'digest' as const, label: text('每周摘要', 'Weekly digest'), description: text('每周接收团队与业务活动概览。', 'Receive a weekly digest of activity.') },
  { key: 'product' as const, label: text('产品更新', 'Product updates'), description: text('接收新功能与产品更新。', 'Receive new features and product updates.') },
  { key: 'security' as const, label: text('重要更新', 'Important updates'), description: text('接收安全修复、维护和账户变更等重要通知。', 'Receive security fixes, maintenance and account notices.') }
])

const mailSchema = z.object({
  enabled: z.boolean(),
  recipients: z.string()
    .refine(value => value.split(/[,;\n]/).map(v => v.trim()).filter(Boolean).every(v => z.email().safeParse(v).success), text('请输入有效邮箱，以逗号分隔', 'Enter valid emails separated by commas'))
    .refine(value => value.trim().length > 0, text('至少填写一个收件人', 'At least one recipient is required')),
  queueSeconds: z.coerce.number().int().min(5).max(86400),
  repeatSeconds: z.coerce.number().int().min(60).max(604800),
  recoverySeconds: z.coerce.number().int().min(0).max(86400)
})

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
  <!-- Personal Notification Channels -->
  <div v-if="section === 'channels'" class="space-y-6">
    <SettingsSection
      :title="text('通知渠道', 'Notification channels')"
      :description="text('希望通过哪些方式接收通知？', 'Where can we notify you?')"
    >
      <SettingsRow
        v-for="item in channelRows"
        :key="item.key"
        :label="item.label"
        :description="item.description"
      >
        <USwitch
          v-model="notifications[item.key]"
          :aria-label="item.label"
          @update:model-value="emit('saved-pref')"
        />
      </SettingsRow>
    </SettingsSection>

    <SettingsSection
      :title="text('账户更新', 'Account updates')"
      :description="text('接收与你相关的产品动态。', 'Receive updates about your workspace.')"
    >
      <SettingsRow
        v-for="item in accountRows"
        :key="item.key"
        :label="item.label"
        :description="item.description"
      >
        <USwitch
          v-model="notifications[item.key]"
          :aria-label="item.label"
          @update:model-value="emit('saved-pref')"
        />
      </SettingsRow>
    </SettingsSection>
  </div>

  <!-- Workspace Mail Service -->
  <div v-else-if="section === 'mail'" class="space-y-6">
    <UAlert
      v-if="mailError"
      color="error"
      variant="soft"
      :title="text('邮件设置操作未完成', 'Mail settings could not be completed')"
      :description="mailError"
    />

    <div v-if="mailLoading" class="flex justify-center py-8">
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
    </div>

    <UForm
      v-else-if="mailLoaded"
      :schema="mailSchema"
      :state="mail"
      class="space-y-6"
      @submit="emit('save-mail')"
    >
      <SettingsSection :title="text('基础投递配置', 'Mail delivery')">
        <SettingsRow
          :label="text('邮件通知总开关', 'Enable email alerts')"
          :description="text('关闭后暂停全部工作区告警邮件。', 'Pause all workspace alert emails when disabled.')"
        >
          <USwitch
            v-model="mail.enabled"
            :disabled="mailBusy"
            :aria-label="text('邮件通知总开关', 'Enable email alerts')"
          />
        </SettingsRow>
        <UFormField
          class="py-4"
          name="recipients"
          :label="text('收件人', 'Recipients')"
          :description="text('多个邮箱以逗号分隔。', 'Separate multiple emails with commas.')"
          required
        >
          <UTextarea
            v-model="mail.recipients"
            :rows="2"
            class="mt-2 w-full"
            :disabled="mailBusy"
          />
        </UFormField>
      </SettingsSection>

      <SettingsSection
        :title="text('通知事件', 'Alert events')"
        :description="text('选择需要关注的服务变化。', 'Choose which changes need your attention.')"
      >
        <SettingsRow
          v-for="item in eventRows"
          :key="item.key"
          :label="item.label"
          :description="item.description"
        >
          <USwitch
            v-model="mail[item.key]"
            :disabled="!mail.enabled || mailBusy"
            :aria-label="item.label"
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        :title="text('提醒策略', 'Alert delivery timing')"
        :description="text('控制持续异常、重复提醒与恢复通知的频率。', 'Control queue delays, repeated alerts and recovery notifications.')"
      >
        <SettingsRow
          :label="text('排队持续阈值', 'Queue threshold')"
          :description="text('持续排队多久后触发通知，单位：秒。', 'Seconds of queuing before an alert.')"
        >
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
        <SettingsRow
          :label="text('重复提醒间隔', 'Repeat interval')"
          :description="text('同一异常两次提醒的间隔，单位：秒。', 'Seconds between reminders for the same issue.')"
        >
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
        <SettingsRow
          :label="text('恢复稳定时间', 'Recovery delay')"
          :description="text('恢复后持续稳定多久再通知，单位：秒。', 'Seconds of stability before a recovery notice.')"
        >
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
            @click="emit('test-mail')"
          />
          <UButton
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
      @click="emit('load-mail')"
    />
  </div>

  <!-- Alerts & Cron Schedules -->
  <div v-else class="space-y-6">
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
      variant="plain"
      unboxed
      :title="text('周期汇总 Cron 调度', 'Scheduled digest Cron')"
      :description="text('使用 ProCronInput 可视化编排发送周期并预览未来 5 次执行时间。', 'Visual Cron builder with next 5 runs preview via ProCronInput.')"
    >
      <ProCronInput v-model="draft.digestCron" />
    </SettingsSection>
  </div>
</template>
