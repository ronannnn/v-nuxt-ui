export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@vueuse/nuxt', 'v-nuxt-ui'],
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  ui: { fonts: false },
  compatibilityDate: '2026-11-06',
  i18n: { locales: ['en', 'zh-CN'], defaultLocale: 'zh-CN' },
  vNuxtUI: { api: false, legacyComponents: false, features: { admin: false, flow: false, code: false } }
})
