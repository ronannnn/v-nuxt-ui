<script setup lang="ts">
const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const theme = useTheme()
const toast = useToast()

const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })

const authTab = ref<'password' | 'otp' | 'qr'>('password')
const username = ref('admin@v-nuxt-ui.dev')
const password = ref('123456')
const phone = ref('13800138000')
const otp = ref('')
const rememberMe = ref(true)
const submitting = ref(false)
const showPwd = ref(false)

const personas = computed(() => [
  { id: 'admin', label: text('管理员', 'Admin'), desc: text('全部策略与授权', 'Full RBAC access'), role: 'admin' as const, userId: 1, account: 'admin@v-nuxt-ui.dev', icon: 'i-lucide-shield-check' },
  { id: 'lead', label: text('团队负责人', 'Team Lead'), desc: text('研发中心审批', 'Team scope'), role: 'admin' as const, userId: 2, account: 'lead@v-nuxt-ui.dev', icon: 'i-lucide-users' },
  { id: 'viewer', label: text('只读访客', 'Viewer'), desc: text('脱敏只读视角', 'Read-only view'), role: 'viewer' as const, userId: 48, account: 'viewer@v-nuxt-ui.dev', icon: 'i-lucide-eye' }
])

async function signInAs(persona?: typeof personas.value[number]) {
  submitting.value = true
  if (persona) {
    demoRole.value = persona.role
    demoUser.value = persona.userId
    username.value = persona.account
  }
  await new Promise(resolve => setTimeout(resolve, 260))
  submitting.value = false
  toast.add({
    title: text('登录成功，正在进入工作台', 'Signed in to workspace'),
    color: 'success',
    icon: 'i-lucide-check-circle-2'
  })
  await navigateTo('/')
}
</script>

<template>
  <ProLayoutLogin
    variant="split"
    :title="text('欢迎回到 V-Nuxt-UI', 'Welcome back to V-Nuxt-UI')"
    :subtitle="text('基于 Nuxt 4 与 @nuxt/ui v4 构建的企业级中后台组件与权限平台', 'Enterprise admin workspace built on Nuxt 4 and @nuxt/ui v4')"
    background-image="/img/veken-building.png"
    logo="/img/logo-with-name.png"
  >
    <template #showcase>
      <div class="space-y-6">
        <UBadge
          label="Enterprise Admin · Nuxt UI v4"
          color="primary"
          variant="soft"
          size="sm"
        />
        <h1 class="text-3xl leading-tight font-semibold tracking-tight text-white xl:text-4xl">
          {{ text('多布局壳层、7 层权限引擎与高密度数据表格一体化工作台', 'Multi-layout shell, 7-layer RBAC engine & dense data tables') }}
        </h1>
        <p class="text-sm leading-6 text-white/70">
          {{ text('内置垂直、双列、顶栏、混合四种布局模式，全链路动态字段/行级/菜单/接口权限预览，以及企业级报关单与 WMS 入库单据工作流。', 'Supports four adaptive layout modes, end-to-end table/column/row/menu/API RBAC provenance, and complex logistics workflows.') }}
        </p>
        <div class="grid grid-cols-3 gap-3 pt-2">
          <div class="rounded-lg border border-white/10 bg-white/[0.05] p-3">
            <p class="font-mono text-lg font-semibold text-white tabular-nums">
              4 Modes
            </p>
            <p class="mt-0.5 text-xs text-white/60">
              {{ text('多布局实时切换', 'Adaptive layouts') }}
            </p>
          </div>
          <div class="rounded-lg border border-white/10 bg-white/[0.05] p-3">
            <p class="font-mono text-lg font-semibold text-white tabular-nums">
              7 Layers
            </p>
            <p class="mt-0.5 text-xs text-white/60">
              {{ text('RBAC 权限穿透', 'RBAC provenance') }}
            </p>
          </div>
          <div class="rounded-lg border border-white/10 bg-white/[0.05] p-3">
            <p class="font-mono text-lg font-semibold text-white tabular-nums">
              SSR Ready
            </p>
            <p class="mt-0.5 text-xs text-white/60">
              {{ text('全栈契约驱动', 'Contract driven') }}
            </p>
          </div>
        </div>
      </div>
    </template>

    <template #header-extra>
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        :icon="theme.mode.value === 'dark' ? 'i-lucide-sun' : 'i-lucide-moon'"
        @click="theme.mode.value = theme.mode.value === 'dark' ? 'light' : 'dark'"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-languages"
        :label="locale === 'en' ? '中文' : 'EN'"
        @click="setLocale(locale === 'en' ? 'zh-CN' : 'en')"
      />
      <UButton
        to="/"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        :label="text('返回工作台', 'Workspace')"
      />
    </template>

    <div class="space-y-5">
      <UTabs
        v-model="authTab"
        :items="[
          { value: 'password', label: text('账号密码', 'Password'), icon: 'i-lucide-key-round' },
          { value: 'otp', label: text('验证码', 'Passcode'), icon: 'i-lucide-smartphone' },
          { value: 'qr', label: text('扫码登录', 'QR Code'), icon: 'i-lucide-qr-code' }
        ]"
        :content="false"
        size="sm"
        class="w-full"
        :ui="{ list: 'w-full', trigger: 'flex-1 justify-center' }"
      />

      <form
        v-if="authTab === 'password'"
        class="space-y-4"
        @submit.prevent="signInAs()"
      >
        <UFormField :label="text('工作邮箱 / 账号', 'Account')">
          <UInput
            v-model="username"
            size="md"
            icon="i-lucide-mail"
            class="w-full"
            :placeholder="text('输入账号或邮箱', 'Enter email or username')"
          />
        </UFormField>

        <UFormField :label="text('登录密码', 'Password')">
          <UInput
            v-model="password"
            size="md"
            :type="showPwd ? 'text' : 'password'"
            icon="i-lucide-lock"
            class="w-full"
            :placeholder="text('输入密码', 'Enter password')"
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

        <div class="flex items-center justify-between text-xs">
          <UCheckbox
            v-model="rememberMe"
            :label="text('记住登录状态', 'Remember me')"
          />
          <button
            type="button"
            class="cursor-pointer text-primary hover:underline"
            @click="toast.add({ title: text('演示环境可直接点击下方快捷视角登录', 'Use demo personas below to sign in'), color: 'info' })"
          >
            {{ text('忘记密码？', 'Forgot password?') }}
          </button>
        </div>

        <UButton
          type="submit"
          block
          size="md"
          :loading="submitting"
          :label="text('登录工作台', 'Sign in')"
        />
      </form>

      <form
        v-else-if="authTab === 'otp'"
        class="space-y-4"
        @submit.prevent="signInAs()"
      >
        <UFormField :label="text('手机号', 'Mobile number')">
          <UInput
            v-model="phone"
            size="md"
            icon="i-lucide-smartphone"
            class="w-full"
          />
        </UFormField>
        <UFormField :label="text('短信验证码', 'Verification code')">
          <div class="flex items-center gap-2">
            <UInput
              v-model="otp"
              size="md"
              placeholder="666888"
              class="flex-1"
            />
            <UButton
              size="md"
              color="neutral"
              variant="outline"
              :label="text('发送验证码', 'Send code')"
              @click="toast.add({ title: text('演示验证码：666888', 'Demo code: 666888'), color: 'info' })"
            />
          </div>
        </UFormField>
        <UButton
          type="submit"
          block
          size="md"
          :loading="submitting"
          :label="text('验证并登录', 'Verify & sign in')"
        />
      </form>

      <div
        v-else
        class="flex flex-col items-center rounded-xl border border-default bg-muted/20 p-6 text-center"
      >
        <div class="flex size-36 items-center justify-center rounded-xl border border-default bg-default p-3">
          <UIcon name="i-lucide-qr-code" class="size-24 text-highlighted" />
        </div>
        <p class="mt-3 text-xs font-medium text-highlighted">
          {{ text('请使用企业移动客户端扫码确认', 'Scan with enterprise mobile app') }}
        </p>
        <p class="mt-1 text-[11px] text-muted">
          {{ text('二维码有效期 5 分钟（演示模式可点击下方视角直达）', 'Valid for 5 minutes (use demo personas below)') }}
        </p>
      </div>

      <div class="space-y-2 border-t border-default pt-4">
        <p class="text-[11px] font-medium text-muted">
          {{ text('一键以演示身份登录（自动同步服务端权限）', 'Quick sign-in with demo RBAC persona') }}
        </p>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="p in personas"
            :key="p.id"
            type="button"
            class="flex cursor-pointer flex-col items-start gap-1 rounded-lg border border-default bg-default p-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.04]"
            @click="signInAs(p)"
          >
            <div class="flex w-full items-center justify-between">
              <UIcon :name="p.icon" class="size-3.5 text-primary" />
              <UIcon name="i-lucide-arrow-right" class="size-3 text-dimmed" />
            </div>
            <span class="text-xs font-medium text-highlighted">{{ p.label }}</span>
            <span class="text-[10px] text-muted">{{ p.desc }}</span>
          </button>
        </div>
      </div>
    </div>
  </ProLayoutLogin>
</template>
