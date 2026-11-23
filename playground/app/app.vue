<script setup lang="ts">
import { en, zh_cn } from '@nuxt/ui/locale'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

// Keep the key function stable: Nuxt watches its identity to start page loading.
const pageKey = (pageRoute: RouteLocationNormalizedLoaded) => pageRoute.path.startsWith('/examples/settings') ? '/examples/settings' : pageRoute.fullPath
const route = useRoute()
const app = useApp()
const { locale } = useI18n()
watch(locale, value => app.updateLocale(value as 'zh-CN' | 'en'))
const uiLocale = computed(() => locale.value === 'en' ? en : zh_cn)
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
const { data: searchFiles } = await useLazyAsyncData('docs-search', () =>
  queryCollectionSearchSections('docs'),
{ server: false }
)
const { rootNavigation } = useNavigation(navigation)

provide('navigation', rootNavigation)

useHead({
  title: 'V-Nuxt-UI',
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
    <UApp :locale="uiLocale">
      <NuxtLoadingIndicator
        color="var(--ui-primary)"
        :height="2"
      />

      <div
        class="flex"
        :class="{ 'h-full': !isDocsPage }"
      >
        <div class="flex-1 min-w-0" :class="{ 'docs-shell': isDocsPage }">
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
