# 从零搭建 Playground 同款应用底座（`V` 前缀标准版）

> `v-nuxt-ui` 模块已内置 Playground 完整的 `@nuxt/ui` 主题微调（`sky`/`zinc`、表格零缝隙/固定列、毛玻璃右下角 Toast 等，`src/runtime/constants/appConfig.ts`）与全局基础 CSS（`--ui-container`、`html/body/#__nuxt` 全高、`.dashboard-page` 等），宿主无需复制一大段样板覆盖代码即可获得一致视觉。
> 默认外观设置中 **`showBreadcrumb` 为 `false`（关闭面包屑）**，与 Chrome 多页签 + 单层顶栏配合保持紧凑；需要时可在主题偏好抽屉或 `app.config.ts` 显式打开。

## 1. 依赖清单

- **必装核心依赖**：
  - `@nuxt/ui`（`>=4.13.0`）、`v-nuxt-ui`、`@nuxtjs/i18n`、`@vueuse/nuxt`、`zod`
- **按需裁剪的可选依赖**（按 `vNuxtUI.features` 开关决定是否安装）：
  - `features.flow`（默认 `true`，流程图 `VFlowEditor` 与权限溯源图谱 `VAccessPermissionPreview`）：`@vue-flow/core`、`@vue-flow/background`；未启用或未安装时权限溯源图谱自动降级为 `UEmpty`/`UAlert` 提示。
  - `features.code`（默认 `true`，`VSqlEditor`）：`monaco-editor`、`shiki`、`sql-formatter`
  - `features.excel`（默认 `true`，`VResourceTable` Excel 导出）：`exceljs`
  - **重要**：无需安装 `@nuxt/content`，内置导航与权限规则库零依赖运行。

## 2. 推荐目录结构

```text
app/
  assets/css/main.css
  app.config.ts
  app.vue
  error.vue
  composables/
    useAppNavigation.ts   # 全局菜单 + 权限过滤（filterPermittedMenus / evaluateMenuTree）
    useAppAccess.ts       # createInfraAccessAdapter(client) + useAccessManagement(adapter)
  components/
    AppHeaderTools.vue    # 命令面板 + 快捷键帮助 + 通知中心 + 主题外观 + 全屏
  layouts/
    default.vue           # VLayoutDefault + Chrome 页签 + VChangelogVersion
  pages/
    login.vue             # VLayoutLogin 企业居中卡片
    index.vue             # 工作台首页（KPI / 图表）
    access/
      catalog.vue         # VAccessCatalog
      policies.vue        # VAccessPolicies
      grants.vue          # VAccessGrants
    ...                   # 业务 CRUD / 表格 / 表单 / 组织 / 设置页
nuxt.config.ts
```

## 3. `nuxt.config.ts`

```ts
export default defineNuxtConfig({
  modules: [
    'v-nuxt-ui',
    '@nuxt/ui',
    '@nuxtjs/i18n',
    '@vueuse/nuxt'
  ],
  ssr: false,
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  ui: { fonts: false },
  compatibilityDate: '2026-11-06',
  i18n: {
    strategy: 'no_prefix',
    locales: [
      { code: 'en', name: 'English' },
      { code: 'zh-CN', name: '中文' }
    ],
    defaultLocale: 'zh-CN'
  },
  vNuxtUI: {
    prefix: 'V',
    features: { access: true, flow: true, code: false, excel: true }
  }
})
```

## 4. `app/assets/css/main.css`

```css
@import "tailwindcss" theme(static);
@import "@nuxt/ui";
@import "v-nuxt-ui";
```

> 模块会自动注入视口全高、`.dashboard-page` 与暗黑四阶表面变量（`--v-shell-bg` 等），以及 `v-nuxt-ui` 各目录（含 `./access`）的 `@source` 扫描。

## 5. `app/app.config.ts`（按需覆盖内置主题，不再重复整套样板）

`v-nuxt-ui` 已默认注入 Playground 同款 `ui` 配置（`colors.primary = 'sky'`、`neutral = 'zinc'`、`table` 零缝隙与 `pinned` 列底色、毛玻璃 `toast`、`modal.footer = 'justify-end'`、`button.base = 'cursor-pointer'` 等）。仅在需要调整品牌主色或默认布局偏好时做增量覆盖：

```ts
export default defineAppConfig({
  theme: {
    radius: 0.25,
    blackAsPrimary: false,
    showBreadcrumb: false // 默认已关闭；仅双列极简或顶部无页签布局按需改为 true
  },
  ui: {
    colors: {
      primary: 'sky',
      neutral: 'zinc'
    }
  }
})
```

## 6. `app/app.vue`（多页签 `KeepAlive`、双语联动与切页滚动位置记忆）

```vue
<script setup lang="ts">
import { en, zh_cn } from '@nuxt/ui/locale'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

const resolveTabKey = (pageRoute: RouteLocationNormalizedLoaded) => pageRoute.path
const shouldTrackTab = (pageRoute: RouteLocationNormalizedLoaded) =>
  !pageRoute.path.startsWith('/login')

const layoutTabs = useLayoutTabs({
  pinnedPaths: ['/'],
  resolveTabKey,
  shouldTrack: shouldTrackTab
})

const pageKey = (pageRoute: RouteLocationNormalizedLoaded) => layoutTabs.getPageKey(pageRoute)
const route = useRoute()
const keepaliveConfig = computed(() =>
  shouldTrackTab(route)
    ? { include: layoutTabs.keepAliveInclude.value, max: 20 }
    : false
)

const app = useApp()
const { locale } = useI18n()
watch(locale, value => app.updateLocale(value as 'zh-CN' | 'en'))
const uiLocale = computed(() => locale.value === 'en' ? en : zh_cn)

// 在 <KeepAlive> 多页签切换间保留 #workspace-content 内各 VScrollArea 的滚动位置
const scrollCache = new Map<string, { mainTop: number, viewports: Array<{ top: number, left: number }> }>()
function restoreMainScroll() {
  if (!import.meta.client) return
  const saved = scrollCache.get(pageKey(route))
  const apply = () => {
    const main = document.getElementById('workspace-content')
    if (!main) return
    main.scrollTop = saved?.mainTop ?? 0
    if (saved?.viewports.length) {
      const vps = main.querySelectorAll<HTMLElement>('[data-reka-scroll-area-viewport]')
      saved.viewports.forEach((pos, idx) => {
        const vp = vps[idx]
        if (vp) {
          vp.scrollTop = pos.top
          vp.scrollLeft = pos.left
        }
      })
    }
  }
  apply()
  requestAnimationFrame(apply)
}

const pageTransition = computed(() => {
  const { pageAnimate, pageAnimateMode } = app.appConfig.value
  if (!pageAnimate || !pageAnimateMode || pageAnimateMode === 'none') return false
  return { name: pageAnimateMode, mode: 'out-in' as const, onEnter: restoreMainScroll }
})

const router = useRouter()
const removeScrollGuard = import.meta.client
  ? router.beforeEach((_to, from) => {
      if (!from.matched.length || !shouldTrackTab(from)) return
      const main = document.getElementById('workspace-content')
      if (!main) return
      const viewports = Array.from(main.querySelectorAll<HTMLElement>('[data-reka-scroll-area-viewport]'))
        .map(vp => ({ top: vp.scrollTop, left: vp.scrollLeft }))
      scrollCache.set(pageKey(from), { mainTop: main.scrollTop, viewports })
      if (scrollCache.size > 50) {
        const oldestKey = scrollCache.keys().next().value
        if (oldestKey !== undefined) scrollCache.delete(oldestKey)
      }
    })
  : undefined

onBeforeUnmount(() => removeScrollGuard?.())
watch(() => pageKey(route), () => {
  if (!pageTransition.value) void nextTick(restoreMainScroll)
})
</script>

<template>
  <UTheme
    :props="{
      toaster: { position: 'bottom-right', expand: false, progress: false, duration: 3500 },
      tooltip: { delayDuration: 300, disableHoverableContent: true }
    }"
  >
    <UApp :locale="uiLocale">
      <NuxtLoadingIndicator color="var(--ui-primary)" :height="2" />
      <div class="flex h-full">
        <div class="h-full min-w-0 flex-1 overflow-hidden">
          <NuxtLayout>
            <NuxtPage
              :page-key="pageKey"
              :keepalive="keepaliveConfig"
              :transition="pageTransition"
            />
          </NuxtLayout>
        </div>
      </div>
    </UApp>
  </UTheme>
</template>
```

## 7. `app/layouts/default.vue` & 顶栏工具组件

- 使用 `setGlobalSidebarMenus({ bizMenus })` 注册全局菜单；双列左侧导航可为父项配置 `shortLabel`（不超过 4 个汉字防止极简轨道挤压），与权限联动时先经 `client.permissions().menuTree()` 与 `filterPermittedMenus` 过滤。
- 外壳核心骨架（`<VLayoutDefault>` 内包 `<main id="workspace-content" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"><slot /></main>`）：

```vue
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { setGlobalSidebarMenus } from '#v/composables/useSidebarMenu'

const { text, locale } = useLibraryLocale()
const { setLocale } = useI18n()
const app = useApp()
const commandOpen = useState<boolean>('app-command-open', () => false)
const shortcutsOpen = useState<boolean>('app-shortcuts-open', () => false)
const changelogOpen = useState<boolean>('app-changelog-open', () => false)

// 建议将 bizMenus 封装在 useAppNavigation() 并联动 /menu-permissions/tree
const bizMenus = computed(() => [
  { label: text('工作台', 'Overview'), shortLabel: text('工作台', 'Home'), icon: 'i-lucide-layout-dashboard', to: '/' },
  {
    label: text('权限中心', 'Access control'),
    shortLabel: text('权限', 'Access'),
    icon: 'i-lucide-shield-check',
    children: [
      { label: text('规则库', 'Rule catalog'), icon: 'i-lucide-book-open', to: '/access/catalog' },
      { label: text('权限策略', 'Policies'), icon: 'i-lucide-shield', to: '/access/policies' },
      { label: text('授权管理', 'Grants'), icon: 'i-lucide-users-round', to: '/access/grants' }
    ]
  }
])
watch(bizMenus, items => setGlobalSidebarMenus({ bizMenus: items }), { immediate: true })

const userMenuItems = computed<DropdownMenuItem[][]>(() => [[
  { label: text('系统设置', 'Settings'), icon: 'i-lucide-settings', to: '/settings' },
  { label: text('键盘快捷键 (?)', 'Keyboard shortcuts (?)'), icon: 'i-lucide-keyboard', onSelect: () => { shortcutsOpen.value = true } },
  { label: text('版本更新日志', 'Changelog'), icon: 'i-lucide-sparkles', onSelect: () => { changelogOpen.value = true } },
  { label: text('锁定屏幕 (Alt+L)', 'Lock screen (Alt+L)'), icon: 'i-lucide-lock', onSelect: () => app.lockScreen() },
  { label: locale.value === 'en' ? '切换到中文' : 'Switch to English', icon: 'i-lucide-languages', onSelect: () => setLocale(locale.value === 'en' ? 'zh-CN' : 'en') }
]])
</script>

<template>
  <VLayoutDefault
    :user="{ nickname: 'Admin', username: 'admin' }"
    :user-menu-items="userMenuItems"
    :on-logout="() => { void navigateTo('/login') }"
    :brand="{ label: 'Enterprise Console', icon: 'i-lucide-layers' }"
    tabs
    :pinned-tab-paths="['/']"
    :resolve-tab-key="(r: RouteLocationNormalizedLoaded) => r.path"
    :should-track-tab="(r: RouteLocationNormalizedLoaded) => !r.path.startsWith('/login')"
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

    <template #header-tools>
      <!-- 可在此挂入 VCommandCenter / VNotificationCenter / VShortcutHelp / VLayoutButtonThemePicker -->
      <AppHeaderTools />
    </template>

    <main id="workspace-content" class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <slot />
    </main>

    <VChangelogVersion v-model:open="changelogOpen" hide-trigger :page-size="4" :versions="[]" />
  </VLayoutDefault>
</template>
```

## 8. `app/error.vue`

```vue
<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const { text } = useLibraryLocale()
const statusCode = computed(() => props.error?.statusCode || 500)
const title = computed(() =>
  statusCode.value === 403
    ? text('暂无访问权限', 'Access denied')
    : statusCode.value === 404
      ? text('页面不存在', 'Page not found')
      : text('服务暂时异常', 'Something went wrong')
)
</script>

<template>
  <UApp>
    <VStatusPage
      full-height
      :status="statusCode"
      :code="`HTTP ${statusCode}`"
      :title="title"
      :description="props.error?.statusMessage"
    >
      <template #actions>
        <UButton color="primary" icon="i-lucide-layout-dashboard" :label="text('返回工作台', 'Back to overview')" @click="clearError({ redirect: '/' })" />
      </template>
    </VStatusPage>
  </UApp>
</template>
```
