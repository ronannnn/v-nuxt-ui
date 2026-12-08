<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import type { ContentNavigationItem } from '@nuxt/content'
import {
  apiTouchesTable,
  type AccessComponent,
  type AccessCondition,
  type AccessContext,
  type AccessMenuTreeNode,
  type AccessPolicy,
  type AccessPolicyRowRule,
  type AccessPolicyRule,
  type AccessRuleLayer
} from '../../../shared/access'
import RowConditionBuilder from './RowConditionBuilder.vue'

type PickerTab = 'data' | 'menu' | 'role'
type CheckState = boolean | 'indeterminate'
type ColumnMode = 'all_edit' | 'all_view' | 'custom'
type EditRowMode = 'same_as_view' | 'custom'
type CreateRowMode = 'all' | 'same_as_view' | 'custom'
type DeleteRowMode = 'same_as_view' | 'same_as_edit' | 'custom'
type CreateRowChoice = 'disabled' | CreateRowMode
type DeleteRowChoice = 'disabled' | 'same_as_view' | 'same_as_edit' | 'custom'

const open = defineModel<boolean>('open', { required: true })
const draft = defineModel<{
  code: string
  name: string
  description: string
  enabled: boolean
  rules: AccessPolicyRule[]
  rowRules: AccessPolicyRowRule[]
}>('draft', { required: true })

const props = defineProps<{
  editing?: AccessPolicy
  context?: AccessContext
  actionLabel: (action: string) => string
  busy: boolean
  error: string
  canSave: boolean
}>()

const emit = defineEmits<{
  save: []
  previewPolicy: [policy: AccessPolicy]
}>()
const { text } = useLibraryLocale()

const [DefineMenuCheckNode, ReuseMenuCheckNode] = createReusableTemplate<{
  item: {
    node: AccessMenuTreeNode
    components: AccessComponent[]
    children: any[]
  }
  ancestorIds: number[]
}>()

const pickerTab = ref<PickerTab>('data')
const selectedTableId = ref<number>(1)
const expandedMenuIds = ref<number[]>([])
const tableSearch = ref('')
const tableSearchInput = useTemplateRef('tableSearchInput')
const menuSearch = ref('')

defineShortcuts({
  '/': {
    usingInput: false,
    handler: () => {
      if (open.value && pickerTab.value === 'data') {
        tableSearchInput.value?.inputRef?.focus()
      }
    }
  }
})
const apisExpanded = ref(false)
const columnModeMap = ref<Record<number, ColumnMode>>({})
const editRowModeMap = ref<Record<number, EditRowMode>>({})
const createRowModeMap = ref<Record<number, CreateRowMode>>({})
const deleteRowModeMap = ref<Record<number, DeleteRowMode>>({})

const tableActions = ['view', 'create', 'edit', 'delete', 'export'] as const
const columnActions = ['edit', 'create', 'view'] as const
const systemTableKeys = new Set(['users', 'departments', 'roles', 'policies', 'policy-bindings'])
const systemReadonlyFields = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'])

function columnActionLabel(act: typeof columnActions[number]) {
  if (act === 'edit') return text('可编辑', 'Edit')
  if (act === 'create') return text('可首次提交', 'Create')
  return text('可查看', 'View')
}

function collectExpandableMenuIds(nodes: AccessMenuTreeNode[]): number[] {
  const ids: number[] = []
  const walk = (list: AccessMenuTreeNode[]) => {
    for (const node of list) {
      const hasSub = Boolean(node.children?.length) || componentsForMenu(node).length > 0
      if (hasSub) ids.push(node.id)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(nodes)
  return ids
}

const isMenuSearching = computed(() => Boolean(menuSearch.value.trim()))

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
      const hasComponents = componentsForMenu(node).length > 0
      const isExpandable = hasChildren || hasComponents
      const isExpanded = expandedSet.has(node.id)
      const nextAncestors = [...ancestors, node.id]

      if (isExpandable) {
        allExpandableIds.push(node.id)
        if (ancestorsExpanded && isExpanded) {
          hasVisibleExpandedAny = true
        }
      }

      if (hasComponents) {
        for (const id of nextAncestors) componentBranchSet.add(id)
        if (!hasChildren) {
          leafComponentMenuIds.add(node.id)
          if (ancestorsExpanded && isExpanded) {
            hasVisibleExpandedComponent = true
          }
        }
      }

      if (hasChildren) {
        walk(node.children!, nextAncestors, ancestorsExpanded && isExpanded)
      }
    }
  }

  walk(menuTree.value, [], true)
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

const tables = computed(() => props.context?.catalogue.tables ?? [])
const filteredTables = computed(() => {
  const q = tableSearch.value.trim().toLowerCase()
  if (!q) return tables.value
  return tables.value.filter(t => t.label.toLowerCase().includes(q) || t.key.toLowerCase().includes(q))
})
const activeTable = computed(() =>
  selectedTableId.value > 0
    ? (tables.value.find(t => t.id === selectedTableId.value) ?? tables.value[0])
    : undefined
)

function detectColumnMode(tableId: number): ColumnMode {
  const tbl = tables.value.find(t => t.id === tableId)
  if (!tbl || !tbl.fields.length) return 'custom'
  const writableFields = tbl.fields.filter(f => !systemReadonlyFields.has(f.key))
  const canEdit = hasRule('table', tableId, 'edit')
  const canCreate = hasRule('table', tableId, 'create')
  const allView = tbl.fields.every(f => hasRule('column', f.id, 'view'))
  if (!allView) return 'custom'
  if (canEdit) {
    const allWritableEdit = writableFields.length > 0 && writableFields.every(f =>
      hasRule('column', f.id, 'edit')
      && (!canCreate || hasRule('column', f.id, 'create'))
    )
    if (allWritableEdit) return 'all_edit'
    const noWrite = tbl.fields.every(f => !hasRule('column', f.id, 'edit') && !hasRule('column', f.id, 'create'))
    return noWrite ? 'all_view' : 'custom'
  }
  const noEdit = tbl.fields.every(f => !hasRule('column', f.id, 'edit'))
  const uniformCreate = canCreate
    ? writableFields.every(f => hasRule('column', f.id, 'create'))
    : tbl.fields.every(f => !hasRule('column', f.id, 'create'))
  return noEdit && uniformCreate ? 'all_view' : 'custom'
}

watch(() => open.value, (isOpen) => {
  if (!isOpen) return
  pickerTab.value = 'data'
  selectedTableId.value = props.context?.catalogue.tables[0]?.id ?? 1
  expandedMenuIds.value = collectExpandableMenuIds(props.context?.catalogue.menuTree ?? [])
  tableSearch.value = ''
  menuSearch.value = ''
  apisExpanded.value = false
  const nextMap: Record<number, ColumnMode> = {}
  const nextEditRowMap: Record<number, EditRowMode> = {}
  const nextCreateRowMap: Record<number, CreateRowMode> = {}
  const nextDeleteRowMap: Record<number, DeleteRowMode> = {}
  for (const tbl of tables.value) {
    nextMap[tbl.id] = detectColumnMode(tbl.id)
    const detected = detectRowModesForTable(tbl.id)
    nextEditRowMap[tbl.id] = detected.editMode
    nextCreateRowMap[tbl.id] = detected.createMode
    nextDeleteRowMap[tbl.id] = detected.deleteMode
  }
  columnModeMap.value = nextMap
  editRowModeMap.value = nextEditRowMap
  createRowModeMap.value = nextCreateRowMap
  deleteRowModeMap.value = nextDeleteRowMap
})

watch(activeTable, (tbl) => {
  if (!tbl) return
  if (!(tbl.id in columnModeMap.value)) {
    columnModeMap.value = { ...columnModeMap.value, [tbl.id]: detectColumnMode(tbl.id) }
  }
  if (!(tbl.id in editRowModeMap.value) || !(tbl.id in createRowModeMap.value) || !(tbl.id in deleteRowModeMap.value)) {
    const detected = detectRowModesForTable(tbl.id)
    if (!(tbl.id in editRowModeMap.value)) {
      editRowModeMap.value = { ...editRowModeMap.value, [tbl.id]: detected.editMode }
    }
    if (!(tbl.id in createRowModeMap.value)) {
      createRowModeMap.value = { ...createRowModeMap.value, [tbl.id]: detected.createMode }
    }
    if (!(tbl.id in deleteRowModeMap.value)) {
      deleteRowModeMap.value = { ...deleteRowModeMap.value, [tbl.id]: detected.deleteMode }
    }
  }
})

const activeColumnMode = computed<ColumnMode>(() => {
  const tid = activeTable.value?.id
  if (!tid) return 'custom'
  return columnModeMap.value[tid] ?? detectColumnMode(tid)
})

const tableGroups = computed(() => [
  {
    key: 'system',
    label: text('系统与组织', 'System & org'),
    items: filteredTables.value.filter(t => systemTableKeys.has(t.key))
  },
  {
    key: 'business',
    label: text('业务与审计', 'Business & audit'),
    items: filteredTables.value.filter(t => !systemTableKeys.has(t.key))
  }
].filter(g => g.items.length > 0))

const specialApiNavItems = computed(() => {
  const q = tableSearch.value.trim().toLowerCase()
  const standaloneCount = (props.context?.catalogue.apis ?? [])
    .filter(a => a.tableIds.length === 0 && hasRule('api', a.id, 'invoke'))
    .length
  const multiCount = (props.context?.catalogue.apis ?? [])
    .filter(a => a.tableIds.length > 1 && hasRule('api', a.id, 'invoke'))
    .length
  const items = [
    { id: -1, title: text('通用独立接口', 'Standalone APIs'), ruleCount: standaloneCount },
    { id: -2, title: text('跨资源聚合接口', 'Multi-table APIs'), ruleCount: multiCount }
  ]
  if (!q) return items
  return items.filter(item => item.title.toLowerCase().includes(q))
})

const tableContentNav = computed<ContentNavigationItem[]>(() => [
  ...tableGroups.value.map(group => ({
    title: group.label,
    path: `group-${group.key}`,
    defaultOpen: true,
    children: group.items.map(tbl => ({
      title: tbl.label,
      path: '',
      ruleCount: tableRuleCount(tbl.id),
      active: selectedTableId.value === tbl.id,
      onClick: () => {
        selectedTableId.value = tbl.id
      }
    }))
  })),
  ...(specialApiNavItems.value.length
    ? [{
        title: text('接口专项', 'API directory'),
        path: 'group-api-directory',
        defaultOpen: true,
        children: specialApiNavItems.value.map(item => ({
          title: item.title,
          path: '',
          ruleCount: item.ruleCount,
          active: selectedTableId.value === item.id,
          onClick: () => {
            selectedTableId.value = item.id
          }
        }))
      }]
    : [])
])

const roleSearch = ref('')
const deptDelegationSearch = ref('')
const userDelegationPick = ref<number | undefined>(undefined)

const filteredRoles = computed(() => {
  const q = roleSearch.value.trim().toLowerCase()
  const list = props.context?.roles ?? []
  if (!q) return list
  return list.filter(r => r.name.toLowerCase().includes(q))
})

const filteredDepartments = computed(() => {
  const q = deptDelegationSearch.value.trim().toLowerCase()
  const list = props.context?.departments ?? []
  if (!q) return list
  return list.filter(d => d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
})

const tableSelectItems = computed(() => [
  ...tables.value.map(t => ({
    label: `${t.label} (${t.key})`,
    value: t.id
  })),
  { label: text('通用独立接口 (standalone)', 'Standalone APIs'), value: -1 },
  { label: text('跨资源聚合接口 (multi-table)', 'Multi-table APIs'), value: -2 }
])

const tableLabelById = computed(() => new Map(tables.value.map(t => [t.id, t.label])))

const standaloneApis = computed(() =>
  (props.context?.catalogue.apis ?? []).filter(a => a.tableIds.length === 0)
)

const multiTableApis = computed(() =>
  (props.context?.catalogue.apis ?? []).filter(a => a.tableIds.length > 1)
)

function setSpecialApisPreset(apis: AccessContext['catalogue']['apis'], enabled: boolean) {
  if (!props.canSave) return
  for (const api of apis) setRule('api', api.id, 'invoke', enabled)
}

const activeTableApis = computed(() => {
  const tid = activeTable.value?.id
  if (!tid) return []
  return (props.context?.catalogue.apis ?? []).filter(a => apiTouchesTable(a, tid))
})

const activeTableApiCount = computed(() =>
  activeTableApis.value.filter(a => hasRule('api', a.id, 'invoke')).length
)

const menuTree = computed(() => props.context?.catalogue.menuTree ?? [])

function componentsForMenu(node: AccessMenuTreeNode): AccessComponent[] {
  return (props.context?.catalogue.components ?? []).filter(c => c.menuKey === node.path || c.menuKey === node.key)
}

const orphanComponents = computed(() => {
  const menuKeys = new Set((props.context?.catalogue.menus ?? []).flatMap(m => [m.path, m.key]))
  return (props.context?.catalogue.components ?? []).filter(c => !c.menuKey || !menuKeys.has(c.menuKey))
})

interface FilteredMenuNode {
  node: AccessMenuTreeNode
  components: AccessComponent[]
  children: FilteredMenuNode[]
}

const filteredMenuTree = computed<FilteredMenuNode[]>(() => {
  const q = menuSearch.value.trim().toLowerCase()
  const build = (nodes: AccessMenuTreeNode[]): FilteredMenuNode[] => {
    const out: FilteredMenuNode[] = []
    for (const node of nodes) {
      const children = build(node.children ?? [])
      const allComps = componentsForMenu(node)
      const matchesSelf = !q
        || node.name.toLowerCase().includes(q)
        || node.path.toLowerCase().includes(q)
        || node.key.toLowerCase().includes(q)
      const matchedComps = !q || matchesSelf
        ? allComps
        : allComps.filter(c =>
            c.label.toLowerCase().includes(q)
            || c.key.toLowerCase().includes(q)
            || c.kind.toLowerCase().includes(q)
          )
      if (matchesSelf || children.length > 0 || matchedComps.length > 0) {
        out.push({ node, components: matchedComps, children })
      }
    }
    return out
  }
  return build(menuTree.value)
})

const filteredOrphanComponents = computed(() => {
  const q = menuSearch.value.trim().toLowerCase()
  if (!q) return orphanComponents.value
  return orphanComponents.value.filter(c =>
    c.label.toLowerCase().includes(q)
    || c.key.toLowerCase().includes(q)
    || c.kind.toLowerCase().includes(q)
  )
})

function hasRule(resourceType: AccessRuleLayer, resourceId: number | undefined, action: string): boolean {
  return draft.value.rules.some(r =>
    r.resourceType === resourceType
    && r.resourceId === resourceId
    && r.action === action
    && r.effect === 'allow'
  )
}

function setRule(
  resourceType: AccessRuleLayer,
  resourceId: number,
  action: string,
  enabled: boolean,
  tableId?: number
) {
  if (!props.canSave) return
  const exists = hasRule(resourceType, resourceId, action)
  if (enabled && !exists) {
    draft.value.rules.push({
      id: 0,
      resourceType,
      resourceId,
      ...(tableId ? { tableId } : {}),
      action,
      effect: 'allow',
      priority: 100,
      enabled: true
    })
  } else if (!enabled && exists) {
    draft.value.rules = draft.value.rules.filter(r =>
      !(r.resourceType === resourceType && r.resourceId === resourceId && r.action === action && r.effect === 'allow')
    )
  }
}

function tableRuleCount(tableId: number) {
  const apiIds = new Set((props.context?.catalogue.apis ?? []).filter(a => apiTouchesTable(a, tableId)).map(a => a.id))
  const capCount = draft.value.rules.filter(r =>
    (r.resourceType === 'table' && r.resourceId === tableId)
    || (r.resourceType === 'column' && r.tableId === tableId)
    || (r.resourceType === 'api' && r.resourceId !== undefined && apiIds.has(r.resourceId))
  ).length
  const rowCount = draft.value.rowRules.filter(rr => rr.tableId === tableId).length
  return capCount + rowCount
}

const hasTableView = computed(() =>
  Boolean(activeTable.value && hasRule('table', activeTable.value.id, 'view'))
)

function clearTableAccess() {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  for (const act of tableActions) setRule('table', tbl.id, act, false, tbl.id)
  for (const field of tbl.fields) {
    for (const act of columnActions) setRule('column', field.id, act, false, tbl.id)
  }
  for (const api of activeTableApis.value) {
    if (api.tableIds.length <= 1) setRule('api', api.id, 'invoke', false)
  }
  draft.value.rowRules = draft.value.rowRules.filter(rr => rr.tableId !== tbl.id)
  columnModeMap.value = { ...columnModeMap.value, [tbl.id]: 'custom' }
}

const apiActionMap: Record<string, typeof tableActions[number]> = {
  'query': 'view',
  'get': 'view',
  'metadata': 'view',
  'permissions': 'view',
  'aggregate': 'view',
  'create': 'create',
  'batch-create': 'create',
  'edit': 'edit',
  'batch-edit': 'edit',
  'delete': 'delete',
  'batch-delete': 'delete',
  'export': 'export',
  'export-page': 'export'
}

function apiLinkedTableAction(apiKey: string): typeof tableActions[number] | undefined {
  const dotIdx = apiKey.indexOf('.')
  if (dotIdx === -1) return undefined
  return apiActionMap[apiKey.slice(dotIdx + 1)]
}

function apiLinkBadgeLabel(apiKey: string): string | undefined {
  const act = apiLinkedTableAction(apiKey)
  if (!act) return undefined
  if (act === 'view') return text('联动 · 可查看', 'Linked · View')
  if (act === 'create') return text('联动 · 可新增', 'Linked · Create')
  if (act === 'edit') return text('联动 · 可编辑', 'Linked · Edit')
  if (act === 'delete') return text('联动 · 可删除', 'Linked · Delete')
  return text('联动 · 可导出', 'Linked · Export')
}

const canEditActiveTable = computed(() =>
  Boolean(activeTable.value && hasRule('table', activeTable.value.id, 'edit'))
)
const canCreateActiveTable = computed(() =>
  Boolean(activeTable.value && hasRule('table', activeTable.value.id, 'create'))
)

function syncApisForTableAction(tableId: number, act: typeof tableActions[number], enabled: boolean) {
  const apis = (props.context?.catalogue.apis ?? []).filter(a => a.tableIds.length === 1 && a.tableIds[0] === tableId)
  for (const api of apis) {
    if (apiLinkedTableAction(api.key) === act) {
      setRule('api', api.id, 'invoke', enabled)
    }
  }
}

function syncAllApisToTableActions() {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  for (const api of activeTableApis.value) {
    const linkedAct = apiLinkedTableAction(api.key)
    if (linkedAct) {
      setRule('api', api.id, 'invoke', hasRule('table', tbl.id, linkedAct))
    }
  }
}

function setTableAction(act: typeof tableActions[number], enabled: boolean) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (act === 'view' && !enabled) {
    clearTableAccess()
    return
  }
  const prevMode = columnModeMap.value[tbl.id] ?? detectColumnMode(tbl.id)
  setRule('table', tbl.id, act, enabled, tbl.id)
  if (enabled) {
    const hadView = hasRule('table', tbl.id, 'view')
    setRule('table', tbl.id, 'view', true, tbl.id)
    syncApisForTableAction(tbl.id, act, true)
    if (act !== 'view' && !hadView) {
      syncApisForTableAction(tbl.id, 'view', true)
    }
    const hasAnyCol = tbl.fields.some(f => columnActions.some(ca => hasRule('column', f.id, ca)))
    if (!hasAnyCol) {
      setColumnMode('all_view')
      if (act === 'create') {
        for (const field of tbl.fields) {
          if (!systemReadonlyFields.has(field.key)) {
            setRule('column', field.id, 'create', true, tbl.id)
          }
        }
        columnModeMap.value = { ...columnModeMap.value, [tbl.id]: 'all_view' }
      }
    } else if (act === 'edit') {
      columnModeMap.value = { ...columnModeMap.value, [tbl.id]: prevMode }
    } else if (act === 'create') {
      const hasAnyColCreate = tbl.fields.some(f => !systemReadonlyFields.has(f.key) && hasRule('column', f.id, 'create'))
      if (!hasAnyColCreate) {
        for (const field of tbl.fields) {
          setRule('column', field.id, 'view', true, tbl.id)
          if (!systemReadonlyFields.has(field.key)) {
            setRule('column', field.id, 'create', true, tbl.id)
          }
        }
      }
      columnModeMap.value = { ...columnModeMap.value, [tbl.id]: prevMode }
    }
  } else {
    syncApisForTableAction(tbl.id, act, false)
    if (act === 'edit') {
      for (const field of tbl.fields) {
        setRule('column', field.id, 'edit', false, tbl.id)
      }
      if (deleteRowModeMap.value[tbl.id] === 'same_as_edit') {
        deleteRowModeMap.value = { ...deleteRowModeMap.value, [tbl.id]: 'same_as_view' }
      }
      if (prevMode === 'all_edit') {
        columnModeMap.value = { ...columnModeMap.value, [tbl.id]: 'all_view' }
      }
    } else if (act === 'create') {
      for (const field of tbl.fields) {
        setRule('column', field.id, 'create', false, tbl.id)
      }
      upsertAllowRowRule(tbl.id, 'create', null)
      columnModeMap.value = { ...columnModeMap.value, [tbl.id]: prevMode }
    }
  }
  syncMirroredRowRules(tbl.id)
}

function setColumnMode(mode: ColumnMode) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (mode === 'all_edit' && !hasRule('table', tbl.id, 'edit')) return
  columnModeMap.value = { ...columnModeMap.value, [tbl.id]: mode }
  if (mode === 'all_edit') {
    const canCreate = hasRule('table', tbl.id, 'create')
    for (const field of tbl.fields) {
      const readonly = systemReadonlyFields.has(field.key)
      setRule('column', field.id, 'view', true, tbl.id)
      setRule('column', field.id, 'create', !readonly && canCreate, tbl.id)
      setRule('column', field.id, 'edit', !readonly, tbl.id)
    }
  } else if (mode === 'all_view') {
    for (const field of tbl.fields) {
      setRule('column', field.id, 'view', true, tbl.id)
      setRule('column', field.id, 'create', false, tbl.id)
      setRule('column', field.id, 'edit', false, tbl.id)
    }
  }
}

/**
 * WeCom-inspired monotonic cascade for column capabilities:
 * Order: edit -> create -> view (respecting table-level edit/create gates)
 */
function setColumnActionCascade(fieldId: number, action: typeof columnActions[number], enabled: boolean) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (action === 'edit') {
    if (enabled) {
      if (!canEditActiveTable.value) return
      setRule('column', fieldId, 'edit', true, tbl.id)
      if (canCreateActiveTable.value) setRule('column', fieldId, 'create', true, tbl.id)
      setRule('column', fieldId, 'view', true, tbl.id)
    } else {
      setRule('column', fieldId, 'edit', false, tbl.id)
    }
  } else if (action === 'create') {
    if (enabled) {
      if (!canCreateActiveTable.value) return
      setRule('column', fieldId, 'create', true, tbl.id)
      setRule('column', fieldId, 'view', true, tbl.id)
    } else {
      setRule('column', fieldId, 'edit', false, tbl.id)
      setRule('column', fieldId, 'create', false, tbl.id)
    }
  } else {
    if (enabled) {
      setRule('column', fieldId, 'view', true, tbl.id)
    } else {
      setRule('column', fieldId, 'edit', false, tbl.id)
      setRule('column', fieldId, 'create', false, tbl.id)
      setRule('column', fieldId, 'view', false, tbl.id)
    }
  }
}

function isReadonlyField(key: string): boolean {
  return systemReadonlyFields.has(key)
}

function applicableColumnActions(key: string): (typeof columnActions[number])[] {
  if (isReadonlyField(key)) return ['view']
  const acts: (typeof columnActions[number])[] = []
  if (canEditActiveTable.value) acts.push('edit')
  if (canCreateActiveTable.value) acts.push('create')
  acts.push('view')
  return acts
}

function fieldRowState(field: { id: number, key: string }): CheckState {
  const acts = applicableColumnActions(field.key)
  const hits = acts.filter(act => hasRule('column', field.id, act)).length
  if (hits === 0) return false
  if (hits === acts.length) return true
  return 'indeterminate'
}

function setFieldRow(field: { id: number, key: string }, enabled: boolean) {
  if (!enabled) {
    setColumnActionCascade(field.id, 'view', false)
    return
  }
  const acts = applicableColumnActions(field.key)
  const highest = acts[0] ?? 'view'
  setColumnActionCascade(field.id, highest, true)
}

function columnColState(act: typeof columnActions[number]): CheckState {
  if (act === 'edit' && !canEditActiveTable.value) return false
  if (act === 'create' && !canCreateActiveTable.value) return false
  const allFields = activeTable.value?.fields ?? []
  const targetFields = act === 'view' ? allFields : allFields.filter(f => !isReadonlyField(f.key))
  if (!targetFields.length) return false
  const hits = targetFields.filter(f => hasRule('column', f.id, act)).length
  if (hits === 0) return false
  if (hits === targetFields.length) return true
  return 'indeterminate'
}

function setColumnColCascade(act: typeof columnActions[number], enabled: boolean) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (enabled && act === 'edit' && !canEditActiveTable.value) return
  if (enabled && act === 'create' && !canCreateActiveTable.value) return
  for (const field of tbl.fields) {
    if (act !== 'view' && isReadonlyField(field.key)) continue
    setColumnActionCascade(field.id, act, enabled)
  }
}

function allColumnsState(): CheckState {
  const fields = activeTable.value?.fields ?? []
  if (!fields.length) return false
  let total = 0
  let hits = 0
  for (const f of fields) {
    for (const act of applicableColumnActions(f.key)) {
      total++
      if (hasRule('column', f.id, act)) hits++
    }
  }
  if (hits === 0) return false
  if (hits === total) return true
  return 'indeterminate'
}

function setAllColumns(enabled: boolean) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  for (const field of tbl.fields) {
    setFieldRow(field, enabled)
  }
}

function setApisPreset(mode: 'sync' | 'all' | 'clear') {
  if (!props.canSave) return
  if (mode === 'sync') {
    syncAllApisToTableActions()
    return
  }
  for (const api of activeTableApis.value) {
    setRule('api', api.id, 'invoke', mode === 'all')
  }
}

function cloneConditions(list: AccessCondition[]): AccessCondition[] {
  return list.map(c => ({ ...c }))
}

function serializeConditions(list: AccessCondition[]): string {
  return JSON.stringify(
    list
      .filter(c => c.enabled)
      .map(c => ({
        groupNo: c.groupNo,
        joinType: c.joinType,
        fieldKey: c.fieldKey,
        operator: c.operator,
        valueSource: c.valueSource,
        valueLiteral: c.valueLiteral ?? '',
        valueExpr: c.valueExpr ?? ''
      }))
  )
}

function conditionsEqual(a: AccessCondition[], b: AccessCondition[]): boolean {
  return serializeConditions(a) === serializeConditions(b)
}

function starterConditionFor(
  tbl: { fields: { key: string }[] },
  preferredKind: 'dept' | 'creator'
): AccessCondition {
  const deptField = tbl.fields.find(f => f.key === 'departmentId' || f.key === 'parentId')
  const creatorField = tbl.fields.find(f => f.key === 'createdBy' || f.key === 'updatedBy' || f.key === 'leaderId')
  if (preferredKind === 'creator' && creatorField) {
    return {
      groupNo: 1,
      joinType: 'and',
      fieldKey: creatorField.key,
      operator: 'eq',
      valueSource: 'ctx',
      valueExpr: 'ctx.userId',
      enabled: true
    }
  }
  if (deptField) {
    return {
      groupNo: 1,
      joinType: 'and',
      fieldKey: deptField.key,
      operator: 'in',
      valueSource: 'ctx',
      valueExpr: 'ctx.departmentTreeIds',
      enabled: true
    }
  }
  if (creatorField) {
    return {
      groupNo: 1,
      joinType: 'and',
      fieldKey: creatorField.key,
      operator: 'eq',
      valueSource: 'ctx',
      valueExpr: 'ctx.userId',
      enabled: true
    }
  }
  const fallback = tbl.fields.find(f => f.key === 'owner' || f.key === 'id') ?? tbl.fields[0]
  return {
    groupNo: 1,
    joinType: 'and',
    fieldKey: fallback?.key ?? 'id',
    operator: 'eq',
    valueSource: 'ctx',
    valueExpr: 'ctx.userId',
    enabled: true
  }
}

function findAllowRowRule(tableId: number, action: string): AccessPolicyRowRule | undefined {
  return draft.value.rowRules.find(
    rr => rr.tableId === tableId && rr.action === action
  )
}

function upsertAllowRowRule(tableId: number, action: string, conditions: AccessCondition[] | null) {
  if (conditions === null) {
    draft.value.rowRules = draft.value.rowRules.filter(
      rr => !(rr.tableId === tableId && rr.action === action)
    )
    return
  }
  const existing = findAllowRowRule(tableId, action)
  if (existing) {
    existing.enabled = true
    existing.conditions = cloneConditions(conditions)
  } else {
    draft.value.rowRules.push({
      id: 0,
      tableId,
      action,
      enabled: true,
      conditions: cloneConditions(conditions)
    })
  }
}

function detectRowModesForTable(tableId: number): { editMode: EditRowMode, createMode: CreateRowMode, deleteMode: DeleteRowMode } {
  const viewRule = findAllowRowRule(tableId, 'view')
  const editRule = findAllowRowRule(tableId, 'edit')
  const createRule = findAllowRowRule(tableId, 'create')
  const deleteRule = findAllowRowRule(tableId, 'delete')
  const editSameAsView = (!viewRule && !editRule)
    || Boolean(viewRule && editRule && conditionsEqual(viewRule.conditions, editRule.conditions))
  const editMode: EditRowMode = editSameAsView ? 'same_as_view' : 'custom'

  const createMode: CreateRowMode = !createRule
    ? 'all'
    : (viewRule && conditionsEqual(createRule.conditions, viewRule.conditions))
        ? 'same_as_view'
        : 'custom'

  const deleteSameAsView = (!viewRule && !deleteRule)
    || Boolean(viewRule && deleteRule && conditionsEqual(viewRule.conditions, deleteRule.conditions))
  const deleteSameAsEdit = hasRule('table', tableId, 'edit')
    && ((!editRule && !deleteRule) || Boolean(editRule && deleteRule && conditionsEqual(editRule.conditions, deleteRule.conditions)))
  const deleteMode: DeleteRowMode = deleteSameAsView
    ? 'same_as_view'
    : deleteSameAsEdit
      ? 'same_as_edit'
      : 'custom'
  return { editMode, createMode, deleteMode }
}

function syncMirroredRowRules(tableId: number) {
  const viewConds = findAllowRowRule(tableId, 'view')?.conditions ?? null
  upsertAllowRowRule(tableId, 'export', null)

  if (hasRule('table', tableId, 'edit')) {
    const eMode = editRowModeMap.value[tableId] ?? 'same_as_view'
    if (eMode === 'same_as_view') {
      upsertAllowRowRule(tableId, 'edit', viewConds)
    }
  } else {
    upsertAllowRowRule(tableId, 'edit', null)
  }

  const editConds = findAllowRowRule(tableId, 'edit')?.conditions ?? null
  if (hasRule('table', tableId, 'delete')) {
    const dMode = deleteRowModeMap.value[tableId] ?? 'same_as_view'
    if (dMode === 'same_as_view') {
      upsertAllowRowRule(tableId, 'delete', viewConds)
    } else if (dMode === 'same_as_edit') {
      upsertAllowRowRule(tableId, 'delete', editConds)
    }
  } else {
    upsertAllowRowRule(tableId, 'delete', null)
  }

  if (hasRule('table', tableId, 'create')) {
    const cMode = createRowModeMap.value[tableId] ?? 'all'
    if (cMode === 'same_as_view') {
      if (viewConds) {
        upsertAllowRowRule(tableId, 'create', viewConds)
      } else {
        createRowModeMap.value = { ...createRowModeMap.value, [tableId]: 'all' }
        upsertAllowRowRule(tableId, 'create', null)
      }
    } else if (cMode === 'all') {
      upsertAllowRowRule(tableId, 'create', null)
    }
  } else {
    upsertAllowRowRule(tableId, 'create', null)
  }
}

const activeViewRowRule = computed(() =>
  activeTable.value ? findAllowRowRule(activeTable.value.id, 'view') : undefined
)
const activeEditRowRule = computed(() =>
  activeTable.value ? findAllowRowRule(activeTable.value.id, 'edit') : undefined
)
const activeCreateRowRule = computed(() =>
  activeTable.value ? findAllowRowRule(activeTable.value.id, 'create') : undefined
)
const activeDeleteRowRule = computed(() =>
  activeTable.value ? findAllowRowRule(activeTable.value.id, 'delete') : undefined
)
const activeEditRowMode = computed<EditRowMode>(() =>
  activeTable.value ? (editRowModeMap.value[activeTable.value.id] ?? 'same_as_view') : 'same_as_view'
)
const activeDeleteRowMode = computed<DeleteRowMode>(() =>
  activeTable.value ? (deleteRowModeMap.value[activeTable.value.id] ?? 'same_as_view') : 'same_as_view'
)

const activeCreateRowChoice = computed<CreateRowChoice>(() => {
  if (!canCreateActiveTable.value) return 'disabled'
  if (!activeTable.value) return 'all'
  return createRowModeMap.value[activeTable.value.id] ?? (activeCreateRowRule.value ? 'custom' : 'all')
})

const activeDeleteRowChoice = computed<DeleteRowChoice>(() => {
  if (!activeTable.value || !hasRule('table', activeTable.value.id, 'delete')) return 'disabled'
  return activeDeleteRowMode.value
})

function setCreateRowChoice(choice: CreateRowChoice) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (choice === 'disabled') {
    setTableAction('create', false)
    return
  }
  if (!hasRule('table', tbl.id, 'create')) {
    setTableAction('create', true)
  }
  createRowModeMap.value = { ...createRowModeMap.value, [tbl.id]: choice }
  if (choice === 'all') {
    upsertAllowRowRule(tbl.id, 'create', null)
  } else if (choice === 'custom') {
    const viewRule = findAllowRowRule(tbl.id, 'view')
    const existing = findAllowRowRule(tbl.id, 'create')
    if (!existing || (viewRule && conditionsEqual(existing.conditions, viewRule.conditions))) {
      upsertAllowRowRule(
        tbl.id,
        'create',
        viewRule ? cloneConditions(viewRule.conditions) : [starterConditionFor(tbl, 'dept')]
      )
    }
  }
  syncMirroredRowRules(tbl.id)
}

function setDeleteRowChoice(choice: DeleteRowChoice) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (choice === 'disabled') {
    setTableAction('delete', false)
    return
  }
  if (!hasRule('table', tbl.id, 'delete')) {
    setTableAction('delete', true)
  }
  setDeleteRowMode(choice)
}

function setViewRowScope(mode: 'all' | 'partial') {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  if (mode === 'all') {
    upsertAllowRowRule(tbl.id, 'view', null)
  } else if (!findAllowRowRule(tbl.id, 'view')) {
    upsertAllowRowRule(tbl.id, 'view', [starterConditionFor(tbl, 'dept')])
  }
  syncMirroredRowRules(tbl.id)
}

function setEditRowMode(mode: EditRowMode) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  editRowModeMap.value = { ...editRowModeMap.value, [tbl.id]: mode }
  if (mode === 'custom') {
    const viewRule = findAllowRowRule(tbl.id, 'view')
    const existing = findAllowRowRule(tbl.id, 'edit')
    if (!existing || (viewRule && conditionsEqual(existing.conditions, viewRule.conditions))) {
      upsertAllowRowRule(
        tbl.id,
        'edit',
        viewRule ? cloneConditions(viewRule.conditions) : [starterConditionFor(tbl, 'creator')]
      )
    }
  }
  syncMirroredRowRules(tbl.id)
}

function setDeleteRowMode(mode: DeleteRowMode) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  deleteRowModeMap.value = { ...deleteRowModeMap.value, [tbl.id]: mode }
  if (mode === 'custom') {
    const viewRule = findAllowRowRule(tbl.id, 'view')
    const editRule = findAllowRowRule(tbl.id, 'edit')
    const existing = findAllowRowRule(tbl.id, 'delete')
    const isMirrored = !existing
      || (viewRule && conditionsEqual(existing.conditions, viewRule.conditions))
      || (editRule && conditionsEqual(existing.conditions, editRule.conditions))
    if (isMirrored) {
      upsertAllowRowRule(tbl.id, 'delete', [starterConditionFor(tbl, 'creator')])
    }
  }
  syncMirroredRowRules(tbl.id)
}

function updateActionRowConditions(action: 'view' | 'edit' | 'create' | 'delete', conditions: AccessCondition[]) {
  const tbl = activeTable.value
  if (!tbl || !props.canSave) return
  upsertAllowRowRule(tbl.id, action, conditions)
  syncMirroredRowRules(tbl.id)
}

interface MenuTarget {
  type: 'menu' | 'component'
  id: number
  tableId?: number
}

function collectSubtreeTargets(node: AccessMenuTreeNode): MenuTarget[] {
  const targets: MenuTarget[] = [{ type: 'menu', id: node.id }]
  for (const comp of componentsForMenu(node)) {
    targets.push({ type: 'component', id: comp.id, tableId: comp.tableId })
  }
  for (const child of node.children ?? []) {
    targets.push(...collectSubtreeTargets(child))
  }
  return targets
}

function menuCheckState(node: AccessMenuTreeNode): CheckState {
  const targets = collectSubtreeTargets(node)
  if (!targets.length) return false
  const hits = targets.filter(t => hasRule(t.type, t.id, 'view')).length
  if (hits === 0) return false
  if (hits === targets.length) return true
  return 'indeterminate'
}

function toggleMenuCascade(node: AccessMenuTreeNode, enabled: boolean, ancestorIds: number[]) {
  if (!props.canSave) return
  for (const target of collectSubtreeTargets(node)) {
    setRule(target.type, target.id, 'view', enabled, target.tableId)
  }
  if (enabled) {
    for (const aid of ancestorIds) {
      setRule('menu', aid, 'view', true)
    }
  }
}

function setComponentWithAncestors(comp: AccessComponent, enabled: boolean, ancestorIds: number[]) {
  if (!props.canSave) return
  setRule('component', comp.id, 'view', enabled, comp.tableId)
  if (enabled) {
    for (const aid of ancestorIds) {
      setRule('menu', aid, 'view', true)
    }
  }
}

function setMenusPreset(enabled: boolean) {
  if (!props.canSave || !props.context) return
  for (const menu of props.context.catalogue.menus) {
    setRule('menu', menu.id, 'view', enabled)
  }
  for (const comp of props.context.catalogue.components) {
    setRule('component', comp.id, 'view', enabled, comp.tableId)
  }
}

const categoryCounts = computed(() => {
  const rules = draft.value.rules
  return {
    data: rules.filter(r => ['table', 'column', 'api'].includes(r.resourceType)).length + draft.value.rowRules.length,
    menu: rules.filter(r => ['menu', 'component'].includes(r.resourceType)).length,
    role: rules.filter(r => ['role', 'department', 'user'].includes(r.resourceType)).length
  }
})

const pickerTabs = computed(() => [
  { key: 'data' as const, label: text('数据资源', 'Data resources'), icon: 'i-lucide-database', count: categoryCounts.value.data },
  { key: 'menu' as const, label: text('菜单与组件', 'Menus & components'), icon: 'i-lucide-folder-tree', count: categoryCounts.value.menu },
  { key: 'role' as const, label: text('授权委派', 'Delegation'), icon: 'i-lucide-user-check', count: categoryCounts.value.role }
])

const specificDelegatedUsers = computed(() => {
  const ids = new Set(
    draft.value.rules
      .filter(r => r.resourceType === 'user' && r.resourceId && r.resourceId > 0 && r.action === 'grant' && r.effect === 'allow')
      .map(r => r.resourceId!)
  )
  return (props.context?.users ?? []).filter(u => ids.has(u.id))
})

const addUserDelegationItems = computed(() => {
  const picked = new Set(specificDelegatedUsers.value.map(u => u.id))
  return (props.context?.users ?? [])
    .filter(u => !picked.has(u.id))
    .map(u => ({ label: `${u.nickname} · ${u.username}`, value: u.id }))
})

function onPickDelegatedUser(userId: number | undefined) {
  if (!userId || !props.canSave) return
  setRule('user', userId, 'grant', true)
  void nextTick(() => {
    userDelegationPick.value = undefined
  })
}

function deptDelegationMode(deptId: number): 'none' | 'grant' | 'grant_tree' {
  if (hasRule('department', deptId, 'grant_tree')) return 'grant_tree'
  if (hasRule('department', deptId, 'grant')) return 'grant'
  return 'none'
}

function setDeptDelegationMode(deptId: number, mode: 'none' | 'grant' | 'grant_tree') {
  if (!props.canSave) return
  setRule('department', deptId, 'grant', mode === 'grant')
  setRule('department', deptId, 'grant_tree', mode === 'grant_tree')
}

function methodColor(method: string) {
  if (method === 'GET') return 'info'
  if (method === 'POST') return 'success'
  if (method === 'PUT' || method === 'PATCH') return 'warning'
  if (method === 'DELETE') return 'error'
  return 'neutral'
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="editing ? text('编辑权限策略', 'Edit policy') : text('新建权限策略', 'Create policy')"
    :ui="{ content: 'sm:max-w-4xl', header: 'px-5 sm:px-5', body: 'p-0 sm:p-0 overflow-hidden flex flex-col', footer: 'px-5 sm:px-5' }"
  >
    <template #body>
      <DefineMenuCheckNode v-slot="{ item, ancestorIds }">
        <div class="space-y-0.5">
          <div class="flex h-11 items-center gap-2.5 rounded-md px-2 hover:bg-muted/20">
            <button
              v-if="item.children.length > 0 || item.components.length > 0"
              type="button"
              class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:bg-elevated"
              @click="toggleMenuExpand(item.node.id)"
            >
              <UIcon
                :name="(Boolean(menuSearch.trim()) || expandedMenuIds.includes(item.node.id)) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="size-3.5"
              />
            </button>
            <span
              v-else
              class="size-5 shrink-0"
            />
            <UCheckbox
              :model-value="menuCheckState(item.node)"
              :disabled="!canSave"
              class="shrink-0"
              @update:model-value="val => toggleMenuCascade(item.node, val === true, ancestorIds)"
            />
            <UBadge
              :label="item.node.type === 'catalog' ? text('目录', 'CAT') : text('菜单', 'MENU')"
              :color="item.node.type === 'catalog' ? 'neutral' : 'primary'"
              variant="outline"
              size="xs"
              class="w-16 shrink-0 justify-center font-mono"
            />
            <UIcon
              v-if="item.node.icon"
              :name="item.node.icon"
              class="size-3.5 shrink-0 text-muted"
            />
            <div class="min-w-0 flex-1">
              <div class="truncate text-xs leading-4 font-medium text-highlighted">
                {{ item.node.name }}
              </div>
              <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                {{ item.node.path || item.node.key }}
              </div>
            </div>
          </div>

          <div
            v-if="(Boolean(menuSearch.trim()) || expandedMenuIds.includes(item.node.id)) && (item.children.length > 0 || item.components.length > 0)"
            class="ms-4 space-y-0.5 border-s border-default ps-3"
          >
            <ReuseMenuCheckNode
              v-for="child in item.children"
              :key="child.node.id"
              :item="child"
              :ancestor-ids="[...ancestorIds, item.node.id]"
            />
            <div
              v-for="comp in item.components"
              :key="`comp-${comp.id}`"
              class="flex h-11 items-center gap-2.5 rounded-md px-2 hover:bg-muted/20"
            >
              <span class="size-5 shrink-0" />
              <UCheckbox
                :model-value="hasRule('component', comp.id, 'view')"
                :disabled="!canSave"
                class="shrink-0"
                @update:model-value="val => setComponentWithAncestors(comp, val === true, [...ancestorIds, item.node.id])"
              />
              <UBadge
                :label="comp.kind"
                color="neutral"
                variant="outline"
                size="xs"
                class="w-16 shrink-0 justify-center font-mono"
              />
              <UIcon
                name="i-lucide-mouse-pointer-click"
                class="size-3.5 shrink-0 text-muted"
              />
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs leading-4 font-medium text-highlighted">
                  {{ comp.label }}
                </div>
                <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                  {{ comp.key }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </DefineMenuCheckNode>

      <div class="shrink-0 space-y-3 border-b border-default bg-muted/10 px-5 py-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <UFormField :label="text('策略名称', 'Policy name')" required>
            <UInput
              v-model="draft.name"
              size="sm"
              class="w-full"
              :placeholder="text('例如：组织与成员管理', 'e.g. Org & Member Management')"
            />
          </UFormField>

          <UFormField :label="text('策略编码', 'Policy code')" required>
            <UInput
              v-model="draft.code"
              size="sm"
              class="w-full"
              :placeholder="text('例如：org-member-manage', 'e.g. org-member-manage')"
            />
          </UFormField>

          <UFormField :label="text('启用', 'Enabled')">
            <div class="flex h-8 items-center">
              <USwitch v-model="draft.enabled" />
            </div>
          </UFormField>
        </div>

        <UFormField :label="text('说明', 'Description')">
          <UInput
            v-model="draft.description"
            size="sm"
            class="w-full"
            :placeholder="text('描述该策略涵盖的能力范围', 'Describe what this policy grants')"
          />
        </UFormField>

        <UAlert
          v-if="error"
          color="error"
          variant="soft"
          :title="error"
        />
      </div>

      <div
        v-if="context"
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-5">
          <div class="flex items-center gap-1">
            <UButton
              v-for="tab in pickerTabs"
              :key="tab.key"
              size="xs"
              :icon="tab.icon"
              :color="pickerTab === tab.key ? 'primary' : 'neutral'"
              :variant="pickerTab === tab.key ? 'soft' : 'ghost'"
              class="h-7"
              @click="pickerTab = tab.key"
            >
              <span>{{ tab.label }}</span>
              <span
                v-if="tab.count > 0"
                class="rounded px-1.5 py-0.5 text-[10px] leading-none font-medium tabular-nums"
                :class="pickerTab === tab.key ? 'bg-primary/15 text-primary' : 'bg-elevated text-muted'"
              >
                {{ tab.count }}
              </span>
            </UButton>
          </div>
          <span class="text-[11px] text-muted tabular-nums">
            {{ text(`已选 ${draft.rules.length} 条能力 · ${draft.rowRules.length} 条行规则`, `${draft.rules.length} rules · ${draft.rowRules.length} row rules`) }}
          </span>
        </div>

        <div
          v-if="pickerTab === 'data'"
          class="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
        >
          <aside class="hidden w-56 shrink-0 flex-col border-e border-default bg-default md:flex">
            <div class="px-4 pt-5 pb-4">
              <UInput
                ref="tableSearchInput"
                v-model="tableSearch"
                variant="soft"
                class="w-full"
                :placeholder="text('筛选资源表...', 'Filter...')"
              >
                <template #trailing>
                  <UButton
                    v-if="tableSearch"
                    color="neutral"
                    variant="link"
                    size="xs"
                    icon="i-lucide-x"
                    :aria-label="text('清空筛选', 'Clear filter')"
                    @click="tableSearch = ''"
                  />
                  <UKbd
                    v-else
                    value="/"
                    variant="subtle"
                    class="bg-transparent text-muted ring-muted"
                  />
                </template>
              </UInput>
            </div>
            <ProScrollArea
              class="min-h-0 flex-1"
              :enable-horizontal="false"
            >
              <div class="px-4 pt-1 pb-5">
                <UContentNavigation
                  v-if="tableContentNav.length"
                  :key="`editor-nav-${tableSearch ? 'filtered' : 'all'}`"
                  :collapsible="false"
                  :navigation="tableContentNav"
                  highlight
                  :ui="{ link: 'cursor-pointer' }"
                >
                  <template #link-trailing="{ link }">
                    <UBadge
                      v-if="link.ruleCount"
                      :label="Number(link.ruleCount)"
                      color="primary"
                      variant="soft"
                      size="xs"
                      class="tabular-nums"
                    />
                  </template>
                </UContentNavigation>
                <div
                  v-else
                  class="py-6 text-center text-xs text-muted"
                >
                  {{ text('无匹配资源表', 'No matching tables') }}
                </div>
              </div>
            </ProScrollArea>
          </aside>

          <div class="border-b border-default bg-muted/10 px-4 py-2 md:hidden">
            <USelect
              v-model="selectedTableId"
              :items="tableSelectItems"
              value-key="value"
              size="sm"
              class="w-full"
            />
          </div>

          <ProScrollArea
            v-if="selectedTableId === -1 || selectedTableId === -2"
            class="min-h-0 min-w-0 flex-1"
            :enable-horizontal="false"
          >
            <div class="space-y-4 p-4 sm:p-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                  <UIcon
                    :name="selectedTableId === -1 ? 'i-lucide-plug' : 'i-lucide-git-fork'"
                    class="size-3.5 text-muted"
                  />
                  <span>
                    {{ selectedTableId === -1 ? text('通用独立接口', 'Standalone APIs') : text('跨资源聚合接口', 'Multi-table APIs') }}
                  </span>
                </h4>
                <div
                  v-if="canSave"
                  class="flex items-center gap-1"
                >
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    :label="text('全选', 'All')"
                    @click="setSpecialApisPreset(selectedTableId === -1 ? standaloneApis : multiTableApis, true)"
                  />
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    :label="text('清空', 'Clear')"
                    @click="setSpecialApisPreset(selectedTableId === -1 ? standaloneApis : multiTableApis, false)"
                  />
                </div>
              </div>
              <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
                <div
                  v-for="api in (selectedTableId === -1 ? standaloneApis : multiTableApis)"
                  :key="api.id"
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/20"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UCheckbox
                      :model-value="hasRule('api', api.id, 'invoke')"
                      :disabled="!canSave"
                      @update:model-value="val => setRule('api', api.id, 'invoke', val === true)"
                    />
                    <UBadge
                      :label="api.method"
                      :color="methodColor(api.method)"
                      variant="outline"
                      size="xs"
                      class="w-14 shrink-0 justify-center font-mono"
                    />
                    <div class="min-w-0">
                      <div class="truncate text-xs font-medium text-highlighted">
                        {{ api.label }}
                      </div>
                      <div class="truncate font-mono text-[11px] text-dimmed">
                        {{ api.key }} · {{ api.pattern }}
                      </div>
                    </div>
                  </div>
                  <div class="flex shrink-0 flex-wrap items-center gap-1">
                    <UBadge
                      v-if="api.tableIds.length === 0"
                      :label="text('通用接口', 'Standalone')"
                      color="info"
                      variant="subtle"
                      size="xs"
                    />
                    <UBadge
                      v-for="tid in api.tableIds"
                      :key="tid"
                      :label="tableLabelById.get(tid) ?? `#${tid}`"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </ProScrollArea>

          <ProScrollArea
            v-else-if="activeTable"
            class="min-h-0 min-w-0 flex-1"
            :enable-horizontal="false"
          >
            <div class="space-y-5 p-4 sm:p-5">
              <section class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                    <UIcon name="i-lucide-table-2" class="size-3.5 text-muted" />
                    <span>{{ text('表级权限', 'Table permissions') }}</span>
                  </h4>
                </div>
                <div class="overflow-hidden rounded-lg border border-default bg-default">
                  <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div class="flex min-w-0 items-center gap-2.5">
                      <UBadge
                        :label="text('表', 'TABLE')"
                        color="primary"
                        variant="subtle"
                        size="xs"
                        class="w-12 shrink-0 justify-center font-mono"
                      />
                      <div class="min-w-0">
                        <div class="truncate text-sm font-medium text-highlighted">
                          {{ activeTable.label }}
                        </div>
                        <div class="truncate font-mono text-xs text-dimmed">
                          {{ activeTable.key }}
                        </div>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-5">
                      <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs text-toned">
                        <USwitch
                          :model-value="hasRule('table', activeTable.id, 'view')"
                          size="xs"
                          :disabled="!canSave"
                          @update:model-value="val => setTableAction('view', Boolean(val))"
                        />
                        <span>{{ text('可查看', 'View') }}</span>
                      </label>
                      <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs text-toned">
                        <USwitch
                          :model-value="hasRule('table', activeTable.id, 'edit')"
                          size="xs"
                          :disabled="!canSave"
                          @update:model-value="val => setTableAction('edit', Boolean(val))"
                        />
                        <span>{{ text('可编辑', 'Edit') }}</span>
                      </label>
                      <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs text-toned">
                        <USwitch
                          :model-value="hasRule('table', activeTable.id, 'export')"
                          size="xs"
                          :disabled="!canSave"
                          @update:model-value="val => setTableAction('export', Boolean(val))"
                        />
                        <span>{{ text('可导出', 'Export') }}</span>
                      </label>
                    </div>
                  </div>
                </div>
              </section>

              <div
                v-if="!hasTableView"
                class="rounded-lg border border-dashed border-default bg-muted/10 px-4 py-8 text-center text-xs text-muted"
              >
                {{ text('当前未授予此表查看权限，开启「可查看」即可配置字段、行与接口权限。', 'Enable "View" above to configure fields, rows, and APIs.') }}
              </div>

              <template v-else>
                <section class="space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                      <UIcon name="i-lucide-columns-3" class="size-3.5 text-muted" />
                      <span>{{ text('字段权限', 'Fields') }} ({{ activeTable.fields.length }})</span>
                    </h4>
                    <span class="text-[11px] text-dimmed">
                      {{ text('可查看含筛选、排序、导出', 'View covers filter, sort & export') }}
                    </span>
                  </div>
                  <div class="overflow-hidden rounded-lg border border-default bg-default">
                    <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <span class="text-xs text-muted">{{ text('字段范围', 'Column access') }}</span>
                      <div class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                        <UTooltip :text="canEditActiveTable ? text('可编辑全部业务字段', 'Edit all writable fields') : text('需先开启表级「可编辑」权限', 'Enable table Edit first')">
                          <UButton
                            size="xs"
                            :color="activeColumnMode === 'all_edit' ? 'primary' : 'neutral'"
                            :variant="activeColumnMode === 'all_edit' ? 'soft' : 'ghost'"
                            :disabled="!canSave || !canEditActiveTable"
                            :label="text('可编辑全部', 'Edit all')"
                            @click="setColumnMode('all_edit')"
                          />
                        </UTooltip>
                        <UButton
                          size="xs"
                          :color="activeColumnMode === 'all_view' ? 'primary' : 'neutral'"
                          :variant="activeColumnMode === 'all_view' ? 'soft' : 'ghost'"
                          :disabled="!canSave"
                          :label="text('仅查看全部', 'View all')"
                          @click="setColumnMode('all_view')"
                        />
                        <UButton
                          size="xs"
                          :color="activeColumnMode === 'custom' ? 'primary' : 'neutral'"
                          :variant="activeColumnMode === 'custom' ? 'soft' : 'ghost'"
                          :disabled="!canSave"
                          :label="text('按字段设置', 'Custom')"
                          @click="setColumnMode('custom')"
                        />
                      </div>
                    </div>

                    <div
                      v-if="activeColumnMode === 'custom'"
                      class="border-t border-default"
                    >
                      <table class="w-full text-xs">
                        <thead class="border-b border-default bg-muted/20 text-muted">
                          <tr>
                            <th class="px-4 py-2 text-left align-bottom font-medium">
                              <div class="flex items-center gap-2">
                                <UCheckbox
                                  :model-value="allColumnsState()"
                                  :disabled="!canSave"
                                  @update:model-value="val => setAllColumns(val === true)"
                                />
                                <span>{{ text('字段', 'Column') }} ({{ activeTable.fields.length }})</span>
                              </div>
                            </th>
                            <th
                              v-for="act in columnActions"
                              :key="act"
                              class="w-24 px-2 py-2 text-center font-medium"
                            >
                              <div class="flex flex-col items-center gap-1.5">
                                <span
                                  class="leading-none"
                                  :class="((act === 'edit' && !canEditActiveTable) || (act === 'create' && !canCreateActiveTable)) ? 'text-dimmed' : ''"
                                >
                                  {{ columnActionLabel(act) }}
                                </span>
                                <UCheckbox
                                  :model-value="columnColState(act)"
                                  :disabled="!canSave || (act === 'edit' && !canEditActiveTable) || (act === 'create' && !canCreateActiveTable)"
                                  @update:model-value="val => setColumnColCascade(act, val === true)"
                                />
                              </div>
                            </th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-default">
                          <tr
                            v-for="field in activeTable.fields"
                            :key="field.id"
                            class="h-12 hover:bg-muted/15"
                          >
                            <td class="px-4 py-1.5">
                              <div class="flex items-center gap-2">
                                <UCheckbox
                                  :model-value="fieldRowState(field)"
                                  :disabled="!canSave"
                                  @update:model-value="val => setFieldRow(field, val === true)"
                                />
                                <div class="min-w-0">
                                  <div class="flex items-center gap-1.5">
                                    <span class="truncate font-medium text-highlighted">{{ field.label }}</span>
                                    <UBadge
                                      v-if="isReadonlyField(field.key)"
                                      :label="text('只读', 'Read-only')"
                                      color="neutral"
                                      variant="subtle"
                                      size="xs"
                                    />
                                  </div>
                                  <div class="truncate font-mono text-[10px] text-dimmed">
                                    {{ field.key }}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td
                              v-for="act in columnActions"
                              :key="act"
                              class="w-24 px-2 py-1.5 text-center"
                            >
                              <div class="flex items-center justify-center">
                                <UTooltip
                                  v-if="act !== 'view' && isReadonlyField(field.key)"
                                  :text="text('系统字段仅支持查看', 'System field is view-only')"
                                >
                                  <span class="select-none text-dimmed">—</span>
                                </UTooltip>
                                <UTooltip
                                  v-else-if="act === 'edit' && !canEditActiveTable"
                                  :text="text('需先开启表级「可编辑」', 'Enable table Edit first')"
                                >
                                  <span class="select-none text-dimmed">—</span>
                                </UTooltip>
                                <UTooltip
                                  v-else-if="act === 'create' && !canCreateActiveTable"
                                  :text="text('需先开启行权限「新增记录」', 'Enable row Create first')"
                                >
                                  <span class="select-none text-dimmed">—</span>
                                </UTooltip>
                                <UCheckbox
                                  v-else
                                  :model-value="hasRule('column', field.id, act)"
                                  :disabled="!canSave"
                                  @update:model-value="val => setColumnActionCascade(field.id, act, val === true)"
                                />
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>

                <section class="space-y-2">
                  <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                    <UIcon name="i-lucide-list-filter" class="size-3.5 text-muted" />
                    <span>{{ text('行权限', 'Row permissions') }}</span>
                  </h4>

                  <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
                    <div class="space-y-3 px-4 py-2.5">
                      <div class="flex min-h-8 flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UBadge
                            :label="text('查看', 'VIEW')"
                            color="neutral"
                            variant="subtle"
                            size="xs"
                            class="w-12 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0">
                            <div class="text-xs font-medium text-highlighted">
                              {{ text('查看记录', 'View rows') }}
                              <span
                                v-if="hasRule('table', activeTable.id, 'export')"
                                class="font-normal text-dimmed"
                              >
                                · {{ text('含导出', 'incl. export') }}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                          <UButton
                            size="xs"
                            :color="!activeViewRowRule ? 'primary' : 'neutral'"
                            :variant="!activeViewRowRule ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('全部', 'All')"
                            @click="setViewRowScope('all')"
                          />
                          <UButton
                            size="xs"
                            :color="activeViewRowRule ? 'primary' : 'neutral'"
                            :variant="activeViewRowRule ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('按条件', 'Filtered')"
                            @click="setViewRowScope('partial')"
                          />
                        </div>
                      </div>
                      <div
                        v-if="activeViewRowRule"
                        class="rounded-lg border border-default bg-muted/15 p-3"
                      >
                        <RowConditionBuilder
                          :model-value="activeViewRowRule.conditions"
                          :fields="activeTable.fields"
                          :table-key="activeTable.key"
                          :departments="context?.departments ?? []"
                          :users="context?.users ?? []"
                          :disabled="!canSave"
                          @update:model-value="conds => updateActionRowConditions('view', conds)"
                        />
                      </div>
                    </div>

                    <div class="space-y-3 px-4 py-2.5">
                      <div class="flex min-h-8 flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UBadge
                            :label="text('编辑', 'EDIT')"
                            color="warning"
                            variant="subtle"
                            size="xs"
                            class="w-12 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0 text-xs font-medium text-highlighted">
                            {{ text('编辑记录', 'Edit rows') }}
                          </div>
                        </div>
                        <span
                          v-if="!canEditActiveTable"
                          class="text-[11px] text-dimmed"
                        >
                          {{ text('未开启表级编辑', 'Table Edit off') }}
                        </span>
                        <div
                          v-else
                          class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5"
                        >
                          <UButton
                            size="xs"
                            :color="activeEditRowMode === 'same_as_view' ? 'primary' : 'neutral'"
                            :variant="activeEditRowMode === 'same_as_view' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('同查看', 'Same as view')"
                            @click="setEditRowMode('same_as_view')"
                          />
                          <UButton
                            size="xs"
                            :color="activeEditRowMode === 'custom' ? 'primary' : 'neutral'"
                            :variant="activeEditRowMode === 'custom' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('按条件', 'Filtered')"
                            @click="setEditRowMode('custom')"
                          />
                        </div>
                      </div>
                      <div
                        v-if="canEditActiveTable && activeEditRowMode === 'custom' && activeEditRowRule"
                        class="rounded-lg border border-default bg-muted/15 p-3"
                      >
                        <RowConditionBuilder
                          :model-value="activeEditRowRule.conditions"
                          :fields="activeTable.fields"
                          :table-key="activeTable.key"
                          :departments="context?.departments ?? []"
                          :users="context?.users ?? []"
                          :disabled="!canSave"
                          @update:model-value="conds => updateActionRowConditions('edit', conds)"
                        />
                      </div>
                    </div>

                    <div class="space-y-3 px-4 py-2.5">
                      <div class="flex min-h-8 flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UBadge
                            :label="text('删除', 'DEL')"
                            color="error"
                            variant="subtle"
                            size="xs"
                            class="w-12 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0 text-xs font-medium text-highlighted">
                            {{ text('删除记录', 'Delete rows') }}
                          </div>
                        </div>
                        <div class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                          <UButton
                            size="xs"
                            :color="activeDeleteRowChoice === 'disabled' ? 'error' : 'neutral'"
                            :variant="activeDeleteRowChoice === 'disabled' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('禁止', 'Off')"
                            @click="setDeleteRowChoice('disabled')"
                          />
                          <UButton
                            size="xs"
                            :color="activeDeleteRowChoice === 'same_as_view' ? 'primary' : 'neutral'"
                            :variant="activeDeleteRowChoice === 'same_as_view' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('同查看', 'Same as view')"
                            @click="setDeleteRowChoice('same_as_view')"
                          />
                          <UButton
                            size="xs"
                            :color="activeDeleteRowChoice === 'same_as_edit' ? 'primary' : 'neutral'"
                            :variant="activeDeleteRowChoice === 'same_as_edit' ? 'soft' : 'ghost'"
                            :disabled="!canSave || !canEditActiveTable"
                            :label="text('同编辑', 'Same as edit')"
                            @click="setDeleteRowChoice('same_as_edit')"
                          />
                          <UButton
                            size="xs"
                            :color="activeDeleteRowChoice === 'custom' ? 'primary' : 'neutral'"
                            :variant="activeDeleteRowChoice === 'custom' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('按条件', 'Filtered')"
                            @click="setDeleteRowChoice('custom')"
                          />
                        </div>
                      </div>
                      <div
                        v-if="activeDeleteRowChoice === 'custom' && activeDeleteRowRule"
                        class="rounded-lg border border-default bg-muted/15 p-3"
                      >
                        <RowConditionBuilder
                          :model-value="activeDeleteRowRule.conditions"
                          :fields="activeTable.fields"
                          :table-key="activeTable.key"
                          :departments="context?.departments ?? []"
                          :users="context?.users ?? []"
                          :disabled="!canSave"
                          @update:model-value="conds => updateActionRowConditions('delete', conds)"
                        />
                      </div>
                    </div>

                    <div class="space-y-3 px-4 py-2.5">
                      <div class="flex min-h-8 flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UBadge
                            :label="text('新增', 'NEW')"
                            color="success"
                            variant="subtle"
                            size="xs"
                            class="w-12 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0 text-xs font-medium text-highlighted">
                            {{ text('新增记录', 'Create rows') }}
                          </div>
                        </div>
                        <div class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                          <UButton
                            size="xs"
                            :color="activeCreateRowChoice === 'disabled' ? 'error' : 'neutral'"
                            :variant="activeCreateRowChoice === 'disabled' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('禁止', 'Off')"
                            @click="setCreateRowChoice('disabled')"
                          />
                          <UButton
                            size="xs"
                            :color="activeCreateRowChoice === 'all' ? 'primary' : 'neutral'"
                            :variant="activeCreateRowChoice === 'all' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('不限', 'Any')"
                            @click="setCreateRowChoice('all')"
                          />
                          <UTooltip :text="!activeViewRowRule ? text('查看范围为「全部」时无需同查看校验', 'Not needed when View scope is All') : text('复用查看范围作为新建校验条件', 'Reuse View scope for creation check')">
                            <UButton
                              size="xs"
                              :color="activeCreateRowChoice === 'same_as_view' ? 'primary' : 'neutral'"
                              :variant="activeCreateRowChoice === 'same_as_view' ? 'soft' : 'ghost'"
                              :disabled="!canSave || !activeViewRowRule"
                              :label="text('同查看', 'Same as view')"
                              @click="setCreateRowChoice('same_as_view')"
                            />
                          </UTooltip>
                          <UButton
                            size="xs"
                            :color="activeCreateRowChoice === 'custom' ? 'primary' : 'neutral'"
                            :variant="activeCreateRowChoice === 'custom' ? 'soft' : 'ghost'"
                            :disabled="!canSave"
                            :label="text('按条件', 'Filtered')"
                            @click="setCreateRowChoice('custom')"
                          />
                        </div>
                      </div>
                      <div
                        v-if="activeCreateRowChoice === 'custom' && activeCreateRowRule"
                        class="space-y-2.5 rounded-lg border border-default bg-muted/15 p-3"
                      >
                        <div class="text-[11px] text-muted">
                          {{ text('新建记录字段须满足以下条件才允许创建', 'Submitted fields must match these conditions to create a row') }}
                        </div>
                        <RowConditionBuilder
                          :model-value="activeCreateRowRule.conditions"
                          :fields="activeTable.fields"
                          :table-key="activeTable.key"
                          :departments="context?.departments ?? []"
                          :users="context?.users ?? []"
                          :disabled="!canSave"
                          @update:model-value="conds => updateActionRowConditions('create', conds)"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                <section class="space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                      <UIcon name="i-lucide-plug" class="size-3.5 text-muted" />
                      <span>{{ text('关联接口', 'APIs') }} ({{ activeTableApiCount }}/{{ activeTableApis.length }})</span>
                      <UTooltip :text="text('标准 CRUD 自动随表/行权限联动；独立接口需手动勾选。', 'Standard CRUD APIs auto-sync with table/row switches; standalone APIs are manual.')">
                        <UIcon name="i-lucide-info" class="size-3.5 text-dimmed" />
                      </UTooltip>
                    </h4>
                  </div>
                  <div class="overflow-hidden rounded-lg border border-default bg-default">
                    <button
                      type="button"
                      class="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-muted/15"
                      :class="apisExpanded && 'bg-muted/10'"
                      @click="apisExpanded = !apisExpanded"
                    >
                      <span class="text-xs text-muted">
                        {{ text('随表/行权限自动联动，展开可微调', 'Auto-synced with table/row switches; expand to fine-tune') }}
                      </span>
                      <UIcon
                        :name="apisExpanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                        class="size-4 shrink-0 text-muted"
                      />
                    </button>
                    <div
                      v-if="apisExpanded"
                      class="divide-y divide-default border-t border-default bg-muted/5"
                    >
                      <div class="flex flex-wrap items-center justify-between gap-2 bg-muted/15 px-4 py-2 text-[11px] text-muted">
                        <div class="flex min-w-0 items-center gap-1.5">
                          <UIcon name="i-lucide-link-2" class="size-3.5 shrink-0 text-dimmed" />
                          <span>
                            {{ text('标准 CRUD 自动联动，独立接口需手动勾选', 'Standard CRUD auto-synced; standalone APIs manual') }}
                          </span>
                        </div>
                        <div
                          v-if="canSave"
                          class="flex shrink-0 items-center gap-1"
                        >
                          <UButton
                            size="xs"
                            color="neutral"
                            variant="ghost"
                            :label="text('按表同步', 'Sync with table')"
                            @click="setApisPreset('sync')"
                          />
                          <UButton
                            size="xs"
                            color="neutral"
                            variant="ghost"
                            :label="text('全选', 'All')"
                            @click="setApisPreset('all')"
                          />
                          <UButton
                            size="xs"
                            color="neutral"
                            variant="ghost"
                            :label="text('清空', 'Clear')"
                            @click="setApisPreset('clear')"
                          />
                        </div>
                      </div>
                      <div
                        v-for="api in activeTableApis"
                        :key="api.id"
                        class="flex items-center justify-between gap-3 px-4 py-2 hover:bg-muted/20"
                      >
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UCheckbox
                            :model-value="hasRule('api', api.id, 'invoke')"
                            :disabled="!canSave"
                            @update:model-value="val => setRule('api', api.id, 'invoke', val === true)"
                          />
                          <UBadge
                            :label="api.method"
                            :color="methodColor(api.method)"
                            variant="outline"
                            size="xs"
                            class="w-14 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0">
                            <div class="truncate font-mono text-xs font-medium text-highlighted">
                              {{ api.key }}
                            </div>
                            <div class="truncate font-mono text-[11px] text-dimmed">
                              {{ api.pattern }}
                            </div>
                          </div>
                        </div>
                        <UBadge
                          v-if="api.tableIds.length > 1"
                          :label="`${text('跨表', 'Multi')} · ${api.tableIds.filter(id => id !== activeTable?.id).map(id => tableLabelById.get(id) ?? `#${id}`).join(' / ')}`"
                          color="warning"
                          variant="subtle"
                          size="xs"
                          class="shrink-0"
                        />
                        <UBadge
                          v-else-if="apiLinkBadgeLabel(api.key)"
                          :label="apiLinkBadgeLabel(api.key)!"
                          color="neutral"
                          variant="subtle"
                          size="xs"
                          class="shrink-0"
                        />
                        <UBadge
                          v-else
                          :label="text('独立接口', 'Standalone')"
                          color="info"
                          variant="subtle"
                          size="xs"
                          class="shrink-0"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              </template>
            </div>
          </ProScrollArea>
        </div>

        <ProScrollArea
          v-else-if="pickerTab === 'menu'"
          class="min-h-0 flex-1"
          :enable-horizontal="false"
        >
          <div class="space-y-3 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <UInput
                v-model="menuSearch"
                size="xs"
                icon="i-lucide-search"
                class="w-44 sm:w-56"
                :placeholder="text('搜索菜单或组件...', 'Search menus or components...')"
              />
              <div class="flex flex-wrap items-center gap-2">
                <UFieldGroup size="xs">
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-unfold-vertical"
                    :disabled="isMenuSearching || menuExpandMeta.componentBranchIds.length === 0 || menuExpandMeta.allComponentsExpanded"
                    :label="text('展开组件', 'Expand components')"
                    @click="expandComponentsOnly"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-fold-vertical"
                    :disabled="isMenuSearching || !menuExpandMeta.hasVisibleExpandedComponent"
                    :label="text('收起组件', 'Collapse components')"
                    @click="collapseComponentsOnly"
                  />
                </UFieldGroup>
                <UFieldGroup size="xs">
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-chevrons-up-down"
                    :disabled="isMenuSearching || menuExpandMeta.allExpandableIds.length === 0 || menuExpandMeta.allExpanded"
                    :label="text('展开全部', 'Expand all')"
                    @click="expandAllMenus"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-chevrons-down-up"
                    :disabled="isMenuSearching || !menuExpandMeta.hasVisibleExpandedAny"
                    :label="text('收起全部', 'Collapse all')"
                    @click="collapseAllMenus"
                  />
                </UFieldGroup>
                <UFieldGroup size="xs">
                  <UButton
                    color="neutral"
                    variant="outline"
                    :disabled="!canSave"
                    :label="text('全选', 'Select all')"
                    @click="setMenusPreset(true)"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    :disabled="!canSave"
                    :label="text('清空', 'Clear')"
                    @click="setMenusPreset(false)"
                  />
                </UFieldGroup>
              </div>
            </div>

            <div class="space-y-0.5 rounded-lg border border-default bg-default p-2">
              <ReuseMenuCheckNode
                v-for="item in filteredMenuTree"
                :key="item.node.id"
                :item="item"
                :ancestor-ids="[]"
              />
              <div
                v-if="!filteredMenuTree.length && !filteredOrphanComponents.length"
                class="py-8 text-center text-xs text-muted"
              >
                {{ text('无匹配的菜单或组件', 'No matching menus or components') }}
              </div>
              <div
                v-if="filteredOrphanComponents.length"
                class="mt-2 space-y-0.5 border-t border-default pt-2"
              >
                <div class="px-2 py-1 text-[11px] font-medium text-muted">
                  {{ text('全局组件', 'Global components') }}
                </div>
                <div
                  v-for="comp in filteredOrphanComponents"
                  :key="comp.id"
                  class="flex h-11 items-center gap-2.5 rounded-md px-2 hover:bg-muted/20"
                >
                  <span class="size-5 shrink-0" />
                  <UCheckbox
                    :model-value="hasRule('component', comp.id, 'view')"
                    :disabled="!canSave"
                    class="shrink-0"
                    @update:model-value="val => setRule('component', comp.id, 'view', val === true, comp.tableId)"
                  />
                  <UBadge
                    :label="comp.kind"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    class="w-16 shrink-0 justify-center font-mono"
                  />
                  <UIcon
                    name="i-lucide-mouse-pointer-click"
                    class="size-3.5 shrink-0 text-muted"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-xs leading-4 font-medium text-highlighted">
                      {{ comp.label }}
                    </div>
                    <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                      {{ comp.key }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ProScrollArea>

        <ProScrollArea
          v-else
          class="min-h-0 flex-1"
          :enable-horizontal="false"
        >
          <div class="space-y-5 p-4 sm:p-5">
            <section class="space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="space-y-0.5">
                  <h4 class="text-xs font-semibold text-highlighted">
                    {{ text('1. 角色委派', '1. Role delegation') }}
                  </h4>
                  <p class="text-[11px] text-muted">
                    {{ text('控制能否给他人分配该角色，或修改该角色的策略绑定。', 'Controls assigning roles or configuring role policy bindings.') }}
                  </p>
                </div>
                <UInput
                  v-model="roleSearch"
                  size="xs"
                  icon="i-lucide-search"
                  class="w-44"
                  :placeholder="text('筛选角色...', 'Filter roles...')"
                />
              </div>
              <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
                <div class="flex h-11 items-center justify-between gap-3 bg-muted/10 px-3.5">
                  <div class="flex items-center gap-2">
                    <UBadge
                      :label="text('通配', 'ALL')"
                      color="primary"
                      variant="subtle"
                      size="xs"
                    />
                    <span class="text-xs font-semibold text-highlighted">{{ text('全部角色', 'All roles') }}</span>
                  </div>
                  <div class="flex items-center gap-4">
                    <UCheckbox
                      :model-value="hasRule('role', 0, 'assign')"
                      :disabled="!canSave"
                      :label="text('分配角色', 'Assign')"
                      @update:model-value="val => setRule('role', 0, 'assign', val === true)"
                    />
                    <UCheckbox
                      :model-value="hasRule('role', 0, 'grant')"
                      :disabled="!canSave"
                      :label="text('配置策略', 'Grant')"
                      @update:model-value="val => setRule('role', 0, 'grant', val === true)"
                    />
                  </div>
                </div>
                <div
                  v-for="role in filteredRoles"
                  :key="role.id"
                  class="flex h-11 items-center justify-between gap-3 px-3.5 hover:bg-muted/20"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="truncate text-xs font-medium text-highlighted">{{ role.name }}</span>
                    <UBadge
                      :label="role.status === 'active' ? text('启用', 'Active') : text('停用', 'Off')"
                      :color="role.status === 'active' ? 'success' : 'neutral'"
                      variant="subtle"
                      size="xs"
                    />
                  </div>
                  <div class="flex shrink-0 items-center gap-4">
                    <UCheckbox
                      :model-value="hasRule('role', role.id, 'assign')"
                      :disabled="!canSave"
                      :label="text('分配角色', 'Assign')"
                      @update:model-value="val => setRule('role', role.id, 'assign', val === true)"
                    />
                    <UCheckbox
                      :model-value="hasRule('role', role.id, 'grant')"
                      :disabled="!canSave"
                      :label="text('配置策略', 'Grant')"
                      @update:model-value="val => setRule('role', role.id, 'grant', val === true)"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section class="space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="space-y-0.5">
                  <h4 class="text-xs font-semibold text-highlighted">
                    {{ text('2. 部门授权范围', '2. Department delegation') }}
                  </h4>
                  <p class="text-[11px] text-muted">
                    {{ text('允许给匹配部门分配角色或绑定策略。', 'Allows managing policy bindings and shared roles for matching departments.') }}
                  </p>
                </div>
                <UInput
                  v-model="deptDelegationSearch"
                  size="xs"
                  icon="i-lucide-search"
                  class="w-44"
                  :placeholder="text('筛选部门...', 'Filter depts...')"
                />
              </div>
              <div class="grid gap-2 sm:grid-cols-3">
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('全部部门', 'All departments') }}</span>
                  <USwitch
                    :model-value="hasRule('department', 0, 'grant_all')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('department', 0, 'grant_all', Boolean(val))"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('所辖部门及下级', 'Managed subtree') }}</span>
                  <USwitch
                    :model-value="hasRule('department', 0, 'grant_managed')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('department', 0, 'grant_managed', Boolean(val))"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('本部门及下级', 'Own subtree') }}</span>
                  <USwitch
                    :model-value="hasRule('department', 0, 'grant_own_tree')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('department', 0, 'grant_own_tree', Boolean(val))"
                  />
                </label>
              </div>
              <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
                <div
                  v-for="dept in filteredDepartments"
                  :key="dept.id"
                  class="flex h-11 items-center justify-between gap-3 px-3.5 hover:bg-muted/20"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="truncate text-xs font-medium text-highlighted">{{ dept.name }}</span>
                    <span class="font-mono text-[11px] text-dimmed">{{ dept.code }}</span>
                  </div>
                  <div class="inline-flex shrink-0 gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
                    <UButton
                      size="xs"
                      :color="deptDelegationMode(dept.id) === 'none' ? 'neutral' : 'neutral'"
                      :variant="deptDelegationMode(dept.id) === 'none' ? 'solid' : 'ghost'"
                      :disabled="!canSave"
                      :label="text('未选', 'Off')"
                      @click="setDeptDelegationMode(dept.id, 'none')"
                    />
                    <UButton
                      size="xs"
                      :color="deptDelegationMode(dept.id) === 'grant' ? 'primary' : 'neutral'"
                      :variant="deptDelegationMode(dept.id) === 'grant' ? 'soft' : 'ghost'"
                      :disabled="!canSave"
                      :label="text('仅本部门', 'Dept only')"
                      @click="setDeptDelegationMode(dept.id, 'grant')"
                    />
                    <UButton
                      size="xs"
                      :color="deptDelegationMode(dept.id) === 'grant_tree' ? 'primary' : 'neutral'"
                      :variant="deptDelegationMode(dept.id) === 'grant_tree' ? 'soft' : 'ghost'"
                      :disabled="!canSave"
                      :label="text('含子部门', 'With subtree')"
                      @click="setDeptDelegationMode(dept.id, 'grant_tree')"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section class="space-y-2.5">
              <div class="space-y-0.5">
                <h4 class="text-xs font-semibold text-highlighted">
                  {{ text('3. 成员授权范围', '3. Member delegation') }}
                </h4>
                <p class="text-[11px] text-muted">
                  {{ text('允许给匹配成员调整角色或直绑权限策略。', 'Allows updating direct roles or policy bindings for matching members.') }}
                </p>
              </div>
              <div class="grid gap-2 sm:grid-cols-3">
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('全部成员', 'All members') }}</span>
                  <USwitch
                    :model-value="hasRule('user', 0, 'grant_all')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('user', 0, 'grant_all', Boolean(val))"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('所辖部门树成员', 'Managed dept members') }}</span>
                  <USwitch
                    :model-value="hasRule('user', 0, 'grant_managed')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('user', 0, 'grant_managed', Boolean(val))"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs">
                  <span class="font-medium text-highlighted">{{ text('本部门树成员', 'Own dept members') }}</span>
                  <USwitch
                    :model-value="hasRule('user', 0, 'grant_own_tree')"
                    size="xs"
                    :disabled="!canSave"
                    @update:model-value="val => setRule('user', 0, 'grant_own_tree', Boolean(val))"
                  />
                </label>
              </div>
              <div class="flex flex-wrap items-center gap-2 rounded-lg border border-default bg-default p-3">
                <USelectMenu
                  v-model="userDelegationPick"
                  :items="addUserDelegationItems"
                  value-key="value"
                  size="xs"
                  icon="i-lucide-plus"
                  class="w-52"
                  :disabled="!canSave"
                  :placeholder="text('添加指定成员...', 'Add specific member...')"
                  @update:model-value="onPickDelegatedUser"
                />
                <div
                  v-for="u in specificDelegatedUsers"
                  :key="u.id"
                  class="inline-flex items-center gap-1.5 rounded-md border border-default bg-muted/20 px-2 py-0.5 text-xs"
                >
                  <span class="font-medium text-highlighted">{{ u.nickname }}</span>
                  <button
                    v-if="canSave"
                    type="button"
                    class="inline-flex cursor-pointer items-center text-muted hover:text-error"
                    @click="setRule('user', u.id, 'grant', false)"
                  >
                    <UIcon name="i-lucide-x" class="size-3" />
                  </button>
                </div>
                <span
                  v-if="!specificDelegatedUsers.length"
                  class="text-[11px] text-dimmed"
                >
                  {{ text('未指定单独成员', 'No specific members added') }}
                </span>
              </div>
            </section>
          </div>
        </ProScrollArea>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full items-center justify-between gap-2">
        <div>
          <UButton
            v-if="editing"
            color="neutral"
            variant="soft"
            icon="i-lucide-scan-eye"
            :label="text('权限预览', 'Preview')"
            @click="emit('previewPolicy', editing)"
          />
        </div>
        <div class="flex items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            @click="open = false"
          >
            {{ text('取消', 'Cancel') }}
          </UButton>
          <UButton
            :loading="busy"
            :disabled="!canSave || !draft.name.trim() || !draft.code.trim()"
            @click="emit('save')"
          >
            {{ text('保存策略', 'Save policy') }}
          </UButton>
        </div>
      </div>
    </template>
  </USlideover>
</template>
