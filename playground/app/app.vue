<script setup lang="ts">
import { setGlobalSidebarMenus } from '#v/composables'

const route = useRoute()
const app = useApp()
const isDocsPage = computed(() => route.path.startsWith('/docs/'))

const pageTransition = computed(() => {
  const { pageAnimate, pageAnimateMode } = app.appConfig.value
  if (!pageAnimate || !pageAnimateMode || pageAnimateMode === 'none') {
    return false
  }

  return {
    name: pageAnimateMode,
    mode: 'out-in' as const
  }
})

// Persist <main> scroll position across keepalive page switches
const scrollCache = new Map<string, number>()
watch(() => route.fullPath, (to, from) => {
  if (from) scrollCache.set(from, document.querySelector('main')?.scrollTop ?? 0)
  nextTick(() => {
    const y = scrollCache.get(to)
    if (y) document.querySelector('main')?.scrollTo(0, y)
  })
})

const { data: navigation } = await useAsyncData('navigation', () =>
  queryCollectionNavigation('docs', ['category', 'description'])
)
setGlobalSidebarMenus({
  bizMenus: [{
    label: '文档首页',
    icon: 'i-lucide-home',
    to: '/docs/getting-started'
  }, {
    label: '菜单列表',
    icon: 'i-lucide-list',
    to: '/examples/menus'
  }, {
    label: '角色列表',
    icon: 'i-lucide-user-cog',
    to: '/examples/roles'
  }, {
    label: '用户列表(Page)',
    icon: 'i-lucide-users',
    to: '/examples/users-page'
  }, {
    label: '菜单展开测试',
    icon: 'i-lucide-panels-top-left',
    type: 'trigger',
    triggerTo: '/examples/menu-expand',
    children: [{
      label: '人员管理',
      icon: 'i-lucide-users-round',
      type: 'trigger',
      triggerTo: '/examples/menu-expand/users',
      children: [{
        label: '用户资料',
        icon: 'i-lucide-contact-round',
        type: 'trigger',
        triggerTo: '/examples/menu-expand/users/profiles',
        children: [{
          label: '用户列表',
          icon: 'i-lucide-users',
          to: '/examples/users'
        }, {
          label: '用户列表（页面版）',
          icon: 'i-lucide-layout-list',
          to: '/examples/users-page'
        }]
      }, {
        label: '角色与权限',
        icon: 'i-lucide-shield-check',
        type: 'trigger',
        triggerTo: '/examples/menu-expand/users/permissions',
        children: [{
          label: '角色列表',
          icon: 'i-lucide-user-cog',
          to: '/examples/roles'
        }, {
          label: '菜单列表',
          icon: 'i-lucide-list-tree',
          to: '/examples/menus'
        }]
      }]
    }, {
      label: '流程管理',
      icon: 'i-lucide-workflow',
      type: 'trigger',
      triggerTo: '/examples/menu-expand/flows',
      children: [{
        label: '流程设计',
        icon: 'i-lucide-git-fork',
        type: 'trigger',
        triggerTo: '/examples/menu-expand/flows/design',
        children: [{
          label: '流程列表',
          icon: 'i-lucide-git-branch-plus',
          to: '/examples/flows'
        }, {
          label: '流程图',
          icon: 'i-lucide-workflow',
          to: '/examples/flow'
        }]
      }, {
        label: '数据视图',
        icon: 'i-lucide-chart-no-axes-combined',
        type: 'trigger',
        triggerTo: '/examples/menu-expand/flows/insights',
        children: [{
          label: '图表示例',
          icon: 'i-lucide-chart-column-big',
          to: '/examples/chart'
        }, {
          label: '表格系统配置',
          icon: 'i-lucide-table',
          to: '/examples/table-sys'
        }]
      }]
    }]
  }, {
    label: 'Table 系统配置',
    icon: 'i-lucide-table',
    to: '/examples/table-sys'
  }, {
    label: '用户 Table 设置',
    icon: 'i-lucide-settings-2',
    to: '/examples/table-user-settings'
  }, {
    label: '流程图',
    icon: 'i-lucide-workflow',
    to: '/examples/flow'
  }, {
    label: '图表示例',
    icon: 'i-lucide-chart-column-big',
    to: '/examples/chart'
  }, {
    label: '登录界面',
    icon: 'i-lucide-compass',
    to: '/login/pwd'
  }]
})
const { rootNavigation } = useNavigation(navigation)

provide('navigation', rootNavigation)

useHead({
  title: 'V-Nuxt-UI',
  meta: [
    { charset: 'utf-8' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1 maximum-scale=1.0, user-scalable=no' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico' }
  ]
})
</script>

<template>
  <UTheme
    :props="{
      toaster: {
        position: 'top-center',
        progress: true,
        duration: 2000
      },
      tooltip: {
        delayDuration: 300,
        disableHoverableContent: true
      }
    }"
  >
    <UApp>
      <NuxtLoadingIndicator
        color="var(--ui-primary)"
        :height="2"
      />

      <div
        class="flex"
        :class="{ 'h-full': !isDocsPage }"
      >
        <div class="flex-1 min-w-0" :class="{ 'docs-shell': isDocsPage }">
          <template v-if="!route.path.startsWith('/examples')">
            <Header />
          </template>

          <NuxtLayout>
            <NuxtPage
              :page-key="route => route.fullPath"
              :keepalive="{ max: 8 }"
              :transition="pageTransition"
            />
          </NuxtLayout>
        </div>
      </div>
    </UApp>
  </UTheme>
</template>

<style scoped>
@media (min-width: 64rem) {
  .docs-shell {
    --ui-header-height: 112px;
  }
}
</style>
