export type ShallowNavigationMenuItem = {
  type?: 'label' | 'link' | 'trigger'
  to?: string
  triggerTo?: string
  children?: ShallowNavigationMenuItem[]
  label?: string
  shortLabel?: string
  icon?: string
  disabled?: boolean
  open?: boolean
  defaultOpen?: boolean
  value?: string
  staticRouteKeys?: string[]
}

export type ShallowBreadcrumbItem = {
  label?: string
  shortLabel?: string
  icon?: string
  to?: string
  children?: ShallowBreadcrumbItem[]
}

// Post-order filter: keep a parent folder if it matches directly OR any child survives.
export function filterPermittedMenus(
  menuItems: readonly ShallowNavigationMenuItem[],
  paths: ReadonlySet<string>
): ShallowNavigationMenuItem[] {
  const result: ShallowNavigationMenuItem[] = []
  for (const menuItem of menuItems) {
    const filteredChildren = menuItem.children?.length
      ? filterPermittedMenus(menuItem.children, paths)
      : undefined
    const selfAllowed = (typeof menuItem.to === 'string' && paths.has(menuItem.to))
      || (typeof menuItem.triggerTo === 'string' && paths.has(menuItem.triggerTo))
      || (menuItem.staticRouteKeys?.some(key => paths.has(key)) ?? false)

    if (selfAllowed || (filteredChildren && filteredChildren.length > 0)) {
      result.push({
        ...menuItem,
        ...(filteredChildren ? { children: filteredChildren } : {})
      })
    }
  }
  return result
}

export function withStableMenuValues(menuItems: readonly ShallowNavigationMenuItem[]): ShallowNavigationMenuItem[] {
  return menuItems.map((menuItem, index) => ({
    ...menuItem,
    value: menuItem.value ?? menuItem.triggerTo ?? menuItem.to ?? `menu-${index}`,
    children: menuItem.children ? withStableMenuValues(menuItem.children) : undefined
  }))
}
