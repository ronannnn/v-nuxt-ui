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
    watch(
      () => {
        const s = app.appConfig.value
        return [s.primary, s.neutral, s.radius, s.blackAsPrimary, s.font, s.icons] as const
      },
      ([primary, neutral, radius, blackAsPrimary, font, icons]) => {
        if (primary) config.ui.colors.primary = primary
        if (neutral) config.ui.colors.neutral = neutral
        config.theme.radius = radius ?? 0.25
        config.theme.blackAsPrimary = blackAsPrimary ?? false
        config.theme.font = font ?? 'System'
        const pack = themeIconPacks.find(entry => entry.value === icons)
        Object.assign(config.ui.icons, originalIcons, pack?.icons)
      },
      { immediate: true }
    )
    // Restore a saved language after i18n has finished initializing.
    nuxtApp.hook('app:mounted', () => {
      const saved = app.appConfig.value.locale
      if (saved && nuxtApp.$i18n && saved !== nuxtApp.$i18n.locale.value) void nuxtApp.$i18n.setLocale(saved)
    })
  }
})
