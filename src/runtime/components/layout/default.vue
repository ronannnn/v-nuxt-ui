<script setup lang="ts">
import { useSidebarMenus } from '#v/composables/useSidebarMenu'
import { useTheme } from '#v/composables/useTheme'
import { useApp } from '#v/composables/useApp'
import type { DropdownMenuItem, NavigationMenuItem, SplitterItem } from '@nuxt/ui'
import { navigateTo, useRoute } from 'nuxt/app'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useFullscreen } from '@vueuse/core'
import UNavigationMenu from '@nuxt/ui/components/NavigationMenu.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import LayoutModuleMenu, { type LayoutBrandItem } from '#v/components/layout/button/ModuleMenu.vue'
import LayoutThemePicker from '#v/components/layout/button/ThemePicker.vue'
import LayoutThemeEditor from '#v/components/layout/button/ThemeEditor.vue'
import LayoutUserMenu, { type LayoutUserInfo } from '#v/components/layout/button/UserMenu.vue'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'
import LayoutTabs from '#v/components/layout/Tabs.vue'
import LayoutBreadcrumb from '#v/components/layout/Breadcrumb.vue'
import LayoutLockScreen from '#v/components/layout/LockScreen.vue'
import Watermark from '#v/components/Watermark.vue'
import { watch, computed, ref, nextTick, useTemplateRef, onMounted } from 'vue'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { LayoutMode } from '#v/types/app'
import type { ShallowNavigationMenuItem } from '#v/utils/menu'

type UserMenuItems = DropdownMenuItem[] | DropdownMenuItem[][]

const props = defineProps<{
  user?: LayoutUserInfo | null
  userMenuItems?: UserMenuItems
  onLogout?: () => void | Promise<void>
  onUnlock?: (password: string) => unknown
  brand?: LayoutBrandItem
  modules?: LayoutBrandItem[]
  watermarkText?: string | string[]
  tabs?: boolean
  pinnedTabPaths?: string[]
  resolveTabKey?: (route: RouteLocationNormalizedLoaded) => string
  shouldTrackTab?: (route: RouteLocationNormalizedLoaded) => boolean
}>()

const app = useApp()
const showTabs = computed(() => Boolean(props.tabs) && !app.appConfig.value.hideTab)
const { text } = useLibraryLocale()
const theme = useTheme()
const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()
const tabRadiusPx = computed(() => Math.min(14, Math.max(0, Math.round(theme.radius.value * 32))))

const activeLayout = computed<LayoutMode>(() =>
  app.isSidebarMobile.value ? 'sidebar' : theme.layoutMode.value
)
const isTopNavLayout = computed(() => activeLayout.value === 'header' || activeLayout.value === 'mixed')
const semiDarkClass = computed(() =>
  !app.isSidebarMobile.value && theme.semiDarkSidebar.value
    ? 'dark bg-neutral-950 text-default'
    : ''
)

const route = useRoute()
const { sidebarMenus, expandSidebarMenu, breadcrumbs, getBreadcrumbs } = useSidebarMenus()
const navigationMenuKey = ref(0)
const layoutReady = ref(false)
const splitterLayoutReady = ref(false)
const splitterKey = ref(0)
const sidebarWidth = ref(240)
const isFirstTabFlushStart = ref(false)
const mainColumnRef = useTemplateRef<HTMLElement>('mainColumnRef')

function onSplitterLayout(sizes: number[]) {
  if (sizes.length >= 2) splitterLayoutReady.value = true
}

onMounted(async () => {
  try {
    const savedWidth = Number(window.localStorage.getItem('v:sidebar-width'))
    if (Number.isFinite(savedWidth) && savedWidth >= 192 && savedWidth <= 384) {
      sidebarWidth.value = savedWidth
    }
  } catch {
    // Ignore storage failures.
  }
  await nextTick()
  if (splitterLayoutReady.value) {
    restoringWidth.value = true
    splitter.value?.panelsRef[sidebarIndex.value]?.resize(sidebarPanelWidth.value)
    await nextTick()
    restoringWidth.value = false
  }
  requestAnimationFrame(() => {
    if (!splitterLayoutReady.value) {
      splitterKey.value += 1
    }
    layoutReady.value = true
  })
})
watch(sidebarWidth, (value) => {
  if (!import.meta.client) return
  try {
    window.localStorage.setItem('v:sidebar-width', String(value))
  } catch {
    // Ignore storage failures.
  }
})

// sidebarCollapsed 与 USidebar 的 open 语义相反，取反
const sidebarOpen = computed({
  get: () => !app.sidebarCollapsed.value,
  set: (val: boolean) => {
    app.sidebarCollapsed.value = !val
  }
})

// 同时监听路由和异步写入的权限菜单。UNavigationMenu 的多级目录各自拥有
// 一个 Accordion，不能共用顶层 v-model；重建菜单后，所有层级都会重新读取
// 对应项的 defaultOpen，且用户手动展开子目录时不会影响其他层级。
// mobile 模式下选择菜单跳转后自动收起侧边栏（仅路由真正变化时收起，
// 避免首次进入页面或权限菜单异步加载时误收起）。
watch([() => route.path, sidebarMenus], ([path], [prevPath]) => {
  expandSidebarMenu(path)
  navigationMenuKey.value += 1
  if (prevPath !== undefined && prevPath !== path && app.isSidebarMobile.value) {
    app.sidebarCollapsed.value = true
  }
}, { immediate: true })

const splitter = useTemplateRef('sidebarSplitter')
const restoringWidth = ref(false)
const resizingSidebar = ref(false)
const sidebarHitAreaMargins = { fine: 6, coarse: 12 }
let pendingSidebarWidth = sidebarWidth.value

const selectedPrimaryKey = ref<string>('')

function menuItemKey(item: ShallowNavigationMenuItem): string {
  return String(item.value ?? item.to ?? item.label ?? '')
}

function menuContainsPath(item: ShallowNavigationMenuItem, path: string): boolean {
  if (typeof item.to === 'string' && item.to) {
    if (item.to === path || (item.to !== '/' && path.startsWith(item.to))) return true
  }
  return Boolean(item.children?.some(child => menuContainsPath(child, path)))
}

function findFirstMenuPath(item: ShallowNavigationMenuItem): string | undefined {
  if (typeof item.to === 'string' && item.to) return item.to
  for (const child of item.children ?? []) {
    const found = findFirstMenuPath(child)
    if (found) return found
  }
  return undefined
}

watch([() => route.path, sidebarMenus], ([path]) => {
  const matched = sidebarMenus.value.find(item => menuContainsPath(item, path))
  if (matched) selectedPrimaryKey.value = menuItemKey(matched)
}, { immediate: true })

const activePrimaryMenu = computed(() =>
  sidebarMenus.value.find(item => menuItemKey(item) === selectedPrimaryKey.value)
  ?? sidebarMenus.value[0]
)

const activeSecondaryMenus = computed<ShallowNavigationMenuItem[]>(() =>
  activePrimaryMenu.value?.children ?? []
)

const displayedSidebarMenus = computed<ShallowNavigationMenuItem[]>(() => {
  if (!app.isSidebarMobile.value && (activeLayout.value === 'sidebar-mixed' || activeLayout.value === 'mixed')) {
    return activeSecondaryMenus.value
  }
  return sidebarMenus.value
})

function selectPrimaryMenu(item: ShallowNavigationMenuItem) {
  selectedPrimaryKey.value = menuItemKey(item)
  if (item.children?.length && app.sidebarCollapsed.value) {
    app.sidebarCollapsed.value = false
  }
  const target = findFirstMenuPath(item)
  if (target && target !== route.path) {
    void navigateTo(target)
  }
}

const topNavItems = computed<NavigationMenuItem[]>(() => {
  const activeKey = menuItemKey(activePrimaryMenu.value ?? {})
  if (activeLayout.value === 'header') {
    return sidebarMenus.value.map(item => ({
      ...item,
      active: menuItemKey(item) === activeKey
    }))
  }
  return sidebarMenus.value.map(item => ({
    label: item.label,
    icon: item.icon,
    active: menuItemKey(item) === activeKey,
    onSelect: () => selectPrimaryMenu(item)
  }))
})

const hasSecondarySidebar = computed(() => {
  if (app.isSidebarMobile.value) return false
  if (activeLayout.value === 'header') return false
  if (activeLayout.value === 'mixed' || activeLayout.value === 'sidebar-mixed') {
    return activeSecondaryMenus.value.length > 0
  }
  return true
})

const sidebarCollapsed = computed(() => app.sidebarCollapsed.value && theme.sidebarCollapsible.value !== 'none')
const collapsedToIcons = computed(() =>
  sidebarCollapsed.value
  && theme.sidebarCollapsible.value === 'icon'
  && !app.isSidebarMobile.value
  && activeLayout.value === 'sidebar'
)
const collapsedWidth = computed(() => collapsedToIcons.value ? (theme.sidebarVariant.value === 'floating' ? 96 : 64) : 0)
const sidebarHidden = computed(() =>
  app.isSidebarMobile.value
  || app.contentMaximized.value
  || !hasSecondarySidebar.value
)
const sidebarPanelWidth = computed(() => {
  if (sidebarHidden.value) return 0
  if (!sidebarCollapsed.value) return Math.min(384, Math.max(192, sidebarWidth.value))
  return collapsedWidth.value
})
const splitItems = computed<SplitterItem[]>(() => {
  const width = sidebarPanelWidth.value
  const prelayout = !splitterLayoutReady.value
  const locked = sidebarCollapsed.value || sidebarHidden.value
  const sidebar: SplitterItem = {
    order: theme.sidebarSide.value === 'right' ? 1 : 0,
    id: 'v-layout-sidebar',
    slot: 'sidebar',
    sizeUnit: 'px',
    defaultSize: width,
    minSize: locked ? width : 192,
    maxSize: locked ? width : 384,
    class: prelayout ? 'v-layout-sidebar-prelayout' : undefined
  }
  const main: SplitterItem = {
    order: theme.sidebarSide.value === 'right' ? 0 : 1,
    id: 'v-layout-content',
    slot: 'main',
    minSize: 30,
    class: prelayout ? 'v-layout-main-prelayout' : undefined
  }
  return theme.sidebarSide.value === 'right' ? [main, sidebar] : [sidebar, main]
})
const sidebarIndex = computed(() => theme.sidebarSide.value === 'right' ? 1 : 0)
async function resetSidebarWidth() {
  if (sidebarCollapsed.value || app.isSidebarMobile.value) return
  restoringWidth.value = true
  sidebarWidth.value = 240
  await nextTick()
  splitter.value?.panelsRef[sidebarIndex.value]?.resize(240)
  await nextTick()
  restoringWidth.value = false
}
function onPanelResize(index: number, size: number) {
  if (index !== sidebarIndex.value || sidebarCollapsed.value || app.isSidebarMobile.value || restoringWidth.value) return
  const width = Math.min(384, Math.max(192, Math.round(size)))
  pendingSidebarWidth = width
  if (!resizingSidebar.value && Math.abs(width - sidebarWidth.value) > 1) {
    sidebarWidth.value = width
  }
}
async function onSidebarDragging(_index: number, dragging: boolean) {
  resizingSidebar.value = dragging
  if (dragging) return
  await nextTick()
  const size = splitter.value?.panelsRef[sidebarIndex.value]?.getSize() ?? pendingSidebarWidth
  sidebarWidth.value = Math.min(384, Math.max(192, Math.round(size)))
  if (document.activeElement instanceof HTMLElement && document.activeElement.closest('[data-resize-handle]')) document.activeElement.blur()
}
watch([sidebarCollapsed, sidebarHidden, theme.sidebarSide, collapsedWidth, activeLayout], async () => {
  const width = sidebarPanelWidth.value
  // Keep the panel transition active while skipping preference writes from this resize.
  restoringWidth.value = true
  await nextTick()
  if (splitterLayoutReady.value) {
    splitter.value?.panelsRef[sidebarIndex.value]?.resize(width)
  }
  await nextTick()
  restoringWidth.value = false
}, { flush: 'sync' })

// 面包屑更新
watch(
  () => [route.fullPath, route.meta?.title, sidebarMenus.value],
  () => {
    if (route.fullPath) {
      const normalizedPath = route.path || route.fullPath.split(/[?#]/)[0] || ''
      const trail = getBreadcrumbs(route.fullPath as string)
      const last = trail[trail.length - 1]
      const routeTitle = typeof route.meta?.title === 'string' && !route.meta.title.includes('.')
        ? route.meta.title
        : ''
      if (trail.length && last?.to && last.to !== normalizedPath && routeTitle) {
        breadcrumbs.value = [...trail, { label: routeTitle }]
      } else {
        breadcrumbs.value = trail
      }
    }
  },
  { immediate: true, deep: true }
)

const resolvedWatermarkText = computed(() => {
  if (props.watermarkText !== undefined) return props.watermarkText
  return props.user?.nickname ?? props.user?.username ?? ''
})

const hasLeftRail = computed(() =>
  activeLayout.value === 'sidebar-mixed' && !app.isSidebarMobile.value && !app.contentMaximized.value
)

const hasExpandedLeftSidebar = computed(() =>
  !app.isSidebarMobile.value
  && !app.contentMaximized.value
  && hasSecondarySidebar.value
  && !sidebarHidden.value
  && (!sidebarCollapsed.value || collapsedToIcons.value)
)

const mainHasSideBorder = computed(() =>
  hasLeftRail.value || hasExpandedLeftSidebar.value
)

const hasExpandedSecondarySidebar = computed(() =>
  !isTopNavLayout.value
  && !app.isSidebarMobile.value
  && !app.contentMaximized.value
  && hasSecondarySidebar.value
  && !sidebarHidden.value
  && !collapsedToIcons.value
  && !sidebarCollapsed.value
)

const toolsInSidebar = computed(() =>
  !isTopNavLayout.value
  && !app.isSidebarMobile.value
  && !app.contentMaximized.value
  && (
    hasLeftRail.value
    || (
      activeLayout.value === 'sidebar'
      && !sidebarHidden.value
      && !(sidebarCollapsed.value && theme.sidebarCollapsible.value === 'offcanvas')
    )
  )
)

const sidebarPopoverSide = computed<'left' | 'right'>(() =>
  theme.sidebarSide.value === 'right' ? 'left' : 'right'
)

const isMixedBrandExpand = computed(() =>
  !app.isSidebarMobile.value
  && !app.contentMaximized.value
  && activeLayout.value === 'mixed'
  && hasSecondarySidebar.value
  && (sidebarCollapsed.value || sidebarHidden.value)
  && !props.modules?.length
)

const hasRailExpandButton = computed(() =>
  isMixedBrandExpand.value
  || (
    !app.isSidebarMobile.value
    && !app.contentMaximized.value
    && hasSecondarySidebar.value
    && sidebarCollapsed.value
    && (collapsedToIcons.value || hasLeftRail.value)
  )
)

const showTabCollapseButton = computed(() =>
  app.isSidebarMobile.value
  || (hasSecondarySidebar.value && (sidebarCollapsed.value || sidebarHidden.value) && !hasRailExpandButton.value)
)

const splitterHandleClass = computed(() => {
  if (sidebarHidden.value) return 'hidden'
  const heightClass = showTabs.value
    ? 'self-end h-[calc(100%-45px)]'
    : (activeLayout.value === 'mixed' && theme.showBreadcrumb.value
        ? 'self-end h-[calc(100%-40px)]'
        : 'self-end h-[calc(100%-44px)]')
  return showTabs.value && !isTopNavLayout.value
    ? `w-0 z-30 ${heightClass} outline-none focus-visible:outline-none`
    : `w-0 z-30 ${heightClass} outline-none focus-visible:outline-none after:absolute after:inset-y-0 after:-start-px after:w-px after:bg-accented after:opacity-0 hover:after:opacity-100 data-[state=drag]:after:opacity-100`
})

const headerToolsSlotProps = computed(() => ({
  inSidebar: toolsInSidebar.value,
  popoverSide: sidebarPopoverSide.value,
  needsSearch: isTopNavLayout.value || app.isSidebarMobile.value || !hasExpandedSecondarySidebar.value,
  size: (isTopNavLayout.value && !app.isSidebarMobile.value ? 'md' : 'sm') as 'sm' | 'md'
}))

function onTabStartCornerRadius(radius: number) {
  mainColumnRef.value?.style.setProperty('--v-main-start-corner-radius', `${radius}px`)
}

watch([showTabs, mainHasSideBorder], ([tabsVisible, hasBorder]) => {
  if (!tabsVisible || !hasBorder) {
    mainColumnRef.value?.style.removeProperty('--v-main-start-corner-radius')
  }
})

const mainSurfaceStyle = computed(() => {
  if (!showTabs.value || !mainHasSideBorder.value) return undefined
  if (theme.sidebarSide.value === 'right' && activeLayout.value !== 'mixed') {
    return { borderTopRightRadius: `${tabRadiusPx.value}px` }
  }
  const fallback = isFirstTabFlushStart.value ? 0 : tabRadiusPx.value
  return {
    borderTopLeftRadius: `var(--v-main-start-corner-radius, ${fallback}px)`
  }
})
</script>

<template>
  <div
    class="flex h-dvh flex-1 flex-col overflow-hidden bg-(--v-shell-bg)"
  >
    <!-- Top Header for Header / Mixed Layout Modes (desktop only) -->
    <header
      v-if="isTopNavLayout && !app.isSidebarMobile.value"
      class="relative z-40 flex h-13 shrink-0 items-center gap-3 px-4"
      :class="[
        showTabs ? 'bg-transparent' : 'bg-(--v-shell-bg) shadow-[inset_0_-1px_0_0_var(--ui-border)]',
        semiDarkClass
      ]"
    >
      <div class="flex shrink-0 items-center gap-2 select-none">
        <LayoutButtonCollapse
          v-if="!showTabs && activeLayout === 'mixed' && hasSecondarySidebar && (sidebarCollapsed || sidebarHidden) && modules?.length"
          size="md"
        />
        <LayoutModuleMenu
          v-if="modules?.length"
          :brand="brand"
          :modules="modules"
          size="md"
        />
        <div
          v-else
          class="flex items-center gap-2.5"
        >
          <UTooltip
            v-if="isMixedBrandExpand"
            :text="text('展开侧边栏', 'Expand sidebar')"
          >
            <button
              type="button"
              class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-primary/12 text-primary transition-colors outline-none hover:bg-primary/20 active:bg-primary/25 focus-visible:ring-2 focus-visible:ring-primary/50"
              :aria-label="text('展开侧边栏', 'Expand sidebar')"
              @click="app.sidebarCollapsed.value = false"
            >
              <UIcon
                :name="theme.sidebarSide.value === 'right' ? 'i-lucide-panel-right-open' : 'i-lucide-panel-left-open'"
                class="size-4"
              />
            </button>
          </UTooltip>
          <UAvatar
            v-else-if="brand?.avatar"
            v-bind="brand.avatar"
            size="xs"
            class="shrink-0"
          />
          <span
            v-else
            class="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary"
          >
            <UIcon
              :name="brand?.icon ?? 'i-lucide-layers'"
              class="size-4"
            />
          </span>
          <span class="truncate text-base font-semibold tracking-tight text-highlighted">
            {{ brand?.label ?? 'V-Nuxt-UI' }}
          </span>
        </div>
      </div>

      <UNavigationMenu
        :key="`top-nav-${activeLayout}-${navigationMenuKey}`"
        :items="topNavItems"
        orientation="horizontal"
        content-orientation="vertical"
        :ui="{
          root: 'h-full items-stretch [&>div:not([data-slot=viewportWrapper])]:h-full',
          viewportWrapper: 'pointer-events-none z-40',
          viewport: 'pointer-events-auto z-40',
          list: 'h-full items-stretch gap-0.5',
          item: 'flex h-full items-stretch py-0',
          link: 'h-full gap-1.5 px-2.5 py-0 text-sm before:inset-x-px before:inset-y-2',
          linkLeadingIcon: 'size-4',
          linkTrailingIcon: 'size-3.5',
          childList: 'min-w-40 p-1.5',
          childLink: 'items-center gap-1.5 px-2.5 py-1.5 text-xs',
          childLinkIcon: 'size-3.5'
        }"
        class="h-full min-w-0 flex-1"
        :class="activeLayout === 'mixed' && 'overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'"
      />

      <div class="flex shrink-0 items-center gap-1">
        <slot name="header-actions" />
        <slot name="header-tools" v-bind="headerToolsSlotProps" />
        <LayoutThemePicker
          :embed-editor="false"
          size="md"
        />
        <UTooltip
          v-if="!showTabs"
          :text="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')"
        >
          <UButton
            :icon="isFullscreen ? 'i-lucide-minimize' : 'i-lucide-fullscreen'"
            size="md"
            color="neutral"
            variant="ghost"
            square
            :aria-label="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')"
            :ui="{ leadingIcon: 'size-4' }"
            @click="toggleFullscreen"
          />
        </UTooltip>
        <LayoutUserMenu
          header-mode
          size="md"
          :user="user"
          :items="userMenuItems"
          :on-logout="onLogout"
        />
      </div>
    </header>

    <div class="relative z-10 flex min-h-0 flex-1 overflow-hidden">
      <!-- Primary Module Rail for Double-Column Sidebar Layout -->
      <aside
        v-if="hasLeftRail"
        class="flex w-[72px] shrink-0 flex-col items-center pb-2.5"
        :class="[
          semiDarkClass || 'bg-transparent',
          theme.sidebarSide.value === 'right' && 'order-last',
          (!showTabs || (hasSecondarySidebar && !sidebarCollapsed))
            && (theme.sidebarSide.value === 'right' ? 'border-s border-default' : 'border-e border-default')
        ]"
      >
        <div
          class="flex shrink-0 items-center justify-center"
          :class="showTabs ? 'h-[45px] pt-[4px]' : 'h-11 w-full border-b border-default'"
        >
          <UTooltip
            v-if="hasSecondarySidebar && sidebarCollapsed"
            :text="text('展开侧边栏', 'Expand sidebar')"
            :content="{ side: sidebarPopoverSide }"
          >
            <button
              type="button"
              class="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-primary/12 text-primary transition-colors outline-none hover:bg-primary/20 active:bg-primary/25 focus-visible:ring-2 focus-visible:ring-primary/50"
              :aria-label="text('展开侧边栏', 'Expand sidebar')"
              @click="app.sidebarCollapsed.value = false"
            >
              <UIcon
                :name="theme.sidebarSide.value === 'right' ? 'i-lucide-panel-right-open' : 'i-lucide-panel-left-open'"
                class="size-4"
              />
            </button>
          </UTooltip>
          <span
            v-else
            class="flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary"
            :title="brand?.label ?? 'V-Nuxt-UI'"
          >
            <UIcon
              :name="brand?.icon ?? 'i-lucide-layers'"
              class="size-4"
            />
          </span>
        </div>

        <ScrollArea class="my-2 w-full flex-1">
          <div class="flex flex-col items-center gap-1.5 px-2">
            <UTooltip
              v-for="item in sidebarMenus"
              :key="menuItemKey(item)"
              :text="item.label"
              :content="{ side: theme.sidebarSide.value === 'right' ? 'left' : 'right' }"
            >
              <button
                type="button"
                class="flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[10px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset"
                :class="menuItemKey(item) === menuItemKey(activePrimaryMenu ?? {})
                  ? 'bg-primary/12 text-primary'
                  : 'text-muted hover:bg-muted/60 hover:text-highlighted'"
                @click="selectPrimaryMenu(item)"
              >
                <UIcon
                  :name="item.icon ?? 'i-lucide-circle-dot'"
                  class="size-4 shrink-0"
                />
                <span class="w-full truncate text-center leading-tight">{{ item.label }}</span>
              </button>
            </UTooltip>
          </div>
        </ScrollArea>

        <div class="flex shrink-0 flex-col items-center gap-1 pt-1">
          <slot
            v-if="toolsInSidebar && $slots['header-tools']"
            name="header-tools"
            v-bind="headerToolsSlotProps"
          />
          <LayoutThemePicker
            :embed-editor="false"
            :popover-side="sidebarPopoverSide"
            popover-align="end"
          />
          <LayoutUserMenu
            collapsed
            :user="user"
            :items="userMenuItems"
            :on-logout="onLogout"
          />
        </div>
      </aside>

      <USplitter
        id="v-layout-split"
        :key="splitterKey"
        ref="sidebarSplitter"
        :items="splitItems"
        :disabled="sidebarCollapsed || sidebarHidden"
        :hit-area-margins="sidebarHitAreaMargins"
        :keyboard-resize-by="1"
        :style="{ '--v-sidebar-init-width': `${sidebarPanelWidth}px`, '--v-tab-radius': `${tabRadiusPx}px` }"
        class="min-w-0 flex-1 size-full"
        :ui="{
          panel: ['min-w-0 overflow-hidden', layoutReady && !resizingSidebar && !app.isSidebarMobile.value && 'motion-safe:transition-[flex-grow] motion-safe:duration-200 motion-safe:ease-in-out'],
          handle: splitterHandleClass
        }"
        @layout="onSplitterLayout"
        @resize="onPanelResize"
        @dragging="onSidebarDragging"
      >
        <template #resize-handle>
          <span
            class="absolute inset-y-0 -start-1.5 w-3"
            :class="sidebarCollapsed ? 'pointer-events-none' : 'cursor-col-resize'"
            :title="text('拖拽调整侧栏宽度，双击恢复默认', 'Drag to resize. Double-click to reset.')"
            @dblclick="resetSidebarWidth"
          />
        </template>
        <template #sidebar>
          <div
            class="flex h-full min-h-0 w-full flex-col"
            :class="[
              semiDarkClass,
              !showTabs && !app.isSidebarMobile.value && !sidebarHidden
                && (theme.sidebarSide.value === 'right' && activeLayout !== 'mixed' ? 'border-s border-default' : 'border-e border-default')
            ]"
          >
            <div
              v-if="!sidebarHidden && activeLayout === 'sidebar' && !app.isSidebarMobile.value"
              class="flex w-full shrink-0 items-center"
              :class="[
                showTabs ? 'h-[45px] pt-[4px]' : 'h-11 border-b border-default',
                collapsedToIcons ? 'justify-center px-0' : 'gap-2 ps-3.5 pe-2',
                theme.sidebarSide.value === 'right' && !collapsedToIcons && 'flex-row-reverse'
              ]"
            >
              <UTooltip
                v-if="collapsedToIcons"
                :text="text('展开侧边栏', 'Expand sidebar')"
                :content="{ side: sidebarPopoverSide }"
              >
                <button
                  type="button"
                  class="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-primary/12 text-primary transition-colors outline-none hover:bg-primary/20 active:bg-primary/25 focus-visible:ring-2 focus-visible:ring-primary/50"
                  :aria-label="text('展开侧边栏', 'Expand sidebar')"
                  @click="app.sidebarCollapsed.value = false"
                >
                  <UIcon
                    :name="theme.sidebarSide.value === 'right' ? 'i-lucide-panel-right-open' : 'i-lucide-panel-left-open'"
                    class="size-4"
                  />
                </button>
              </UTooltip>
              <template v-else>
                <slot
                  name="brand"
                  :collapsed="collapsedToIcons"
                >
                  <LayoutModuleMenu
                    v-if="modules?.length"
                    :collapsed="collapsedToIcons"
                    :brand="brand"
                    :modules="modules"
                    size="sm"
                    :class="collapsedToIcons ? 'shrink-0 justify-center' : 'min-w-0 flex-1'"
                  />
                  <div
                    v-else
                    class="flex min-w-0 items-center gap-2 select-none"
                    :class="collapsedToIcons ? 'justify-center' : 'flex-1'"
                  >
                    <UAvatar
                      v-if="brand?.avatar"
                      v-bind="brand.avatar"
                      size="2xs"
                      class="shrink-0"
                    />
                    <span
                      v-else
                      class="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary"
                    >
                      <UIcon
                        :name="brand?.icon ?? 'i-lucide-layers'"
                        class="size-3.5"
                      />
                    </span>
                    <span
                      v-if="!collapsedToIcons"
                      class="truncate text-sm font-semibold tracking-tight text-highlighted"
                    >
                      {{ brand?.label ?? 'V-Nuxt-UI' }}
                    </span>
                  </div>
                </slot>
                <div
                  class="flex shrink-0 items-center gap-0.5"
                >
                  <LayoutButtonCollapse
                    size="sm"
                    class="hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15"
                  />
                </div>
              </template>
            </div>

            <!-- Secondary module title bar in sidebar-mixed / mixed -->
            <div
              v-else-if="!sidebarHidden && (activeLayout === 'sidebar-mixed' || activeLayout === 'mixed')"
              :inert="sidebarCollapsed"
              class="flex shrink-0 items-center justify-between gap-2 ps-3.5 pe-2"
              :class="showTabs
                ? 'h-[45px]'
                : [
                  'border-b border-default',
                  activeLayout === 'mixed' && theme.showBreadcrumb.value ? 'h-10' : 'h-11'
                ]"
            >
              <span class="truncate text-xs font-semibold tracking-wide text-highlighted">
                {{ activePrimaryMenu?.label }}
              </span>
              <LayoutButtonCollapse
                size="sm"
                class="hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15"
              />
            </div>

            <USidebar
              v-model:open="sidebarOpen"
              :title="app.isSidebarMobile.value ? text('导航菜单', 'Navigation') : undefined"
              :style="{ '--sidebar-width': `${sidebarWidth}px` }"
              :breakpoint="app.appConfig.value.sidebarBreakpoint ?? 'lg'"
              :variant="theme.sidebarVariant.value"
              :collapsible="theme.sidebarCollapsible.value"
              :side="theme.sidebarSide.value"
              :transition="false"
              :inert="!app.isSidebarMobile.value && sidebarCollapsed && theme.sidebarCollapsible.value === 'offcanvas'"
              :ui="{
                root: 'min-h-0 flex-1 w-full',
                body: '!p-0 flex min-h-0 flex-1 flex-col',
                header: app.isSidebarMobile.value
                  ? 'h-(--ui-header-height) min-h-0 shrink-0 ps-4 pe-2'
                  : 'hidden',
                footer: (activeLayout === 'sidebar' || app.isSidebarMobile.value)
                  ? [
                    'shrink-0',
                    collapsedToIcons && !app.isSidebarMobile.value
                      ? 'h-auto flex-col-reverse gap-1 px-0 py-2'
                      : 'h-(--ui-footer-height) ps-3 pe-2 py-0 group-data-[collapsible=icon]/sidebar:px-0'
                  ]
                  : 'hidden',
                container: [
                  'relative inset-auto !w-full h-full data-[state=collapsed]:start-auto data-[state=collapsed]:end-auto',
                  !app.isSidebarMobile.value && 'border-e-0 border-s-0 border-transparent'
                ],
                gap: 'hidden',
                inner: semiDarkClass
                  ? 'bg-neutral-950 divide-y-0'
                  : (!app.isSidebarMobile.value
                    ? 'bg-transparent divide-y-0'
                    : (['sidebar', 'floating'].includes(theme.sidebarVariant.value as string) && 'bg-default'))
              }"
            >
              <template
                v-if="app.isSidebarMobile.value"
                #header="{ state }"
              >
                <LayoutModuleMenu
                  :collapsed="collapsedToIcons"
                  :brand="brand"
                  :modules="modules"
                  size="md"
                  :class="collapsedToIcons ? 'w-16 max-w-full shrink-0 justify-center' : 'min-w-0 flex-1'"
                />
                <div v-if="state !== 'collapsed' && app.isSidebarMobile.value" class="ml-auto flex items-center gap-1">
                  <LayoutThemePicker :embed-editor="false" />
                  <LayoutButtonCollapse size="md" />
                </div>
              </template>

              <template #default>
                <div class="flex h-full min-h-0 flex-col">
                  <ScrollArea class="min-h-0 flex-1">
                    <div
                      class="flex flex-col"
                      :class="collapsedToIcons ? 'items-center gap-1.5 px-0 py-2.5' : (showTabs ? 'gap-2 px-2.5 py-2' : 'gap-2 p-3')"
                    >
                      <slot
                        v-if="$slots['sidebar-top'] && !collapsedToIcons"
                        name="sidebar-top"
                        :collapsed="collapsedToIcons"
                      />
                      <UNavigationMenu
                        :key="navigationMenuKey"
                        :items="displayedSidebarMenus"
                        :collapsed="collapsedToIcons"
                        trailing-icon="i-lucide-chevron-down"
                        orientation="vertical"
                        tooltip
                        popover
                        :ui="{
                          root: collapsedToIcons ? 'w-full justify-center' : '',
                          list: collapsedToIcons ? 'flex flex-col items-center gap-1' : '',
                          item: collapsedToIcons ? 'flex justify-center' : '',
                          link: collapsedToIcons
                            ? 'size-8 justify-center overflow-hidden p-0 before:inset-0 before:rounded-lg'
                            : 'overflow-hidden py-2',
                          linkLeadingIcon: collapsedToIcons ? 'size-4' : '',
                          content: collapsedToIcons ? '' : 'overflow-hidden motion-reduce:animate-none'
                        }"
                      />
                    </div>
                  </ScrollArea>

                  <div
                    v-if="$slots['sidebar-bottom'] && !collapsedToIcons"
                    class="shrink-0 px-2.5 pb-2 pt-1"
                  >
                    <slot
                      name="sidebar-bottom"
                      :collapsed="collapsedToIcons"
                    />
                  </div>
                </div>
              </template>

              <template
                v-if="activeLayout === 'sidebar' || app.isSidebarMobile.value"
                #footer="{ state }"
              >
                <slot name="footer" :state="state">
                  <LayoutUserMenu
                    :collapsed="collapsedToIcons"
                    :user="user"
                    :items="userMenuItems"
                    :on-logout="onLogout"
                    :class="collapsedToIcons ? 'max-w-16 justify-center' : 'min-w-0 flex-1'"
                  />
                  <div
                    v-if="activeLayout === 'sidebar' && !app.isSidebarMobile.value && toolsInSidebar"
                    class="flex shrink-0 items-center"
                    :class="collapsedToIcons ? 'flex-col gap-1' : 'gap-0.5'"
                  >
                    <slot
                      v-if="$slots['header-tools']"
                      name="header-tools"
                      v-bind="headerToolsSlotProps"
                    />
                    <LayoutThemePicker
                      :embed-editor="false"
                      :popover-side="sidebarPopoverSide"
                      popover-align="end"
                    />
                  </div>
                </slot>
              </template>
            </USidebar>
          </div>
        </template>
        <template #main>
          <div
            ref="mainColumnRef"
            class="flex h-full min-h-0 w-full flex-col"
          >
            <!-- Tab Bar Mode Header -->
            <header
              v-if="showTabs"
              class="relative z-20 -mb-px flex h-[45px] shrink-0 items-center"
            >
              <LayoutTabs
                :pinned-paths="pinnedTabPaths"
                :resolve-tab-key="resolveTabKey"
                :should-track="shouldTrackTab"
                :show-collapse-button="showTabCollapseButton"
                :allow-flush-start="mainHasSideBorder && !showTabCollapseButton && !(theme.sidebarSide.value === 'right' && activeLayout !== 'mixed')"
                @update:flush-start="isFirstTabFlushStart = $event"
                @update:start-corner-radius="onTabStartCornerRadius"
              >
                <template v-if="!isTopNavLayout && $slots['header-actions']" #actions>
                  <slot name="header-actions" />
                </template>
                <template v-if="!isTopNavLayout && !toolsInSidebar" #tools>
                  <slot name="header-tools" v-bind="headerToolsSlotProps" />
                  <LayoutThemePicker :embed-editor="false" />
                </template>
              </LayoutTabs>
            </header>

            <!-- Classic Header when tabs are hidden in mobile or when sidebar tools are unavailable -->
            <header
              v-else-if="app.isSidebarMobile.value || (!isTopNavLayout && !toolsInSidebar)"
              class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3.5"
            >
              <div class="flex min-w-0 items-center gap-2">
                <LayoutButtonCollapse
                  v-if="app.isSidebarMobile.value || (hasSecondarySidebar && (sidebarCollapsed || sidebarHidden))"
                  size="sm"
                />
                <LayoutBreadcrumb v-if="theme.showBreadcrumb.value" />
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <slot name="header-actions" />
                <template v-if="!toolsInSidebar">
                  <slot name="header-tools" v-bind="headerToolsSlotProps" />
                  <LayoutThemePicker :embed-editor="false" />
                </template>
                <UButton
                  v-if="app.contentMaximized.value"
                  icon="i-lucide-minimize-2"
                  size="xs"
                  color="primary"
                  variant="soft"
                  :label="text('还原侧栏', 'Restore')"
                  @click="app.toggleContentMaximized()"
                />
                <UTooltip :text="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')">
                  <UButton
                    :icon="isFullscreen ? 'i-lucide-minimize' : 'i-lucide-fullscreen'"
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    square
                    :aria-label="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')"
                    @click="toggleFullscreen"
                  />
                </UTooltip>
              </div>
            </header>

            <!-- Compact breadcrumb sub-bar when tabs are hidden in top-nav modes -->
            <div
              v-else-if="isTopNavLayout && theme.showBreadcrumb.value"
              class="flex h-10 shrink-0 items-center border-b border-default bg-default px-4"
            >
              <LayoutBreadcrumb />
            </div>

            <!-- main content -->
            <div
              :class="[
                showTabs
                  ? [
                    'border-t border-default',
                    mainHasSideBorder && (theme.sidebarSide.value === 'right' && activeLayout !== 'mixed' ? 'border-e' : 'border-s')
                  ]
                  : [
                    theme.sidebarVariant.value === 'inset' && !app.contentMaximized.value && 'm-4 rounded-xl shadow-sm ring ring-default',
                    theme.sidebarVariant.value === 'floating' && !app.contentMaximized.value && 'my-4 rounded-lg border border-default'
                  ]
              ]"
              :style="mainSurfaceStyle"
              class="flex min-h-0 min-w-0 flex-1 flex-col w-full overflow-hidden bg-default dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.035)]"
            >
              <div
                v-if="(showTabs || (!isTopNavLayout && toolsInSidebar)) && theme.showBreadcrumb.value && breadcrumbs.length"
                class="flex shrink-0 items-center bg-default px-4"
                :class="showTabs ? 'h-9 border-b border-default/70' : 'h-11 border-b border-default'"
              >
                <LayoutBreadcrumb />
              </div>

              <div
                :class="theme.contentWidth.value === 'fixed'
                  ? 'mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden'
                  : 'flex min-h-0 w-full flex-1 flex-col overflow-hidden'"
              >
                <Watermark
                  :text="resolvedWatermarkText"
                  :disabled="!resolvedWatermarkText"
                >
                  <slot />
                </Watermark>
              </div>
            </div>
          </div>
        </template>
      </USplitter>
    </div>

    <LayoutThemeEditor v-model:open="theme.editorOpen.value" />

    <LayoutLockScreen
      :user="user"
      :on-logout="onLogout"
      :on-unlock="onUnlock"
    />
  </div>
</template>

<style scoped>
:deep(.v-layout-sidebar-prelayout) {
  flex: 0 0 var(--v-sidebar-init-width, 240px) !important;
}

:deep(.v-layout-main-prelayout) {
  flex: 1 1 0% !important;
}
</style>
