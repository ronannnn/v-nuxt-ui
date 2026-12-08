<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { createInfraClient } from '#v/infra/client'
import { setGlobalSidebarMenus } from '#v/composables/useSidebarMenu'

const { text, locale } = useLibraryLocale()
const { menus } = useDashboardNavigation()
const route = useRoute()
const app = useApp()
const toast = useToast()
const { setLocale } = useI18n()
const commandOpen = useState<boolean>('v-demo-command-open', () => false)
const shortcutsOpen = useState<boolean>('v-demo-shortcuts-open', () => false)
const menuVersion = useState<number>('v-demo-menu-version', () => 0)
const headerActionsEl = shallowRef<HTMLElement | null>(null)
provide('v-demo-header-actions-el', headerActionsEl)
const role = useCookie<'admin' | 'viewer'>('v-demo-role', {
  default: () => 'admin',
  sameSite: 'lax'
})
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })

const client = createInfraClient({
  baseURL: '/api/access',
  headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': role.value })
})

async function resetDemo() {
  role.value = 'admin'
  demoUser.value = 1
  try {
    await client.request('/reset-demo', 'POST')
    menuVersion.value++
    toast.add({ title: text('已恢复默认演示权限', 'Demo permissions reset'), color: 'success' })
  } catch {
    // Ignore errors
  }
}

watch(menus, items => setGlobalSidebarMenus({ bizMenus: items }), { immediate: true })

const currentUser = computed(() => {
  if (role.value === 'viewer' || demoUser.value === 48) {
    return { nickname: text('只读访客', 'Viewer'), username: 'viewer@demo' }
  }
  if (demoUser.value === 2) {
    return { nickname: text('团队负责人', 'Team Lead'), username: 'lead@demo' }
  }
  return { nickname: text('系统管理员', 'Administrator'), username: 'admin@demo' }
})

const userMenuItems = computed<DropdownMenuItem[][]>(() => [[
  { label: text('个人与系统设置', 'Profile & settings'), icon: 'i-lucide-settings', to: '/examples/settings' },
  { label: text('键盘快捷键 (?)', 'Keyboard shortcuts (?)'), icon: 'i-lucide-keyboard', onSelect: () => {
    shortcutsOpen.value = true
  } },
  { label: text('锁定屏幕 (Alt+L)', 'Lock screen (Alt+L)'), icon: 'i-lucide-lock', onSelect: () => app.lockScreen() },
  { label: text('组件文档', 'Documentation'), icon: 'i-lucide-book-open', to: '/docs/getting-started' },
  { label: text('演示身份', 'Demo identity'), icon: 'i-lucide-shield-check', children: [
    { label: text('管理员视角', 'Administrator'), onSelect: () => {
      role.value = 'admin'
      demoUser.value = 1
    } },
    { label: text('团队负责人视角', 'Team lead'), onSelect: () => {
      role.value = 'admin'
      demoUser.value = 2
    } },
    { label: text('只读访客视角', 'Read-only viewer'), onSelect: () => {
      role.value = 'viewer'
      demoUser.value = 48
    } },
    { label: text('恢复默认演示权限', 'Reset demo permissions'), icon: 'i-lucide-rotate-ccw', onSelect: resetDemo }
  ] },
  { label: locale.value === 'en' ? '切换到中文' : 'Switch to English', icon: 'i-lucide-languages', onSelect: () => setLocale(locale.value === 'en' ? 'zh-CN' : 'en') }
]])

const resolveTabKey = (pageRoute: RouteLocationNormalizedLoaded) =>
  pageRoute.path.startsWith('/examples/settings') ? '/examples/settings' : pageRoute.path
const shouldTrackTab = (pageRoute: RouteLocationNormalizedLoaded) =>
  !pageRoute.path.startsWith('/docs') && !pageRoute.path.startsWith('/login')

const resourcePage = computed(() => route.path.startsWith('/examples/manage/') || route.path.startsWith('/examples/inbound'))
</script>

<template>
  <ProLayoutDefault
    :user="currentUser"
    :user-menu-items="userMenuItems"
    :on-logout="() => { void navigateTo('/login/pwd') }"
    :brand="{ label: 'V-Nuxt-UI', icon: 'i-lucide-layers' }"
    tabs
    :pinned-tab-paths="['/']"
    :resolve-tab-key="resolveTabKey"
    :should-track-tab="shouldTrackTab"
  >
    <template #sidebar-top>
      <UButton
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-lucide-search"
        block
        class="justify-between text-muted"
        @click="commandOpen = true"
      >
        <span class="truncate text-xs">{{ text('搜索页面或命令...', 'Search / commands...') }}</span>
        <template #trailing>
          <div class="ms-auto flex items-center gap-0.5">
            <UKbd value="meta" size="sm" />
            <UKbd value="K" size="sm" />
          </div>
        </template>
      </UButton>
    </template>

    <template #header-actions>
      <div
        id="workspace-header-actions"
        :ref="(el) => { headerActionsEl = el as HTMLElement | null }"
        class="flex shrink-0 items-center gap-2"
      />
    </template>

    <template #header-tools="slotProps">
      <DashboardHeaderTools v-bind="slotProps" />
    </template>

    <div :key="`${role}:${demoUser}`" class="flex min-h-0 min-w-0 flex-1 flex-col">
      <main
        id="workspace-content"
        class="flex min-h-0 min-w-0 flex-1 flex-col"
        :class="resourcePage ? 'overflow-hidden' : 'overflow-y-auto'"
      >
        <slot />
      </main>
    </div>
  </ProLayoutDefault>
</template>
