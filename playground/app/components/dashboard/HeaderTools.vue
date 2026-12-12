<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'
import { createInfraClient } from '#v/infra/client'
import type { LayoutMode } from '#v/types/app'

interface NotificationEntry {
  id: string
  category: 'todo' | 'alert' | 'system'
  title: [string, string]
  desc: [string, string]
  time: [string, string]
  icon: string
  read: boolean
  to?: string
}

const props = withDefaults(defineProps<{
  inSidebar?: boolean
  popoverSide?: 'top' | 'right' | 'bottom' | 'left'
  needsSearch?: boolean
  size?: ButtonProps['size']
}>(), {
  popoverSide: undefined,
  size: 'sm'
})

const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const { allLinks } = useDashboardNavigation()
const app = useApp()
const theme = useTheme()
const toast = useToast()

const commandOpen = useState<boolean>('v-demo-command-open', () => false)
const commandQuery = ref('')
const shortcutsOpen = useState<boolean>('v-demo-shortcuts-open', () => false)
const changelogOpen = useState<boolean>('v-demo-changelog-open', () => false)
const notifyOpen = ref(false)
const notifyTab = ref<'all' | 'todo' | 'alert' | 'system'>('all')

watch(commandOpen, (open) => {
  if (!open) commandQuery.value = ''
})

const role = useCookie<'admin' | 'viewer'>('v-demo-role', {
  default: () => 'admin',
  sameSite: 'lax'
})
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
const menuVersion = useState<number>('v-demo-menu-version', () => 0)

const client = createInfraClient({
  baseURL: '/api/access',
  headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': role.value })
})

const notifications = useState<NotificationEntry[]>('v-demo-notifications-center', () => [
  {
    id: 'n-1',
    category: 'todo',
    title: ['入库单待质检放行', 'Inbound QC approval pending'],
    desc: ['INB-20261206-002 已到货上海嘉定冷链仓，等待确认上架。', 'INB-20261206-002 arrived at Shanghai Cold Dock awaiting QC.'],
    time: ['5 分钟前', '5m ago'],
    icon: 'i-lucide-warehouse',
    read: false,
    to: '/examples/inbound'
  },
  {
    id: 'n-2',
    category: 'alert',
    title: ['策略命中权限变更', 'Policy provenance updated'],
    desc: ['「权限预览诊断」已关联至系统管理员及团队负责人视角。', 'Inspect policy linked to System Admin and Team Lead roles.'],
    time: ['28 分钟前', '28m ago'],
    icon: 'i-lucide-shield-alert',
    read: false,
    to: '/examples/manage/grants'
  },
  {
    id: 'n-3',
    category: 'todo',
    title: ['进口查验与免期预警', 'Import inspection & detention alert'],
    desc: ['IM-2612-0188 箱5海关查验中，逼近免堆期红线请跟进。', 'IM-2612-0188 container #5 inspection approaching free-storage cutoff.'],
    time: ['1 小时前', '1h ago'],
    icon: 'i-lucide-clipboard-check',
    read: false,
    to: '/examples/freight/import'
  },
  {
    id: 'n-4',
    category: 'system',
    title: ['权限矩阵导出任务完成', 'Permission export ready'],
    desc: ['CSV / NDJSON 全量导出器就绪，可在表格工具栏随时触发。', 'CSV & NDJSON exporters ready in table toolbars.'],
    time: ['昨天', 'Yesterday'],
    icon: 'i-lucide-check-circle-2',
    read: true
  }
])

const unreadCount = computed(() => notifications.value.filter(n => !n.read).length)
const filteredNotifications = computed(() => {
  if (notifyTab.value === 'all') return notifications.value
  return notifications.value.filter(n => n.category === notifyTab.value)
})

function openNotification(entry: NotificationEntry) {
  entry.read = true
  notifyOpen.value = false
  if (entry.to) void navigateTo(entry.to)
}

function markAllRead() {
  for (const n of notifications.value) n.read = true
}

const showSearchButton = computed(() =>
  props.needsSearch
  ?? (theme.layoutMode.value === 'header'
    || theme.layoutMode.value === 'mixed'
    || app.sidebarCollapsed.value
    || app.isSidebarMobile.value)
)

const verticalTools = computed(() =>
  Boolean(props.inSidebar) && (app.sidebarCollapsed.value || theme.layoutMode.value === 'sidebar-mixed')
)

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

function switchLayout(mode: LayoutMode) {
  theme.layoutMode.value = mode
  commandOpen.value = false
}

const commandGroups = computed(() => [
  {
    id: 'pages',
    label: text('页面导航', 'Pages'),
    items: allLinks.value.map(link => ({
      id: `page-${link.to}`,
      label: link.label,
      icon: link.icon,
      suffix: link.to,
      onSelect: () => {
        commandOpen.value = false
        if (link.to) void navigateTo(link.to)
      }
    }))
  },
  {
    id: 'layouts',
    label: text('布局与外观', 'Layouts & appearance'),
    items: [
      { id: 'layout-sidebar', label: text('布局：垂直侧栏 (Sidebar)', 'Layout: Vertical sidebar'), icon: 'i-lucide-panel-left', onSelect: () => switchLayout('sidebar') },
      { id: 'layout-sidebar-mixed', label: text('布局：双列侧栏 (Double Rail)', 'Layout: Double rail sidebar'), icon: 'i-lucide-columns-2', onSelect: () => switchLayout('sidebar-mixed') },
      { id: 'layout-header', label: text('布局：顶部导航 (Top Nav)', 'Layout: Top navigation'), icon: 'i-lucide-panel-top', onSelect: () => switchLayout('header') },
      { id: 'layout-mixed', label: text('布局：混合导航 (Mixed)', 'Layout: Mixed header & sidebar'), icon: 'i-lucide-layout-template', onSelect: () => switchLayout('mixed') },
      {
        id: 'toggle-semi-dark',
        label: theme.semiDarkSidebar.value ? text('关闭深色侧边栏', 'Disable semi-dark sidebar') : text('开启深色侧边栏', 'Enable semi-dark sidebar'),
        icon: 'i-lucide-contrast',
        onSelect: () => {
          theme.semiDarkSidebar.value = !theme.semiDarkSidebar.value
          commandOpen.value = false
        }
      },
      {
        id: 'toggle-dark',
        label: theme.mode.value === 'dark' ? text('切换至浅色模式', 'Switch to light mode') : text('切换至深色模式', 'Switch to dark mode'),
        icon: theme.mode.value === 'dark' ? 'i-lucide-sun' : 'i-lucide-moon',
        onSelect: () => {
          theme.mode.value = theme.mode.value === 'dark' ? 'light' : 'dark'
          commandOpen.value = false
        }
      },
      {
        id: 'toggle-locale',
        label: locale.value === 'en' ? '语言：切换到简体中文' : 'Language: Switch to English',
        icon: 'i-lucide-languages',
        onSelect: () => {
          void setLocale(locale.value === 'en' ? 'zh-CN' : 'en')
          commandOpen.value = false
        }
      },
      {
        id: 'lock-screen',
        label: text('锁定屏幕', 'Lock screen'),
        icon: 'i-lucide-lock',
        kbds: ['Alt', 'L'],
        onSelect: () => {
          commandOpen.value = false
          app.lockScreen()
        }
      }
    ]
  },
  {
    id: 'quick',
    label: text('快捷业务与身份', 'Quick actions'),
    items: [
      {
        id: 'new-inbound',
        label: text('新建 WMS 入库单', 'New WMS inbound order'),
        icon: 'i-lucide-file-plus-2',
        onSelect: () => {
          commandOpen.value = false
          void navigateTo('/examples/inbound/new')
        }
      },
      {
        id: 'status-pages',
        label: text('查看异常状态页 (403 / 404 / 500)', 'View status pages (403 / 404 / 500)'),
        icon: 'i-lucide-triangle-alert',
        onSelect: () => {
          commandOpen.value = false
          void navigateTo('/examples/status')
        }
      },
      {
        id: 'shortcuts-guide',
        label: text('查看键盘快捷键清单', 'Keyboard shortcuts'),
        icon: 'i-lucide-keyboard',
        kbds: ['?'],
        onSelect: () => {
          commandOpen.value = false
          shortcutsOpen.value = true
        }
      },
      {
        id: 'release-changelog',
        label: text('查看版本更新日志', 'View release changelog'),
        icon: 'i-lucide-sparkles',
        onSelect: () => {
          commandOpen.value = false
          changelogOpen.value = true
        }
      },
      {
        id: 'reset-demo',
        label: text('恢复默认演示数据', 'Reset demo data'),
        icon: 'i-lucide-rotate-ccw',
        onSelect: () => {
          commandOpen.value = false
          void resetDemo()
        }
      }
    ]
  }
])

const shortcutRows = computed(() => [
  { keys: ['⌘', 'K'], label: text('打开全局命令与搜索面板', 'Open command palette') },
  { keys: ['⌘', 'B'], label: text('展开 / 收起侧边栏', 'Toggle sidebar') },
  { keys: ['Alt', 'W'], label: text('关闭当前页签（含未保存拦截）', 'Close current tab (dirty guard)') },
  { keys: ['Alt', 'R'], label: text('刷新当前页签实例', 'Refresh active tab') },
  { keys: ['Alt', 'L'], label: text('立即锁定工作台屏幕', 'Lock workspace screen') },
  { keys: ['Esc'], label: text('退出内容区最大化 / 清空表格选中', 'Restore workspace / clear selection') },
  { keys: ['?'], label: text('显示本快捷键指南', 'Show keyboard shortcuts') }
])

defineShortcuts({
  'meta_k': () => {
    commandOpen.value = !commandOpen.value
  },
  'meta_b': () => {
    app.sidebarCollapsed.value = !app.sidebarCollapsed.value
  },
  'alt_l': () => {
    app.lockScreen()
  },
  '?': () => {
    shortcutsOpen.value = !shortcutsOpen.value
  }
})
</script>

<template>
  <div
    class="flex shrink-0 items-center"
    :class="verticalTools ? 'flex-col gap-1' : 'gap-0.5'"
  >
    <UTooltip
      v-if="showSearchButton"
      :text="text('全局命令与搜索 (⌘K)', 'Command palette (⌘K)')"
    >
      <UButton
        icon="i-lucide-search"
        :size="props.size"
        color="neutral"
        variant="ghost"
        square
        class="hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15"
        :aria-label="text('全局命令与搜索', 'Command palette')"
        :ui="{ leadingIcon: 'size-4' }"
        @click="commandOpen = true"
      />
    </UTooltip>

    <UPopover
      v-model:open="notifyOpen"
      :content="inSidebar ? { side: popoverSide ?? 'right', align: 'end', sideOffset: 10 } : { align: 'end', sideOffset: 8 }"
    >
      <UTooltip :text="text('消息与待办通知', 'Notifications')">
        <UButton
          :size="props.size"
          color="neutral"
          variant="ghost"
          square
          class="hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15"
          :aria-label="text('消息与待办通知', 'Notifications')"
        >
          <UChip
            :show="unreadCount > 0"
            :text="unreadCount"
            size="2xl"
            color="error"
            :ui="{ base: 'h-3.5 min-w-3.5 px-0.5 text-[9px] leading-none font-semibold ring-[1.5px] ring-bg' }"
          >
            <UIcon name="i-lucide-bell" class="size-4" />
          </UChip>
        </UButton>
      </UTooltip>

      <template #content>
        <div class="w-88 max-w-[calc(100vw-1.5rem)] divide-y divide-default">
          <div class="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-semibold text-highlighted">{{ text('通知中心', 'Notifications') }}</span>
              <UBadge
                v-if="unreadCount"
                :label="String(unreadCount)"
                color="error"
                variant="subtle"
                size="xs"
              />
            </div>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :disabled="!unreadCount"
              :label="text('全部已读', 'Mark all read')"
              @click="markAllRead"
            />
          </div>

          <div class="flex items-center gap-1 px-3 py-1.5">
            <UButton
              v-for="cat in [
                { value: 'all', label: text('全部', 'All') },
                { value: 'todo', label: text('待办', 'Tasks') },
                { value: 'alert', label: text('告警', 'Alerts') },
                { value: 'system', label: text('系统', 'System') }
              ]"
              :key="cat.value"
              size="xs"
              :color="notifyTab === cat.value ? 'primary' : 'neutral'"
              :variant="notifyTab === cat.value ? 'soft' : 'ghost'"
              :label="cat.label"
              @click="notifyTab = cat.value as typeof notifyTab"
            />
          </div>

          <ProScrollArea viewport-class="max-h-72 divide-y divide-default">
            <button
              v-for="item in filteredNotifications"
              :key="item.id"
              type="button"
              class="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/35"
              @click="openNotification(item)"
            >
              <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/60 text-muted">
                <UIcon :name="item.icon" class="size-3.5" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-xs font-medium text-highlighted">{{ text(...item.title) }}</span>
                  <span
                    v-if="!item.read"
                    class="size-1.5 shrink-0 rounded-full bg-primary"
                  />
                </div>
                <p class="mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted">
                  {{ text(...item.desc) }}
                </p>
                <span class="mt-1 block text-[10px] text-dimmed">{{ text(...item.time) }}</span>
              </div>
            </button>
            <div
              v-if="!filteredNotifications.length"
              class="py-8 text-center text-xs text-muted"
            >
              {{ text('暂无此类通知', 'No notifications here') }}
            </div>
          </ProScrollArea>
        </div>
      </template>
    </UPopover>

    <UModal
      v-model:open="commandOpen"
      :title="text('全局命令中心', 'Command center')"
      :ui="{ content: 'sm:max-w-lg overflow-hidden' }"
    >
      <template #content>
        <ProScrollArea
          :enable-horizontal="false"
          class="max-h-[min(75dvh,32rem)]"
          viewport-class="max-h-[min(75dvh,32rem)] scroll-pt-13 [&>div]:!block"
        >
          <UCommandPalette
            v-model:search-term="commandQuery"
            :groups="commandGroups"
            :placeholder="text('输入页面名称、布局模式或快捷操作...', 'Search pages, layouts, or actions...')"
            :ui="{
              root: 'divide-y-0',
              input: 'sticky top-0 z-10 border-b border-default bg-default',
              content: 'overflow-visible'
            }"
            @update:model-value="commandOpen = false"
          />
        </ProScrollArea>
      </template>
    </UModal>

    <UModal
      v-model:open="shortcutsOpen"
      :title="text('键盘快捷键指南', 'Keyboard shortcuts')"
      :description="text('全局交互与多标签快捷操作（输入焦点内自动忽略）。', 'Workspace and tab shortcuts (ignored while typing).')"
      :ui="{ content: 'sm:max-w-md' }"
    >
      <template #body>
        <div class="divide-y divide-default">
          <div
            v-for="item in shortcutRows"
            :key="item.label"
            class="flex items-center justify-between gap-4 py-2.5 text-xs"
          >
            <span class="text-toned">{{ item.label }}</span>
            <div class="flex shrink-0 items-center gap-1">
              <UKbd
                v-for="k in item.keys"
                :key="k"
                :value="k"
                size="sm"
              />
            </div>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
