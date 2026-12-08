<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useApp } from '#v/composables/useApp'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { LayoutUserInfo } from './button/UserMenu.vue'

const props = defineProps<{
  user?: LayoutUserInfo | null
  onLogout?: () => void | Promise<void>
  onUnlock?: (password: string) => unknown
}>()

const app = useApp()
const { text, locale } = useLibraryLocale()

const password = ref('')
const showPassword = ref(false)
const errorText = ref('')
const unlocking = ref(false)
const now = ref(new Date())
let clockTimer: ReturnType<typeof setInterval> | undefined

function updateClock() {
  now.value = new Date()
}

onMounted(() => {
  clockTimer = setInterval(updateClock, 1000)
})

onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
})

watch(() => app.screenLocked.value, (locked) => {
  if (locked) {
    password.value = ''
    showPassword.value = false
    errorText.value = ''
    updateClock()
  }
})

const timeParts = computed(() => {
  const hh = String(now.value.getHours()).padStart(2, '0')
  const mm = String(now.value.getMinutes()).padStart(2, '0')
  return { hh, mm }
})

const formattedDate = computed(() => {
  const tag = locale.value === 'en' ? 'en-US' : 'zh-CN'
  return new Intl.DateTimeFormat(tag, {
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  }).format(now.value)
})

const displayName = computed(() =>
  props.user?.nickname || props.user?.username || text('当前用户', 'Current user')
)

async function handleUnlock() {
  if (!password.value.trim()) {
    errorText.value = text('请输入解锁密码继续', 'Enter an unlock password to continue')
    return
  }
  if (props.onUnlock) {
    unlocking.value = true
    try {
      const result = await props.onUnlock(password.value)
      if (result === false) {
        errorText.value = text('解锁密码不正确', 'Incorrect password')
        return
      }
      if (typeof result === 'string' && result.trim()) {
        errorText.value = result
        return
      }
    } finally {
      unlocking.value = false
    }
  }
  errorText.value = ''
  password.value = ''
  app.unlockScreen()
}

async function handleLogout() {
  app.unlockScreen()
  await props.onLogout?.()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="app.screenLocked.value"
        role="dialog"
        aria-modal="true"
        :aria-label="text('屏幕已锁定', 'Screen locked')"
        class="fixed inset-0 z-[70] flex flex-col items-center justify-between overflow-hidden bg-default/88 px-6 py-10 text-highlighted backdrop-blur-2xl select-none dark:bg-neutral-950/90"
      >
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            class="absolute -top-36 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full blur-3xl"
            style="background: radial-gradient(circle, color-mix(in oklab, var(--ui-primary) 16%, transparent) 0%, transparent 70%);"
          />
          <div
            class="absolute -right-28 -bottom-32 h-[24rem] w-[30rem] rounded-full blur-3xl"
            style="background: radial-gradient(circle, color-mix(in oklab, var(--ui-primary) 9%, transparent) 0%, transparent 70%);"
          />
        </div>

        <div class="relative z-10 inline-flex items-center gap-2 rounded-full border border-default/80 bg-elevated/80 px-3 py-1 text-xs font-medium text-muted shadow-xs backdrop-blur-md">
          <UIcon name="i-lucide-lock" class="size-3.5 text-primary" />
          <span>{{ text('工作台已锁定', 'Workspace locked') }}</span>
        </div>

        <div class="relative z-10 flex w-full max-w-md flex-col items-center gap-7">
          <div class="text-center">
            <div class="flex items-baseline justify-center gap-2.5 font-mono text-6xl font-semibold tracking-tight tabular-nums text-highlighted sm:text-7xl">
              <span>{{ timeParts.hh }}</span>
              <span class="text-primary/60">:</span>
              <span>{{ timeParts.mm }}</span>
            </div>
            <p class="mt-2.5 text-sm font-medium text-muted">
              {{ formattedDate }}
            </p>
          </div>

          <div class="w-full rounded-2xl border border-default/90 bg-default/92 p-5 shadow-xl shadow-neutral-950/5 backdrop-blur-xl dark:bg-neutral-900/85 dark:shadow-black/40">
            <div class="mb-5 flex items-center gap-3">
              <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary ring-2 ring-primary/20">
                <UIcon name="i-lucide-user-round" class="size-5" />
              </div>
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-highlighted">
                  {{ displayName }}
                </p>
                <p class="truncate text-xs text-muted">
                  {{ text('输入任意字符即可快速解锁', 'Enter any password to unlock') }}
                </p>
              </div>
            </div>

            <form class="space-y-3" @submit.prevent="handleUnlock">
              <UInput
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autofocus
                size="lg"
                color="primary"
                variant="outline"
                icon="i-lucide-key-round"
                :placeholder="text('输入解锁密码（任意字符）...', 'Password (any text)...')"
                class="w-full"
                @update:model-value="errorText = ''"
              >
                <template #trailing>
                  <UButton
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    square
                    :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                    :aria-label="showPassword ? text('隐藏密码', 'Hide password') : text('显示密码', 'Show password')"
                    @click="showPassword = !showPassword"
                  />
                </template>
              </UInput>
              <p
                v-if="errorText"
                class="text-xs text-error"
              >
                {{ errorText }}
              </p>
              <div class="pt-1">
                <UButton
                  type="submit"
                  block
                  size="lg"
                  color="primary"
                  icon="i-lucide-unlock"
                  :loading="unlocking"
                  :label="text('解锁进入', 'Unlock')"
                />
              </div>
            </form>
          </div>
        </div>

        <div class="relative z-10 flex items-center gap-4 text-xs text-muted">
          <UButton
            v-if="onLogout"
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-log-out"
            :label="text('返回登录页', 'Back to sign in')"
            @click="handleLogout"
          />
          <span v-else>{{ text('按 Enter 解锁工作台', 'Press Enter to unlock') }}</span>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
