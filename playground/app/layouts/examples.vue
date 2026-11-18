<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { setGlobalSidebarMenus } from '#v/composables/useSidebarMenu'

const { text, locale } = useLibraryLocale()
const { allLinks, menus } = useDashboardNavigation()
const route = useRoute()
const { setLocale } = useI18n()
const role = useCookie<'admin' | 'viewer'>('v-demo-role', {
  default: () => 'admin',
  sameSite: 'lax'
})
watch(menus, items => setGlobalSidebarMenus({ bizMenus: items }), { immediate: true })
const userMenuItems = computed<DropdownMenuItem[][]>(() => [[
  { label: text('个人与系统设置', 'Profile & settings'), icon: 'i-lucide-settings', to: '/examples/settings' },
  { label: text('组件文档', 'Documentation'), icon: 'i-lucide-book-open', to: '/docs/getting-started' },
  { label: text('演示身份', 'Demo identity'), icon: 'i-lucide-shield-check', children: [
    { label: text('管理员视角', 'Administrator'), onSelect: () => {
      role.value = 'admin'
      demoUser.value = 1
    } },
    { label: text('只读访客视角', 'Read-only viewer'), onSelect: () => {
      role.value = 'viewer'
      demoUser.value = 48
    } }
  ] },
  { label: locale.value === 'en' ? '切换到中文' : 'Switch to English', icon: 'i-lucide-languages', onSelect: () => setLocale(locale.value === 'en' ? 'zh-CN' : 'en') }
]])
const title = computed(
  () =>
    (route.path.startsWith('/examples/settings') ? text('系统设置', 'Settings') : undefined)
    ?? allLinks.value.find(link => link.to === route.path)?.label
    ?? text('组件示例', 'Component example')
)
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
const resourcePage = computed(() => route.path.startsWith('/examples/manage/'))
</script>

<template>
  <ProLayoutDefault :user-menu-items="userMenuItems">
    <div :key="`${role}:${demoUser}`" class="flex min-h-0 min-w-0 flex-1 flex-col">
      <div v-if="!resourcePage" class="flex h-(--ui-header-height) shrink-0 items-center gap-3 border-b border-default bg-default px-4">
        <DashboardWorkspaceHeading :title="title" class="flex-1" />
        <div id="workspace-header-actions" class="flex shrink-0 items-center gap-2" />
        <DashboardWorkspaceActions v-if="route.path !== '/'" />
      </div>
      <main id="workspace-content" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        <slot />
      </main>
    </div>
  </ProLayoutDefault>
</template>
