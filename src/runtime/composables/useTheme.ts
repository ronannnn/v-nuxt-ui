import { computed } from 'vue'
import { useAppConfig, useNuxtApp, useState } from 'nuxt/app'
import { useColorMode } from '#imports'
import { en, zh_cn } from '@nuxt/ui/locale'
import type { SidebarProps } from '@nuxt/ui'
import type { ContentWidthMode, I18nLocale, LayoutMode } from '#v/types/index'
import { useApp } from './useApp'
import { useLibraryLocale } from './useLibraryLocale'
import { themeFonts, themeIconPacks, themePresets } from '../constants/theme'

const twPrimaryColorNames = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose']
const twNeutralColorNames = ['slate', 'gray', 'zinc', 'neutral', 'stone', 'taupe', 'mauve', 'mist', 'olive']

export function useTheme() {
  const config = useAppConfig()
  const app = useApp()
  const nuxtApp = useNuxtApp()
  const colorMode = useColorMode()
  const { text } = useLibraryLocale()
  const primary = computed({ get: () => String(config.ui.colors.primary ?? 'sky'), set: (value: string) => app.updatePrimaryColor(value) })
  const neutral = computed({ get: () => String(config.ui.colors.neutral ?? 'zinc'), set: (value: string) => app.updateNeutralColor(value) })
  const blackAsPrimary = computed({ get: () => app.appConfig.value.blackAsPrimary ?? false, set: app.updateBlackAsPrimary })
  const radius = computed({ get: () => app.appConfig.value.radius ?? config.theme.radius ?? 0.25, set: app.updateRadius })
  const font = computed({
    get: () => app.appConfig.value.font ?? 'System',
    set: (value: string) => {
      app.appConfig.value = { ...app.appConfig.value, font: value }
    }
  })
  const icon = computed({
    get: () => app.appConfig.value.icons ?? 'lucide',
    set: (value: string) => {
      app.appConfig.value = { ...app.appConfig.value, icons: value }
    }
  })
  const preset = computed(() => themePresets.find(entry => entry.id === app.appConfig.value.preset) ?? themePresets[0])
  const modified = computed(() => primary.value !== preset.value.primary || neutral.value !== preset.value.neutral || radius.value !== preset.value.radius || font.value !== preset.value.font || blackAsPrimary.value || icon.value !== 'lucide')
  function applyPreset(id: string) {
    const entry = themePresets.find(item => item.id === id)
    if (!entry) return
    app.appConfig.value = { ...app.appConfig.value, primary: entry.primary, neutral: entry.neutral, radius: entry.radius, font: entry.font, icons: 'lucide', preset: entry.id, blackAsPrimary: false }
  }
  // Preserve the public 'auto' value while using Nuxt's single color-mode store.
  const mode = computed({
    get: () => colorMode.preference === 'system' ? 'auto' : colorMode.preference,
    set: (value: string) => {
      colorMode.preference = value === 'auto' ? 'system' : value
    }
  })
  const modes = computed(() => [
    { label: text('明亮', 'Light'), value: 'light', icon: config.ui.icons.light },
    { label: text('暗黑', 'Dark'), value: 'dark', icon: config.ui.icons.dark },
    { label: text('系统', 'System'), value: 'auto', icon: config.ui.icons.system }
  ])
  const locale = computed<I18nLocale>({
    get: () => (nuxtApp.$i18n?.locale.value as I18nLocale | undefined) ?? app.appConfig.value.locale ?? 'zh-CN',
    set: (value) => {
      app.updateLocale(value)
      void nuxtApp.$i18n?.setLocale(value)
    }
  })
  const layoutMode = computed<LayoutMode>({ get: () => app.appConfig.value.layoutMode ?? 'sidebar', set: app.updateLayoutMode })
  const semiDarkSidebar = computed<boolean>({ get: () => app.appConfig.value.semiDarkSidebar ?? false, set: app.updateSemiDarkSidebar })
  const contentWidth = computed<ContentWidthMode>({ get: () => app.appConfig.value.contentWidth ?? 'fluid', set: app.updateContentWidth })
  const showBreadcrumb = computed<boolean>({ get: () => app.appConfig.value.showBreadcrumb ?? false, set: app.updateShowBreadcrumb })
  const sidebarSide = computed({ get: () => app.appConfig.value.side ?? 'left', set: app.updateSidebarSide })
  const sidebarVariant = computed({ get: () => app.appConfig.value.variant ?? 'sidebar', set: app.updateSidebarVariant })
  const sidebarCollapsible = computed({ get: () => app.appConfig.value.collapsible ?? 'icon', set: app.updateSidebarCollapsible })
  const sidebarVariantOptions = computed<{ label: string, value: SidebarProps['variant'] }[]>(() => [
    { label: text('嵌入式', 'Inset'), value: 'inset' },
    { label: text('悬浮式', 'Floating'), value: 'floating' },
    { label: text('分离式', 'Sidebar'), value: 'sidebar' }
  ])
  const chartColorVars = computed(() => ['primary', 'success', 'warning', 'error', 'info'].map(c => `var(--ui-${c})`))
  const primaryColorVars = computed(() => twPrimaryColorNames.map(c => `var(--color-${c}-${colorMode.value === 'dark' ? '400' : '500'})`))
  const editorOpen = useState<boolean>('v-nuxt-ui:theme-editor-open', () => false)
  function exportConfig() {
    return JSON.stringify({
      primary: primary.value,
      neutral: neutral.value,
      blackAsPrimary: blackAsPrimary.value,
      radius: radius.value,
      font: font.value,
      icons: icon.value,
      mode: mode.value,
      layoutMode: layoutMode.value,
      semiDarkSidebar: semiDarkSidebar.value,
      contentWidth: contentWidth.value,
      tabStyle: app.appConfig.value.tabStyle ?? 'chrome',
      hideTab: Boolean(app.appConfig.value.hideTab),
      showBreadcrumb: showBreadcrumb.value,
      pageAnimate: app.appConfig.value.pageAnimate ?? true,
      pageAnimateMode: app.appConfig.value.pageAnimateMode ?? 'fade-slide'
    }, null, 2)
  }
  return { primary, neutral, blackAsPrimary, radius, font, icon, preset, modified, applyPreset, exportConfig, presets: themePresets, fonts: themeFonts, icons: themeIconPacks,
    primaryColors: twPrimaryColorNames, neutralColors: twNeutralColorNames, chartColorVars, primaryColorVars,
    radiuses: [0, 0.125, 0.25, 0.375, 0.5, 0.75], modes, mode, locales: [zh_cn, en], locale,
    layoutMode, semiDarkSidebar, contentWidth, showBreadcrumb,
    sidebarSide, sidebarVariant, sidebarVariantOptions, sidebarCollapsible, editorOpen }
}
