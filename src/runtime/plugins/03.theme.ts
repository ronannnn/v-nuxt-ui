import { watch } from 'vue'
import { defineNuxtPlugin, useAppConfig } from 'nuxt/app'
import { useApp } from '../composables/useApp'
import { themeIconPacks } from '../constants/theme'

export default defineNuxtPlugin({
  enforce: 'post',
  setup(nuxtApp) {
    if (!import.meta.client) return
    const config = useAppConfig()
    const app = useApp()
    const originalIcons = { ...config.ui.icons }
    watch(app.appConfig, (saved) => {
      if (saved.primary) config.ui.colors.primary = saved.primary
      if (saved.neutral) config.ui.colors.neutral = saved.neutral
      config.theme.radius = saved.radius ?? 0.25
      config.theme.blackAsPrimary = saved.blackAsPrimary ?? false
      config.theme.font = saved.font ?? 'System'
      const pack = themeIconPacks.find(entry => entry.value === saved.icons)
      Object.assign(config.ui.icons, originalIcons, pack?.icons)
    }, { immediate: true, deep: true })
    // Restore a saved language after i18n has finished initializing.
    nuxtApp.hook('app:mounted', () => {
      const saved = app.appConfig.value.locale
      if (saved && nuxtApp.$i18n && saved !== nuxtApp.$i18n.locale.value) void nuxtApp.$i18n.setLocale(saved)
    })
  }
})
