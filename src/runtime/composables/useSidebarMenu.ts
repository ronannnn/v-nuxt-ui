import { flattenTree } from '#v/utils/tree'
import { createSharedComposable } from '@vueuse/core'
import { useAuth } from './useAuth'
import type { ComputedRef, Ref } from 'vue'
import { ref, computed, watch } from 'vue'
import { useState } from 'nuxt/app'
import type { Menu, Role } from '#v/types'

// Lightweight local types to avoid deep external type instantiation
type ShallowNavigationMenuItem = {
  type?: 'label' | 'link' | 'trigger'
  to?: string
  triggerTo?: string
  children?: ShallowNavigationMenuItem[]
  label?: string
  icon?: string
  disabled?: boolean
  open?: boolean
  defaultOpen?: boolean
  value?: string
  staticRouteKeys?: string[]
}

type ShallowBreadcrumbItem = {
  label?: string
  icon?: string
  to?: string
  children?: ShallowBreadcrumbItem[]
}

// Global defaults for sidebar menus. Library consumers can call
// `setGlobalSidebarMenus` once (e.g. in layout or plugin) to initialize
// these values, then call `useSidebarMenus()` without args everywhere.
function useMenuState() {
  return {
    constantMenus: useState<ShallowNavigationMenuItem[]>('v-nuxt-ui:constant-menus', () => []),
    bizMenus: useState<ShallowNavigationMenuItem[]>('v-nuxt-ui:biz-menus', () => []),
    menuMode: useState<'static' | 'dynamic'>('v-nuxt-ui:menu-mode', () => 'static')
  }
}

export function setGlobalSidebarMenus(opts: {
  constantMenus?: ShallowNavigationMenuItem[]
  bizMenus?: ShallowNavigationMenuItem[]
  menuMode?: 'static' | 'dynamic'
}) {
  const { constantMenus, bizMenus, menuMode } = useMenuState()
  if (opts.constantMenus) constantMenus.value = opts.constantMenus
  if (opts.bizMenus) bizMenus.value = opts.bizMenus
  if (opts.menuMode) menuMode.value = opts.menuMode
}

export const _useSidebarMenus = (): {
  constantMenus: Ref<ShallowNavigationMenuItem[]>
  constantMenuPathSet: ComputedRef<Set<string>>
  bizMenus: Ref<ShallowNavigationMenuItem[]>
  flattenBizMenus: ComputedRef<ShallowNavigationMenuItem[]>
  bizMenuPathSet: ComputedRef<Set<string>>
  menusFromUser: Ref<Menu[]>
  sidebarMenus: Ref<ShallowNavigationMenuItem[]>
  sidebarMenuPathSet: Ref<Set<string>>
  expandSidebarMenu: (path: string) => string[]
  setUserDynamicMenus: (newRolesFromUser: Role[], newMenusFromUser: Menu[]) => void
  disabledMenuPathSet: ComputedRef<Set<string>>
  breadcrumbs: Ref<ShallowBreadcrumbItem[]>
  getBreadcrumbs: (current: string, menus?: ShallowNavigationMenuItem[]) => ShallowBreadcrumbItem[]
} => {
  const { constantMenus, bizMenus, menuMode } = useMenuState()
  const { loginUserRoles, loginUserMenus } = useAuth()
  // constant menu
  // 这些菜单无需添加到数据库以及用户权限中
  const constantMenuPathSet = computed<Set<string>>(() => {
    const set = new Set<string>()
    flattenTree(constantMenus.value).forEach((menu) => {
      if (typeof menu.to === 'string') set.add(menu.to)
    })
    return set
  })

  // biz menus
  const flattenBizMenus = computed<ShallowNavigationMenuItem[]>(() => flattenTree(bizMenus.value) as ShallowNavigationMenuItem[])
  const bizMenuPathSet = computed<Set<string>>(() => {
    const set = new Set<string>()
    flattenBizMenus.value.forEach((menu) => {
      if (typeof menu.to === 'string') set.add(menu.to)
    })
    return set
  })

  // hide menus except from specific keys
  const hideNoPermissionMenus = (menuItems: ShallowNavigationMenuItem[], paths: Set<string>): ShallowNavigationMenuItem[] => {
    return menuItems
      .filter(menuItem => paths.has(menuItem.to as string) || paths.has(menuItem.triggerTo as string))
      .map((menuItem) => {
        if (menuItem.children) {
          // Create a shallow copy to avoid mutating the original object and prevent deep type recursion
          return {
            ...menuItem,
            children: hideNoPermissionMenus(menuItem.children as ShallowNavigationMenuItem[], paths)
          }
        }
        return { ...menuItem }
      })
  }

  // NavigationMenu uses item.value as its accordion model value.  Make that
  // value stable across permission/menu refreshes instead of relying on the
  // component's array index fallback.
  const withStableValues = (menuItems: ShallowNavigationMenuItem[]): ShallowNavigationMenuItem[] => {
    return menuItems.map((menuItem, index) => ({
      ...menuItem,
      value: menuItem.value ?? menuItem.triggerTo ?? menuItem.to ?? `menu-${index}`,
      children: menuItem.children ? withStableValues(menuItem.children) : undefined
    }))
  }

  // user menus
  const menusFromUser = ref<Menu[]>([]) // including menus from roles
  const sidebarMenus = ref<ShallowNavigationMenuItem[]>([])
  const sidebarMenuPathSet = ref<Set<string>>(new Set())
  const setUserDynamicMenus = (
    newRolesFromUser: Role[],
    newMenusFromUser: Menu[]
  ) => {
    // including menus and menus from roles
    menusFromUser.value = [...newMenusFromUser, ...newRolesFromUser.map(role => role.menus ?? []).flat()]
    const routeKeys = new Set<string>()
    menusFromUser.value.forEach(menu => menu.staticRouteKeys?.forEach(key => routeKeys.add(key)))
    sidebarMenuPathSet.value = routeKeys

    const menuItems = menuMode.value === 'static'
      ? bizMenus.value
      : hideNoPermissionMenus(bizMenus.value, routeKeys)

    // Never write open/defaultOpen state into the global menu configuration.
    sidebarMenus.value = withStableValues(menuItems)
  }
  watch([loginUserRoles, loginUserMenus, bizMenus], ([newRoles, newMenus]) => {
    setUserDynamicMenus(newRoles, newMenus)
  }, { immediate: true })

  // 根据当前路由同步所有分支的展开状态，并返回顶层 Accordion 的受控值。
  // `defaultOpen` 只在 NavigationMenu 挂载时生效；调用方应把返回值绑定到
  // NavigationMenu 的 v-model，才能在程序化跳转后立即更新。
  const expandSidebarMenu = (path: string) => {
    const syncBranch = (menu: ShallowNavigationMenuItem): boolean => {
      const matchesCurrentRoute = menu.to === path || menu.triggerTo === path
      const containsCurrentRoute = menu.children?.some(syncBranch) ?? false
      const isOpen = Boolean(menu.children?.length && (matchesCurrentRoute || containsCurrentRoute))

      menu.open = isOpen
      menu.defaultOpen = isOpen
      return matchesCurrentRoute || containsCurrentRoute
    }

    const openValues: string[] = []
    sidebarMenus.value.forEach((menu) => {
      if (syncBranch(menu) && menu.children?.length && menu.value) {
        openValues.push(menu.value)
      }
    })
    return openValues
  }

  const disabledMenuPathSet = computed<Set<string>>(() => {
    const set = new Set<string>()
    // 菜单禁用的，代码写死的
    flattenBizMenus.value.forEach((menu) => {
      if (menu.disabled)
        set.add(menu.to as string)
    })

    // 用户菜单列表禁用的
    menusFromUser.value.forEach((menu) => {
      if (menu.disabled && menu.staticRouteKeys)
        menu.staticRouteKeys.forEach(key => set.add(key))
    })
    return set
  })

  // breadcrumb
  const sidebarMenusAndConstantMenus = computed<ShallowNavigationMenuItem[]>(() => {
    const result: ShallowNavigationMenuItem[] = []

    result.push(...(constantMenus.value as any[]))

    result.push(...(sidebarMenus.value as any[]))
    return result
  })
  const breadcrumbs = ref<ShallowBreadcrumbItem[]>([])
  function getBreadcrumbs(
    current: string,
    menus: ShallowNavigationMenuItem[] = sidebarMenusAndConstantMenus.value
  ): ShallowBreadcrumbItem[] {
    for (const menu of menus) {
      if (menu.to === current) {
        return [transformMenuToBreadcrumb(menu)]
      }

      if (menu.children) {
        const result = getBreadcrumbs(current, menu.children)
        if (result.length > 0) {
          return [transformMenuToBreadcrumb(menu), ...result]
        }
      }
    }
    return []
  }

  function transformMenuToBreadcrumb(menu: ShallowNavigationMenuItem): ShallowBreadcrumbItem {
    const { children, label, icon, to } = menu
    const breadcrumb: ShallowBreadcrumbItem = { label, icon, to }
    if (children?.length) {
      breadcrumb.children = children.map(transformMenuToBreadcrumb)
    }

    return breadcrumb
  }

  return {
    constantMenus,
    constantMenuPathSet,
    bizMenus,
    flattenBizMenus,
    bizMenuPathSet,
    menusFromUser,
    sidebarMenus,
    sidebarMenuPathSet,
    expandSidebarMenu,
    setUserDynamicMenus,
    disabledMenuPathSet,
    // breadcrumb
    breadcrumbs,
    getBreadcrumbs
  }
}

export const useSidebarMenus = createSharedComposable(_useSidebarMenus)
