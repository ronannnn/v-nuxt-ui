import { computed } from 'vue'
import { createSharedComposable } from '@vueuse/core'
import { useAppConfig, useNuxtApp } from 'nuxt/app'
import { useColorMode } from '#imports'
import { en, zh_cn } from '@nuxt/ui/locale'
import type { SidebarProps } from '@nuxt/ui'
import type { I18nLocale } from '#v/types/locale'
import { useApp } from './useApp'
import { themeFonts, themeIconPacks, themePresets } from '../constants/theme'

const twPrimaryColorNames = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose']
const twNeutralColorNames = ['slate', 'gray', 'zinc', 'neutral', 'stone', 'taupe', 'mauve', 'mist', 'olive']

const _useTheme = () => {
  const config = useAppConfig()
  const app = useApp()
  const nuxtApp = useNuxtApp()
  const colorMode = useColorMode()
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
    { label: '明亮', value: 'light', icon: config.ui.icons.light },
    { label: '暗黑', value: 'dark', icon: config.ui.icons.dark },
    { label: '系统', value: 'auto', icon: config.ui.icons.system }
  ])
  const locale = computed<I18nLocale>({
    get: () => (nuxtApp.$i18n?.locale.value as I18nLocale | undefined) ?? app.appConfig.value.locale ?? 'zh-CN',
    set: (value) => {
      app.updateLocale(value)
      void nuxtApp.$i18n?.setLocale(value)
    }
  })
  const sidebarSide = computed({ get: () => app.appConfig.value.side ?? 'left', set: app.updateSidebarSide })
  const sidebarVariant = computed({ get: () => app.appConfig.value.variant ?? 'sidebar', set: app.updateSidebarVariant })
  const sidebarCollapsible = computed({ get: () => app.appConfig.value.collapsible ?? 'icon', set: app.updateSidebarCollapsible })
  const sidebarVariantOptions = computed<{ label: string, value: SidebarProps['variant'] }[]>(() => [
    { label: '嵌入式', value: 'inset' }, { label: '悬浮式', value: 'floating' }, { label: '分离式', value: 'sidebar' }
  ])
  const chartColorVars = computed(() => ['primary', 'success', 'warning', 'error', 'info'].map(c => `var(--ui-${c})`))
  const primaryColorVars = computed(() => twPrimaryColorNames.map(c => `var(--color-${c}-${colorMode.value === 'dark' ? '500' : '400'})`))
  return { primary, neutral, blackAsPrimary, radius, font, icon, preset, modified, applyPreset, presets: themePresets, fonts: themeFonts, icons: themeIconPacks,
    primaryColors: twPrimaryColorNames, neutralColors: twNeutralColorNames, chartColorVars, primaryColorVars,
    radiuses: [0, 0.125, 0.25, 0.375, 0.5, 0.75], modes, mode, locales: [zh_cn, en], locale, sidebarSide, sidebarVariant, sidebarVariantOptions, sidebarCollapsible }
}
export const useTheme = createSharedComposable(_useTheme)
