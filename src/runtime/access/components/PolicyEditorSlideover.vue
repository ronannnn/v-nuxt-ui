<script setup lang="ts">
import { defineShortcuts } from '@nuxt/ui/composables/defineShortcuts'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import AccessResourceNav from './AccessResourceNav.vue'
import {
  methodColor,
  useAccessMenuTree,
  useAccessTableCatalog
} from '../catalogHelpers'
import {
  apiTouchesTable,
  resolveEffectiveAllowedRuleSources,
  type AccessComponent,
  type AccessCondition,
  type AccessContext,
  type AccessMenuTreeNode,
  type AccessPolicy,
  type AccessPolicyRowRule,
  type AccessPolicyRule,
  type AccessRuleLayer,
  type AccessSubjectAccessDetail,
  type AccessSubjectPolicyDetail
} from '../engine'
import type { PendingAssignTarget } from '../useAccessManagement'
import RowConditionBuilder from './RowConditionBuilder.vue'
import PolicyDelegationPanel from './policy-editor/PolicyDelegationPanel.vue'

type PickerTab = 'data' | 'menu' | 'role'
type CheckState = boolean | 'indeterminate'
type ColumnMode = 'all_edit' | 'all_view' | 'custom'
type EditRowMode = 'same_as_view' | 'custom'
type CreateRowMode = 'all' | 'same_as_view' | 'custom'
type DeleteRowMode = 'same_as_view' | 'same_as_edit' | 'custom'
type CreateRowChoice = 'disabled' | CreateRowMode
type DeleteRowChoice = 'disabled' | 'same_as_view' | 'same_as_edit' | 'custom'

const open = defineModel<boolean>('open', { required: true })
const assignTarget = defineModel<PendingAssignTarget | null>('assignTarget', { default: null })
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
  existingSubjectAccess?: AccessSubjectAccessDetail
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
const tableSearchInput = useTemplateRef('tableSearchInput')

const {
  selectedTableId,
  tableSearch,
  activeTable,
  tableContentNav,
  tableSelectItems,
  tableLabelById,
  standaloneApis,
  multiTableApis
} = useAccessTableCatalog({
  tables: computed(() => props.context?.catalogue.tables ?? []),
  apis: computed(() => props.context?.catalogue.apis ?? []),
  specialApiMatch: (title, _key, q) => title.toLowerCase().includes(q),
  getTableNavExtra: tbl => ({
    ruleCount: tableRuleCount(tbl.id),
    existingCount: tableExistingCount(tbl.id)
  }),
  getSpecialNavExtra: id => ({
    ruleCount: (props.context?.catalogue.apis ?? [])
      .filter(a => (id === -1 ? a.tableIds.length === 0 : a.tableIds.length > 1) && hasRule('api', a.id, 'invoke'))
      .length,
    existingCount: (props.context?.catalogue.apis ?? [])
      .filter(a => (id === -1 ? a.tableIds.length === 0 : a.tableIds.length > 1) && isLockedGrant('api', a.id, 'invoke'))
      .length
  })
})

const {
  menuSearch,
  expandedMenuIds,
  isMenuSearching,
  collectExpandableMenuIds,
  componentsForMenu,
  orphanComponents,
  menuExpandMeta,
  filteredMenuTree,
  toggleMenuExpand,
  expandComponentsOnly,
  collapseComponentsOnly,
  expandAllMenus,
  collapseAllMenus
} = useAccessMenuTree({
  menuTree: computed(() => props.context?.catalogue.menuTree ?? []),
  menus: computed(() => props.context?.catalogue.menus ?? []),
  components: computed(() => props.context?.catalogue.components ?? []),
  searchMatchMode: 'query-or-parent'
})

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
const systemReadonlyFields = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'])

function columnActionLabel(act: typeof columnActions[number]) {
  if (act === 'edit') return text('可编辑', 'Edit')
  if (act === 'create') return text('可首次提交', 'Create')
  return text('可查看', 'View')
}

const tables = computed(() => props.context?.catalogue.tables ?? [])

interface ExistingGrantMeta {
  shortLabel: string
  detailText: string
}

function summarizePolicySources(entry: AccessSubjectPolicyDetail): string[] {
  const sources: string[] = []
  for (const ur of entry.viaUserRoles ?? []) sources.push(`${text('角色', 'Role')}·${ur.roleName}`)
  for (const dr of entry.viaDeptRoles ?? []) sources.push(`${dr.deptName}→${dr.roleName}`)
  for (const dd of entry.viaDeptDirect ?? []) sources.push(`${text('部门', 'Dept')}·${dd.deptName}`)
  for (const vr of entry.viaRoles ?? []) sources.push(vr.viaDeptName ? `${vr.viaDeptName}→${vr.roleName}` : vr.roleName)
  for (const va of entry.viaAncestors ?? []) sources.push(`${text('上级', 'Parent')}·${va.deptName}`)
  if (!sources.length && entry.directBinding) {
    sources.push(text('直接绑定', 'Direct'))
  }
  return sources
}

const existingRuleMap = computed(() => {
  const effectivePolicies = (props.existingSubjectAccess?.policies ?? []).filter(entry => entry.effective && entry.policy.enabled)
  const winning = resolveEffectiveAllowedRuleSources(effectivePolicies)
  const result = new Map<string, ExistingGrantMeta>()
  for (const [key, winEntries] of winning.entries()) {
    const shortLabels: string[] = []
    const details: string[] = []
    for (const entry of winEntries) {
      const sources = summarizePolicySources(entry)
      const shortLabel = sources.length && sources[0] !== text('直接绑定', 'Direct')
        ? `${entry.policy.name} · ${sources[0]}`
        : entry.policy.name
      const detailLabel = sources.length
        ? `${text('策略', 'Policy')}「${entry.policy.name}」（${sources.join('、')}）`
        : `${text('策略', 'Policy')}「${entry.policy.name}」`
      if (!shortLabels.includes(shortLabel)) shortLabels.push(shortLabel)
      if (!details.includes(detailLabel)) details.push(detailLabel)
    }
    result.set(key, {
      shortLabel: shortLabels.length > 1 ? `${shortLabels[0]} +${shortLabels.length - 1}` : shortLabels[0]!,
      detailText: details.join('；')
    })
  }
  return result
})

function existingGrantInfo(resourceType: AccessRuleLayer, resourceId: number | undefined, action: string): ExistingGrantMeta | undefined {
  return existingRuleMap.value.get(`${resourceType}:${resourceId ?? 0}:${action}`)
}

function existingGrantSource(resourceType: AccessRuleLayer, resourceId: number | undefined, action: string): string {
  const info = existingGrantInfo(resourceType, resourceId, action)
  return info
    ? text(`已授权（不可在此修改）：${info.detailText}`, `Already granted (read-only): ${info.detailText}`)
    : ''
}

function isLockedGrant(resourceType: AccessRuleLayer, resourceId: number | undefined, action: string): boolean {
  return existingGrantInfo(resourceType, resourceId, action) !== undefined
}

function isEffectiveRule(resourceType: AccessRuleLayer, resourceId: number | undefined, action: string): boolean {
  return hasRule(resourceType, resourceId, action) || isLockedGrant(resourceType, resourceId, action)
}

function fieldExistingMeta(fieldId: number): ExistingGrantMeta | undefined {
  for (const act of columnActions) {
    const meta = existingGrantInfo('column', fieldId, act)
    if (meta) return meta
  }
  return undefined
}

function tableExistingCount(tableId: number): number {
  if (!existingRuleMap.value.size) return 0
  const tbl = tables.value.find(t => t.id === tableId)
  if (!tbl) return 0
  let count = 0
  for (const act of tableActions) {
    if (isLockedGrant('table', tbl.id, act)) count++
  }
  for (const f of tbl.fields) {
    for (const ca of columnActions) {
      if (isLockedGrant('column', f.id, ca)) count++
    }
  }
  const apis = (props.context?.catalogue.apis ?? []).filter(a => apiTouchesTable(a, tableId))
  for (const api of apis) {
    if (isLockedGrant('api', api.id, 'invoke')) count++
  }
  return count
}

function detectColumnMode(tableId: number): ColumnMode {
  const tbl = tables.value.find(t => t.id === tableId)
  if (!tbl || !tbl.fields.length) return 'custom'
  const hasLockedCols = tbl.fields.some(f => columnActions.some(ca => isLockedGrant('column', f.id, ca)))
  const hasDraftCols = tbl.fields.some(f => columnActions.some(ca => hasRule('column', f.id, ca)))
  if (hasLockedCols && !hasDraftCols) return 'custom'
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

watch(() => props.existingSubjectAccess, () => {
  if (!open.value) return
  const nextMap: Record<number, ColumnMode> = { ...columnModeMap.value }
  for (const tbl of tables.value) {
    nextMap[tbl.id] = detectColumnMode(tbl.id)
  }
  columnModeMap.value = nextMap
})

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
  activeTableApis.value.filter(a => isEffectiveRule('api', a.id, 'invoke')).length
)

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
  if (!props.canSave || isLockedGrant(resourceType, resourceId, action)) return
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
  Boolean(activeTable.value && isEffectiveRule('table', activeTable.value.id, 'view'))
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
  Boolean(activeTable.value && isEffectiveRule('table', activeTable.value.id, 'edit'))
)
const canCreateActiveTable = computed(() =>
  Boolean(activeTable.value && isEffectiveRule('table', activeTable.value.id, 'create'))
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
    const hadView = isEffectiveRule('table', tbl.id, 'view')
    setRule('table', tbl.id, 'view', true, tbl.id)
    syncApisForTableAction(tbl.id, act, true)
    if (act !== 'view' && !hadView) {
      syncApisForTableAction(tbl.id, 'view', true)
    }
    const hasAnyCol = tbl.fields.some(f => columnActions.some(ca => isEffectiveRule('column', f.id, ca)))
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
  const hits = acts.filter(act => isEffectiveRule('column', field.id, act)).length
  if (hits === 0) return false
  if (hits === acts.length) return true
  return 'indeterminate'
}

function isFieldRowAllLocked(field: { id: number, key: string }): boolean {
  const acts = applicableColumnActions(field.key)
  return acts.length > 0 && acts.every(act => isLockedGrant('column', field.id, act))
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
  const hits = targetFields.filter(f => isEffectiveRule('column', f.id, act)).length
  if (hits === 0) return false
  if (hits === targetFields.length) return true
  return 'indeterminate'
}

function isColumnColAllLocked(act: typeof columnActions[number]): boolean {
  const allFields = activeTable.value?.fields ?? []
  const targetFields = act === 'view' ? allFields : allFields.filter(f => !isReadonlyField(f.key))
  return targetFields.length > 0 && targetFields.every(f => isLockedGrant('column', f.id, act))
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
      if (isEffectiveRule('column', f.id, act)) hits++
    }
  }
  if (hits === 0) return false
  if (hits === total) return true
  return 'indeterminate'
}

const isAllColumnsLocked = computed(() => {
  const fields = activeTable.value?.fields ?? []
  return fields.length > 0 && fields.every(f => isFieldRowAllLocked(f))
})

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
  for (const comp of componentsForMenu(node, false)) {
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
  const hits = targets.filter(t => isEffectiveRule(t.type, t.id, 'view')).length
  if (hits === 0) return false
  if (hits === targets.length) return true
  return 'indeterminate'
}

function isMenuSubtreeAllLocked(node: AccessMenuTreeNode): boolean {
  const targets = collectSubtreeTargets(node)
  return targets.length > 0 && targets.every(t => isLockedGrant(t.type, t.id, 'view'))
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

interface RowScopeOpt { val: string, label: string, activeColor?: 'primary' | 'error', disabled?: boolean, tooltip?: string }
interface RowScopeSec {
  action: 'view' | 'edit' | 'delete' | 'create'
  badge: string
  badgeColor: 'neutral' | 'warning' | 'error' | 'success'
  title: string
  sub?: string
  disabledText?: string
  value: string
  rule: AccessPolicyRowRule | undefined
  showBuilder: boolean
  hint?: string
  setChoice: (val: string) => void
  options: RowScopeOpt[]
}

const rowScopeRows = computed<RowScopeSec[]>(() => {
  const tbl = activeTable.value
  if (!tbl) return []
  return [
    {
      action: 'view',
      badge: text('查看', 'VIEW'),
      badgeColor: 'neutral',
      title: text('查看记录', 'View rows'),
      sub: hasRule('table', tbl.id, 'export') ? text('含导出', 'incl. export') : '',
      value: activeViewRowRule.value ? 'partial' : 'all',
      rule: activeViewRowRule.value,
      showBuilder: Boolean(activeViewRowRule.value),
      setChoice: (val: string) => setViewRowScope(val as 'all' | 'partial'),
      options: [
        { val: 'all', label: text('全部', 'All') },
        { val: 'partial', label: text('按条件', 'Filtered') }
      ]
    },
    {
      action: 'edit',
      badge: text('编辑', 'EDIT'),
      badgeColor: 'warning',
      title: text('编辑记录', 'Edit rows'),
      disabledText: !canEditActiveTable.value ? text('未开启表级编辑', 'Table Edit off') : '',
      value: activeEditRowMode.value,
      rule: activeEditRowRule.value,
      showBuilder: canEditActiveTable.value && activeEditRowMode.value === 'custom' && Boolean(activeEditRowRule.value),
      setChoice: (val: string) => setEditRowMode(val as EditRowMode),
      options: [
        { val: 'same_as_view', label: text('同查看', 'Same as view') },
        { val: 'custom', label: text('按条件', 'Filtered') }
      ]
    },
    {
      action: 'delete',
      badge: text('删除', 'DEL'),
      badgeColor: 'error',
      title: text('删除记录', 'Delete rows'),
      value: activeDeleteRowChoice.value,
      rule: activeDeleteRowRule.value,
      showBuilder: activeDeleteRowChoice.value === 'custom' && Boolean(activeDeleteRowRule.value),
      setChoice: (val: string) => setDeleteRowChoice(val as DeleteRowChoice),
      options: [
        { val: 'disabled', label: text('禁止', 'Off'), activeColor: 'error' },
        { val: 'same_as_view', label: text('同查看', 'Same as view') },
        { val: 'same_as_edit', label: text('同编辑', 'Same as edit'), disabled: !canEditActiveTable.value },
        { val: 'custom', label: text('按条件', 'Filtered') }
      ]
    },
    {
      action: 'create',
      badge: text('新增', 'NEW'),
      badgeColor: 'success',
      title: text('新增记录', 'Create rows'),
      value: activeCreateRowChoice.value,
      rule: activeCreateRowRule.value,
      showBuilder: activeCreateRowChoice.value === 'custom' && Boolean(activeCreateRowRule.value),
      hint: text('新建记录字段须满足以下条件才允许创建', 'Submitted fields must match these conditions to create a row'),
      setChoice: (val: string) => setCreateRowChoice(val as CreateRowChoice),
      options: [
        { val: 'disabled', label: text('禁止', 'Off'), activeColor: 'error' },
        { val: 'all', label: text('不限', 'Any') },
        { val: 'same_as_view', label: text('同查看', 'Same as view'), disabled: !activeViewRowRule.value, tooltip: !activeViewRowRule.value ? text('查看范围为「全部」时无需同查看校验', 'Not needed when View scope is All') : text('复用查看范围作为新建校验条件', 'Reuse View scope for creation check') },
        { val: 'custom', label: text('按条件', 'Filtered') }
      ]
    }
  ]
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="editing
      ? text('编辑权限策略', 'Edit policy')
      : assignTarget
        ? text(`新建授权 · ${assignTarget.subjectLabel}`, `New grant · ${assignTarget.subjectLabel}`)
        : text('新建权限策略', 'Create policy')"
    :ui="{ content: 'sm:max-w-4xl', header: 'px-5 sm:px-5', body: 'p-0 sm:p-0 overflow-hidden flex flex-col', footer: 'px-5 sm:px-5' }"
    @update:open="val => { if (!val) assignTarget = null }"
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
              :color="isMenuSubtreeAllLocked(item.node) ? 'neutral' : 'primary'"
              :disabled="!canSave || isMenuSubtreeAllLocked(item.node)"
              :class="isMenuSubtreeAllLocked(item.node) && 'opacity-60'"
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
            <div
              class="min-w-0 flex-1"
              :class="isLockedGrant('menu', item.node.id, 'view') && 'opacity-70'"
            >
              <div class="truncate text-xs leading-4 font-medium text-highlighted">
                {{ item.node.name }}
              </div>
              <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                {{ item.node.path || item.node.key }}
              </div>
            </div>
            <UTooltip
              v-if="existingGrantInfo('menu', item.node.id, 'view')"
              :text="existingGrantSource('menu', item.node.id, 'view')"
            >
              <span class="inline-flex h-5 max-w-48 shrink-0 items-center gap-1 rounded bg-muted px-1.5 text-[11px] text-muted">
                <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                <span class="truncate">{{ existingGrantInfo('menu', item.node.id, 'view')!.shortLabel }}</span>
              </span>
            </UTooltip>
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
              class="flex h-11 items-center gap-2.5 rounded-md px-2"
              :class="isLockedGrant('component', comp.id, 'view') ? 'bg-muted/20' : 'hover:bg-muted/20'"
            >
              <span class="size-5 shrink-0" />
              <UTooltip
                :text="existingGrantSource('component', comp.id, 'view')"
                :disabled="!isLockedGrant('component', comp.id, 'view')"
              >
                <UCheckbox
                  :model-value="isEffectiveRule('component', comp.id, 'view')"
                  :color="isLockedGrant('component', comp.id, 'view') ? 'neutral' : 'primary'"
                  :disabled="!canSave || isLockedGrant('component', comp.id, 'view')"
                  :class="isLockedGrant('component', comp.id, 'view') && 'opacity-60'"
                  class="shrink-0"
                  @update:model-value="val => setComponentWithAncestors(comp, val === true, [...ancestorIds, item.node.id])"
                />
              </UTooltip>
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
              <div
                class="min-w-0 flex-1"
                :class="isLockedGrant('component', comp.id, 'view') && 'opacity-70'"
              >
                <div class="truncate text-xs leading-4 font-medium text-highlighted">
                  {{ comp.label }}
                </div>
                <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                  {{ comp.key }}
                </div>
              </div>
              <UTooltip
                v-if="existingGrantInfo('component', comp.id, 'view')"
                :text="existingGrantSource('component', comp.id, 'view')"
              >
                <span class="inline-flex h-5 max-w-44 shrink-0 items-center gap-1 rounded bg-muted px-1.5 text-[11px] text-muted">
                  <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                  <span class="truncate">{{ existingGrantInfo('component', comp.id, 'view')!.shortLabel }}</span>
                </span>
              </UTooltip>
            </div>
          </div>
        </div>
      </DefineMenuCheckNode>

      <div class="shrink-0 space-y-3 border-b border-default bg-muted/10 px-5 py-4">
        <div
          v-if="!editing && assignTarget"
          class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/[0.04] px-3 py-2 text-xs"
        >
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <UIcon
              :name="assignTarget.subjectType === 'role' ? 'i-lucide-shield' : assignTarget.subjectType === 'department' ? 'i-lucide-building-2' : 'i-lucide-user'"
              class="size-3.5 shrink-0 text-primary"
            />
            <span class="text-muted">{{ text('保存后自动授权给', 'Auto-assign on save') }}</span>
            <span class="truncate font-semibold text-highlighted">
              {{ assignTarget.subjectType === 'role' ? text('角色', 'Role') : assignTarget.subjectType === 'department' ? text('部门', 'Dept') : text('成员', 'Member') }} · {{ assignTarget.subjectLabel }}
            </span>
            <span
              v-if="existingRuleMap.size"
              class="inline-flex items-center gap-1 rounded bg-muted/80 px-1.5 py-0.5 text-[11px] text-muted"
            >
              <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
              <span>{{ text('灰色锁定项为既有策略/角色已授予权限（悬停可看来源）', 'Locked grey items come from existing grants (hover for source)') }}</span>
            </span>
          </div>
          <button
            v-if="assignTarget.subjectType === 'department'"
            type="button"
            class="inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] font-medium transition-colors"
            :class="assignTarget.includeChildren ? 'bg-primary/10 text-primary hover:bg-primary/15' : 'bg-muted text-muted hover:text-highlighted'"
            @click="assignTarget.includeChildren = !assignTarget.includeChildren"
          >
            <UIcon
              :name="assignTarget.includeChildren ? 'i-lucide-git-branch' : 'i-lucide-minus'"
              class="size-3 shrink-0"
            />
            <span>{{ assignTarget.includeChildren ? text('含子部门', 'Sub-depts') : text('仅本部门', 'Dept only') }}</span>
          </button>
        </div>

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
                <AccessResourceNav
                  v-if="tableContentNav.length"
                  :key="`editor-nav-${tableSearch ? 'filtered' : 'all'}`"
                  :items="tableContentNav"
                >
                  <template #trailing="{ item: link }">
                    <div class="flex items-center gap-1">
                      <span
                        v-if="link.existingCount"
                        class="inline-flex h-4 items-center gap-0.5 rounded bg-muted px-1 text-[10px] font-medium text-dimmed tabular-nums"
                      >
                        <UIcon name="i-lucide-lock" class="size-2.5 shrink-0" />
                        <span>{{ link.existingCount }}</span>
                      </span>
                      <UBadge
                        v-if="link.ruleCount"
                        :label="Number(link.ruleCount)"
                        color="primary"
                        variant="soft"
                        size="xs"
                        class="tabular-nums"
                      />
                    </div>
                  </template>
                </AccessResourceNav>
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
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                  :class="isLockedGrant('api', api.id, 'invoke') ? 'bg-muted/20' : 'hover:bg-muted/20'"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UTooltip
                      :text="existingGrantSource('api', api.id, 'invoke')"
                      :disabled="!isLockedGrant('api', api.id, 'invoke')"
                    >
                      <UCheckbox
                        :model-value="isEffectiveRule('api', api.id, 'invoke')"
                        :color="isLockedGrant('api', api.id, 'invoke') ? 'neutral' : 'primary'"
                        :disabled="!canSave || isLockedGrant('api', api.id, 'invoke')"
                        :class="isLockedGrant('api', api.id, 'invoke') && 'opacity-60'"
                        @update:model-value="val => setRule('api', api.id, 'invoke', val === true)"
                      />
                    </UTooltip>
                    <UBadge
                      :label="api.method"
                      :color="methodColor(api.method)"
                      variant="outline"
                      size="xs"
                      class="w-14 shrink-0 justify-center font-mono"
                    />
                    <div
                      class="min-w-0"
                      :class="isLockedGrant('api', api.id, 'invoke') && 'opacity-70'"
                    >
                      <div class="truncate text-xs font-medium text-highlighted">
                        {{ api.label }}
                      </div>
                      <div class="truncate font-mono text-[11px] text-dimmed">
                        {{ api.key }} · {{ api.pattern }}
                      </div>
                    </div>
                  </div>
                  <div class="flex shrink-0 flex-wrap items-center gap-1">
                    <UTooltip
                      v-if="existingGrantInfo('api', api.id, 'invoke')"
                      :text="existingGrantSource('api', api.id, 'invoke')"
                    >
                      <span class="inline-flex h-5 max-w-44 items-center gap-1 rounded bg-muted px-1.5 text-[11px] text-muted">
                        <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                        <span class="truncate">{{ existingGrantInfo('api', api.id, 'invoke')!.shortLabel }}</span>
                      </span>
                    </UTooltip>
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
                      <UTooltip
                        v-for="act in [
                          { key: 'view', label: text('可查看', 'View') },
                          { key: 'edit', label: text('可编辑', 'Edit') },
                          { key: 'export', label: text('可导出', 'Export') }
                        ]"
                        :key="act.key"
                        :text="existingGrantSource('table', activeTable.id, act.key)"
                        :disabled="!isLockedGrant('table', activeTable.id, act.key)"
                      >
                        <label
                          class="inline-flex items-center gap-1.5 text-xs"
                          :class="isLockedGrant('table', activeTable.id, act.key) ? 'cursor-not-allowed text-dimmed' : 'cursor-pointer text-toned'"
                        >
                          <USwitch
                            :model-value="isEffectiveRule('table', activeTable.id, act.key)"
                            :color="isLockedGrant('table', activeTable.id, act.key) ? 'neutral' : 'primary'"
                            size="xs"
                            :disabled="!canSave || isLockedGrant('table', activeTable.id, act.key)"
                            :class="isLockedGrant('table', activeTable.id, act.key) && 'opacity-60'"
                            @update:model-value="val => setTableAction(act.key, Boolean(val))"
                          />
                          <span>{{ act.label }}</span>
                          <UIcon
                            v-if="isLockedGrant('table', activeTable.id, act.key)"
                            name="i-lucide-lock"
                            class="size-3 shrink-0 text-dimmed"
                          />
                        </label>
                      </UTooltip>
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
                        <UTooltip
                          v-for="modeOpt in [
                            { mode: 'all_edit' as const, label: text('可编辑全部', 'Edit all'), disabled: !canSave || !canEditActiveTable, tooltip: canEditActiveTable ? text('可编辑全部业务字段', 'Edit all writable fields') : text('需先开启表级「可编辑」权限', 'Enable table Edit first') },
                            { mode: 'all_view' as const, label: text('仅查看全部', 'View all'), disabled: !canSave, tooltip: '' },
                            { mode: 'custom' as const, label: text('按字段设置', 'Custom'), disabled: !canSave, tooltip: '' }
                          ]"
                          :key="modeOpt.mode"
                          :text="modeOpt.tooltip"
                          :disabled="!modeOpt.tooltip"
                        >
                          <UButton
                            size="xs"
                            class="rounded-sm"
                            :color="activeColumnMode === modeOpt.mode ? 'primary' : 'neutral'"
                            :variant="activeColumnMode === modeOpt.mode ? 'soft' : 'ghost'"
                            :disabled="modeOpt.disabled"
                            :label="modeOpt.label"
                            @click="setColumnMode(modeOpt.mode)"
                          />
                        </UTooltip>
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
                                  :color="isAllColumnsLocked ? 'neutral' : 'primary'"
                                  :disabled="!canSave || isAllColumnsLocked"
                                  :class="isAllColumnsLocked && 'opacity-60'"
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
                                  :color="isColumnColAllLocked(act) ? 'neutral' : 'primary'"
                                  :disabled="!canSave || (act === 'edit' && !canEditActiveTable) || (act === 'create' && !canCreateActiveTable) || isColumnColAllLocked(act)"
                                  :class="isColumnColAllLocked(act) && 'opacity-60'"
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
                                  :color="isFieldRowAllLocked(field) ? 'neutral' : 'primary'"
                                  :disabled="!canSave || isFieldRowAllLocked(field)"
                                  :class="isFieldRowAllLocked(field) && 'opacity-60'"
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
                                    <UTooltip
                                      v-if="fieldExistingMeta(field.id)"
                                      :text="text(`部分/全部权限来自 ${fieldExistingMeta(field.id)!.detailText}`, `From ${fieldExistingMeta(field.id)!.detailText}`)"
                                    >
                                      <span class="inline-flex h-4 max-w-28 items-center gap-0.5 rounded bg-muted px-1 text-[10px] text-dimmed">
                                        <UIcon name="i-lucide-lock" class="size-2.5 shrink-0" />
                                        <span class="truncate">{{ fieldExistingMeta(field.id)!.shortLabel }}</span>
                                      </span>
                                    </UTooltip>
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
                                <UTooltip
                                  v-else-if="isLockedGrant('column', field.id, act)"
                                  :text="existingGrantSource('column', field.id, act)"
                                >
                                  <UCheckbox
                                    :model-value="true"
                                    color="neutral"
                                    disabled
                                    class="opacity-60"
                                  />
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
                    <div
                      v-for="rowSec in rowScopeRows"
                      :key="rowSec.action"
                      class="space-y-3 px-4 py-2.5"
                    >
                      <div class="flex min-h-8 flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UBadge
                            :label="rowSec.badge"
                            :color="rowSec.badgeColor"
                            variant="subtle"
                            size="xs"
                            class="w-12 shrink-0 justify-center font-mono"
                          />
                          <div class="min-w-0 text-xs font-medium text-highlighted">
                            {{ rowSec.title }}
                            <span
                              v-if="rowSec.sub"
                              class="font-normal text-dimmed"
                            >
                              · {{ rowSec.sub }}
                            </span>
                          </div>
                        </div>
                        <span
                          v-if="rowSec.disabledText"
                          class="text-[11px] text-dimmed"
                        >
                          {{ rowSec.disabledText }}
                        </span>
                        <div
                          v-else
                          class="inline-flex gap-0.5 rounded-md border border-default bg-muted/20 p-0.5"
                        >
                          <template
                            v-for="opt in rowSec.options"
                            :key="opt.val"
                          >
                            <UTooltip
                              v-if="opt.tooltip"
                              :text="opt.tooltip"
                            >
                              <UButton
                                size="xs"
                                class="rounded-sm"
                                :color="rowSec.value === opt.val ? (opt.activeColor ?? 'primary') : 'neutral'"
                                :variant="rowSec.value === opt.val ? 'soft' : 'ghost'"
                                :disabled="!canSave || Boolean(opt.disabled)"
                                :label="opt.label"
                                @click="rowSec.setChoice(opt.val)"
                              />
                            </UTooltip>
                            <UButton
                              v-else
                              size="xs"
                              class="rounded-sm"
                              :color="rowSec.value === opt.val ? (opt.activeColor ?? 'primary') : 'neutral'"
                              :variant="rowSec.value === opt.val ? 'soft' : 'ghost'"
                              :disabled="!canSave || Boolean(opt.disabled)"
                              :label="opt.label"
                              @click="rowSec.setChoice(opt.val)"
                            />
                          </template>
                        </div>
                      </div>
                      <div
                        v-if="rowSec.showBuilder && rowSec.rule"
                        class="space-y-2.5 rounded-lg border border-default bg-muted/15 p-3"
                      >
                        <div
                          v-if="rowSec.hint"
                          class="text-[11px] text-muted"
                        >
                          {{ rowSec.hint }}
                        </div>
                        <RowConditionBuilder
                          :model-value="rowSec.rule.conditions"
                          :fields="activeTable.fields"
                          :table-key="activeTable.key"
                          :departments="context?.departments ?? []"
                          :users="context?.users ?? []"
                          :disabled="!canSave"
                          @update:model-value="conds => updateActionRowConditions(rowSec.action, conds)"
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
                        class="flex items-center justify-between gap-3 px-4 py-2"
                        :class="isLockedGrant('api', api.id, 'invoke') ? 'bg-muted/20' : 'hover:bg-muted/20'"
                      >
                        <div class="flex min-w-0 items-center gap-2.5">
                          <UTooltip
                            :text="existingGrantSource('api', api.id, 'invoke')"
                            :disabled="!isLockedGrant('api', api.id, 'invoke')"
                          >
                            <UCheckbox
                              :model-value="isEffectiveRule('api', api.id, 'invoke')"
                              :color="isLockedGrant('api', api.id, 'invoke') ? 'neutral' : 'primary'"
                              :disabled="!canSave || isLockedGrant('api', api.id, 'invoke')"
                              :class="isLockedGrant('api', api.id, 'invoke') && 'opacity-60'"
                              @update:model-value="val => setRule('api', api.id, 'invoke', val === true)"
                            />
                          </UTooltip>
                          <UBadge
                            :label="api.method"
                            :color="methodColor(api.method)"
                            variant="outline"
                            size="xs"
                            class="w-14 shrink-0 justify-center font-mono"
                          />
                          <div
                            class="min-w-0"
                            :class="isLockedGrant('api', api.id, 'invoke') && 'opacity-70'"
                          >
                            <div class="truncate font-mono text-xs font-medium text-highlighted">
                              {{ api.key }}
                            </div>
                            <div class="truncate font-mono text-[11px] text-dimmed">
                              {{ api.pattern }}
                            </div>
                          </div>
                        </div>
                        <div class="flex shrink-0 items-center gap-1.5">
                          <UTooltip
                            v-if="existingGrantInfo('api', api.id, 'invoke')"
                            :text="existingGrantSource('api', api.id, 'invoke')"
                          >
                            <span class="inline-flex h-5 max-w-44 items-center gap-1 rounded bg-muted px-1.5 text-[11px] text-muted">
                              <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                              <span class="truncate">{{ existingGrantInfo('api', api.id, 'invoke')!.shortLabel }}</span>
                            </span>
                          </UTooltip>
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
                  class="flex h-11 items-center gap-2.5 rounded-md px-2"
                  :class="isLockedGrant('component', comp.id, 'view') ? 'bg-muted/20' : 'hover:bg-muted/20'"
                >
                  <span class="size-5 shrink-0" />
                  <UTooltip
                    :text="existingGrantSource('component', comp.id, 'view')"
                    :disabled="!isLockedGrant('component', comp.id, 'view')"
                  >
                    <UCheckbox
                      :model-value="isEffectiveRule('component', comp.id, 'view')"
                      :color="isLockedGrant('component', comp.id, 'view') ? 'neutral' : 'primary'"
                      :disabled="!canSave || isLockedGrant('component', comp.id, 'view')"
                      :class="isLockedGrant('component', comp.id, 'view') && 'opacity-60'"
                      class="shrink-0"
                      @update:model-value="val => setRule('component', comp.id, 'view', val === true, comp.tableId)"
                    />
                  </UTooltip>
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
                  <div
                    class="min-w-0 flex-1"
                    :class="isLockedGrant('component', comp.id, 'view') && 'opacity-70'"
                  >
                    <div class="truncate text-xs leading-4 font-medium text-highlighted">
                      {{ comp.label }}
                    </div>
                    <div class="truncate font-mono text-[11px] leading-4 text-dimmed">
                      {{ comp.key }}
                    </div>
                  </div>
                  <UTooltip
                    v-if="existingGrantInfo('component', comp.id, 'view')"
                    :text="existingGrantSource('component', comp.id, 'view')"
                  >
                    <span class="inline-flex h-5 max-w-44 shrink-0 items-center gap-1 rounded bg-muted px-1.5 text-[11px] text-muted">
                      <UIcon name="i-lucide-lock" class="size-2.5 shrink-0 text-dimmed" />
                      <span class="truncate">{{ existingGrantInfo('component', comp.id, 'view')!.shortLabel }}</span>
                    </span>
                  </UTooltip>
                </div>
              </div>
            </div>
          </div>
        </ProScrollArea>

        <PolicyDelegationPanel
          v-else
          :context="context"
          :can-save="canSave"
          :rules="draft.rules"
          :has-rule="hasRule"
          :set-rule="setRule"
          :existing-grant-info="existingGrantInfo"
        />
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
            {{ !editing && assignTarget ? text('保存并授权', 'Save & assign') : text('保存策略', 'Save policy') }}
          </UButton>
        </div>
      </div>
    </template>
  </USlideover>
</template>
