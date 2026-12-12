import { computed, onMounted, watch } from 'vue'
import { navigateTo, useRoute, useState } from 'nuxt/app'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useSidebarMenus } from './useSidebarMenu'
import { useLibraryLocale } from './useLibraryLocale'

export interface LayoutTabItem {
  key: string
  path: string
  fullPath: string
  label: string
  customLabel?: string
  customIcon?: string
  icon?: string
  pinned?: boolean
  dirty?: boolean
  componentName?: string
  instanceId: number
}

export interface UseLayoutTabsOptions {
  pinnedPaths?: string[]
  storageKey?: string
  resolveTabKey?: (route: RouteLocationNormalizedLoaded) => string
  shouldTrack?: (route: RouteLocationNormalizedLoaded) => boolean
}

function resolveLeafComponentName(route: RouteLocationNormalizedLoaded): string | undefined {
  const leaf = route.matched[route.matched.length - 1]?.components?.default
  if (!leaf || typeof leaf !== 'object') return undefined
  if ('name' in leaf && typeof leaf.name === 'string' && leaf.name) return leaf.name
  if ('__name' in leaf && typeof leaf.__name === 'string' && leaf.__name) return leaf.__name
  return undefined
}

export function useLayoutTabs(options: UseLayoutTabsOptions = {}) {
  const route = useRoute()
  const { flattenBizMenus } = useSidebarMenus()
  const { text } = useLibraryLocale()

  const storageKey = options.storageKey ?? 'v:layout-tabs'
  const pinnedSet = new Set(options.pinnedPaths ?? ['/'])

  const tabs = useState<LayoutTabItem[]>('v-nuxt-ui:layout-tabs', () => [])
  const instanceCounter = useState<number>('v-nuxt-ui:layout-tabs-counter', () => 1)
  const hydrated = useState<boolean>('v-nuxt-ui:layout-tabs-hydrated', () => false)
  const leavingComponents = useState<Array<{ id: number, name: string }>>('v-nuxt-ui:layout-tabs-leaving', () => [])
  const leavingCounter = useState<number>('v-nuxt-ui:layout-tabs-leaving-counter', () => 1)

  function resolveMenuMeta(path: string): { label?: string, icon?: string } | undefined {
    const menus = flattenBizMenus.value
    const exact = menus.find(item => item.to === path)
    if (exact) {
      return { label: exact.label, icon: exact.icon }
    }
    const prefix = menus
      .filter(item => typeof item.to === 'string' && item.to !== '/' && path.startsWith(item.to))
      .toSorted((a, b) => String(b.to).length - String(a.to).length)[0]
    if (prefix) {
      return { label: prefix.label, icon: prefix.icon }
    }
    for (const parent of menus) {
      if (parent.children?.some(child => typeof child.to === 'string' && child.to.startsWith(`${path}/`))) {
        return { label: parent.label, icon: parent.icon }
      }
    }
    return undefined
  }

  function normalizeKey(targetRoute: RouteLocationNormalizedLoaded): string {
    return options.resolveTabKey?.(targetRoute) ?? targetRoute.path
  }

  function isTracked(targetRoute: RouteLocationNormalizedLoaded): boolean {
    return options.shouldTrack ? options.shouldTrack(targetRoute) : true
  }

  function insertSortedByPinned(list: LayoutTabItem[]): LayoutTabItem[] {
    const pinned = list.filter(t => t.pinned)
    const normal = list.filter(t => !t.pinned)
    return [...pinned, ...normal]
  }

  function ensureTab(targetRoute: RouteLocationNormalizedLoaded = route) {
    if (!isTracked(targetRoute)) return
    const key = normalizeKey(targetRoute)
    const componentName = resolveLeafComponentName(targetRoute)
    const meta = resolveMenuMeta(key)
    const routeTabTitle = typeof targetRoute.meta?.tabTitle === 'string' ? targetRoute.meta.tabTitle : undefined
    const routeTabIcon = typeof targetRoute.meta?.tabIcon === 'string' ? targetRoute.meta.tabIcon : undefined
    const fallbackLabel = key === '/'
      ? text('工作台', 'Overview')
      : key.split('/').filter(Boolean).pop() ?? key

    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx !== -1) {
      const existing = tabs.value[idx]!
      const nextCustomLabel = existing.customLabel || routeTabTitle
      const nextCustomIcon = existing.customIcon || routeTabIcon
      const nextLabel = nextCustomLabel || meta?.label || existing.label
      const nextIcon = nextCustomIcon || meta?.icon || existing.icon
      const nextComponent = componentName || existing.componentName
      if (
        existing.fullPath !== targetRoute.fullPath
        || existing.path !== targetRoute.path
        || existing.label !== nextLabel
        || existing.icon !== nextIcon
        || existing.customLabel !== nextCustomLabel
        || existing.customIcon !== nextCustomIcon
        || existing.componentName !== nextComponent
      ) {
        tabs.value = tabs.value.toSpliced(idx, 1, {
          ...existing,
          path: targetRoute.path,
          fullPath: targetRoute.fullPath,
          label: nextLabel,
          customLabel: nextCustomLabel,
          customIcon: nextCustomIcon,
          icon: nextIcon,
          componentName: nextComponent
        })
      }
      return
    }

    const nextTab: LayoutTabItem = {
      key,
      path: targetRoute.path,
      fullPath: targetRoute.fullPath,
      label: routeTabTitle || meta?.label || fallbackLabel,
      customLabel: routeTabTitle,
      customIcon: routeTabIcon,
      icon: routeTabIcon || meta?.icon,
      pinned: pinnedSet.has(key),
      componentName,
      instanceId: ++instanceCounter.value
    }
    tabs.value = insertSortedByPinned([...tabs.value, nextTab])
  }

  const activeTabKey = computed(() => isTracked(route) ? normalizeKey(route) : '')

  const displayTabs = computed<LayoutTabItem[]>(() =>
    tabs.value.map((tab) => {
      const meta = resolveMenuMeta(tab.key)
      return {
        ...tab,
        label: tab.customLabel || meta?.label || tab.label,
        icon: tab.customIcon || meta?.icon || tab.icon
      }
    })
  )

  const activeComponentName = computed(() => resolveLeafComponentName(route))

  const keepAliveInclude = computed<string[]>(() => {
    const names = new Set(tabs.value.map(t => t.componentName).filter((n): n is string => Boolean(n)))
    if (activeComponentName.value) names.add(activeComponentName.value)
    for (const entry of leavingComponents.value) names.add(entry.name)
    return [...names]
  })

  function scheduleEviction(removed: LayoutTabItem[], remainingTabs: LayoutTabItem[]) {
    if (!import.meta.client) return
    const activeNames = new Set(
      remainingTabs.map(t => t.componentName).filter((name): name is string => Boolean(name))
    )
    if (activeComponentName.value) activeNames.add(activeComponentName.value)
    const entries = [...new Set(
      removed
        .map(t => t.componentName)
        .filter((name): name is string => typeof name === 'string' && name.length > 0 && !activeNames.has(name))
    )].map(name => ({ id: ++leavingCounter.value, name }))
    if (!entries.length) return
    leavingComponents.value = [...leavingComponents.value, ...entries]
    const ids = new Set(entries.map(e => e.id))
    setTimeout(() => {
      leavingComponents.value = leavingComponents.value.filter(entry => !ids.has(entry.id))
    }, 300)
  }

  function getPageKey(pageRoute: RouteLocationNormalizedLoaded): string {
    if (!isTracked(pageRoute)) return pageRoute.fullPath
    const key = normalizeKey(pageRoute)
    const tab = tabs.value.find(item => item.key === key)
    return tab ? `${key}:${tab.instanceId}` : key
  }

  async function activateTab(key: string) {
    const target = tabs.value.find(item => item.key === key)
    if (!target || target.fullPath === route.fullPath) return
    await navigateTo(target.fullPath)
  }

  function refreshTab(key: string = activeTabKey.value) {
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const current = tabs.value[idx]!
    tabs.value = tabs.value.toSpliced(idx, 1, {
      ...current,
      instanceId: ++instanceCounter.value
    })
  }

  async function closeTab(key: string) {
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const target = tabs.value[idx]!
    if (target.pinned || tabs.value.length <= 1) return

    const wasActive = activeTabKey.value === key
    const fallbackList = tabs.value.filter(item => item.key !== key)
    if (wasActive) {
      const fallback = fallbackList[idx] ?? fallbackList[idx - 1] ?? fallbackList[0]
      if (fallback && fallback.fullPath !== route.fullPath) {
        await navigateTo(fallback.fullPath)
      }
    }
    const currentTarget = tabs.value.find(item => item.key === key)
    if (!currentTarget) return
    const remaining = tabs.value.filter(item => item.key !== key)
    scheduleEviction([currentTarget], remaining)
    tabs.value = remaining
  }

  async function closeOtherTabs(key: string = activeTabKey.value) {
    const wasActiveIncluded = tabs.value.some(item => item.key === key)
    const removed = tabs.value.filter(item => !item.pinned && item.key !== key)
    const nextList = tabs.value.filter(item => item.pinned || item.key === key)
    if (!nextList.length) return
    if (wasActiveIncluded && activeTabKey.value !== key) {
      const target = nextList.find(item => item.key === key) ?? nextList[0]
      if (target && target.fullPath !== route.fullPath) await navigateTo(target.fullPath)
    }
    const removedKeys = new Set(removed.map(t => t.key))
    const remaining = tabs.value.filter(item => !removedKeys.has(item.key))
    scheduleEviction(removed, remaining)
    tabs.value = remaining
  }

  async function closeRightTabs(key: string = activeTabKey.value) {
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const removed = tabs.value.filter((item, itemIdx) => itemIdx > idx && !item.pinned)
    const nextList = tabs.value.filter((item, itemIdx) => itemIdx <= idx || item.pinned)
    if (!nextList.some(item => item.key === activeTabKey.value)) {
      const target = nextList[idx] ?? nextList[nextList.length - 1]
      if (target && target.fullPath !== route.fullPath) await navigateTo(target.fullPath)
    }
    const removedKeys = new Set(removed.map(t => t.key))
    const remaining = tabs.value.filter(item => !removedKeys.has(item.key))
    scheduleEviction(removed, remaining)
    tabs.value = remaining
  }

  async function closeLeftTabs(key: string = activeTabKey.value) {
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const removed = tabs.value.filter((item, itemIdx) => itemIdx < idx && !item.pinned)
    const nextList = tabs.value.filter((item, itemIdx) => itemIdx >= idx || item.pinned)
    if (!nextList.some(item => item.key === activeTabKey.value)) {
      const target = nextList.find(item => item.key === key) ?? nextList[0]
      if (target && target.fullPath !== route.fullPath) await navigateTo(target.fullPath)
    }
    const removedKeys = new Set(removed.map(t => t.key))
    const remaining = tabs.value.filter(item => !removedKeys.has(item.key))
    scheduleEviction(removed, remaining)
    tabs.value = remaining
  }

  async function closeAllTabs() {
    const pinned = tabs.value.filter(item => item.pinned)
    const nextList = pinned.length ? pinned : tabs.value.slice(0, 1)
    const keepSet = new Set(nextList.map(item => item.key))
    const removed = tabs.value.filter(item => !keepSet.has(item.key))
    if (!nextList.some(item => item.key === activeTabKey.value) && nextList[0]) {
      if (nextList[0].fullPath !== route.fullPath) await navigateTo(nextList[0].fullPath)
    }
    const removedKeys = new Set(removed.map(t => t.key))
    const remaining = tabs.value.filter(item => !removedKeys.has(item.key))
    scheduleEviction(removed, remaining)
    tabs.value = remaining
  }

  function togglePinTab(key: string) {
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const target = tabs.value[idx]!
    const updated = tabs.value.toSpliced(idx, 1, { ...target, pinned: !target.pinned })
    tabs.value = insertSortedByPinned(updated)
  }

  function reorderTab(fromKey: string, toKey: string) {
    if (fromKey === toKey) return
    const fromIdx = tabs.value.findIndex(item => item.key === fromKey)
    const toIdx = tabs.value.findIndex(item => item.key === toKey)
    if (fromIdx === -1 || toIdx === -1) return
    const fromTab = tabs.value[fromIdx]!
    const toTab = tabs.value[toIdx]!
    if (Boolean(fromTab.pinned) !== Boolean(toTab.pinned)) return
    const copy = [...tabs.value]
    const [moved] = copy.splice(fromIdx, 1)
    if (!moved) return
    copy.splice(toIdx, 0, moved)
    tabs.value = copy
  }

  function setTabMeta(meta: { label?: string, icon?: string, dirty?: boolean }, key: string = activeTabKey.value) {
    if (!key) return
    const idx = tabs.value.findIndex(item => item.key === key)
    if (idx === -1) return
    const current = tabs.value[idx]!
    const nextCustomLabel = meta.label ?? current.customLabel
    const nextCustomIcon = meta.icon ?? current.customIcon
    const nextLabel = nextCustomLabel || current.label
    const nextIcon = nextCustomIcon || current.icon
    const nextDirty = meta.dirty !== undefined ? meta.dirty : current.dirty
    if (
      current.customLabel === nextCustomLabel
      && current.customIcon === nextCustomIcon
      && current.label === nextLabel
      && current.icon === nextIcon
      && current.dirty === nextDirty
    ) return
    tabs.value = tabs.value.toSpliced(idx, 1, {
      ...current,
      customLabel: nextCustomLabel,
      customIcon: nextCustomIcon,
      label: nextLabel,
      icon: nextIcon,
      dirty: nextDirty
    })
  }

  function setTabDirty(dirty: boolean, key: string = activeTabKey.value) {
    setTabMeta({ dirty }, key)
  }

  function saveToStorage() {
    if (!import.meta.client || !hydrated.value) return
    try {
      const serializable = tabs.value.map(({ key, path, fullPath, label, customLabel, customIcon, icon, pinned }) => ({
        key,
        path,
        fullPath,
        label,
        customLabel,
        customIcon,
        icon,
        pinned
      }))
      window.sessionStorage.setItem(storageKey, JSON.stringify(serializable))
    } catch {
      // Ignore storage failures.
    }
  }

  function restoreFromStorage() {
    if (!import.meta.client || hydrated.value) return
    hydrated.value = true
    try {
      const raw = window.sessionStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Array<Partial<LayoutTabItem>>
        if (Array.isArray(parsed) && parsed.length) {
          const restored: LayoutTabItem[] = []
          const seen = new Set<string>()
          for (const item of parsed) {
            if (typeof item.key !== 'string' || !item.key || seen.has(item.key)) continue
            seen.add(item.key)
            restored.push({
              key: item.key,
              path: typeof item.path === 'string' ? item.path : item.key,
              fullPath: typeof item.fullPath === 'string' ? item.fullPath : item.key,
              label: typeof item.label === 'string' ? item.label : item.key,
              customLabel: typeof item.customLabel === 'string' ? item.customLabel : undefined,
              customIcon: typeof item.customIcon === 'string' ? item.customIcon : undefined,
              icon: typeof item.icon === 'string' ? item.icon : undefined,
              pinned: Boolean(item.pinned || pinnedSet.has(item.key)),
              instanceId: ++instanceCounter.value
            })
          }
          if (restored.length) {
            tabs.value = insertSortedByPinned(restored)
          }
        }
      }
    } catch {
      // Ignore invalid stored tabs.
    }

    for (const pinnedPath of options.pinnedPaths ?? []) {
      if (!tabs.value.some(t => t.key === pinnedPath)) {
        const meta = resolveMenuMeta(pinnedPath)
        tabs.value = insertSortedByPinned([
          ...tabs.value,
          {
            key: pinnedPath,
            path: pinnedPath,
            fullPath: pinnedPath,
            label: meta?.label || (pinnedPath === '/' ? text('工作台', 'Overview') : pinnedPath),
            icon: meta?.icon || (pinnedPath === '/' ? 'i-lucide-layout-dashboard' : undefined),
            pinned: true,
            instanceId: ++instanceCounter.value
          }
        ])
      }
    }

    ensureTab(route)
  }

  ensureTab(route)

  onMounted(() => {
    restoreFromStorage()
  })

  watch(
    () => route.fullPath,
    () => {
      ensureTab(route)
    },
    { flush: 'sync' }
  )

  watch(tabs, saveToStorage, { deep: true })

  return {
    tabs,
    displayTabs,
    activeTabKey,
    keepAliveInclude,
    ensureTab,
    getPageKey,
    activateTab,
    refreshTab,
    closeTab,
    closeOtherTabs,
    closeLeftTabs,
    closeRightTabs,
    closeAllTabs,
    togglePinTab,
    reorderTab,
    setTabMeta,
    setTabDirty
  }
}
