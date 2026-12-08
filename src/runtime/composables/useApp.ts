import { computed, watch } from 'vue'
import { breakpointsTailwind, useBreakpoints } from '@vueuse/core'
import { useState } from 'nuxt/app'
import { StorageKey } from '#v/types/storage'
import type { ContentWidthMode, CustomAppConfig, I18nLocale, LayoutMode } from '#v/types/index'
import { cloneJson } from '#v/utils/string'
import type { SidebarProps } from '@nuxt/ui'

export const defaultAppSettings: CustomAppConfig = {
  layoutMode: 'sidebar',
  semiDarkSidebar: false,
  contentWidth: 'fluid',
  showBreadcrumb: true,
  headerHeight: 44,
  tabHeight: 40,
  tabStyle: 'chrome',
  side: 'left',
  variant: 'sidebar',
  collapsible: 'icon',
  siderMaxWidth: 20,
  siderMinWidth: 10,
  siderCollapsed: false,
  siderCollapsedWidth: 5,
  locale: 'zh-CN',
  pageAnimate: true,
  pageAnimateMode: 'fade-slide'
}

function readStoredAppConfig(): CustomAppConfig {
  if (!import.meta.client) return cloneJson(defaultAppSettings)
  try {
    const raw = window.localStorage.getItem(StorageKey.APP)
    if (!raw) return cloneJson(defaultAppSettings)
    return { ...cloneJson(defaultAppSettings), ...JSON.parse(raw) }
  } catch {
    return cloneJson(defaultAppSettings)
  }
}

export function useApp() {
  const themeSettingsVisible = useState('v-nuxt-ui:theme-settings-visible', () => false)
  const changelogVisible = useState('v-nuxt-ui:changelog-visible', () => false)
  const appConfig = useState<CustomAppConfig>('v-nuxt-ui:app-config', readStoredAppConfig)
  const synced = useState('v-nuxt-ui:app-config-synced', () => false)

  if (import.meta.client && !synced.value) {
    synced.value = true
    watch(appConfig, (value) => {
      try {
        window.localStorage.setItem(StorageKey.APP, JSON.stringify(value))
      } catch {
        // Ignore storage quota or private mode restrictions.
      }
    }, { deep: true })
  }

  const resetAppConfig = () => {
    appConfig.value = cloneJson(defaultAppSettings)
  }

  const updatePrimaryColor = (color: string) => {
    appConfig.value = { ...appConfig.value, primary: color, blackAsPrimary: false }
  }
  const updateBlackAsPrimary = (value: boolean) => {
    appConfig.value = { ...appConfig.value, blackAsPrimary: value }
  }
  const updateNeutralColor = (color: string) => {
    appConfig.value = { ...appConfig.value, neutral: color }
  }
  const updateRadius = (radius: number) => {
    appConfig.value = { ...appConfig.value, radius }
  }
  const updateLocale = (locale: I18nLocale) => {
    appConfig.value = { ...appConfig.value, locale }
  }
  const updateSidebarSide = (side: SidebarProps['side']) => {
    appConfig.value = { ...appConfig.value, side }
  }
  const updateSidebarVariant = (variant: SidebarProps['variant']) => {
    appConfig.value = { ...appConfig.value, variant }
  }
  // USidebar collapsible mode: offcanvas, icon, none
  const updateSidebarCollapsible = (collapsible: SidebarProps['collapsible']) => {
    appConfig.value = { ...appConfig.value, collapsible }
  }
  const updateSidebarCollapsed = (collapsed: boolean) => {
    appConfig.value = { ...appConfig.value, siderCollapsed: collapsed }
  }
  const updateLayoutMode = (layoutMode: LayoutMode) => {
    appConfig.value = { ...appConfig.value, layoutMode }
  }
  const updateSemiDarkSidebar = (semiDarkSidebar: boolean) => {
    appConfig.value = { ...appConfig.value, semiDarkSidebar }
  }
  const updateContentWidth = (contentWidth: ContentWidthMode) => {
    appConfig.value = { ...appConfig.value, contentWidth }
  }
  const updateShowBreadcrumb = (showBreadcrumb: boolean) => {
    appConfig.value = { ...appConfig.value, showBreadcrumb }
  }
  const sidebarCollapsed = computed<boolean>({
    get() {
      return appConfig.value.siderCollapsed ?? false
    },
    set(value: boolean) {
      appConfig.value = { ...appConfig.value, siderCollapsed: value ?? true }
    }
  })

  const keepalive = computed<boolean>({
    get() {
      return appConfig.value.keepalive ?? true
    },
    set(value: boolean) {
      appConfig.value = { ...appConfig.value, keepalive: value }
    }
  })
  const setKeepalive = (value: boolean) => {
    keepalive.value = value
  }

  const breakpoints = useBreakpoints(breakpointsTailwind)
  const isMobile = breakpoints.smaller('sm')
  const isSidebarMobile = breakpoints.smaller(computed(() => appConfig.value.sidebarBreakpoint ?? 'lg'))
  const isSmallerThanMd = breakpoints.smaller('md')

  const contentMaximized = useState('v-nuxt-ui:content-maximized', () => false)
  const toggleContentMaximized = () => {
    contentMaximized.value = !contentMaximized.value
  }
  const screenLocked = useState('v-nuxt-ui:screen-locked', () => false)
  const lockScreen = () => {
    screenLocked.value = true
  }
  const unlockScreen = () => {
    screenLocked.value = false
  }

  const redirectConfirm = useState('v-nuxt-ui:redirect-confirm', () => false)
  const redirectConfirmTitle = useState('v-nuxt-ui:redirect-confirm-title', () => '')
  const redirectConfirmMsg = useState('v-nuxt-ui:redirect-confirm-msg', () => '')
  const askRedirectConfirmBeforeLeave = (title: string, msg: string) => {
    redirectConfirm.value = true
    redirectConfirmTitle.value = title
    redirectConfirmMsg.value = msg
  }
  const clearRedirectConfirm = () => {
    redirectConfirm.value = false
    redirectConfirmTitle.value = ''
    redirectConfirmMsg.value = ''
  }

  return {
    themeSettingsVisible,
    changelogVisible,
    appConfig,
    resetAppConfig,
    updatePrimaryColor,
    updateBlackAsPrimary,
    updateNeutralColor,
    updateRadius,
    updateLocale,
    updateSidebarSide,
    updateSidebarVariant,
    updateSidebarCollapsible,
    updateSidebarCollapsed,
    updateLayoutMode,
    updateSemiDarkSidebar,
    updateContentWidth,
    updateShowBreadcrumb,
    sidebarCollapsed,
    keepalive,
    setKeepalive,
    isMobile,
    isSmallerThanMd,
    isSidebarMobile,
    contentMaximized,
    toggleContentMaximized,
    screenLocked,
    lockScreen,
    unlockScreen,
    redirectConfirm,
    redirectConfirmTitle,
    redirectConfirmMsg,
    askRedirectConfirmBeforeLeave,
    clearRedirectConfirm
  }
}
