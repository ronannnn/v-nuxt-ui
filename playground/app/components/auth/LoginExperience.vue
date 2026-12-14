<script setup lang="ts">
import * as z from 'zod'

const props = withDefaults(defineProps<{
  embedded?: boolean
}>(), {
  embedded: false
})

const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const theme = useTheme()
const toast = useToast()

const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })

const loginState = reactive({
  account: 'admin@v-nuxt-ui.dev',
  password: 'v-nuxt-ui-demo'
})
const rememberMe = ref(true)
const submitting = ref(false)
const showPwd = ref(false)

const loginSchema = computed(() =>
  z.object({
    account: z.string().trim().min(2, text('请输入账号或工号', 'Enter username or employee ID')),
    password: z.string().min(6, text('密码至少 6 位字符', 'Must be at least 6 characters'))
  })
)

const personas = computed(() => [
  { id: 'admin', label: text('管理员', 'Admin'), role: 'admin' as const, userId: 1, account: 'admin@v-nuxt-ui.dev' },
  { id: 'lead', label: text('团队负责人', 'Team Lead'), role: 'admin' as const, userId: 2, account: 'lead@v-nuxt-ui.dev' },
  { id: 'viewer', label: text('只读访客', 'Viewer'), role: 'viewer' as const, userId: 48, account: 'viewer@v-nuxt-ui.dev' }
])

const ssoProviders = computed(() => [
  { id: 'wecom', label: text('企业微信', 'WeCom'), icon: 'i-lucide-message-square-text', iconCls: 'text-success' },
  { id: 'dingtalk', label: text('钉钉', 'DingTalk'), icon: 'i-lucide-send', iconCls: 'text-info' },
  { id: 'feishu', label: text('飞书', 'Feishu'), icon: 'i-lucide-feather', iconCls: 'text-primary' },
  { id: 'saml', label: text('企业 SAML', 'SAML SSO'), icon: 'i-lucide-shield-check', iconCls: 'text-muted' }
])

async function signInAs(persona?: typeof personas.value[number]) {
  submitting.value = true
  if (persona) {
    demoRole.value = persona.role
    demoUser.value = persona.userId
    loginState.account = persona.account
  }
  await new Promise(resolve => setTimeout(resolve, 220))
  submitting.value = false
  if (props.embedded) {
    toast.add({
      title: persona
        ? text(`已在演示画布切换为「${persona.label}」`, `Preview signed in as ${persona.label}`)
        : text('表单校验通过（示例预览模式）', 'Sign-in validated (showcase preview)'),
      color: 'success',
      icon: 'i-lucide-check-circle-2'
    })
    return
  }
  toast.add({
    title: text('登录成功，正在进入工作台', 'Signed in to workspace'),
    color: 'success',
    icon: 'i-lucide-check-circle-2'
  })
  await navigateTo('/')
}

async function handleSsoProvider(providerLabel: string) {
  submitting.value = true
  demoRole.value = 'admin'
  demoUser.value = 1
  await new Promise(resolve => setTimeout(resolve, 220))
  submitting.value = false
  if (props.embedded) {
    toast.add({
      title: text(`已触发「${providerLabel}」单点登录（示例预览）`, `Triggered ${providerLabel} SSO (showcase preview)`),
      color: 'success',
      icon: 'i-lucide-shield-check'
    })
    return
  }
  toast.add({
    title: text(`通过「${providerLabel}」单点登录成功`, `Signed in via ${providerLabel}`),
    color: 'success',
    icon: 'i-lucide-shield-check'
  })
  await navigateTo('/')
}
</script>

<template>
  <ProLayoutLogin
    variant="centered"
    :embedded="embedded"
    background-image="/img/veken-building.png"
    :title="text('维科集团 · V-Nuxt-UI 工作台', 'Veken · V-Nuxt-UI Workspace')"
  >
    <!-- Clean Top-Left Logo -->
    <template #logo>
      <img
        src="/img/logo.png"
        alt="V-Nuxt-UI"
        class="h-7 w-auto object-contain"
      >
    </template>

    <!-- Floating Translucent Pill Controls -->
    <template #header-extra>
      <div class="inline-flex items-center gap-0.5 rounded-full border border-default/80 bg-default/85 p-1 shadow-xs backdrop-blur-md">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          :icon="theme.mode.value === 'dark' ? 'i-lucide-sun' : 'i-lucide-moon'"
          :aria-label="text('切换明暗模式', 'Toggle color mode')"
          class="rounded-full"
          @click="theme.mode.value = theme.mode.value === 'dark' ? 'light' : 'dark'"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-languages"
          :label="locale === 'en' ? '中文' : 'EN'"
          class="rounded-full"
          @click="setLocale(locale === 'en' ? 'zh-CN' : 'en')"
        />
        <UButton
          v-if="!embedded"
          to="/"
          size="xs"
          color="neutral"
          variant="soft"
          icon="i-lucide-arrow-left"
          :label="text('返回工作台', 'Workspace')"
          class="rounded-full"
        />
      </div>
    </template>

    <!-- Enterprise Card Form & Single Sign-On -->
    <div class="space-y-5">
      <div>
        <h3 class="text-[15px] font-semibold tracking-tight text-highlighted">
          {{ text('工号 / 密码登录', 'Account & password sign in') }}
        </h3>
        <p class="mt-0.5 text-xs text-muted">
          {{ text('请输入企业工号或工作邮箱登录工作台', 'Enter your employee ID or workspace email') }}
        </p>
      </div>

      <UForm
        :schema="loginSchema"
        :state="loginState"
        class="space-y-4"
        @submit="signInAs()"
      >
        <UFormField
          name="account"
          :label="text('用户名（工号）', 'Username / Employee ID')"
          required
        >
          <UInput
            v-model="loginState.account"
            size="lg"
            icon="i-lucide-user-round"
            autocomplete="username"
            class="w-full"
            :placeholder="text('请输入工号或工作邮箱', 'Enter employee ID or email')"
          />
        </UFormField>

        <UFormField
          name="password"
          :label="text('密码', 'Password')"
          required
        >
          <UInput
            v-model="loginState.password"
            size="lg"
            icon="i-lucide-lock"
            autocomplete="current-password"
            :type="showPwd ? 'text' : 'password'"
            class="w-full"
            :placeholder="text('请输入登录密码', 'Enter password')"
          >
            <template #trailing>
              <UButton
                size="xs"
                color="neutral"
                variant="link"
                :icon="showPwd ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                :aria-label="text('切换显示密码', 'Toggle password')"
                @click="showPwd = !showPwd"
              />
            </template>
          </UInput>
        </UFormField>

        <div class="flex items-center justify-between pt-0.5 text-xs">
          <UCheckbox
            v-model="rememberMe"
            size="sm"
            :label="text('7 天内免密登录', 'Keep me signed in')"
          />
          <button
            type="button"
            class="cursor-pointer font-medium text-primary hover:underline"
            @click="toast.add({ title: text('请联系 IT 管理员重置密码，或点击下方快捷体验身份', 'Contact IT support or use quick demo personas below'), color: 'info' })"
          >
            {{ text('忘记密码？', 'Forgot password?') }}
          </button>
        </div>

        <UButton
          type="submit"
          block
          size="lg"
          color="primary"
          trailing-icon="i-lucide-arrow-right"
          :loading="submitting"
          :label="text('登录工作台', 'Sign in')"
        />
      </UForm>

      <div class="space-y-3 pt-0.5">
        <USeparator
          :label="text('或通过企业单点登录', 'Or continue with SSO')"
          :ui="{ label: 'text-[11px] font-normal text-dimmed' }"
        />

        <div class="grid grid-cols-2 gap-2.5">
          <UButton
            v-for="sso in ssoProviders"
            :key="sso.id"
            size="md"
            color="neutral"
            variant="outline"
            block
            class="h-9 bg-default text-xs font-medium text-toned hover:bg-muted/40 hover:text-highlighted"
            :disabled="submitting"
            :label="sso.label"
            @click="handleSsoProvider(sso.label)"
          >
            <template #leading>
              <UIcon
                :name="sso.icon"
                class="size-4 shrink-0"
                :class="sso.iconCls"
              />
            </template>
          </UButton>
        </div>
      </div>
    </div>

    <!-- Quiet Persona Row & Security Caption -->
    <template #footer>
      <div class="space-y-2 pt-1">
        <div class="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-default/80 bg-default/80 px-3 py-1 backdrop-blur-sm">
          <span class="text-[11px] text-muted">{{ text('快速体验', 'Quick demo') }}</span>
          <span class="text-dimmed">·</span>
          <template v-for="(p, idx) in personas" :key="p.id">
            <button
              type="button"
              class="cursor-pointer text-[11px] font-medium text-highlighted transition-colors hover:text-primary"
              @click="signInAs(p)"
            >
              {{ p.label }}
            </button>
            <span v-if="idx < personas.length - 1" class="text-dimmed">/</span>
          </template>
        </div>
        <p class="text-[11px] text-dimmed">
          {{ text('企业统一身份认证 · TLS 加密传输', 'Enterprise Unified Identity · Encrypted TLS') }}
        </p>
      </div>
    </template>
  </ProLayoutLogin>
</template>
