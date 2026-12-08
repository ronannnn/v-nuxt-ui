<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { createInfraClient } from '#v/infra/client'
import { setGlobalSidebarMenus } from '#v/composables/useSidebarMenu'

const { text, locale } = useLibraryLocale()
const { menus } = useDashboardNavigation()
const app = useApp()
const toast = useToast()
const { setLocale } = useI18n()
const commandOpen = useState<boolean>('v-demo-command-open', () => false)
const shortcutsOpen = useState<boolean>('v-demo-shortcuts-open', () => false)
const changelogOpen = useState<boolean>('v-demo-changelog-open', () => false)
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
  {
    label: text('版本更新日志', 'Release changelog'),
    icon: 'i-lucide-sparkles',
    badge: { label: changelogVersions.value[0]?.version ?? '', color: 'neutral', variant: 'subtle' },
    onSelect: () => {
      changelogOpen.value = true
    }
  },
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

const changelogVersions = computed(() => [
  {
    version: 'v0.4.2',
    date: '2026-12-08',
    title: text('多布局顶栏升级与行级审计闭环', 'Unified Shell, Row History & Form Studio'),
    description: text('新增 ChangelogVersion 组件、全链路行变更历史追踪，并优化多布局主题对比与表单宽度。', 'Adds ChangelogVersion, end-to-end row change history tracking, and refined Linear-inspired surfaces.'),
    authors: [
      { name: 'Ronan', description: '@ronannnn', avatar: { text: 'R' } }
    ],
    changes: [
      { type: 'added' as const, text: text('新增 ChangelogVersion 组件，侧栏静默版本入口支持按分类筛选发布日志', 'Added ProChangelogVersion with quiet sidebar trigger and category filtering') },
      { type: 'added' as const, text: text('打通 POST /row-records/history 行变更历史接口与表格行内入口，支持字段级前后对比及 JSON Diff', 'Wired POST /row-records/history backend audit diffing into table rows, detail drawers and timelines') },
      { type: 'improved' as const, text: text('重构报关单/入库单顶部锚点与全宽网格，扩展 4 步跨境出口报关向导示例', 'Replaced double-left form rails with a compact top anchor ribbon and added a 4-step customs wizard') }
    ]
  },
  {
    version: 'v0.4.1',
    date: '2026-12-06',
    title: text('Linear 暗色层级与 Chrome 贴合页签', 'Linear Dark Elevation & Flush Showcase Views'),
    description: text('打磨暗黑模式四阶表面与明暗壳层对比，统一右下角毛玻璃 Toast 规范。', 'Refined dark obsidian-to-canvas surface hierarchy and unified stacked bottom-right Toasts.'),
    authors: [
      { name: 'Ronan', description: '@ronannnn', avatar: { text: 'R' } }
    ],
    changes: [
      { type: 'improved' as const, text: text('暗黑模式引入曜石外壳 → 抬升画布 → 次级底面 → 浮层四阶对比', 'Introduced 4-tier obsidian-to-elevated dark surfaces across chrome and content panels') },
      { type: 'improved' as const, text: text('重构主从工作台为 Linear 收件箱风格并统一 Toast 视觉样式', 'Redesigned MasterDetailWorkspace as a Linear inbox and unified bottom-right Toasts') },
      { type: 'fixed' as const, text: text('修复 Chrome 页签切换后水平与顶部细节对齐问题', 'Polished Chrome tab bar divider removal and UserMenu spacing') }
    ]
  },
  {
    version: 'v0.4.0',
    date: '2026-12-01',
    title: text('高阶页面工具栏与本地查询适配器', 'PageToolbar, StatusPage & Local Query Adapter'),
    description: text('沉淀 PageToolbar、StatusPage 与 createLocalQuerySource，对齐 v-nuxt-ui/infra 协议。', 'Extracted reusable layout/infra primitives with full typecheck and consumer fixture gates.'),
    changes: [
      { type: 'added' as const, text: text('新增 VPageToolbar（44px 吸顶次级导航）与 VStatusPage 异常状态页', 'Released VPageToolbar and VStatusPage for multi-view shells and error states') },
      { type: 'added' as const, text: text('新增 createLocalQuerySource 与 matchesFilter，内存集合可直接驱动高级表格', 'Added createLocalQuerySource & matchesFilter for client-side query AST filtering') }
    ]
  },
  {
    version: 'v0.3.5',
    date: '2026-11-22',
    title: text('RBAC 权限中心与流式导出引擎', 'RBAC Policy Engine & Streaming NDJSON Export'),
    description: text('覆盖表/列/行/API/菜单/组件六维权限判定、策略沙盒模拟与千行规则分页抽屉。', 'Six-dimensional RBAC policy simulator, delegation boundaries and streaming NDJSON/XLSX exports.'),
    authors: [
      { name: 'Ronan', description: '@ronannnn', avatar: { text: 'R' } }
    ],
    changes: [
      { type: 'added' as const, text: text('上线动态行级条件表达式与部门树形继承授权分析', 'Added dynamic row-rule AST builder and department tree inheritance provenance') },
      { type: 'fixed' as const, text: text('修复导出文件名特殊字符与公式注入清洗规则', 'Sanitized CSV formula prefixes and export filenames') }
    ]
  },
  {
    version: 'v0.3.2',
    date: '2026-11-14',
    title: text('多步向导表单与 409 乐观锁冲突对话', 'Multi-Step Wizard & 409 Optimistic Lock Diff'),
    description: text('强化复杂单据草稿未保存保护、异常字段锚点定位及版本冲突三向对比合并。', 'Added tab dirty-state guards, error anchor navigation and 409 conflict diffing.'),
    authors: [
      { name: 'Ronan', description: '@ronannnn', avatar: { text: 'R' } }
    ],
    changes: [
      { type: 'added' as const, text: text('新增 ProStepForm 分步向导容器与 #step-before / #step-after 插槽', 'Added ProStepForm wizard container with #step-before and #step-after slots') },
      { type: 'improved' as const, text: text('优化 ProVersionConflictDialog 字段差异高亮与采纳远程版本流程', 'Refined field-level conflict highlighting in ProVersionConflictDialog') }
    ]
  },
  {
    version: 'v0.3.0',
    date: '2026-11-04',
    title: text('四态持久化多布局外壳上线', 'Four-Mode Persistent Chrome Layout Shell'),
    description: text('统一侧栏、双列、顶部与混合导航模式，共享单一内容槽与 KeepAlive 多页签缓存。', 'Unified sidebar, sidebar-mixed, header and mixed navigation shells with tab KeepAlive.'),
    changes: [
      { type: 'added' as const, text: text('上线 Chrome 风格可拖拽排序页签栏与溢出渐隐控制', 'Shipped Chrome-style reorderable tab strip with hairline-safe fade masks') },
      { type: 'improved' as const, text: text('抽离 ThemeEditor 偏好抽屉并持久化主题主色/圆角/内容宽度偏好', 'Extracted non-modal ThemeEditor drawer with persisted surface and radius presets') }
    ]
  },
  {
    version: 'v0.2.4',
    date: '2026-10-21',
    title: text('高级筛选 AST 编辑器与异步树选择', 'Filter AST Builder & Async Tree Selectors'),
    description: text('支持无限嵌套 AND/OR 条件组合、列宽拖拽、列固定与可取消异步选项检索。', 'Added nested AND/OR query AST builder, pinned columns and abortable async selects.'),
    changes: [
      { type: 'added' as const, text: text('新增 ProAsyncSelect / ProAsyncTreeSelect 防竞态异步检索组件', 'Released race-safe ProAsyncSelect and ProAsyncTreeSelect components') },
      { type: 'fixed' as const, text: text('修复空条件组污染 OR 查询分支与布尔/零值筛选丢失问题', 'Preserved false/0 filter values and isolated empty OR rule groups') }
    ]
  },
  {
    version: 'v0.2.0',
    date: '2026-10-08',
    title: text('Nuxt 4 与 @nuxt/ui v4 模块化内核发布', 'Initial Nuxt 4 & @nuxt/ui v4 Modular Release'),
    description: text('确立前缀化组件自动注册、双语 Locale 协议与 SSR 安全的 useState 状态管理底座。', 'Established prefixable auto-imports, bilingual text helper and SSR-safe composables.'),
    changes: [
      { type: 'added' as const, text: text('完成 30+ 企业级表格、表单与布局组件首个模块化封装', 'Packaged 30+ enterprise table, form and layout components as a Nuxt module') }
    ]
  }
])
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

    <div :key="`${role}:${demoUser}`" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <main
        id="workspace-content"
        class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        <slot />
      </main>
    </div>

    <ProChangelogVersion
      v-model:open="changelogOpen"
      hide-trigger
      :page-size="4"
      :versions="changelogVersions"
    />
  </ProLayoutDefault>
</template>
