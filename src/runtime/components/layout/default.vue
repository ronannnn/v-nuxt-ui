<script setup lang="ts">
import { useSidebarMenus } from '#v/composables/useSidebarMenu'
import { useTheme } from '#v/composables/useTheme'
import { useApp } from '#v/composables/useApp'
import type { DropdownMenuItem, SplitterItem } from '@nuxt/ui'
import { useRoute } from 'nuxt/app'
import UNavigationMenu from '@nuxt/ui/components/NavigationMenu.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import LayoutModuleMenu, { type LayoutBrandItem } from '#v/components/layout/button/ModuleMenu.vue'
import LayoutThemePicker from '#v/components/layout/button/ThemePicker.vue'
import LayoutUserMenu, { type LayoutUserInfo } from '#v/components/layout/button/UserMenu.vue'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'
import Watermark from '#v/components/Watermark.vue'
import { watch, computed, ref, nextTick, useTemplateRef, onMounted } from 'vue'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

type UserMenuItems = DropdownMenuItem[] | DropdownMenuItem[][]

const props = defineProps<{
  user?: LayoutUserInfo | null
  userMenuItems?: UserMenuItems
  onLogout?: () => void | Promise<void>
  brand?: LayoutBrandItem
  modules?: LayoutBrandItem[]
  watermarkText?: string | string[]
}>()

const app = useApp()
const { text } = useLibraryLocale()
const theme = useTheme()

const route = useRoute()
const { sidebarMenus, expandSidebarMenu, breadcrumbs, getBreadcrumbs } = useSidebarMenus()
const navigationMenuKey = ref(0)
const layoutReady = ref(false)
const sidebarWidth = ref(240)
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
  requestAnimationFrame(() => {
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
const sidebarHitAreaMargins = { fine: 12, coarse: 20 }
let pendingSidebarWidth = sidebarWidth.value
const sidebarCollapsed = computed(() => app.sidebarCollapsed.value && theme.sidebarCollapsible.value !== 'none')
const collapsedToIcons = computed(() => sidebarCollapsed.value && theme.sidebarCollapsible.value === 'icon' && !app.isSidebarMobile.value)
const collapsedWidth = computed(() => collapsedToIcons.value ? (theme.sidebarVariant.value === 'floating' ? 96 : 64) : 0)
const sidebarPanelWidth = computed(() => {
  if (app.isSidebarMobile.value) return 0
  if (!sidebarCollapsed.value) return Math.min(384, Math.max(192, sidebarWidth.value))
  return collapsedWidth.value
})
const splitItems = computed<SplitterItem[]>(() => {
  const width = sidebarPanelWidth.value
  const sidebar = { order: theme.sidebarSide.value === 'right' ? 1 : 0, id: 'v-layout-sidebar', slot: 'sidebar', sizeUnit: 'px' as const, defaultSize: width, minSize: sidebarCollapsed.value || app.isSidebarMobile.value ? width : 192, maxSize: sidebarCollapsed.value || app.isSidebarMobile.value ? width : 384 }
  const main = { order: theme.sidebarSide.value === 'right' ? 0 : 1, id: 'v-layout-content', slot: 'main', minSize: 30 }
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
  if (!resizingSidebar.value && Math.abs(width - sidebarWidth.value) > 1) sidebarWidth.value = width
}
async function onSidebarDragging(_index: number, dragging: boolean) {
  resizingSidebar.value = dragging
  if (dragging) return
  await nextTick()
  const size = splitter.value?.panelsRef[sidebarIndex.value]?.getSize() ?? pendingSidebarWidth
  sidebarWidth.value = Math.min(384, Math.max(192, Math.round(size)))
  if (document.activeElement instanceof HTMLElement && document.activeElement.closest('[data-resize-handle]')) document.activeElement.blur()
}
watch([sidebarCollapsed, app.isSidebarMobile, theme.sidebarSide, collapsedWidth], async () => {
  const width = sidebarPanelWidth.value
  // Keep the panel transition active while skipping preference writes from this resize.
  restoringWidth.value = true
  await nextTick()
  splitter.value?.panelsRef[sidebarIndex.value]?.resize(width)
  await nextTick()
  restoringWidth.value = false
}, { flush: 'sync' })

// 面包屑更新
watch(
  () => [route.fullPath, sidebarMenus.value],
  () => {
    if (route.fullPath) {
      breadcrumbs.value = getBreadcrumbs(route.fullPath as string)
    }
  },
  { immediate: true, deep: true }
)

const resolvedWatermarkText = computed(() => {
  if (props.watermarkText !== undefined) return props.watermarkText
  return props.user?.nickname ?? props.user?.username ?? ''
})
</script>

<template>
  <div
    class="flex flex-1 h-dvh"
    :class="[
      theme.sidebarVariant.value === 'inset' && 'bg-neutral-50 dark:bg-neutral-950',
      theme.sidebarSide.value === 'right' && 'flex-row-reverse'
    ]"
  >
    <USplitter
      id="v-layout-split"
      ref="sidebarSplitter"
      :items="splitItems"
      :disabled="sidebarCollapsed || app.isSidebarMobile.value"
      :hit-area-margins="sidebarHitAreaMargins"
      :keyboard-resize-by="1"
      class="size-full"
      :ui="{
        panel: ['min-w-0 overflow-hidden', layoutReady && !resizingSidebar && !app.isSidebarMobile.value && 'motion-safe:transition-[flex-grow] motion-safe:duration-200 motion-safe:ease-in-out'],
        handle: app.isSidebarMobile.value ? 'hidden' : 'w-0 z-30 outline-none focus-visible:outline-none after:absolute after:inset-y-0 after:-start-px after:w-px after:bg-accented after:opacity-0 hover:after:opacity-100 data-[state=drag]:after:opacity-100'
      }"
      @resize="onPanelResize"
      @dragging="onSidebarDragging"
    >
      <template #resize-handle>
        <span
          class="absolute inset-y-0 -start-2 w-4"
          :class="sidebarCollapsed ? 'pointer-events-none' : 'cursor-col-resize'"
          :title="text('拖拽调整侧栏宽度，双击恢复默认', 'Drag to resize. Double-click to reset.')"
          @dblclick="resetSidebarWidth"
        />
      </template>
      <template #sidebar>
        <USidebar
          v-model:open="sidebarOpen"
          :title="text('导航菜单', 'Navigation')"
          :style="{ '--sidebar-width': `${sidebarWidth}px` }"
          :breakpoint="app.appConfig.value.sidebarBreakpoint ?? 'lg'"
          :variant="theme.sidebarVariant.value"
          :collapsible="theme.sidebarCollapsible.value"
          :side="theme.sidebarSide.value"
          :transition="false"
          :inert="!app.isSidebarMobile.value && sidebarCollapsed && theme.sidebarCollapsible.value === 'offcanvas'"
          :ui="{
            root: 'h-full w-full',
            body: '!p-0',
            header: 'h-(--ui-header-height) min-h-0 shrink-0 ps-4 pe-2 group-data-[collapsible=icon]/sidebar:px-0',
            footer: 'h-(--ui-footer-height) shrink-0 ps-4 pe-2 py-0 group-data-[collapsible=icon]/sidebar:px-0',
            container: 'relative inset-auto !w-full h-full data-[state=collapsed]:start-auto data-[state=collapsed]:end-auto',
            gap: 'hidden',
            inner: ['sidebar', 'floating'].includes(theme.sidebarVariant.value as string) && 'bg-default'
          }"
        >
          <template #header="{ state }">
            <LayoutModuleMenu
              :collapsed="collapsedToIcons"
              :brand="brand"
              :modules="modules"
              :class="collapsedToIcons ? 'w-16 max-w-full shrink-0 justify-center' : 'min-w-0 flex-1'"
            />
            <div v-if="state !== 'collapsed'" class="ml-auto flex items-center">
              <LayoutThemePicker />
              <LayoutButtonCollapse v-if="app.isSidebarMobile.value" />
            </div>
          </template>

          <template #default>
            <ScrollArea>
              <div class="p-3 flex flex-col gap-2">
                <UNavigationMenu
                  :key="navigationMenuKey"
                  :items="sidebarMenus"
                  :collapsed="collapsedToIcons"
                  trailing-icon="i-lucide-chevron-down"
                  orientation="vertical"
                  tooltip
                  popover
                  :ui="{
                    root: collapsedToIcons ? 'max-w-10' : '',
                    link: ['overflow-hidden py-2', collapsedToIcons && 'justify-center'],
                    content: collapsedToIcons ? '' : 'overflow-hidden motion-reduce:animate-none'
                  }"
                />
              </div>
            </ScrollArea>
          </template>

          <template #footer="{ state }">
            <slot name="footer" :state="state">
              <LayoutUserMenu
                :collapsed="collapsedToIcons"
                :user="user"
                :items="userMenuItems"
                :on-logout="onLogout"
                :class="collapsedToIcons ? 'max-w-16 justify-center' : 'flex-1'"
              />
            </slot>
          </template>
        </USidebar>
      </template>
      <template #main>
        <!-- main content -->
        <div
          :class="[theme.sidebarVariant.value === 'inset' && 'm-4 rounded-xl shadow-sm ring ring-default', theme.sidebarVariant.value === 'floating' && 'my-4 rounded-lg border border-default']"
          class="flex flex-1 flex-col min-w-0 w-full overflow-hidden bg-default"
        >
          <Watermark
            :text="resolvedWatermarkText"
            :disabled="!resolvedWatermarkText"
          >
            <slot />
          </Watermark>
        </div>
      </template>
    </USplitter>
  </div>
</template>
