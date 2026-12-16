import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { QueryMetadata } from '#v/infra/contracts'
import type {
  AccessComponent,
  AccessContext,
  AccessLayer,
  AccessMenuTreeNode,
  AccessRuleLayer
} from './engine'

type AccessApiCatalogueItem = AccessContext['catalogue']['apis'][number]
type AccessTableCatalogueItem = AccessContext['catalogue']['tables'][number]

export type AccessBadgeColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'

export interface AccessContentNavItem {
  [key: string]: any
  title: string
  path: string
  icon?: string
  badge?: string
  defaultOpen?: boolean
  active?: boolean
  onClick?: () => void
  children?: AccessContentNavItem[]
}

export const ACCESS_SYSTEM_TABLE_KEYS = new Set(['users', 'departments', 'roles', 'policies', 'policy-bindings'])

export function methodColor(method: string): AccessBadgeColor {
  if (method === 'GET') return 'info'
  if (method === 'POST') return 'success'
  if (method === 'PUT' || method === 'PATCH') return 'warning'
  if (method === 'DELETE') return 'error'
  return 'neutral'
}

export function highlightParts(value: string, query: string): Array<{ text: string, match: boolean }> {
  const needle = query.trim()
  if (!needle || !value) return [{ text: value, match: false }]
  const lowerValue = value.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  const parts: Array<{ text: string, match: boolean }> = []
  let cursor = 0
  let idx = lowerValue.indexOf(lowerNeedle, cursor)
  while (idx !== -1) {
    if (idx > cursor) parts.push({ text: value.slice(cursor, idx), match: false })
    parts.push({ text: value.slice(idx, idx + needle.length), match: true })
    cursor = idx + needle.length
    idx = lowerValue.indexOf(lowerNeedle, cursor)
  }
  if (cursor < value.length) parts.push({ text: value.slice(cursor), match: false })
  return parts
}

export function makeField(
  key: string,
  type: QueryMetadata['fields'][number]['type'],
  operators: string[],
  sortable = true
): QueryMetadata['fields'][number] {
  return {
    key,
    type,
    nullable: false,
    operators,
    aggregates: [],
    readable: true,
    filterable: true,
    sortable,
    aggregatable: false,
    groupable: false
  }
}

export function makeMetadata(fields: QueryMetadata['fields']): QueryMetadata {
  return {
    fields,
    relations: [],
    paginationModes: ['offset'],
    maxPageSize: 100
  }
}

export function toggleIdInList(listRef: Ref<number[]>, id: number) {
  listRef.value = listRef.value.includes(id)
    ? listRef.value.filter(x => x !== id)
    : [...listRef.value, id]
}

export interface AccessMenuTreeItem<C extends AccessComponent = AccessComponent> {
  node: AccessMenuTreeNode
  components: C[]
  children: AccessMenuTreeItem<C>[]
}

export function useAccessMenuTree<C extends AccessComponent = AccessComponent>(opts: {
  menuTree: ComputedRef<AccessMenuTreeNode[]>
  menus: ComputedRef<Array<{ path: string, key: string }>>
  components: ComputedRef<C[]>
  extraSearching?: ComputedRef<boolean>
  matchComponent?: (comp: C) => boolean
  matchMenuNode?: (node: AccessMenuTreeNode) => boolean
  searchMatchMode?: 'query-or-parent' | 'always-query'
}) {
  const menuSearch = ref('')
  const expandedMenuIds = ref<number[]>([])

  function collectExpandableMenuIds(nodes: AccessMenuTreeNode[]): number[] {
    const ids: number[] = []
    const walk = (list: AccessMenuTreeNode[]) => {
      for (const node of list) {
        const hasComps = opts.components.value.some(c => c.menuKey === node.path || c.menuKey === node.key)
        if (node.children?.length || hasComps) ids.push(node.id)
        if (node.children?.length) walk(node.children)
      }
    }
    walk(nodes)
    return ids
  }

  const isMenuSearching = computed(() => Boolean(menuSearch.value.trim() || opts.extraSearching?.value))

  function componentsForMenu(node: AccessMenuTreeNode, applySearch = true): C[] {
    const q = applySearch ? menuSearch.value.trim().toLowerCase() : ''
    return opts.components.value.filter((c) => {
      if (c.menuKey !== node.path && c.menuKey !== node.key) return false
      if (opts.matchComponent && !opts.matchComponent(c)) return false
      if (!q) return true
      return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.kind.toLowerCase().includes(q)
    })
  }

  const orphanComponents = computed(() => {
    const menuKeys = new Set(opts.menus.value.flatMap(m => [m.path, m.key]))
    const q = menuSearch.value.trim().toLowerCase()
    return opts.components.value.filter((c) => {
      if (c.menuKey && menuKeys.has(c.menuKey)) return false
      if (opts.matchComponent && !opts.matchComponent(c)) return false
      if (!q) return true
      return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q)
    })
  })

  const menuExpandMeta = computed(() => {
    const expandedSet = new Set(expandedMenuIds.value)
    const allExpandableIds: number[] = []
    const leafComponentMenuIds = new Set<number>()
    const componentBranchSet = new Set<number>()
    let hasVisibleExpandedComponent = false
    let hasVisibleExpandedAny = false

    const walk = (list: AccessMenuTreeNode[], ancestors: number[], ancestorsExpanded: boolean) => {
      for (const node of list) {
        const hasChildren = Boolean(node.children?.length)
        const hasComponents = opts.components.value.some(c => c.menuKey === node.path || c.menuKey === node.key)
        const isExpanded = expandedSet.has(node.id)
        const nextAncestors = [...ancestors, node.id]

        if (hasChildren || hasComponents) {
          allExpandableIds.push(node.id)
          if (ancestorsExpanded && isExpanded) hasVisibleExpandedAny = true
        }
        if (hasComponents) {
          for (const id of nextAncestors) componentBranchSet.add(id)
          if (!hasChildren) {
            leafComponentMenuIds.add(node.id)
            if (ancestorsExpanded && isExpanded) hasVisibleExpandedComponent = true
          }
        }
        if (hasChildren) walk(node.children!, nextAncestors, ancestorsExpanded && isExpanded)
      }
    }

    walk(opts.menuTree.value, [], true)
    const componentBranchIds = [...componentBranchSet]
    return {
      allExpandableIds,
      leafComponentMenuIds,
      componentBranchIds,
      hasVisibleExpandedComponent,
      hasVisibleExpandedAny,
      allExpanded: allExpandableIds.length > 0 && allExpandableIds.every(id => expandedSet.has(id)),
      allComponentsExpanded: componentBranchIds.length > 0 && componentBranchIds.every(id => expandedSet.has(id))
    }
  })

  const filteredMenuTree = computed<Array<AccessMenuTreeItem<C>>>(() => {
    const q = menuSearch.value.trim().toLowerCase()
    const build = (nodes: AccessMenuTreeNode[]): Array<AccessMenuTreeItem<C>> => {
      const out: Array<AccessMenuTreeItem<C>> = []
      for (const node of nodes) {
        const children = build(node.children ?? [])
        const matchesQuery = !q
          || node.name.toLowerCase().includes(q)
          || node.path.toLowerCase().includes(q)
          || node.key.toLowerCase().includes(q)
        const matchesFilter = !opts.matchMenuNode || opts.matchMenuNode(node)
        const comps = opts.searchMatchMode === 'query-or-parent' && matchesQuery
          ? componentsForMenu(node, false)
          : componentsForMenu(node, true)
        if ((matchesQuery && matchesFilter) || children.length > 0 || comps.length > 0) {
          out.push({ node, components: comps, children })
        }
      }
      return out
    }
    return build(opts.menuTree.value)
  })

  return {
    menuSearch,
    expandedMenuIds,
    isMenuSearching,
    collectExpandableMenuIds,
    componentsForMenu,
    orphanComponents,
    menuExpandMeta,
    filteredMenuTree,
    toggleMenuExpand: (id: number) => toggleIdInList(expandedMenuIds, id),
    expandComponentsOnly: () => {
      expandedMenuIds.value = [...new Set([...expandedMenuIds.value, ...menuExpandMeta.value.componentBranchIds])]
    },
    collapseComponentsOnly: () => {
      const leafIds = menuExpandMeta.value.leafComponentMenuIds
      expandedMenuIds.value = expandedMenuIds.value.filter(id => !leafIds.has(id))
    },
    expandAllMenus: () => {
      expandedMenuIds.value = [...menuExpandMeta.value.allExpandableIds]
    },
    collapseAllMenus: () => {
      expandedMenuIds.value = []
    }
  }
}

export function useAccessTableCatalog(opts: {
  tables: ComputedRef<AccessTableCatalogueItem[]>
  apis: ComputedRef<AccessApiCatalogueItem[]>
  initialSelectedId?: number
  specialApiMatch?: (title: string, key: string, q: string) => boolean
  getTableNavExtra?: (tbl: AccessTableCatalogueItem) => Record<string, unknown>
  getSpecialNavExtra?: (id: -1 | -2) => Record<string, unknown>
}) {
  const { text } = useLibraryLocale()
  const selectedTableId = ref<number>(opts.initialSelectedId ?? 1)
  const tableSearch = ref('')

  const filteredTables = computed(() => {
    const q = tableSearch.value.trim().toLowerCase()
    if (!q) return opts.tables.value
    return opts.tables.value.filter(t => t.label.toLowerCase().includes(q) || t.key.toLowerCase().includes(q))
  })

  const tableGroups = computed(() => [
    {
      key: 'system',
      label: text('系统与组织', 'System & org'),
      items: filteredTables.value.filter(t => ACCESS_SYSTEM_TABLE_KEYS.has(t.key))
    },
    {
      key: 'business',
      label: text('业务与审计', 'Business & audit'),
      items: filteredTables.value.filter(t => !ACCESS_SYSTEM_TABLE_KEYS.has(t.key))
    }
  ].filter(g => g.items.length > 0))

  const activeTable = computed(() =>
    selectedTableId.value > 0
      ? (opts.tables.value.find(t => t.id === selectedTableId.value) ?? opts.tables.value[0])
      : undefined
  )

  const specialApiGroups = computed(() => {
    const q = tableSearch.value.trim().toLowerCase()
    const items = [
      { id: -1 as const, title: text('通用独立接口', 'Standalone APIs'), tableKey: 'standalone' },
      { id: -2 as const, title: text('跨资源聚合接口', 'Multi-table APIs'), tableKey: 'multi-table' }
    ]
    if (!q) return items
    return items.filter(item =>
      opts.specialApiMatch
        ? opts.specialApiMatch(item.title, item.tableKey, q)
        : (item.title.toLowerCase().includes(q) || item.tableKey.includes(q))
    )
  })

  const tableContentNav = computed<AccessContentNavItem[]>(() => [
    ...tableGroups.value.map(group => ({
      title: group.label,
      path: `group-${group.key}`,
      defaultOpen: true,
      children: group.items.map(tbl => ({
        title: tbl.label,
        path: '',
        ...(opts.getTableNavExtra ? opts.getTableNavExtra(tbl) : {}),
        active: selectedTableId.value === tbl.id,
        onClick: () => {
          selectedTableId.value = tbl.id
        }
      }))
    })),
    ...(specialApiGroups.value.length
      ? [{
          title: text('接口专项', 'API directory'),
          path: 'group-api-directory',
          defaultOpen: true,
          children: specialApiGroups.value.map(item => ({
            title: item.title,
            path: '',
            ...(opts.getSpecialNavExtra ? opts.getSpecialNavExtra(item.id) : {}),
            active: selectedTableId.value === item.id,
            onClick: () => {
              selectedTableId.value = item.id
            }
          }))
        }]
      : [])
  ])

  const tableSelectItems = computed(() => [
    ...opts.tables.value.map(t => ({
      label: `${t.label} (${t.key})`,
      value: t.id
    })),
    { label: text('通用独立接口 (standalone)', 'Standalone APIs'), value: -1 },
    { label: text('跨资源聚合接口 (multi-table)', 'Multi-table APIs'), value: -2 }
  ])

  return {
    selectedTableId,
    tableSearch,
    filteredTables,
    tableGroups,
    activeTable,
    tableContentNav,
    tableSelectItems,
    tableLabelById: computed(() => new Map(opts.tables.value.map(t => [t.id, t.label]))),
    standaloneApis: computed(() => opts.apis.value.filter(a => a.tableIds.length === 0)),
    multiTableApis: computed(() => opts.apis.value.filter(a => a.tableIds.length > 1))
  }
}

export function useAccessTargetOptions<TLayer extends AccessLayer>(opts: {
  context: ComputedRef<AccessContext | undefined>
  roleOptions: ComputedRef<Array<{ label: string, value: number }>>
  resourceType: ComputedRef<TLayer>
  resourceId: ComputedRef<number>
  includeRow?: boolean
}) {
  const { text } = useLibraryLocale()

  const layerOptions = computed<Array<{ label: string, value: TLayer }>>(() => {
    const items: Array<{ label: string, value: AccessLayer }> = [
      { label: text('接口权限', 'API'), value: 'api' },
      { label: text('表权限', 'Table'), value: 'table' },
      { label: text('列权限', 'Column'), value: 'column' },
      ...(opts.includeRow ? [{ label: text('行范围', 'Row'), value: 'row' as const }] : []),
      { label: text('菜单权限', 'Menu'), value: 'menu' },
      { label: text('组件权限', 'Component'), value: 'component' },
      { label: text('角色委派', 'Role delegation'), value: 'role' },
      { label: text('部门委派', 'Department delegation'), value: 'department' },
      { label: text('成员委派', 'Member delegation'), value: 'user' }
    ]
    return items as Array<{ label: string, value: TLayer }>
  })

  const availableActions = computed(() => {
    const t = opts.resourceType.value
    if (t === 'role') return ['assign', 'grant']
    if (t === 'department') {
      return opts.resourceId.value === 0
        ? ['grant_all', 'grant_managed', 'grant_own_tree']
        : ['grant', 'grant_tree']
    }
    if (t === 'user') {
      return opts.resourceId.value === 0
        ? ['grant_all', 'grant_managed', 'grant_own_tree']
        : ['grant']
    }
    if (t === 'api') return ['invoke']
    if (t === 'menu' || t === 'component') return ['view']
    if (t === 'column') return ['view', 'create', 'edit']
    if (t === 'table') return ['view', 'create', 'edit', 'delete', 'export', 'inspect_permissions']
    return ['view', 'create', 'edit', 'delete']
  })

  return {
    layerOptions,
    availableActions,
    apiOptions: computed(() => (opts.context.value?.catalogue.apis ?? []).map(a => ({
      label: `${a.method} ${a.key}`,
      value: a.id
    }))),
    roleTargetOptions: computed(() => [
      { label: text('全部角色（通配）', 'All roles (wildcard)'), value: 0 },
      ...opts.roleOptions.value
    ]),
    departmentTargetOptions: computed(() => [
      { label: text('动态范围（全部 / 所辖 / 本部门）', 'Dynamic scope (all / managed / own)'), value: 0 },
      ...(opts.context.value?.departments ?? []).map(d => ({ label: d.name, value: d.id }))
    ]),
    userTargetOptions: computed(() => [
      { label: text('动态范围（全部 / 所辖 / 本部门）', 'Dynamic scope (all / managed / own)'), value: 0 },
      ...(opts.context.value?.users ?? []).map(u => ({ label: `${u.nickname} · ${u.username}`, value: u.id }))
    ]),
    tableFields: (tableId: number) => opts.context.value?.catalogue.tables.find(t => t.id === tableId)?.fields ?? []
  }
}

export function filterAccessTree<T extends { children?: T[] }>(
  nodes: T[],
  matchesSelf: (node: T) => boolean
): T[] {
  const out: T[] = []
  for (const node of nodes) {
    const matchedChildren = node.children?.length ? filterAccessTree(node.children, matchesSelf) : []
    if (matchesSelf(node) || matchedChildren.length) {
      out.push({
        ...node,
        children: matchedChildren.length ? matchedChildren : (matchesSelf(node) ? node.children : (Array.isArray(node.children) ? [] : undefined))
      })
    }
  }
  return out
}

export type { AccessRuleLayer }
