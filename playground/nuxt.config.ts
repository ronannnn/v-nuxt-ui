export default defineNuxtConfig({
  modules: [
    '../src/module',
    '@nuxt/ui',
    '@nuxt/content',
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

  content: {
    build: {
      markdown: {
        highlight: {
          langs: ['bash', 'ts', 'typescript', 'diff', 'vue', 'json', 'css', 'mdc']
        }
      }
    }
  },

  mdc: {
    highlight: {
      noApiRoute: false
    }
  },

  ui: {
    // The demo uses system fonts; Monaco bundles its own icon font.
    fonts: false
  },

  routeRules: {
    '/docs': { redirect: '/docs/getting-started', prerender: false }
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
