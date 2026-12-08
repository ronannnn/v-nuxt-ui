<script setup lang="ts">
import { en, zh_cn } from '@nuxt/ui/locale'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

// Keep tab instances alive while open, and recreate freshly after close or manual refresh.
const resolveTabKey = (pageRoute: RouteLocationNormalizedLoaded) =>
  pageRoute.path.startsWith('/examples/settings') ? '/examples/settings' : pageRoute.path
const shouldTrackTab = (pageRoute: RouteLocationNormalizedLoaded) =>
  !pageRoute.path.startsWith('/docs') && !pageRoute.path.startsWith('/login')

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
const isDocsPage = computed(() => route.path.startsWith('/docs/'))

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
  if (!pageAnimate || !pageAnimateMode || pageAnimateMode === 'none') {
    return false
  }

  return {
    name: pageAnimateMode,
    mode: 'out-in' as const,
    onEnter: () => {
      restoreMainScroll()
    }
  }
})

// Persist <main id="workspace-content"> and inner ProScrollArea positions across keepalive switches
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

onBeforeUnmount(() => {
  removeScrollGuard?.()
})

watch(() => pageKey(route), () => {
  if (!pageTransition.value) {
    void nextTick(restoreMainScroll)
  }
})

const { data: navigation } = await useAsyncData('navigation', () =>
  queryCollectionNavigation('docs', ['category', 'description'])
)
const { data: searchFiles } = await useLazyAsyncData('docs-search', () =>
  queryCollectionSearchSections('docs'),
{ server: false }
)
const { rootNavigation } = useNavigation(navigation)

provide('navigation', rootNavigation)

useHead({
  title: 'V-Nuxt-UI',
  htmlAttrs: {
    class: computed(() => isDocsPage.value ? '' : 'overflow-hidden')
  },
  bodyAttrs: {
    class: computed(() => isDocsPage.value ? '' : 'overflow-hidden')
  },
  meta: [
    { charset: 'utf-8' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1' }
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
        position: 'bottom-right',
        expand: false,
        progress: false,
        duration: 3500
      },
      tooltip: {
        delayDuration: 300,
        disableHoverableContent: true
      }
    }"
  >
    <UApp :locale="uiLocale">
      <NuxtLoadingIndicator
        color="var(--ui-primary)"
        :height="2"
      />

      <div
        class="flex"
        :class="{ 'h-full': !isDocsPage }"
      >
        <div
          class="flex-1 min-w-0"
          :class="isDocsPage ? 'docs-shell' : 'h-full overflow-hidden'"
        >
          <template v-if="route.path.startsWith('/docs') || route.path.startsWith('/login')">
            <Header />
            <ClientOnly>
              <LazyUContentSearch
                :files="searchFiles"
                :navigation="rootNavigation"
              />
            </ClientOnly>
          </template>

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

<style scoped>
@media (min-width: 64rem) {
  .docs-shell {
    --ui-header-height: 112px;
  }
}
</style>
