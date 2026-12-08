<script setup lang="ts">
import { h } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { NavigationMenuItem, TableColumn } from '@nuxt/ui'
import UBadge from '@nuxt/ui/components/Badge.vue'
import UIcon from '@nuxt/ui/components/Icon.vue'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import ProScrollArea from '#v/components/ScrollArea.vue'
import type { Filter, QueryMetadata, QueryRequest, ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import type { ResourceCardView } from '#v/types'
import { accessPolicyDotClass } from '../../utils/accessPolicyColor'
import type {
  AccessCapabilities,
  AccessComponent,
  AccessContext,
  AccessMatchedGrant,
  AccessMenuTreeNode,
  AccessPolicy,
  AccessPolicyBinding,
  AccessPolicySourceRef,
  AccessPreview,
  AccessPreviewTableColumn,
  AccessPreviewTableSummary,
  AccessPreviewTargetType
} from '../../../shared/access'

interface MenuPreviewNode {
  node: AccessMenuTreeNode
  components: (AccessComponent & { allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] })[]
  children: MenuPreviewNode[]
}

const props = defineProps<{
  targetType: AccessPreviewTargetType
  targetId: number
  context?: AccessContext
  capabilities: AccessCapabilities
  actionLabel: (action: string) => string
  subjectName: (p: Pick<AccessPolicyBinding, 'subjectType' | 'subjectId'>) => string
  fetchPreview: (targetType: AccessPreviewTargetType, targetId: number, resource: string) => Promise<AccessPreview>
  initialResourceId?: number
  hideHeaderCard?: boolean
  flush?: boolean
  refreshKey?: number | string
  highlightedPolicyId?: number | null
  selectedPolicyId?: number | null
}>()

const emit = defineEmits<{
  'impersonate': [payload: { userId: number, resourceKey: string }]
  'editPolicy': [policy: AccessPolicy]
  'update:selectedPolicyId': [policyId: number | null]
}>()

const { text } = useLibraryLocale()

const [DefineMenuPreviewNode, ReuseMenuPreviewNode] = createReusableTemplate<{ item: MenuPreviewNode }>()
const [DefineHighlight, ReuseHighlight] = createReusableTemplate<{ value: string, query: string }>()
const [DefinePolicyPill, ReusePolicyPill] = createReusableTemplate<{ policyId?: number, policyName?: string, effect?: 'allow' | 'deny' }>()
const [DefinePolicyPillList, ReusePolicyPillList] = createReusableTemplate<{ sources: AccessPolicySourceRef[], matched?: AccessMatchedGrant }>()

const internalSelectedPolicyId = ref<number | null>(null)
const activePolicyFilterId = computed<number | null>({
  get: () => props.selectedPolicyId !== undefined ? props.selectedPolicyId : internalSelectedPolicyId.value,
  set: (value) => {
    internalSelectedPolicyId.value = value
    emit('update:selectedPolicyId', value)
  }
})

function togglePolicyFilter(policyId?: number) {
  if (!policyId) return
  activePolicyFilterId.value = activePolicyFilterId.value === policyId ? null : policyId
}

function highlightParts(value: string, query: string): Array<{ text: string, match: boolean }> {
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

const resourceId = ref(props.initialResourceId || props.context?.catalogue.tables[0]?.id || 1)
const detailTab = ref<'tables' | 'menus' | 'apis' | 'delegation' | 'policies'>('tables')

const previewTableRef = useTemplateRef<{ refresh: (reload?: boolean) => Promise<void> }>('previewTableRef')
const onlyGrantedTables = ref(true)
const expandedSubTab = ref<Record<number, 'columns' | 'rows' | 'apis'>>({})

const menuSearch = ref('')
const menuOnlyVisible = ref(false)
const expandedMenuIds = ref<number[]>([])

const apiSearch = ref('')
const apiScopeFilter = ref<'all' | 'single' | 'multi' | 'standalone'>('all')
const onlyAllowedApis = ref(true)

const preview = shallowRef<AccessPreview>()
const loading = ref(false)
const error = ref('')
let generation = 0

watch(() => props.initialResourceId, (next) => {
  if (next && next !== resourceId.value) {
    resourceId.value = next
  }
})

const tableItems = computed(() =>
  (props.context?.catalogue.tables ?? []).map(t => ({
    label: `${t.label} (${t.key})`,
    value: t.id
  }))
)

const activeTable = computed(() =>
  props.context?.catalogue.tables.find(t => t.id === resourceId.value) ?? props.context?.catalogue.tables[0]
)

async function loadPreview() {
  if (!props.capabilities.preview.view || !props.targetId || !activeTable.value) return
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const res = await props.fetchPreview(props.targetType, props.targetId, activeTable.value.key)
    if (current === generation) preview.value = res
  } catch (cause) {
    if (current === generation) error.value = (cause as Error).message
  } finally {
    if (current === generation) loading.value = false
  }
}

watch(
  [() => props.targetType, () => props.targetId],
  () => {
    internalSelectedPolicyId.value = null
  }
)

watch(
  [() => props.targetType, () => props.targetId, () => activeTable.value?.key, () => props.capabilities.preview.view, () => props.refreshKey],
  () => {
    void loadPreview()
  },
  { immediate: true }
)

function collectExpandableMenuIds(nodes: AccessMenuTreeNode[]): number[] {
  const ids: number[] = []
  const walk = (list: AccessMenuTreeNode[]) => {
    for (const node of list) {
      const hasComps = globalComponents.value.some(c => c.menuKey === node.path || c.menuKey === node.key)
      if (node.children?.length || hasComps) ids.push(node.id)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(nodes)
  return ids
}

watch(() => preview.value?.menuTree, (tree) => {
  if (tree && !expandedMenuIds.value.length) {
    expandedMenuIds.value = collectExpandableMenuIds(tree)
  }
}, { immediate: true })

const tableActionOrder = ['view', 'create', 'edit', 'delete', 'export'] as const

function shortActionLabel(act: string) {
  if (act === 'view') return text('查', 'V')
  if (act === 'create') return text('增', 'C')
  if (act === 'edit') return text('改', 'E')
  if (act === 'delete') return text('删', 'D')
  if (act === 'export') return text('导', 'X')
  return props.actionLabel(act)
}

const allTablesSummary = computed<AccessPreviewTableSummary[]>(() => preview.value?.tablesSummary ?? [])
const grantedTablesCount = computed(() => allTablesSummary.value.filter(t => t.hasAccess).length)

const activePolicyFilterName = computed(() => {
  const pid = activePolicyFilterId.value
  if (!pid) return ''
  const matched = preview.value?.matchedPolicies.find(p => p.id === pid)
  if (matched) return matched.name
  for (const t of allTablesSummary.value) {
    const src = t.sourcePolicies?.find(p => p.id === pid)
    if (src) return src.name
  }
  const apiMatch = (preview.value?.allApis ?? []).find(a => a.matched?.policyId === pid)?.matched
  if (apiMatch) return apiMatch.policyName
  for (const api of preview.value?.allApis ?? []) {
    const src = api.sourcePolicies?.find(p => p.id === pid)
    if (src) return src.name
  }
  const menuMatch = (preview.value?.menus ?? []).find(m => m.matched?.policyId === pid)?.matched
  if (menuMatch) return menuMatch.policyName
  for (const menu of preview.value?.menus ?? []) {
    const src = menu.sourcePolicies?.find(p => p.id === pid)
    if (src) return src.name
  }
  for (const comp of globalComponents.value) {
    if (comp.matched?.policyId === pid) return comp.matched.policyName
    const src = comp.sourcePolicies?.find(p => p.id === pid)
    if (src) return src.name
  }
  return `#${pid}`
})

interface PolicySourcedItem {
  matched?: AccessMatchedGrant
  sourcePolicies?: AccessPolicySourceRef[]
}

function itemPolicySources(item: PolicySourcedItem): AccessPolicySourceRef[] {
  if (item.sourcePolicies?.length) return item.sourcePolicies
  if (item.matched?.policyId && item.matched?.policyName) {
    return [{ id: item.matched.policyId, name: item.matched.policyName }]
  }
  return []
}

function itemMatchesPolicy(item: PolicySourcedItem, pid?: number | null): boolean {
  if (!pid) return true
  return itemPolicySources(item).some(p => p.id === pid)
}

function tableHighlightState(table: AccessPreviewTableSummary): 'hit' | 'dim' | undefined {
  const pid = props.highlightedPolicyId
  if (!pid) return undefined
  return table.sourcePolicies?.some(p => p.id === pid) ? 'hit' : 'dim'
}

function actionTooltipText(table: AccessPreviewTableSummary, act: string) {
  const granted = table.actions[act]
  const src = table.actionSources?.[act]
  const label = props.actionLabel(act)
  if (src?.policyName) {
    const verb = src.effect === 'deny' ? text('拒绝覆盖', 'Denied by') : text('来自', 'From')
    const prio = src.priority !== undefined ? ` (${text('优先级', 'P')}${src.priority})` : ''
    return `${label} · ${verb}「${src.policyName}」${prio}`
  }
  return granted ? label : `${label} · ${text('未授权', 'Not granted')}`
}

function matchesLocalFilter(row: Record<string, any>, filter?: Filter): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matchesLocalFilter(row, f))
  if ('or' in filter) return filter.or.some(f => matchesLocalFilter(row, f))
  if ('not' in filter) return !matchesLocalFilter(row, filter.not)
  if (!('field' in filter)) return true
  const val = row[filter.field]
  const fv = 'value' in filter ? filter.value : undefined
  if (filter.op === 'eq') return val === fv
  if (filter.op === 'ne') return val !== fv
  if (filter.op === 'gt') return Number(val) > Number(fv)
  if (filter.op === 'gte') return Number(val) >= Number(fv)
  if (filter.op === 'lt') return Number(val) < Number(fv)
  if (filter.op === 'lte') return Number(val) <= Number(fv)
  if (filter.op === 'in') return Array.isArray(fv) && fv.includes(val)
  if (filter.op === 'not_in') return Array.isArray(fv) && !fv.includes(val)
  if (filter.op === 'contains') return String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'not_contains') return !String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'starts_with') return String(val ?? '').toLowerCase().startsWith(String(fv ?? '').toLowerCase())
  if (filter.op === 'ends_with') return String(val ?? '').toLowerCase().endsWith(String(fv ?? '').toLowerCase())
  return true
}

function makeField(key: string, type: QueryMetadata['fields'][number]['type'], operators: string[], sortable = true): QueryMetadata['fields'][number] {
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

const previewTableFilterChoices = computed(() => ({
  hasAccess: [
    { label: text('已授权', 'Granted'), value: true },
    { label: text('未授权', 'Denied'), value: false }
  ]
}))

const previewTablesSource: QuerySource<AccessPreviewTableSummary> = {
  query: async (req: QueryRequest) => {
    const pid = activePolicyFilterId.value
    let base = onlyGrantedTables.value && grantedTablesCount.value > 0
      ? allTablesSummary.value.filter(t => t.hasAccess)
      : allTablesSummary.value
    if (pid) {
      base = base.filter(t => t.sourcePolicies?.some(p => p.id === pid))
    }
    const list = req.filter ? base.filter(t => matchesLocalFilter(t, req.filter)) : [...base]
    if (req.sort?.length) {
      list.sort((a, b) => {
        for (const s of req.sort!) {
          const av = (a as Record<string, any>)[s.field]
          const bv = (b as Record<string, any>)[s.field]
          if (av === bv) continue
          const cmp = av > bv ? 1 : -1
          return s.direction === 'desc' ? -cmp : cmp
        }
        return 0
      })
    }
    const page = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
    const size = req.page?.size ?? 20
    const start = (page - 1) * size
    const items = list.slice(start, start + size)
    return {
      items,
      total: req.includeTotal ? list.length : undefined,
      pageInfo: { hasMore: start + items.length < list.length, size, number: page }
    }
  },
  metadata: async () => ({
    fields: [
      makeField('label', 'string', ['contains', 'eq', 'ne', 'starts_with']),
      makeField('key', 'string', ['contains', 'eq', 'ne']),
      makeField('hasAccess', 'boolean', ['eq']),
      makeField('allowedColumnCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte']),
      makeField('rowRuleCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte']),
      makeField('allowedApiCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte'])
    ],
    relations: [],
    paginationModes: ['offset'],
    maxPageSize: 100
  }),
  permissions: async (): Promise<ResourcePermission> => {
    const colGrant = { view: true, create: false, edit: false, filter: true, sort: true, export: true }
    return {
      resource: 'access-preview-tables',
      controlled: false,
      rowControlled: false,
      actions: { view: true },
      columns: {
        label: colGrant,
        key: colGrant,
        hasAccess: colGrant,
        actions: colGrant,
        allowedColumnCount: colGrant,
        rowRuleCount: colGrant,
        allowedApiCount: colGrant
      }
    }
  }
}

watch([allTablesSummary, onlyGrantedTables, activePolicyFilterId], () => {
  void previewTableRef.value?.refresh()
})

function activeExpandedSubTab(tableId: number): 'columns' | 'rows' | 'apis' {
  return expandedSubTab.value[tableId] ?? 'columns'
}

function setExpandedSubTab(tableId: number, tab: 'columns' | 'rows' | 'apis') {
  expandedSubTab.value = { ...expandedSubTab.value, [tableId]: tab }
}

function expandedNavItems(table: AccessPreviewTableSummary): NavigationMenuItem[] {
  const current = activeExpandedSubTab(table.id)
  return [
    {
      label: `${text('列权限', 'Columns')} (${table.allowedColumnCount}/${table.totalColumnCount})`,
      icon: 'i-lucide-columns-3',
      active: current === 'columns',
      onSelect: () => {
        setExpandedSubTab(table.id, 'columns')
      }
    },
    {
      label: `${text('行范围', 'Rows')} (${table.rowRuleCount})`,
      icon: 'i-lucide-list-filter',
      active: current === 'rows',
      onSelect: () => {
        setExpandedSubTab(table.id, 'rows')
      }
    },
    {
      label: `${text('关联接口', 'APIs')} (${table.allowedApiCount}/${table.totalApiCount})`,
      icon: 'i-lucide-plug',
      active: current === 'apis',
      onSelect: () => {
        setExpandedSubTab(table.id, 'apis')
      }
    }
  ]
}

function expandedSectionMeta(table: AccessPreviewTableSummary) {
  const current = activeExpandedSubTab(table.id)
  if (current === 'columns') {
    return {
      title: `${table.label} · ${text('字段权限矩阵', 'Column permissions')}`,
      icon: 'i-lucide-columns-3'
    }
  }
  if (current === 'rows') {
    return {
      title: `${table.label} · ${text('行级数据范围', 'Row scope conditions')}`,
      icon: 'i-lucide-list-filter'
    }
  }
  return {
    title: `${table.label} · ${text('关联接口权限', 'Linked APIs')}`,
    icon: 'i-lucide-plug'
  }
}

const previewTableCardView = computed<ResourceCardView>(() => ({
  defaultLayout: 'cards',
  columns: 1,
  gap: 12,
  density: 'compact',
  titleField: 'label',
  statusField: null,
  fields: ['actions', 'allowedColumnCount', 'rowRuleCount', 'allowedApiCount'],
  fullWidthFields: ['actions']
}))

const previewTableColumns = computed<TableColumn<AccessPreviewTableSummary>[]>(() => [
  {
    accessorKey: 'label',
    header: text('资源表', 'Table'),
    size: 176,
    cell: ({ row }) => h('div', { class: 'flex items-center gap-2 py-0.5' }, [
      h('span', {
        class: `size-1.5 shrink-0 rounded-full ${row.original.hasAccess ? 'bg-success' : 'bg-dimmed/40'}`
      }),
      h('span', { class: 'truncate font-medium text-highlighted' }, row.original.label)
    ])
  },
  {
    accessorKey: 'actions',
    header: text('表权限', 'Actions'),
    size: 164,
    enableResizing: false,
    cell: ({ row }) => h('div', { class: 'flex items-center gap-1.5' }, tableActionOrder.map(act =>
      h('span', {
        class: `inline-flex size-5 shrink-0 items-center justify-center rounded text-[11px] ${row.original.actions[act] ? 'bg-success/12 font-medium text-success' : 'text-dimmed/40'}`
      }, row.original.actions[act] ? shortActionLabel(act) : '—')
    ))
  },
  {
    accessorKey: 'allowedColumnCount',
    header: text('列权限', 'Columns'),
    size: 92,
    meta: { class: { th: 'text-center', td: 'text-center tabular-nums text-toned' } },
    cell: ({ row }) => `${row.original.allowedColumnCount}/${row.original.totalColumnCount}`
  },
  {
    accessorKey: 'rowRuleCount',
    header: text('行范围', 'Row scope'),
    size: 96,
    meta: { class: { th: 'text-center', td: 'text-center' } },
    cell: ({ row }) => row.original.rowRuleCount
      ? h(UBadge, { label: text('行限', 'Row'), color: 'info', variant: 'subtle', size: 'xs' })
      : h('span', { class: 'text-dimmed/40' }, '—')
  },
  {
    accessorKey: 'allowedApiCount',
    header: text('关联接口', 'APIs'),
    size: 92,
    meta: { class: { th: 'text-center', td: 'text-center tabular-nums text-toned' } },
    cell: ({ row }) => `${row.original.allowedApiCount}/${row.original.totalApiCount}`
  }
])

const expandedFieldColumns = computed<TableColumn<AccessPreviewTableColumn>[]>(() => [
  {
    accessorKey: 'label',
    header: text('字段', 'Field'),
    cell: ({ row }) => h('div', { class: 'flex items-center gap-2' }, [
      h('span', { class: 'font-medium text-highlighted' }, row.original.label),
      h('span', { class: 'font-mono text-[11px] text-dimmed' }, row.original.key)
    ])
  },
  ...(['edit', 'create', 'view'] as const).map((cap): TableColumn<AccessPreviewTableColumn> => ({
    id: `cap-${cap}`,
    header: cap === 'edit' ? text('可编辑', 'Edit') : cap === 'create' ? text('可首次提交', 'Create') : text('可查看', 'View'),
    meta: { class: { th: 'w-20 px-2 text-center', td: 'w-20 px-2 text-center' } },
    cell: ({ row }) => h(UIcon, {
      name: row.original[cap] ? 'i-lucide-circle-check' : 'i-lucide-minus',
      class: `inline-block size-4 ${row.original[cap] ? 'text-success' : 'text-dimmed/40'}`
    })
  })),
  {
    id: 'source',
    header: text('来源策略', 'Source policy'),
    cell: ({ row }) => {
      const col = row.original
      if (!col.policyId || !col.policyName) return h('span', { class: 'text-xs text-dimmed/50' }, '—')
      const denied = col.effect === 'deny'
      const active = activePolicyFilterId.value === col.policyId
      return h('button', {
        type: 'button',
        class: `inline-flex max-w-44 cursor-pointer items-center gap-1.5 rounded border px-1.5 py-0.5 text-[11px] transition-colors ${
          denied
            ? 'border-error/35 bg-error/10 text-error'
            : active
              ? 'border-primary/50 bg-primary/10 text-primary'
              : 'border-default bg-muted/30 text-toned hover:border-accented'
        }`,
        onClick: () => togglePolicyFilter(col.policyId)
      }, [
        h('span', { class: `size-1.5 shrink-0 rounded-full ${denied ? 'bg-error' : accessPolicyDotClass(col.policyId)}` }),
        h('span', { class: 'truncate' }, denied ? `${text('拒绝', 'Deny')} · ${col.policyName}` : col.policyName)
      ])
    }
  }
])

const globalComponents = computed(() => preview.value?.allComponents ?? (preview.value?.components ?? []).map(c => ({ ...c, tableLabel: activeTable.value?.label })))
const allowedMenusCount = computed(() => (preview.value?.menus ?? []).filter(m => m.allowed).length)
const allowedCompsCount = computed(() => globalComponents.value.filter(c => c.allowed).length)

const isMenuSearching = computed(() => Boolean(menuSearch.value.trim() || activePolicyFilterId.value))

function componentsForMenu(node: AccessMenuTreeNode) {
  const q = menuSearch.value.trim().toLowerCase()
  const pid = activePolicyFilterId.value
  return globalComponents.value.filter((c) => {
    if (c.menuKey !== node.path && c.menuKey !== node.key) return false
    if (menuOnlyVisible.value && !c.allowed) return false
    if (pid && !itemMatchesPolicy(c, pid)) return false
    if (!q) return true
    return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.kind.toLowerCase().includes(q)
  })
}

const filteredMenuTree = computed<MenuPreviewNode[]>(() => {
  const q = menuSearch.value.trim().toLowerCase()
  const pid = activePolicyFilterId.value
  const build = (nodes: AccessMenuTreeNode[]): MenuPreviewNode[] => {
    const out: MenuPreviewNode[] = []
    for (const node of nodes) {
      const children = build(node.children ?? [])
      const comps = componentsForMenu(node)
      const matchesQuery = !q
        || node.name.toLowerCase().includes(q)
        || node.path.toLowerCase().includes(q)
        || node.key.toLowerCase().includes(q)
      const matchesVisibility = !menuOnlyVisible.value || Boolean(node.allowed)
      const matchesPolicy = !pid || itemMatchesPolicy(node, pid)
      if ((matchesQuery && matchesVisibility && matchesPolicy) || children.length > 0 || comps.length > 0) {
        out.push({ node, components: comps, children })
      }
    }
    return out
  }
  return build(preview.value?.menuTree ?? [])
})

const orphanComponents = computed(() => {
  const menuKeys = new Set((preview.value?.menus ?? []).flatMap(m => [m.path, m.key]))
  const q = menuSearch.value.trim().toLowerCase()
  const pid = activePolicyFilterId.value
  return globalComponents.value.filter((c) => {
    if (c.menuKey && menuKeys.has(c.menuKey)) return false
    if (menuOnlyVisible.value && !c.allowed) return false
    if (pid && !itemMatchesPolicy(c, pid)) return false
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
      const hasComponents = globalComponents.value.some(c => c.menuKey === node.path || c.menuKey === node.key)
      const isExpandable = hasChildren || hasComponents
      const isExpanded = expandedSet.has(node.id)
      const nextAncestors = [...ancestors, node.id]

      if (isExpandable) {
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

  walk(preview.value?.menuTree ?? [], [], true)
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

function toggleMenuExpand(id: number) {
  if (expandedMenuIds.value.includes(id)) expandedMenuIds.value = expandedMenuIds.value.filter(x => x !== id)
  else expandedMenuIds.value = [...expandedMenuIds.value, id]
}

function expandComponentsOnly() {
  expandedMenuIds.value = [...new Set([...expandedMenuIds.value, ...menuExpandMeta.value.componentBranchIds])]
}

function collapseComponentsOnly() {
  const leafIds = menuExpandMeta.value.leafComponentMenuIds
  expandedMenuIds.value = expandedMenuIds.value.filter(id => !leafIds.has(id))
}

function expandAllMenus() {
  expandedMenuIds.value = [...menuExpandMeta.value.allExpandableIds]
}

function collapseAllMenus() {
  expandedMenuIds.value = []
}

const globalApis = computed(() => preview.value?.allApis ?? [])
const allowedApisCount = computed(() => globalApis.value.filter(a => a.allowed).length)

const filteredApis = computed(() => {
  const q = apiSearch.value.trim().toLowerCase()
  const pid = activePolicyFilterId.value
  let base = onlyAllowedApis.value && allowedApisCount.value > 0
    ? globalApis.value.filter(a => a.allowed)
    : globalApis.value
  if (pid) {
    base = base.filter(a => itemMatchesPolicy(a, pid))
  }
  return base.filter((a) => {
    if (apiScopeFilter.value === 'single' && a.tableIds.length !== 1) return false
    if (apiScopeFilter.value === 'multi' && a.tableIds.length <= 1) return false
    if (apiScopeFilter.value === 'standalone' && a.tableIds.length !== 0) return false
    if (!q) return true
    return a.key.toLowerCase().includes(q)
      || a.label.toLowerCase().includes(q)
      || a.pattern.toLowerCase().includes(q)
      || a.tableLabel.toLowerCase().includes(q)
  })
})

const matchedPolicyEntries = computed(() => {
  if (!preview.value) return []
  const bindingsByPolicy = new Map<number, AccessPolicyBinding[]>()
  for (const b of preview.value.matchedBindings) {
    bindingsByPolicy.set(b.policyId, [...(bindingsByPolicy.get(b.policyId) ?? []), b])
  }
  return preview.value.matchedPolicies.map(policy => ({
    policy,
    bindings: bindingsByPolicy.get(policy.id) ?? []
  }))
})

function methodColor(method: string) {
  if (method === 'GET') return 'info'
  if (method === 'POST') return 'success'
  if (method === 'PUT' || method === 'PATCH') return 'warning'
  if (method === 'DELETE') return 'error'
  return 'neutral'
}

const summaryStats = computed(() => {
  if (!preview.value) return []
  return [
    { label: text('数据表', 'Tables'), value: `${grantedTablesCount.value}/${allTablesSummary.value.length}`, icon: 'i-lucide-table-2' },
    { label: text('菜单', 'Menus'), value: `${allowedMenusCount.value}/${preview.value.menus.length}`, icon: 'i-lucide-panel-left' },
    { label: text('接口', 'APIs'), value: `${allowedApisCount.value}/${globalApis.value.length}`, icon: 'i-lucide-plug' },
    { label: text('组件', 'UI'), value: `${allowedCompsCount.value}/${globalComponents.value.length}`, icon: 'i-lucide-mouse-pointer-click' }
  ]
})

const delegationBadgeCount = computed(() => {
  const d = preview.value?.delegation
  if (!d) return 0
  const roleIds = new Set([...d.assignableRoles.map(r => r.id), ...d.grantableRoles.map(r => r.id)])
  const deptCount = d.grantableDepartments.length || d.departmentScopeLabels.length
  const userCount = d.specificUsers.length || (d.userScopeLabels.length ? d.grantableUserCount || d.userScopeLabels.length : 0)
  return roleIds.size + deptCount + userCount
})

const detailNavItems = computed<NavigationMenuItem[]>(() => {
  const items: NavigationMenuItem[] = [
    {
      label: text('数据表', 'Tables'),
      icon: 'i-lucide-table-2',
      badge: { label: String(grantedTablesCount.value), color: 'neutral', variant: 'subtle', size: 'xs' },
      active: detailTab.value === 'tables',
      onSelect: () => {
        detailTab.value = 'tables'
      }
    },
    {
      label: text('菜单与组件', 'Menus & UI'),
      icon: 'i-lucide-folder-tree',
      badge: { label: String(allowedMenusCount.value + allowedCompsCount.value), color: 'neutral', variant: 'subtle', size: 'xs' },
      active: detailTab.value === 'menus',
      onSelect: () => {
        detailTab.value = 'menus'
      }
    },
    {
      label: text('接口', 'APIs'),
      icon: 'i-lucide-plug',
      badge: { label: String(allowedApisCount.value), color: 'neutral', variant: 'subtle', size: 'xs' },
      active: detailTab.value === 'apis',
      onSelect: () => {
        detailTab.value = 'apis'
      }
    },
    {
      label: text('授权委派', 'Delegation'),
      icon: 'i-lucide-user-check',
      badge: { label: String(delegationBadgeCount.value), color: 'neutral', variant: 'subtle', size: 'xs' },
      active: detailTab.value === 'delegation',
      onSelect: () => {
        detailTab.value = 'delegation'
      }
    }
  ]
  if (props.targetType !== 'policy') {
    items.push({
      label: text('命中策略', 'Policies'),
      icon: 'i-lucide-shield-check',
      badge: { label: String(matchedPolicyEntries.value.length), color: 'neutral', variant: 'subtle', size: 'xs' },
      active: detailTab.value === 'policies',
      onSelect: () => {
        detailTab.value = 'policies'
      }
    })
  }
  return items
})

const targetTypeBadge = computed(() => ({
  user: text('成员', 'Member'),
  role: text('角色', 'Role'),
  department: text('部门', 'Dept'),
  policy: text('策略', 'Policy')
}[props.targetType]))

defineExpose({ refresh: loadPreview })
</script>

<template>
  <div :class="flush ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-default' : 'space-y-4'">
    <DefineHighlight v-slot="{ value, query }">
      <template v-for="(part, idx) in highlightParts(value, query)" :key="idx">
        <mark
          v-if="part.match"
          class="rounded-xs bg-warning/30 px-0.5 text-highlighted"
        >{{ part.text }}</mark>
        <template v-else>
          {{ part.text }}
        </template>
      </template>
    </DefineHighlight>

    <DefinePolicyPill v-slot="{ policyId, policyName, effect }">
      <button
        v-if="policyId && policyName"
        type="button"
        class="inline-flex max-w-28 cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] leading-4 transition-colors"
        :class="
          effect === 'deny'
            ? 'border-error/35 bg-error/10 text-error'
            : activePolicyFilterId === policyId || highlightedPolicyId === policyId
              ? 'border-primary/50 bg-primary/10 font-medium text-primary'
              : 'border-default bg-muted/35 text-toned hover:border-accented hover:text-highlighted'
        "
        :title="effect === 'deny' ? `${text('拒绝覆盖', 'Denied by')} · ${policyName}` : `${text('点击筛选策略', 'Click to filter')} · ${policyName}`"
        @click.stop="togglePolicyFilter(policyId)"
      >
        <span
          class="size-1.5 shrink-0 rounded-full"
          :class="effect === 'deny' ? 'bg-error' : accessPolicyDotClass(policyId)"
        />
        <span class="truncate">{{ effect === 'deny' ? `${text('拒', 'D')} · ${policyName}` : policyName }}</span>
      </button>
    </DefinePolicyPill>

    <DefinePolicyPillList v-slot="{ sources, matched }">
      <ReusePolicyPill
        v-for="src in sources.slice(0, 2)"
        :key="`src-${src.id}`"
        :policy-id="src.id"
        :policy-name="src.name"
        :effect="matched?.effect === 'deny' && src.id === matched.policyId ? 'deny' : undefined"
      />
      <UTooltip
        v-if="sources.length > 2"
        :text="sources.slice(2).map(s => s.name).join(' · ')"
      >
        <UBadge
          :label="`+${sources.length - 2}`"
          color="neutral"
          variant="subtle"
          size="xs"
          class="tabular-nums"
        />
      </UTooltip>
    </DefinePolicyPillList>

    <DefineMenuPreviewNode v-slot="{ item }">
      <div class="space-y-0.5">
        <div
          class="flex h-10 items-center justify-between gap-2.5 rounded-md px-2 transition-opacity duration-150 hover:bg-muted/20"
          :class="Boolean(highlightedPolicyId) && !itemMatchesPolicy(item.node, highlightedPolicyId) && 'opacity-40'"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <button
              v-if="item.children.length > 0 || item.components.length > 0"
              type="button"
              class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:bg-elevated"
              @click="toggleMenuExpand(item.node.id)"
            >
              <UIcon
                :name="(isMenuSearching || expandedMenuIds.includes(item.node.id)) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="size-3.5"
              />
            </button>
            <span
              v-else
              class="flex size-5 shrink-0 items-center justify-center"
            >
              <span class="size-1.5 rounded-full bg-accented" />
            </span>
            <div
              class="flex min-w-0 flex-1 items-center gap-2"
              :class="!item.node.allowed && 'opacity-45'"
            >
              <UBadge
                :label="item.node.type === 'catalog' ? text('目录', 'CAT') : text('菜单', 'MENU')"
                :color="item.node.allowed ? (item.node.type === 'catalog' ? 'neutral' : 'primary') : 'neutral'"
                variant="outline"
                size="xs"
                class="w-14 shrink-0 justify-center font-mono"
              />
              <UIcon
                v-if="item.node.icon"
                :name="item.node.icon"
                class="size-3.5 shrink-0 text-muted"
              />
              <span
                class="truncate text-xs"
                :class="item.node.allowed ? 'font-medium text-highlighted' : 'font-normal text-muted'"
              >
                <ReuseHighlight :value="item.node.name" :query="menuSearch" />
              </span>
              <span class="hidden truncate font-mono text-[11px] text-dimmed sm:inline">
                <ReuseHighlight :value="item.node.path || item.node.key" :query="menuSearch" />
              </span>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            <ReusePolicyPillList
              :sources="itemPolicySources(item.node)"
              :matched="item.node.matched"
            />
            <UBadge
              :label="item.node.allowed ? text('可见', 'Visible') : text('隐藏', 'Hidden')"
              :color="item.node.allowed ? 'success' : 'neutral'"
              variant="outline"
              size="xs"
              class="shrink-0"
            />
          </div>
        </div>

        <div
          v-if="(isMenuSearching || expandedMenuIds.includes(item.node.id)) && (item.children.length > 0 || item.components.length > 0)"
          class="ms-4 space-y-0.5 border-s border-default ps-3"
        >
          <ReuseMenuPreviewNode
            v-for="child in item.children"
            :key="child.node.id"
            :item="child"
          />
          <div
            v-for="comp in item.components"
            :key="`comp-${comp.id}`"
            class="flex h-10 items-center justify-between gap-2.5 rounded-md px-2 transition-opacity duration-150 hover:bg-muted/20"
            :class="Boolean(highlightedPolicyId) && !itemMatchesPolicy(comp, highlightedPolicyId) && 'opacity-40'"
          >
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <span class="size-5 shrink-0" />
              <div
                class="flex min-w-0 flex-1 items-center gap-2"
                :class="!comp.allowed && 'opacity-45'"
              >
                <UBadge
                  :label="comp.kind"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  class="w-14 shrink-0 justify-center font-mono"
                />
                <UIcon
                  name="i-lucide-mouse-pointer-click"
                  class="size-3.5 shrink-0 text-muted"
                />
                <span
                  class="truncate text-xs"
                  :class="comp.allowed ? 'font-medium text-highlighted' : 'font-normal text-muted'"
                >
                  <ReuseHighlight :value="comp.label" :query="menuSearch" />
                </span>
                <span class="hidden truncate font-mono text-[11px] text-dimmed sm:inline">
                  <ReuseHighlight :value="comp.key" :query="menuSearch" />
                </span>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <ReusePolicyPillList
                :sources="itemPolicySources(comp)"
                :matched="comp.matched"
              />
              <UBadge
                :label="comp.allowed ? text('可见', 'Visible') : text('隐藏', 'Hidden')"
                :color="comp.allowed ? 'success' : 'neutral'"
                variant="outline"
                size="xs"
                class="shrink-0"
              />
            </div>
          </div>
        </div>
      </div>
    </DefineMenuPreviewNode>

    <div
      v-if="!capabilities.preview.view"
      :class="flush && 'p-4'"
    >
      <UAlert
        color="neutral"
        variant="soft"
        icon="i-lucide-lock"
        :title="text('当前身份无权限预览能力（需 inspect_permissions）', 'Permission preview unavailable for current role')"
      />
    </div>

    <template v-else>
      <div
        v-if="!flush"
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs text-muted">{{ text('预览资源表', 'Table') }}</span>
          <USelectMenu
            v-model="resourceId"
            :items="tableItems"
            value-key="value"
            icon="i-lucide-table-2"
            size="xs"
            class="w-48"
            :aria-label="text('预览资源表', 'Preview table')"
          />
          <UBadge
            v-if="preview && !hideHeaderCard"
            :label="`${targetTypeBadge} · ${preview.targetLabel || `#${targetId}`}`"
            color="primary"
            variant="subtle"
            size="xs"
          />
        </div>
        <div class="flex items-center gap-1.5">
          <UTooltip :text="text('重新计算', 'Recalculate')">
            <UButton
              size="xs"
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="ghost"
              :loading="loading"
              @click="loadPreview"
            />
          </UTooltip>
          <UButton
            v-if="targetType === 'user' && preview && capabilities.preview.impersonate && activeTable"
            size="xs"
            icon="i-lucide-log-in"
            color="primary"
            variant="soft"
            :label="text('切换为该用户体验', 'Try as this user')"
            @click="emit('impersonate', { userId: targetId, resourceKey: activeTable.key })"
          />
        </div>
      </div>

      <UAlert
        v-if="error"
        color="error"
        variant="soft"
        :title="error"
        :class="flush && 'm-4'"
      />

      <div
        v-if="loading && !preview"
        class="flex items-center justify-center py-12"
        :class="flush && 'flex-1'"
      >
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin text-muted" />
      </div>

      <template v-else-if="preview">
        <section
          v-if="!hideHeaderCard && !flush"
          class="overflow-hidden rounded-lg border border-default bg-default"
        >
          <div class="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-semibold text-highlighted">
                  {{ preview.targetLabel || `#${targetId}` }}
                </span>
                <span
                  v-if="preview.targetSubtitle"
                  class="font-mono text-xs text-dimmed"
                >
                  {{ preview.targetSubtitle }}
                </span>
                <UBadge
                  v-if="preview.user"
                  :label="preview.user.status === 'active' ? text('在职', 'Active') : text('停用', 'Inactive')"
                  :color="preview.user.status === 'active' ? 'success' : 'neutral'"
                  variant="subtle"
                  size="xs"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-default bg-default sm:grid-cols-4">
              <div
                v-for="stat in summaryStats"
                :key="stat.label"
                class="px-3 py-1.5"
              >
                <div class="flex items-center gap-1 text-[11px] text-dimmed">
                  <UIcon :name="stat.icon" class="size-3 shrink-0" />
                  <span>{{ stat.label }}</span>
                </div>
                <div class="mt-0.5 text-xs font-semibold text-highlighted tabular-nums">
                  {{ stat.value }}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          :class="flush ? 'flex min-h-0 flex-1 flex-col overflow-hidden bg-default' : 'overflow-hidden rounded-lg border border-default bg-default'"
        >
          <div
            v-if="flush"
            class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3"
          >
            <UNavigationMenu
              :items="detailNavItems"
              variant="pill"
              highlight
              class="-mx-2 -mb-px min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              :ui="{
                list: 'gap-0',
                item: 'shrink-0 py-1.5',
                link: 'h-8 gap-1 px-1.5 py-0 text-xs whitespace-nowrap after:-bottom-1.5',
                linkLeadingIcon: 'size-3.5',
                linkTrailingBadge: 'px-1 py-0 text-[10px] leading-4 tabular-nums'
              }"
            />
            <UButton
              size="xs"
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="ghost"
              square
              :loading="loading"
              :title="text('重新计算', 'Recalculate')"
              :aria-label="text('重新计算', 'Recalculate')"
              @click="loadPreview"
            />
          </div>
          <div
            v-else
            class="flex h-11 shrink-0 items-center border-b border-default px-3"
          >
            <UNavigationMenu
              :items="detailNavItems"
              variant="pill"
              highlight
              class="-mx-2 -mb-px min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              :ui="{
                list: 'gap-0',
                item: 'shrink-0 py-1.5',
                link: 'h-8 gap-1 px-1.5 py-0 text-xs whitespace-nowrap after:-bottom-1.5',
                linkLeadingIcon: 'size-3.5',
                linkTrailingBadge: 'px-1 py-0 text-[10px] leading-4 tabular-nums'
              }"
            />
          </div>

          <div
            v-if="activePolicyFilterId && activePolicyFilterName"
            class="flex shrink-0 items-center justify-between gap-2 border-b border-default bg-primary/5 px-3 py-1.5 text-xs"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span class="shrink-0 text-muted">{{ text('已按策略筛选', 'Filtered by policy') }}</span>
              <span class="inline-flex items-center gap-1.5 truncate font-medium text-primary">
                <span class="size-1.5 shrink-0 rounded-full" :class="accessPolicyDotClass(activePolicyFilterId)" />
                <span class="truncate">{{ activePolicyFilterName }}</span>
              </span>
            </div>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :label="text('清除筛选', 'Clear')"
              @click="activePolicyFilterId = null"
            />
          </div>

          <!-- Tab 1: Data Tables using ProResourceTable + Expansion -->
          <ProResourceTable
            v-if="detailTab === 'tables'"
            ref="previewTableRef"
            :source="previewTablesSource"
            :columns="previewTableColumns"
            :card-view="previewTableCardView"
            :settings-key="`access-preview-tables-v3:${targetType}`"
            :search-fields="['label', 'key']"
            :filter-choices="previewTableFilterChoices"
            :selectable="false"
            read-only
            hide-actions
            expandable
            row-click-action="expand"
            :default-page-size="20"
            :fill="Boolean(flush)"
            class="[&_[data-resource-card]]:transition-[opacity,border-color,background-color,box-shadow] [&_[data-resource-card]]:duration-150 [&_[data-resource-card]:has([data-policy-match=hit])]:border-primary/50 [&_[data-resource-card]:has([data-policy-match=hit])]:bg-primary/[0.04] [&_[data-resource-card]:has([data-policy-match=dim])]:opacity-40"
          >
            <template #toolbar-start>
              <div class="flex items-center gap-2 text-xs text-muted">
                <span>{{ text('仅看已授权', 'Granted only') }}</span>
                <USwitch v-model="onlyGrantedTables" size="xs" />
              </div>
            </template>

            <template #card="{ row }">
              <div
                :data-policy-match="tableHighlightState(row.original)"
                class="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pointer-coarse:min-h-11"
              >
                <div class="flex min-w-0 items-center gap-1.5">
                  <span
                    class="size-1.5 shrink-0 rounded-full"
                    :class="row.original.hasAccess ? 'bg-success' : 'bg-dimmed/40'"
                  />
                  <span class="truncate text-xs font-semibold text-highlighted">
                    {{ row.original.label }}
                  </span>
                  <UBadge
                    v-if="row.original.rowRuleCount"
                    :label="`${text('行限', 'Row')} ${row.original.rowRuleCount}`"
                    color="info"
                    variant="subtle"
                    size="xs"
                  />
                  <ReusePolicyPillList :sources="row.original.sourcePolicies ?? []" />
                </div>
                <div class="flex shrink-0 items-center gap-2">
                  <div class="flex shrink-0 items-center gap-1">
                    <UTooltip
                      v-for="act in tableActionOrder"
                      :key="act"
                      :text="actionTooltipText(row.original, act)"
                    >
                      <span
                        class="inline-flex size-5 items-center justify-center rounded text-[11px]"
                        :class="
                          row.original.actions[act]
                            ? 'bg-success/12 font-medium text-success'
                            : row.original.actionSources?.[act]?.effect === 'deny'
                              ? 'bg-error/10 font-medium text-error'
                              : 'bg-muted/35 text-dimmed/45'
                        "
                      >
                        {{ shortActionLabel(act) }}
                      </span>
                    </UTooltip>
                  </div>
                  <span class="w-14 shrink-0 text-right text-[11px] text-muted tabular-nums">
                    {{ text('列', 'Cols') }} {{ row.original.allowedColumnCount }}/{{ row.original.totalColumnCount }}
                  </span>
                  <span class="w-16 shrink-0 text-right text-[11px] text-muted tabular-nums">
                    {{ text('接口', 'APIs') }} {{ row.original.allowedApiCount }}/{{ row.original.totalApiCount }}
                  </span>
                </div>
              </div>
            </template>

            <template #expanded="{ row }">
              <div class="@container min-w-0 overflow-hidden">
                <div class="flex min-w-0 items-center rounded-md border border-default bg-muted px-2 in-[[data-resource-card]]:bg-muted/40">
                  <UNavigationMenu
                    :items="expandedNavItems(row.original)"
                    variant="pill"
                    highlight
                    class="-mb-px min-w-0 overflow-x-auto"
                    :ui="{ root: 'py-1', item: 'py-0', list: 'gap-0', link: 'h-7 gap-1 px-2 py-1 text-xs after:-bottom-1', linkLeadingIcon: 'size-3.5' }"
                  />
                </div>

                <div class="pt-3">
                  <section class="min-w-0 overflow-hidden rounded-(--ui-radius) border border-default bg-default">
                    <header class="flex min-h-11 items-center justify-between gap-2 border-b border-default px-4 py-2.5">
                      <div class="flex min-w-0 items-center gap-2">
                        <span class="flex size-6 shrink-0 items-center justify-center rounded-(--ui-radius) bg-primary/10 text-primary">
                          <UIcon :name="expandedSectionMeta(row.original).icon" class="size-4" />
                        </span>
                        <h3 class="truncate text-xs font-semibold text-highlighted">
                          {{ expandedSectionMeta(row.original).title }}
                        </h3>
                      </div>
                    </header>

                    <div v-if="activeExpandedSubTab(row.original.id) === 'columns'">
                      <UTable
                        :data="row.original.columns"
                        :columns="expandedFieldColumns"
                        :ui="{
                          thead: 'bg-muted/15',
                          th: 'h-9 px-4 py-0 text-xs font-medium text-muted',
                          td: 'px-4 py-2 text-xs'
                        }"
                      />
                    </div>

                    <div
                      v-else-if="activeExpandedSubTab(row.original.id) === 'rows'"
                      class="space-y-2 p-4"
                    >
                      <div
                        v-for="rr in row.original.rowRules"
                        :key="`${rr.policyId}-${rr.id}`"
                        class="flex flex-wrap items-center gap-2 rounded-md border border-default bg-muted/15 px-3 py-2 text-xs"
                      >
                        <UBadge
                          :label="actionLabel(rr.action)"
                          color="info"
                          variant="outline"
                          size="xs"
                        />
                        <ReusePolicyPill :policy-id="rr.policyId" :policy-name="rr.policyName" />
                        <span class="font-mono text-muted">{{ rr.scopeText }}</span>
                      </div>
                      <div
                        v-if="!row.original.rowRules.length"
                        class="py-6 text-center text-xs text-muted"
                      >
                        {{ text('该表未配置行级限制（已授权动作可访问全部记录）', 'No row-level restrictions for this table') }}
                      </div>
                    </div>

                    <div
                      v-else
                      class="divide-y divide-default"
                    >
                      <div
                        v-for="api in row.original.apis"
                        :key="api.id"
                        class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs transition-opacity duration-150 hover:bg-muted/15"
                        :class="Boolean(highlightedPolicyId) && !itemMatchesPolicy(api, highlightedPolicyId) && 'opacity-40'"
                      >
                        <div class="flex min-w-0 items-center gap-2">
                          <UBadge
                            :label="api.method"
                            :color="methodColor(api.method)"
                            variant="outline"
                            size="xs"
                            class="w-14 shrink-0 justify-center font-mono"
                          />
                          <span class="font-medium text-highlighted">{{ api.label }}</span>
                          <span class="hidden truncate font-mono text-[11px] text-dimmed sm:inline">{{ api.key }}</span>
                        </div>
                        <div class="flex shrink-0 items-center gap-1.5">
                          <UBadge
                            v-if="api.tableIds.length > 1"
                            :label="text('跨表', 'Multi')"
                            color="warning"
                            variant="subtle"
                            size="xs"
                          />
                          <ReusePolicyPillList
                            :sources="itemPolicySources(api)"
                            :matched="api.matched"
                          />
                          <UBadge
                            :label="api.allowed ? text('允许', 'Allowed') : text('拒绝', 'Denied')"
                            :color="api.allowed ? 'success' : 'neutral'"
                            variant="outline"
                            size="xs"
                          />
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </template>
          </ProResourceTable>

          <ProScrollArea
            v-else
            class="min-h-0 flex-1"
            :class="!flush && 'max-h-[65vh]'"
            :enable-horizontal="false"
          >
            <!-- Tab 2: Merged Collapsible Menus & Components Tree -->
            <template v-if="detailTab === 'menus'">
              <div class="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-default bg-default px-4 py-2">
                <UInput
                  v-model="menuSearch"
                  size="xs"
                  variant="soft"
                  icon="i-lucide-search"
                  class="min-w-0 max-w-52 flex-1"
                  :placeholder="text('搜索菜单或组件...', 'Filter menus or UI...')"
                >
                  <template v-if="menuSearch" #trailing>
                    <UButton
                      color="neutral"
                      variant="link"
                      size="xs"
                      icon="i-lucide-x"
                      :aria-label="text('清空搜索', 'Clear search')"
                      @click="menuSearch = ''"
                    />
                  </template>
                </UInput>
                <div class="flex shrink-0 items-center gap-2">
                  <UFieldGroup size="xs">
                    <UTooltip :text="menuExpandMeta.hasVisibleExpandedComponent ? text('收起组件', 'Collapse components') : text('展开组件', 'Expand components')">
                      <UButton
                        color="neutral"
                        variant="outline"
                        square
                        :icon="menuExpandMeta.hasVisibleExpandedComponent ? 'i-lucide-fold-vertical' : 'i-lucide-unfold-vertical'"
                        :disabled="isMenuSearching || menuExpandMeta.componentBranchIds.length === 0"
                        :aria-label="menuExpandMeta.hasVisibleExpandedComponent ? text('收起组件', 'Collapse components') : text('展开组件', 'Expand components')"
                        @click="menuExpandMeta.hasVisibleExpandedComponent ? collapseComponentsOnly() : expandComponentsOnly()"
                      />
                    </UTooltip>
                    <UTooltip :text="menuExpandMeta.hasVisibleExpandedAny ? text('收起全部', 'Collapse all') : text('展开全部', 'Expand all')">
                      <UButton
                        color="neutral"
                        variant="outline"
                        square
                        :icon="menuExpandMeta.hasVisibleExpandedAny ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
                        :disabled="isMenuSearching || menuExpandMeta.allExpandableIds.length === 0"
                        :aria-label="menuExpandMeta.hasVisibleExpandedAny ? text('收起全部', 'Collapse all') : text('展开全部', 'Expand all')"
                        @click="menuExpandMeta.hasVisibleExpandedAny ? collapseAllMenus() : expandAllMenus()"
                      />
                    </UTooltip>
                  </UFieldGroup>
                  <div class="flex items-center gap-1.5 text-xs text-muted">
                    <span>{{ text('仅看可见', 'Visible') }}</span>
                    <USwitch v-model="menuOnlyVisible" size="xs" />
                  </div>
                </div>
              </div>

              <div class="space-y-2 p-3">
                <div class="space-y-0.5 rounded-lg border border-default bg-default p-2">
                  <ReuseMenuPreviewNode
                    v-for="item in filteredMenuTree"
                    :key="item.node.id"
                    :item="item"
                  />
                  <div
                    v-if="!filteredMenuTree.length && !orphanComponents.length"
                    class="py-8 text-center text-xs text-muted"
                  >
                    {{ text('无匹配的菜单或组件', 'No matching menus or components') }}
                  </div>
                </div>

                <div
                  v-if="orphanComponents.length"
                  class="space-y-1.5"
                >
                  <div class="px-1 text-[11px] font-semibold text-muted">
                    {{ text('全局组件', 'Global components') }}
                  </div>
                  <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
                    <div
                      v-for="comp in orphanComponents"
                      :key="comp.id"
                      class="flex h-10 items-center justify-between gap-2.5 px-3 transition-opacity duration-150"
                      :class="Boolean(highlightedPolicyId) && !itemMatchesPolicy(comp, highlightedPolicyId) && 'opacity-40'"
                    >
                      <div
                        class="flex min-w-0 items-center gap-2"
                        :class="!comp.allowed && 'opacity-45'"
                      >
                        <UBadge
                          :label="comp.kind"
                          color="neutral"
                          variant="outline"
                          size="xs"
                          class="w-14 shrink-0 justify-center font-mono"
                        />
                        <span
                          class="truncate text-xs"
                          :class="comp.allowed ? 'font-medium text-highlighted' : 'font-normal text-muted'"
                        >
                          <ReuseHighlight :value="comp.label" :query="menuSearch" />
                        </span>
                      </div>
                      <div class="flex shrink-0 items-center gap-1.5">
                        <ReusePolicyPillList
                          :sources="itemPolicySources(comp)"
                          :matched="comp.matched"
                        />
                        <UBadge
                          :label="comp.allowed ? text('可见', 'Visible') : text('隐藏', 'Hidden')"
                          :color="comp.allowed ? 'success' : 'neutral'"
                          variant="outline"
                          size="xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- Tab 3: All APIs (Single, Multi-table, Standalone) -->
            <template v-else-if="detailTab === 'apis'">
              <div class="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-default bg-default px-4 py-2">
                <div class="flex flex-wrap items-center gap-2">
                  <UInput
                    v-model="apiSearch"
                    size="xs"
                    variant="soft"
                    icon="i-lucide-search"
                    class="w-44"
                    :placeholder="text('搜索接口或所属表...', 'Filter APIs...')"
                  >
                    <template v-if="apiSearch" #trailing>
                      <UButton
                        color="neutral"
                        variant="link"
                        size="xs"
                        icon="i-lucide-x"
                        :aria-label="text('清空搜索', 'Clear search')"
                        @click="apiSearch = ''"
                      />
                    </template>
                  </UInput>
                  <div class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                    <UButton
                      v-for="opt in [
                        { value: 'all', label: text('全部', 'All') },
                        { value: 'single', label: text('单表', 'Single') },
                        { value: 'multi', label: text('跨表', 'Multi') },
                        { value: 'standalone', label: text('通用', 'System') }
                      ]"
                      :key="opt.value"
                      size="xs"
                      :color="apiScopeFilter === opt.value ? 'primary' : 'neutral'"
                      :variant="apiScopeFilter === opt.value ? 'soft' : 'ghost'"
                      :label="opt.label"
                      @click="apiScopeFilter = opt.value as typeof apiScopeFilter"
                    />
                  </div>
                </div>
                <div class="flex items-center gap-2 text-xs text-muted">
                  <span>{{ text('仅看允许', 'Allowed only') }}</span>
                  <USwitch v-model="onlyAllowedApis" size="xs" />
                </div>
              </div>
              <div class="divide-y divide-default">
                <div
                  v-for="api in filteredApis"
                  :key="api.id"
                  class="flex flex-wrap items-center justify-between gap-2 px-4 py-2 transition-opacity duration-150 hover:bg-muted/15"
                  :class="Boolean(highlightedPolicyId) && !itemMatchesPolicy(api, highlightedPolicyId) && 'opacity-40'"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <UBadge
                      :label="api.method"
                      :color="methodColor(api.method)"
                      variant="outline"
                      size="xs"
                      class="w-14 shrink-0 justify-center font-mono"
                    />
                    <div class="min-w-0">
                      <div class="truncate text-xs font-medium text-highlighted">
                        <ReuseHighlight :value="api.label" :query="apiSearch" />
                      </div>
                      <div class="truncate font-mono text-[11px] text-dimmed">
                        <ReuseHighlight :value="`${api.key} · ${api.pattern}`" :query="apiSearch" />
                      </div>
                    </div>
                  </div>
                  <div class="flex shrink-0 items-center gap-1.5">
                    <UBadge
                      v-if="api.tableLabels.length === 0"
                      :label="text('通用接口', 'Standalone')"
                      color="info"
                      variant="subtle"
                      size="xs"
                    />
                    <UBadge
                      v-else-if="api.tableLabels.length > 1"
                      :label="`${text('跨表', 'Multi')} · ${api.tableLabels.join(' · ')}`"
                      color="warning"
                      variant="subtle"
                      size="xs"
                    />
                    <UBadge
                      v-else
                      :label="api.tableLabel"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                    />
                    <ReusePolicyPillList
                      :sources="itemPolicySources(api)"
                      :matched="api.matched"
                    />
                    <UBadge
                      :label="api.allowed ? text('允许', 'Allowed') : text('拒绝', 'Denied')"
                      :color="api.allowed ? 'success' : 'neutral'"
                      variant="outline"
                      size="xs"
                    />
                  </div>
                </div>
                <div
                  v-if="!filteredApis.length"
                  class="py-8 text-center text-xs text-muted"
                >
                  {{ text('没有匹配的接口', 'No matching APIs') }}
                </div>
              </div>
            </template>

            <!-- Tab 4: Delegation Preview -->
            <template v-else-if="detailTab === 'delegation'">
              <div
                v-if="preview.delegation"
                class="space-y-4 p-4"
              >
                <div class="space-y-2 rounded-lg border border-default bg-default p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-highlighted">
                      {{ text('可分配角色与可管理角色策略', 'Role assignment & role grant delegation') }}
                    </span>
                    <div class="flex flex-wrap items-center gap-1">
                      <ReusePolicyPill
                        v-for="src in (preview.delegation.roleSourcePolicies ?? [])"
                        :key="`role-src-${src.id}`"
                        :policy-id="src.id"
                        :policy-name="src.name"
                      />
                    </div>
                  </div>
                  <div class="space-y-2 text-xs">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-muted">{{ text('可分配给他人：', 'Assignable:') }}</span>
                      <UTooltip
                        v-for="r in preview.delegation.assignableRoles"
                        :key="`assign-${r.id}`"
                        :text="r.policyName ? `${text('来自', 'From')}「${r.policyName}」` : ''"
                        :disabled="!r.policyName"
                      >
                        <UBadge
                          :label="r.name"
                          color="primary"
                          variant="subtle"
                          size="xs"
                        />
                      </UTooltip>
                      <span
                        v-if="!preview.delegation.assignableRoles.length"
                        class="text-dimmed"
                      >{{ text('无', 'None') }}</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-muted">{{ text('可修改其策略：', 'Policy configurable:') }}</span>
                      <UTooltip
                        v-for="r in preview.delegation.grantableRoles"
                        :key="`grant-${r.id}`"
                        :text="r.policyName ? `${text('来自', 'From')}「${r.policyName}」` : ''"
                        :disabled="!r.policyName"
                      >
                        <UBadge
                          :label="r.name"
                          color="info"
                          variant="subtle"
                          size="xs"
                        />
                      </UTooltip>
                      <span
                        v-if="!preview.delegation.grantableRoles.length"
                        class="text-dimmed"
                      >{{ text('无', 'None') }}</span>
                    </div>
                  </div>
                </div>

                <div class="space-y-2 rounded-lg border border-default bg-default p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-highlighted">
                      {{ text('可授权部门', 'Grantable departments') }}
                    </span>
                    <div class="flex flex-wrap items-center gap-1">
                      <ReusePolicyPill
                        v-for="src in (preview.delegation.deptSourcePolicies ?? [])"
                        :key="`dept-src-${src.id}`"
                        :policy-id="src.id"
                        :policy-name="src.name"
                      />
                      <UBadge
                        v-for="s in preview.delegation.departmentScopeLabels"
                        :key="s"
                        :label="s"
                        color="info"
                        variant="outline"
                        size="xs"
                      />
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UTooltip
                      v-for="d in preview.delegation.grantableDepartments"
                      :key="d.id"
                      :text="d.policyName ? `${text('来自', 'From')}「${d.policyName}」` : ''"
                      :disabled="!d.policyName"
                    >
                      <UBadge
                        :label="d.name"
                        color="neutral"
                        variant="subtle"
                        size="xs"
                      />
                    </UTooltip>
                    <span
                      v-if="!preview.delegation.grantableDepartments.length"
                      class="text-xs text-dimmed"
                    >
                      {{ preview.delegation.departmentScopeLabels.length ? text('当前预览对象无特定负责部门（对成员生效时按其负责部门树计算）', 'Evaluates dynamically per member') : text('无', 'None') }}
                    </span>
                  </div>
                </div>

                <div class="space-y-2 rounded-lg border border-default bg-default p-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-highlighted">
                      {{ text('可授权成员', 'Grantable members') }}
                    </span>
                    <div class="flex flex-wrap items-center gap-1">
                      <ReusePolicyPill
                        v-for="src in (preview.delegation.userSourcePolicies ?? [])"
                        :key="`user-src-${src.id}`"
                        :policy-id="src.id"
                        :policy-name="src.name"
                      />
                      <UBadge
                        v-for="s in preview.delegation.userScopeLabels"
                        :key="s"
                        :label="s"
                        color="info"
                        variant="outline"
                        size="xs"
                      />
                      <span class="text-xs text-muted tabular-nums">
                        {{ preview.delegation.grantableUserCount }}/{{ preview.delegation.totalUserCount }}
                      </span>
                    </div>
                  </div>
                  <div
                    v-if="preview.delegation.specificUsers.length"
                    class="flex flex-wrap items-center gap-1.5"
                  >
                    <UTooltip
                      v-for="u in preview.delegation.specificUsers"
                      :key="u.id"
                      :text="u.policyName ? `${text('来自', 'From')}「${u.policyName}」` : ''"
                      :disabled="!u.policyName"
                    >
                      <UBadge
                        :label="`${u.nickname} (${u.username})`"
                        color="neutral"
                        variant="subtle"
                        size="xs"
                      />
                    </UTooltip>
                  </div>
                </div>
              </div>
            </template>

            <!-- Tab 5: Deduplicated Matched Policies -->
            <div
              v-else
              class="divide-y divide-default"
            >
              <div
                v-for="entry in matchedPolicyEntries"
                :key="entry.policy.id"
                class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-muted/15"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-xs font-semibold text-highlighted">{{ entry.policy.name }}</span>
                    <UBadge
                      v-for="b in entry.bindings"
                      :key="b.id"
                      :label="subjectName(b)"
                      :color="b.subjectType === 'department' ? 'info' : 'neutral'"
                      variant="subtle"
                      size="xs"
                    />
                  </div>
                </div>
                <UButton
                  v-if="capabilities.policies.edit"
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  square
                  icon="i-lucide-arrow-up-right"
                  :title="text('编辑策略', 'Edit policy')"
                  :aria-label="text('编辑策略', 'Edit policy')"
                  @click="emit('editPolicy', entry.policy)"
                />
              </div>
              <div
                v-if="!matchedPolicyEntries.length"
                class="py-8 text-center text-xs text-muted"
              >
                {{ text('当前对象未命中任何生效策略', 'No active policies matched') }}
              </div>
            </div>
          </ProScrollArea>
        </section>
      </template>
    </template>
  </div>
</template>
