import { flattenTree } from '#v/utils/tree'
import type { ComputedRef, Ref } from 'vue'
import { computed } from 'vue'
import { useState } from 'nuxt/app'
import type { MenuNode } from '#v/infra/contracts'
import {
  filterPermittedMenus,
  withStableMenuValues,
  type ShallowBreadcrumbItem,
  type ShallowNavigationMenuItem
} from '#v/utils/menu'

export {
  filterPermittedMenus,
  withStableMenuValues,
  type ShallowBreadcrumbItem,
  type ShallowNavigationMenuItem
}

function useMenuState() {
  return {
    constantMenus: useState<ShallowNavigationMenuItem[]>('v-nuxt-ui:constant-menus', () => []),
    bizMenus: useState<ShallowNavigationMenuItem[]>('v-nuxt-ui:biz-menus', () => []),
    menuMode: useState<'static' | 'dynamic'>('v-nuxt-ui:menu-mode', () => 'static'),
    allowedRouteKeys: useState<string[]>('v-nuxt-ui:allowed-route-keys', () => []),
    userNavigationMenus: useState<MenuNode[]>('v-nuxt-ui:user-nav-menus', () => []),
    breadcrumbs: useState<ShallowBreadcrumbItem[]>('v-nuxt-ui:breadcrumbs', () => [])
  }
}

export function setGlobalSidebarMenus(opts: {
  constantMenus?: ShallowNavigationMenuItem[]
  bizMenus?: ShallowNavigationMenuItem[]
  menuMode?: 'static' | 'dynamic'
  allowedRouteKeys?: Iterable<string>
}) {
  const { constantMenus, bizMenus, menuMode, allowedRouteKeys } = useMenuState()
  if (opts.constantMenus) constantMenus.value = opts.constantMenus
  if (opts.bizMenus) bizMenus.value = opts.bizMenus
  if (opts.menuMode) menuMode.value = opts.menuMode
  if (opts.allowedRouteKeys) allowedRouteKeys.value = [...new Set(opts.allowedRouteKeys)]
}

function collectNavRoutes(nodes: readonly MenuNode[], target: Set<string>, disabled: Set<string>) {
  for (const node of nodes) {
    for (const key of [node.key, node.path].filter(Boolean)) {
      target.add(key)
      if (!node.enabled || node.allowed === false) disabled.add(key)
    }
    if (node.children?.length) {
      collectNavRoutes(node.children, target, disabled)
    }
  }
}

export function useSidebarMenus(): {
  constantMenus: Ref<ShallowNavigationMenuItem[]>
  constantMenuPathSet: ComputedRef<Set<string>>
  bizMenus: Ref<ShallowNavigationMenuItem[]>
  flattenBizMenus: ComputedRef<ShallowNavigationMenuItem[]>
  bizMenuPathSet: ComputedRef<Set<string>>
  userNavigationMenus: Ref<MenuNode[]>
  sidebarMenus: ComputedRef<ShallowNavigationMenuItem[]>
  sidebarMenuPathSet: ComputedRef<Set<string>>
  expandSidebarMenu: (path: string) => string[]
  setUserNavigationMenus: (nodes: MenuNode[]) => void
  setAllowedRouteKeys: (keys: Iterable<string>) => void
  disabledMenuPathSet: ComputedRef<Set<string>>
  breadcrumbs: Ref<ShallowBreadcrumbItem[]>
  getBreadcrumbs: (current: string, menus?: ShallowNavigationMenuItem[]) => ShallowBreadcrumbItem[]
} {
  const { constantMenus, bizMenus, menuMode, allowedRouteKeys, userNavigationMenus, breadcrumbs } = useMenuState()

  const constantMenuPathSet = computed<Set<string>>(() => {
    const set = new Set<string>()
    flattenTree(constantMenus.value).forEach((menu) => {
      if (typeof menu.to === 'string') set.add(menu.to)
    })
    return set
  })

  const flattenBizMenus = computed<ShallowNavigationMenuItem[]>(() => flattenTree(bizMenus.value) as ShallowNavigationMenuItem[])
  const bizMenuPathSet = computed<Set<string>>(() => {
    const set = new Set<string>()
    flattenBizMenus.value.forEach((menu) => {
      if (typeof menu.to === 'string') set.add(menu.to)
    })
    return set
  })

  const navRouteInfo = computed(() => {
    const allowed = new Set<string>(allowedRouteKeys.value)
    const disabled = new Set<string>()
    collectNavRoutes(userNavigationMenus.value, allowed, disabled)
    return { allowed, disabled }
  })

  const sidebarMenuPathSet = computed<Set<string>>(() => navRouteInfo.value.allowed)

  const sidebarMenus = computed<ShallowNavigationMenuItem[]>(() => {
    const menuItems = menuMode.value === 'static'
      ? bizMenus.value
      : filterPermittedMenus(bizMenus.value, sidebarMenuPathSet.value)
    return withStableMenuValues(menuItems)
  })

  const setUserNavigationMenus = (nodes: MenuNode[]) => {
    userNavigationMenus.value = nodes
  }

  const setAllowedRouteKeys = (keys: Iterable<string>) => {
    allowedRouteKeys.value = [...new Set(keys)]
  }

  const expandSidebarMenu = (path: string) => {
    const normalizedPath = path.split(/[?#]/)[0] ?? path
    const syncBranch = (menu: ShallowNavigationMenuItem): boolean => {
      const matchesCurrentRoute = menu.to === normalizedPath || menu.triggerTo === normalizedPath
      let containsCurrentRoute = false
      if (menu.children?.length) {
        for (const child of menu.children) {
          if (syncBranch(child)) containsCurrentRoute = true
        }
      }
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
    const set = new Set<string>(navRouteInfo.value.disabled)
    flattenBizMenus.value.forEach((menu) => {
      if (menu.disabled && typeof menu.to === 'string') {
        set.add(menu.to)
      }
    })
    return set
  })

  const sidebarMenusAndConstantMenus = computed<ShallowNavigationMenuItem[]>(() => [
    ...constantMenus.value,
    ...sidebarMenus.value
  ])

  function transformMenuToBreadcrumb(menu: ShallowNavigationMenuItem): ShallowBreadcrumbItem {
    const { children, label, icon, to } = menu
    const breadcrumb: ShallowBreadcrumbItem = { label, icon, to }
    if (children?.length) {
      breadcrumb.children = children.map(transformMenuToBreadcrumb)
    }

    return breadcrumb
  }

  function findExactBreadcrumbs(
    normalizedPath: string,
    menus: ShallowNavigationMenuItem[]
  ): ShallowBreadcrumbItem[] {
    for (const menu of menus) {
      if (menu.to === normalizedPath || menu.triggerTo === normalizedPath) {
        return [transformMenuToBreadcrumb(menu)]
      }

      if (menu.children) {
        const result = findExactBreadcrumbs(normalizedPath, menu.children)
        if (result.length > 0) {
          return [transformMenuToBreadcrumb(menu), ...result]
        }
      }
    }
    return []
  }

  function findLongestPrefixBreadcrumbs(
    normalizedPath: string,
    menus: ShallowNavigationMenuItem[]
  ): { length: number, trail: ShallowBreadcrumbItem[] } | null {
    let best: { length: number, trail: ShallowBreadcrumbItem[] } | null = null
    for (const menu of menus) {
      const target = menu.to || menu.triggerTo
      if (typeof target === 'string' && target !== '/' && normalizedPath.startsWith(`${target}/`)) {
        const candidate = { length: target.length, trail: [transformMenuToBreadcrumb(menu)] }
        if (!best || candidate.length > best.length) best = candidate
      }

      if (menu.children) {
        const childMatch = findLongestPrefixBreadcrumbs(normalizedPath, menu.children)
        if (childMatch && (!best || childMatch.length > best.length)) {
          best = {
            length: childMatch.length,
            trail: [transformMenuToBreadcrumb(menu), ...childMatch.trail]
          }
        }
      }
    }
    return best
  }

  function getBreadcrumbs(
    current: string,
    menus: ShallowNavigationMenuItem[] = sidebarMenusAndConstantMenus.value
  ): ShallowBreadcrumbItem[] {
    const normalizedPath = current.split(/[?#]/)[0] ?? current
    const exact = findExactBreadcrumbs(normalizedPath, menus)
    if (exact.length > 0) return exact
    return findLongestPrefixBreadcrumbs(normalizedPath, menus)?.trail ?? []
  }

  return {
    constantMenus,
    constantMenuPathSet,
    bizMenus,
    flattenBizMenus,
    bizMenuPathSet,
    userNavigationMenus,
    sidebarMenus,
    sidebarMenuPathSet,
    expandSidebarMenu,
    setUserNavigationMenus,
    setAllowedRouteKeys,
    disabledMenuPathSet,
    breadcrumbs,
    getBreadcrumbs
  }
}
