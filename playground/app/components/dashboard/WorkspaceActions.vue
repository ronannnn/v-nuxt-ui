<script setup lang="ts">
import type { DropdownMenuItem, ButtonProps } from '@nuxt/ui'

const props = defineProps<{ tableActions?: DropdownMenuItem[], size?: ButtonProps['size'] }>()

const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const { allLinks } = useDashboardNavigation()
const role = useCookie<'admin' | 'viewer'>('v-demo-role', {
  default: () => 'admin',
  sameSite: 'lax'
})
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
const roleItems = computed<DropdownMenuItem[][]>(() => [[
  { label: text('管理员视角', 'Administrator'), icon: 'i-lucide-shield-check', onSelect: () => {
    role.value = 'admin'
    demoUser.value = 1
  } },
  { label: text('只读访客视角', 'Read-only viewer'), icon: 'i-lucide-eye', onSelect: () => {
    role.value = 'viewer'
    demoUser.value = 48
  } }
]])
const searchOpen = ref(false)
defineShortcuts({ '/': () => {
  searchOpen.value = true
} })
const notificationOpen = ref(false)
const searchGroups = computed(() => [
  { id: 'pages', label: text('页面', 'Pages'), items: allLinks.value }
])
const notifications = ref([
  {
    title: ['欢迎来到工作台', 'Welcome to your workspace'],
    body: [
      '所有业务数据均为 Mock，可自由体验增删改查。',
      'All business data is Mock. Explore the complete CRUD workflows.'
    ],
    read: false
  },
  {
    title: ['数据管理已就绪', 'Data management is ready'],
    body: [
      '体验筛选、列宽调整、左右固定与树形菜单。',
      'Explore filters, column resizing, pinning and tree menus.'
    ],
    read: false
  }
])
const unread = computed(
  () => notifications.value.filter(n => !n.read).length
)
const menuItems = computed<DropdownMenuItem[][]>(() => props.tableActions
  ? [props.tableActions]
  : [
      [
        { label: text('搜索页面', 'Search pages'), icon: 'i-lucide-search', onSelect: () => {
          searchOpen.value = true
        } },
        { label: demoUser.value !== 1 && role.value !== 'viewer' ? `Mock · User #${demoUser.value}` : role.value === 'admin' ? 'Mock · Admin' : 'Mock · Viewer', icon: 'i-lucide-shield-check', children: roleItems.value.flat() },
        { label: locale.value === 'en' ? '切换到中文' : 'Switch to English', icon: 'i-lucide-languages', onSelect: () => setLocale(locale.value === 'en' ? 'zh-CN' : 'en') },
        { label: `${text('通知', 'Notifications')}${unread.value ? ` · ${unread.value}` : ''}`, icon: 'i-lucide-bell', onSelect: () => {
          notificationOpen.value = true
        } }
      ]
    ].filter(group => group.length))
</script>

<template>
  <UDropdownMenu
    size="sm"
    :items="menuItems"
    :content="{ align: 'end' }"
    :ui="{ content: 'min-w-56' }"
  >
    <UButton
      icon="i-lucide-ellipsis"
      :size="size ?? 'sm'"
      color="neutral"
      variant="ghost"
      :aria-label="text('更多操作', 'More actions')"
    />
  </UDropdownMenu>
  <UModal
    v-model:open="searchOpen"
    :title="text('搜索页面', 'Search pages')"
    :description="
      text(
        '快速跳转到管理页面和组件示例。',
        'Jump to administration pages and component examples.'
      )
    "
  >
    <template #content>
      <UCommandPalette
        :groups="searchGroups"
        :placeholder="text('搜索页面…', 'Search pages…')"
        @update:model-value="searchOpen = false"
      />
    </template>
  </UModal>
  <USlideover
    v-model:open="notificationOpen"
    :title="text('通知', 'Notifications')"
    :description="
      text('工作区动态与使用提示。', 'Workspace updates and helpful tips.')
    "
    :ui="{ content: 'w-full max-w-md' }"
  >
    <template #body>
      <UButton
        v-if="unread"
        color="neutral"
        variant="outline"
        :label="text('全部标为已读', 'Mark all as read')"
        class="mb-4"
        @click="notifications.forEach((n) => (n.read = true))"
      />
      <div
        v-for="(notification, i) in notifications"
        :key="i"
        class="border-b border-default py-5"
      >
        <h3 class="flex items-center gap-2 font-medium">
          <span
            v-if="!notification.read"
            class="size-1.5 rounded-full bg-primary"
          />{{ text(...(notification.title as [string, string])) }}
        </h3>
        <p class="mt-2 text-sm leading-6 text-muted">
          {{ text(...(notification.body as [string, string])) }}
        </p>
      </div>
    </template>
  </USlideover>
</template>
