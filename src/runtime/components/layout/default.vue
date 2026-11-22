<script setup lang="ts">
import { useSidebarMenus } from '#v/composables/useSidebarMenu'
import { useAuth } from '#v/composables/useAuth'
import { useTheme } from '#v/composables/useTheme'
import { useApp } from '#v/composables/useApp'
import type { DropdownMenuItem, SplitterItem } from '@nuxt/ui'
import { useRoute } from 'nuxt/app'
import { stringsJoin } from '#v/utils/string'
import UNavigationMenu from '@nuxt/ui/components/NavigationMenu.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import LayoutModuleMenu from '#v/components/layout/button/ModuleMenu.vue'
import LayoutThemePicker from '#v/components/layout/button/ThemePicker.vue'
import LayoutUserMenu from '#v/components/layout/button/UserMenu.vue'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'
import Watermark from '#v/components/Watermark.vue'
import { watch, computed, ref, nextTick, useTemplateRef, onMounted } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

type UserMenuItems = DropdownMenuItem[] | DropdownMenuItem[][]

defineProps<{
  userMenuItems?: UserMenuItems
}>()

const app = useApp()
const { text } = useLibraryLocale()
const theme = useTheme()

const loginUser = useAuth().loginUser

const route = useRoute()
// initialize global sidebar menus (library consumers can set real menus here)
const { sidebarMenus, expandSidebarMenu, breadcrumbs, getBreadcrumbs } = useSidebarMenus()
const navigationMenuKey = ref(0)
const layoutReady = ref(false)
onMounted(async () => {
  await nextTick()
  requestAnimationFrame(() => {
    layoutReady.value = true
  })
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

const sidebarWidth = useLocalStorage('v:sidebar-width', 240)
const splitter = useTemplateRef('sidebarSplitter')
const restoringWidth = ref(false)
const resizingSidebar = ref(false)
const sidebarHitAreaMargins = { fine: 12, coarse: 20 }
let pendingSidebarWidth = sidebarWidth.value
const sidebarCollapsed = computed(() => app.sidebarCollapsed.value && theme.sidebarCollapsible.value !== 'none')
const sidebarPanelWidth = computed(() => app.isSidebarMobile.value ? 0 : sidebarCollapsed.value ? (theme.sidebarCollapsible.value === 'icon' ? 64 : 0) : Math.min(384, Math.max(192, sidebarWidth.value)))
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
watch([sidebarCollapsed, () => app.isSidebarMobile.value, () => theme.sidebarSide.value], async () => {
  const width = sidebarPanelWidth.value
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
        panel: ['min-w-0 overflow-hidden', !layoutReady || restoringWidth || resizingSidebar || app.isSidebarMobile.value ? 'transition-none' : 'transition-[flex-grow] duration-200 ease-out motion-reduce:transition-none'],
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
          :ui="{
            root: 'h-full w-full',
            body: '!p-0',
            header: 'h-(--ui-header-height) min-h-0 shrink-0 ps-4 pe-2',
            footer: 'h-(--ui-footer-height) shrink-0 ps-4 pe-2 py-0',
            container: 'relative inset-auto !w-full h-full transition-none',
            gap: 'hidden',
            inner: ['sidebar', 'floating'].includes(theme.sidebarVariant.value as string) && 'bg-default'
          }"
        >
          <template #header="{ state }">
            <LayoutModuleMenu :collapsed="state === 'collapsed'" class="flex-1" />
            <div class="ml-auto flex items-center">
              <LayoutThemePicker v-if="state !== 'collapsed'" />
              <LayoutButtonCollapse v-if="state !== 'collapsed' && app.isSidebarMobile.value" />
            </div>
          </template>

          <template #default="{ state }">
            <ScrollArea>
              <div class="p-3 flex flex-col gap-2">
                <UNavigationMenu
                  :key="navigationMenuKey"
                  :items="sidebarMenus"
                  :collapsed="state === 'collapsed'"
                  trailing-icon="i-lucide-chevron-down"
                  orientation="vertical"
                  tooltip
                  popover
                  :ui="{
                    link: 'overflow-hidden py-2'
                  }"
                />
              </div>
            </ScrollArea>
          </template>

          <template #footer="{ state }">
            <slot name="footer" :state="state">
              <LayoutUserMenu
                :collapsed="state === 'collapsed'"
                :items="userMenuItems"
                class="flex-1"
              />
            </slot>
          </template>
        </USidebar>
      </template>
      <template #main>
        <!-- main content -->
        <div
          :class="[theme.sidebarVariant.value === 'inset' && 'm-4 rounded-xl shadow-sm ring ring-default', theme.sidebarVariant.value === 'floating' && 'my-4 rounded-lg border border-default']"
          class="flex-1 flex flex-col min-w-0 w-full overflow-hidden lg:peer-data-[variant=floating]:my-4 lg:peer-data-[variant=floating]:rounded-l-lg lg:peer-data-[variant=floating]:border lg:peer-data-[variant=floating]:border-r-0 lg:peer-data-[variant=floating]:border-default peer-data-[variant=inset]:m-4 lg:peer-data-[variant=inset]:not-peer-data-[collapsible=offcanvas]:ms-0 peer-data-[variant=inset]:rounded-xl peer-data-[variant=inset]:shadow-sm peer-data-[variant=inset]:ring peer-data-[variant=inset]:ring-default bg-default"
        >
          <Watermark
            :text="stringsJoin([
              loginUser?.nickname ?? loginUser?.username,
              loginUser?.department?.company?.nickname ?? loginUser?.department?.name
            ], '@')"
          >
            <slot />
          </Watermark>
        </div>
      </template>
    </USplitter>
  </div>
</template>
