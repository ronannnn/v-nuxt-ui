import type { SidebarProps } from '@nuxt/ui'
import type { I18nLocale } from './locale'

export type LayoutMode = 'sidebar' | 'sidebar-mixed' | 'header' | 'mixed'
export type ContentWidthMode = 'fluid' | 'fixed'

/** Header config */
export interface HeaderConfig {
  hideHeader?: boolean
  headerClass?: string
  headerHeight?: number
  showBreadcrumb?: boolean
}

/** Tab config */
export type LayoutTabStyle = 'chrome' | 'minimal'
export interface TabConfig {
  hideTab?: boolean
  tabStyle?: LayoutTabStyle
  tabClass?: string
  tabHeight?: number
}

/** Sider config */
interface SiderConfig {
  sidebarBreakpoint?: SidebarProps['breakpoint']
  side?: SidebarProps['side']
  variant?: SidebarProps['variant']
  collapsible?: SidebarProps['collapsible']
  hideSider?: boolean
  siderClass?: string
  siderMobileClass?: string
  siderMaxWidth?: number
  siderMinWidth?: number
  siderCollapsed?: boolean
  siderCollapsedWidth?: number
}

/** Content config */
export interface ContentConfig {
  contentClass?: string
}

export type PageAnimateMode = 'fade' | 'fade-slide' | 'fade-bottom' | 'fade-scale' | 'zoom-fade' | 'zoom-out' | 'none'
export interface PageConfig {
  pageAnimate?: boolean
  pageAnimateMode?: PageAnimateMode
}

/** Custom app props */
export interface CustomAppConfig extends SiderConfig, HeaderConfig, TabConfig, ContentConfig, PageConfig {
  layoutMode?: LayoutMode
  semiDarkSidebar?: boolean
  contentWidth?: ContentWidthMode
  font?: string
  icons?: string
  preset?: string
  primary?: string
  blackAsPrimary?: boolean
  neutral?: string
  radius?: number
  locale?: I18nLocale
  keepalive?: boolean
}
