<script setup lang="ts">
import { useSidebarMenus, useAuth, useTheme, useApp } from '#v/composables'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useRoute } from 'nuxt/app'
import { stringsJoin } from '#v/utils'
import UNavigationMenu from '@nuxt/ui/components/NavigationMenu.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import LayoutModuleMenu from '#v/components/layout/button/ModuleMenu.vue'
import LayoutThemePicker from '#v/components/layout/button/ThemePicker.vue'
import LayoutUserMenu from '#v/components/layout/button/UserMenu.vue'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'
import Watermark from '#v/components/Watermark.vue'
import { watch, computed, ref } from 'vue'

type UserMenuItems = DropdownMenuItem[] | DropdownMenuItem[][]

defineProps<{
  userMenuItems?: UserMenuItems
}>()

const app = useApp()
const theme = useTheme()

const loginUser = useAuth().loginUser

const route = useRoute()
// initialize global sidebar menus (library consumers can set real menus here)
const { sidebarMenus, expandSidebarMenu, breadcrumbs, getBreadcrumbs } = useSidebarMenus()
const navigationMenuKey = ref(0)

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
  if (prevPath !== undefined && prevPath !== path && app.isMobile.value) {
    app.sidebarCollapsed.value = true
  }
}, { immediate: true })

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
    class="flex flex-1 h-full"
    :class="[
      theme.sidebarVariant.value === 'inset' && 'bg-neutral-50 dark:bg-neutral-950',
      theme.sidebarSide.value === 'right' && 'flex-row-reverse'
    ]"
  >
    <!-- sidebar -->
    <USidebar
      v-model:open="sidebarOpen"
      :variant="theme.sidebarVariant.value"
      :collapsible="theme.sidebarCollapsible.value"
      :side="theme.sidebarSide.value"
      :ui="{
        body: '!p-0',
        footer: 'h-(--ui-footer-height)',
        container: 'ease-in-out duration-360',
        gap: 'ease-in-out duration-360',
        inner: ['sidebar', 'floating'].includes(theme.sidebarVariant.value as string) && 'bg-default'
      }"
    >
      <template #header="{ state }">
        <LayoutModuleMenu :collapsed="state === 'collapsed'" class="flex-1" />
        <div class="ml-auto -mr-1.5">
          <LayoutThemePicker v-if="state !== 'collapsed'" />
          <LayoutButtonCollapse v-if="state !== 'collapsed' && app.isMobile.value" />
        </div>
      </template>

      <template #default="{ state }">
        <ScrollArea>
          <div class="p-4 flex flex-col gap-2">
            <UNavigationMenu
              :key="navigationMenuKey"
              :items="sidebarMenus"
              :collapsed="state === 'collapsed'"
              trailing-icon="i-lucide-chevron-down"
              orientation="vertical"
              tooltip
              popover
              :ui="{ link: 'px-1.5 overflow-hidden' }"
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

    <!-- main content -->
    <div
      class="flex-1 flex flex-col w-full overflow-hidden lg:peer-data-[variant=floating]:my-4 lg:peer-data-[variant=floating]:rounded-l-lg lg:peer-data-[variant=floating]:border lg:peer-data-[variant=floating]:border-r-0 lg:peer-data-[variant=floating]:border-default peer-data-[variant=inset]:m-4 lg:peer-data-[variant=inset]:not-peer-data-[collapsible=offcanvas]:ms-0 peer-data-[variant=inset]:rounded-xl peer-data-[variant=inset]:shadow-sm peer-data-[variant=inset]:ring peer-data-[variant=inset]:ring-default bg-default"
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
  </div>
</template>
