export default defineNuxtConfig({
  modules: [
    '../src/module',
    '@nuxt/ui',
    '@nuxtjs/i18n',
    '@vueuse/nuxt'
  ],

  ssr: false,

  imports: {
    dirs: ['composables/**', 'constants/**']
  },

  devtools: { enabled: false },

  css: [
    '~/assets/css/main.css'
  ],

  ui: {
    // Keep UContentNavigation available without loading @nuxt/content.
    fonts: false,
    content: true
  },

  compatibilityDate: '2025-01-01',

  i18n: {
    strategy: 'no_prefix',
    locales: [
      { code: 'en', name: 'English' },
      { code: 'zh-CN', name: '中文' }
    ],
    defaultLocale: 'zh-CN'
  },

  vNuxtUI: {
    prefix: 'Pro'
  }
})
