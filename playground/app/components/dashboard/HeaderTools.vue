<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'
import { createInfraClient } from '#v/infra/client'
import type { LayoutMode } from '#v/types/app'
import type { NotificationCenterItem } from '#v/components/feedback/NotificationCenter.vue'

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
const shortcutsOpen = useState<boolean>('v-demo-shortcuts-open', () => false)
const changelogOpen = useState<boolean>('v-demo-changelog-open', () => false)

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

const rawNotifications = useState<NotificationEntry[]>('v-demo-notifications-center', () => [
  {
    id: 'n-1',
    category: 'todo',
    title: ['入库单待质检放行', 'Inbound QC approval pending'],
    desc: ['INB-20261206-002 已到货上海嘉定冷链仓，等待确认上架。', 'INB-20261206-002 arrived at Shanghai Cold Dock awaiting QC.'],
    time: ['5 分钟前', '5m ago'],
    icon: 'i-lucide-warehouse',
    read: false,
    to: '/examples/components?tab=table'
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
    to: '/examples/components?tab=table'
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

const notificationItems = computed<NotificationCenterItem[]>(() =>
  rawNotifications.value.map(item => ({
    id: item.id,
    category: item.category,
    title: text(...item.title),
    description: text(...item.desc),
    time: text(...item.time),
    icon: item.icon,
    read: item.read,
    to: item.to,
    tone: item.category === 'alert' ? 'error' : item.category === 'todo' ? 'warning' : 'success'
  }))
)

const notificationCategories = computed(() => [
  { key: 'todo', label: text('待办', 'Tasks') },
  { key: 'alert', label: text('告警', 'Alerts') },
  { key: 'system', label: text('系统', 'System') }
])

function markNotificationRead(id: string) {
  const target = rawNotifications.value.find(n => n.id === id)
  if (target) target.read = true
}

function handleSelectNotification(item: NotificationCenterItem) {
  markNotificationRead(item.id)
  if (item.to) void navigateTo(item.to)
}

function markAllRead() {
  for (const n of rawNotifications.value) n.read = true
}

function clearReadNotifications() {
  rawNotifications.value = rawNotifications.value.filter(n => !n.read)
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
        id: 'new-import-freight',
        label: text('新建进口货代单', 'New import freight order'),
        icon: 'i-lucide-file-plus-2',
        onSelect: () => {
          commandOpen.value = false
          void navigateTo('/examples/freight/import/new')
        }
      },
      {
        id: 'status-pages',
        label: text('查看异常状态页 (403 / 404 / 500)', 'View status pages (403 / 404 / 500)'),
        icon: 'i-lucide-triangle-alert',
        onSelect: () => {
          commandOpen.value = false
          void navigateTo('/examples/components?tab=status')
        }
      },
      {
        id: 'login-pages',
        label: text('查看登录页面模板', 'View login page templates'),
        icon: 'i-lucide-log-in',
        onSelect: () => {
          commandOpen.value = false
          void navigateTo('/examples/components?tab=login')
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

const shortcutGroups = computed(() => [
  {
    title: text('全局工作台', 'Global workspace'),
    items: [
      { keys: ['meta', 'K'], label: text('打开全局命令与搜索面板', 'Open command palette') },
      { keys: ['meta', 'B'], label: text('展开 / 收起侧边栏', 'Toggle sidebar') },
      { keys: ['Alt', 'L'], label: text('立即锁定工作台屏幕', 'Lock workspace screen') },
      { keys: ['?'], label: text('显示本快捷键指南', 'Show keyboard shortcuts') }
    ]
  },
  {
    title: text('页签与表格', 'Tabs & tables'),
    items: [
      { keys: ['Alt', 'W'], label: text('关闭当前页签（含未保存拦截）', 'Close current tab (dirty guard)') },
      { keys: ['Alt', 'R'], label: text('刷新当前页签实例', 'Refresh active tab') },
      { keys: ['J', 'K'], label: text('表格上下行键盘聚焦导航', 'Move focused table row') },
      { keys: ['Esc'], label: text('退出内容区最大化 / 清空表格选中', 'Restore workspace / clear selection') }
    ]
  }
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

    <ProNotificationCenter
      :items="notificationItems"
      :categories="notificationCategories"
      :side="inSidebar ? (popoverSide ?? 'right') : 'bottom'"
      :size="props.size"
      :title="text('通知中心', 'Notifications')"
      @select="handleSelectNotification"
      @mark-read="markNotificationRead"
      @mark-all-read="markAllRead"
      @clear-read="clearReadNotifications"
    />

    <ProCommandCenter
      v-model:open="commandOpen"
      :groups="commandGroups"
      :show-trigger="false"
      :enable-meta-k="false"
      :placeholder="text('输入页面名称、布局模式或快捷操作...', 'Search pages, layouts, or actions...')"
    />

    <ProShortcutHelp
      v-model:open="shortcutsOpen"
      :groups="shortcutGroups"
      :enable-question-key="false"
    />
  </div>
</template>
