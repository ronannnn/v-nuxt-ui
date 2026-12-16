import { computed, onMounted, reactive, ref, shallowRef, type Ref } from 'vue'
import { useRoute } from 'nuxt/app'
import { useToast } from '#imports'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { Filter, QueryMetadata, QueryRequest, QueryResult, ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { type AccessManagementAdapter, filterAndSortLocalRows } from './adapter'
import { makeField, makeMetadata } from './catalogHelpers'
import {
  formatAccessRowConditions,
  type AccessCapabilities,
  type AccessCondition,
  type AccessContext,
  type AccessEffect,
  type AccessLayer,
  type AccessPolicy,
  type AccessPolicyBinding,
  type AccessPolicyRowRule,
  type AccessPolicyRule,
  type AccessPreview,
  type AccessRuleLayer,
  type AccessSubjectAccessDetail,
  type AccessSubjectType
} from './engine'

export interface AccessRuleRow {
  id: number
  kind: 'rule' | 'row'
  rawId: number
  resourceType: AccessLayer
  resourceId?: number
  tableId?: number
  targetName: string
  action: string
  effect: AccessEffect
  priority: number | null
  scopeText: string
  enabled: boolean
  rawRule?: AccessPolicyRule
  rawRowRule?: AccessPolicyRowRule
}

export interface PendingAssignTarget {
  subjectType: AccessSubjectType
  subjectId: number
  subjectLabel: string
  includeChildren: boolean
}

export interface UseAccessManagementOptions {
  immediate?: boolean
}

const emptyCapabilities: AccessCapabilities = {
  policies: { view: false, create: false, edit: false, delete: false, export: false },
  bindings: { view: false, edit: false },
  preview: { view: false, impersonate: false }
}

function defaultPolicyMetadata(): QueryMetadata {
  return makeMetadata([
    makeField('name', 'string', ['contains', 'eq']),
    makeField('code', 'string', ['contains', 'eq']),
    makeField('description', 'string', ['contains', 'eq']),
    makeField('enabled', 'boolean', ['eq'])
  ])
}

function defaultUserMetadata(): QueryMetadata {
  return makeMetadata([
    makeField('nickname', 'string', ['contains', 'eq']),
    makeField('username', 'string', ['contains', 'eq']),
    makeField('department', 'string', ['contains', 'eq'])
  ])
}

export function applyLocalAccessQuery<T extends Record<string, any>>(items: T[], req: QueryRequest): QueryResult<T> {
  const list = filterAndSortLocalRows(items, req)
  const number = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
  const size = req.page?.size ?? 20
  const start = (number - 1) * size
  const pageItems = list.slice(start, start + size)
  return {
    items: pageItems,
    total: req.includeTotal ? list.length : undefined,
    pageInfo: { hasMore: start + pageItems.length < list.length, size, number }
  }
}

export function resolveAccessManager(
  props: { manager?: AccessManagementState, adapter?: AccessManagementAdapter },
  componentName: string
): AccessManagementState {
  if (props.manager) return props.manager
  if (props.adapter) return useAccessManagement(props.adapter)
  throw new Error(`${componentName} requires either :adapter or :manager`)
}

export function useAccessManagement(
  adapter: AccessManagementAdapter,
  options: UseAccessManagementOptions = {}
) {
  const { text } = useLibraryLocale()
  const route = useRoute()
  const toast = useToast()

  const context = shallowRef<AccessContext>()
  const grantTab = ref<'role' | 'department' | 'member'>(
    route.query.department ? 'department' : route.query.user ? 'member' : 'role'
  )
  const selectedRoleId = ref<number>(Number(route.query.role) || 1)
  const selectedPolicyId = ref<number>(0)
  const policySearch = ref('')
  const policyStatusFilter = ref<'all' | 'enabled' | 'disabled'>('all')
  const policyTableFilter = ref(0)
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')

  const editorOpen = ref(false)
  const editing = ref<AccessPolicy>()
  const pendingAssignTarget = ref<PendingAssignTarget | null>(null)
  const pendingSubjectAccess = shallowRef<AccessSubjectAccessDetail | undefined>(undefined)
  let pendingAccessGen = 0
  const ruleEditorOpen = ref(false)
  const editingRule = ref<AccessRuleRow>()
  const bindingEditorOpen = ref(false)
  const bindingGrantMode = ref<'policy' | 'exception'>('policy')
  const editingBinding = ref<AccessPolicyBinding>()

  const canManageRoles = ref(false)
  const roleModalOpen = ref(false)
  const editingRole = ref<{ id: number, version?: number, name: string, description?: string, status: string }>()
  const roleBusy = ref(false)
  const roleDraft = reactive({ name: '', description: '', status: 'active' as 'active' | 'inactive' })

  const preview = shallowRef<AccessPreview>()
  const selectedUser = ref(Number(route.query.user) || 2)
  const selectedDepartment = ref(Number(route.query.department) || 2)
  const ruleVersion = ref(0)
  const grantVersion = ref(0)
  const policyVersion = ref(0)

  const capabilities = computed<AccessCapabilities>(() => context.value?.capabilities ?? emptyCapabilities)
  const identity = computed(() => adapter.identity?.value ?? `user:${context.value?.currentUser?.id ?? 0}`)
  const activeTable = computed(() => context.value?.catalogue.tables[0])
  const newCondition = (fieldKey?: string): AccessCondition => ({
    groupNo: 1,
    joinType: 'and',
    fieldKey: fieldKey ?? activeTable.value?.fields[0]?.key ?? 'id',
    operator: 'eq',
    valueSource: 'literal',
    valueLiteral: '',
    enabled: true
  })

  const draft = reactive({ code: '', name: '', description: '', enabled: true, rules: [] as AccessPolicyRule[], rowRules: [] as AccessPolicyRowRule[] })
  const ruleDraft = reactive({ resourceType: 'table' as AccessLayer, tableId: 1, resourceId: 1, action: 'view', effect: 'allow' as AccessEffect, priority: 100, enabled: true, conditions: [] as AccessCondition[] })
  const bindingDraft = reactive({ policyId: 1, subjectType: 'role' as AccessSubjectType, subjectId: 2, includeChildren: false, enabled: true, description: '' })
  const exceptionDraft = reactive({ name: '', resourceType: 'column' as AccessRuleLayer, tableId: 1, resourceId: 1001, action: 'view', effect: 'deny' as AccessEffect, priority: 200 })

  const selectedPolicy = computed(() => context.value?.policies.find(p => p.id === selectedPolicyId.value) ?? context.value?.policies[0])
  const tableOptions = computed(() => context.value?.catalogue.tables.map(t => ({ label: t.label, value: t.id })) ?? [])
  const roleOptions = computed(() => context.value?.roles.map(r => ({ label: r.name, value: r.id, disabled: r.status !== 'active' })) ?? [])
  const policyOptions = computed(() => (context.value?.policies ?? []).map(p => ({ label: `${p.name} (${p.code})`, value: p.id })))
  const menuOptions = computed(() => context.value?.catalogue.menus.map(m => ({ label: `${m.name} (${m.path})`, value: m.id })) ?? [])
  const componentOptions = computed(() => context.value?.catalogue.components.map(c => ({ label: `${c.label} (${c.key})`, value: c.id })) ?? [])

  const actionLabel = (action: string) => ({
    assign: text('分配角色', 'Assign role'),
    grant: text('配置策略', 'Configure policies'),
    grant_tree: text('含下级配置策略', 'Configure subtree policies'),
    grant_all: text('全部范围授权', 'All scope grant'),
    grant_managed: text('所辖部门树授权', 'Managed subtree grant'),
    grant_own_tree: text('本部门树授权', 'Own subtree grant'),
    invoke: text('调用', 'Invoke'),
    view: text('读取', 'Read'),
    create: text('创建', 'Create'),
    edit: text('编辑', 'Edit'),
    delete: text('删除', 'Delete'),
    export: text('导出', 'Export'),
    filter: text('筛选', 'Filter'),
    sort: text('排序', 'Sort'),
    inspect_permissions: text('权限预览诊断', 'Inspect permissions')
  }[action] ?? action)

  function subjectName(p: Pick<AccessPolicyBinding, 'subjectType' | 'subjectId'>) {
    if (p.subjectType === 'role') return context.value?.roles.find(r => r.id === p.subjectId)?.name ?? `#${p.subjectId}`
    if (p.subjectType === 'department') return context.value?.departments.find(d => d.id === p.subjectId)?.name ?? `#${p.subjectId}`
    return context.value?.users.find(u => u.id === p.subjectId)?.nickname ?? `#${p.subjectId}`
  }
  const policyBindingsFor = (policyId: number) => (context.value?.bindings ?? []).filter(b => b.policyId === policyId)

  function ruleResourceName(rule: { resourceType: AccessRuleLayer, resourceId?: number, tableId?: number }) {
    if (rule.resourceType === 'role') return !rule.resourceId ? text('全部角色', 'All roles') : (context.value?.roles.find(r => r.id === rule.resourceId)?.name ?? `#${rule.resourceId}`)
    if (rule.resourceType === 'department') return !rule.resourceId ? text('动态部门范围', 'Dynamic department scope') : (context.value?.departments.find(d => d.id === rule.resourceId)?.name ?? `#${rule.resourceId}`)
    if (rule.resourceType === 'user') return !rule.resourceId ? text('动态成员范围', 'Dynamic member scope') : (context.value?.users.find(u => u.id === rule.resourceId)?.nickname ?? `#${rule.resourceId}`)
    if (rule.resourceType === 'api') return context.value?.catalogue.apis.find(a => a.id === rule.resourceId)?.key ?? `#${rule.resourceId}`
    if (rule.resourceType === 'menu') return context.value?.catalogue.menus.find(m => m.id === rule.resourceId)?.name ?? `#${rule.resourceId}`
    if (rule.resourceType === 'component') return context.value?.catalogue.components.find(c => c.id === rule.resourceId)?.label ?? `#${rule.resourceId}`
    if (rule.resourceType === 'table') return context.value?.catalogue.tables.find(t => t.id === (rule.resourceId ?? rule.tableId))?.label ?? `#${rule.resourceId}`
    const tbl = context.value?.catalogue.tables.find(t => t.id === rule.tableId)
    const field = tbl?.fields.find(f => f.id === rule.resourceId)
    return tbl && field ? `${tbl.label} · ${field.label}` : `#${rule.resourceId}`
  }

  const rowRuleTableName = (tableId: number) => context.value?.catalogue.tables.find(t => t.id === tableId)?.label ?? `#${tableId}`
  const formatRowScope = (rowRule: AccessPolicyRowRule): string => formatAccessRowConditions(rowRule)

  const usersSelectSource = computed<QuerySource<any>>(() => adapter.usersSource ?? {
    query: async req => applyLocalAccessQuery(context.value?.users ?? [], req),
    metadata: async () => defaultUserMetadata(),
    permissions: async (): Promise<ResourcePermission> => ({ resource: 'users', controlled: false, rowControlled: false, actions: { view: true }, columns: {} })
  })

  const policiesSource = computed<QuerySource<AccessPolicy> & { delete: (id: number) => Promise<void>, batchDelete: (ids: number[]) => Promise<void> }>(() => ({
    query: async (req) => {
      const items: AccessPolicy[] = []
      let page = 1
      let hasMore = true
      while (hasMore && page <= 10) {
        const res = await adapter.queryPolicies({ q: policySearch.value.trim(), status: policyStatusFilter.value, tableId: policyTableFilter.value || undefined, page, pageSize: 100 })
        items.push(...res.items)
        hasMore = res.hasMore
        page += 1
      }
      return applyLocalAccessQuery(items, req)
    },
    metadata: signal => adapter.policiesMetadata ? adapter.policiesMetadata(signal) : Promise.resolve(defaultPolicyMetadata()),
    permissions: async (signal) => {
      const basePerm: ResourcePermission = adapter.policiesPermissions
        ? await adapter.policiesPermissions(signal).catch(() => ({ resource: 'policies', controlled: true, rowControlled: false, actions: {}, columns: {} }))
        : { resource: 'policies', controlled: true, rowControlled: false, actions: {}, columns: {} }
      return { ...basePerm, actions: { ...basePerm.actions, ...capabilities.value.policies } }
    },
    delete: async (id: number) => {
      await adapter.deletePolicy(id)
      preview.value = undefined
      await refreshContext()
      policyVersion.value++
      grantVersion.value++
    },
    batchDelete: async (ids: number[]) => {
      await adapter.batchDeletePolicies(ids)
      preview.value = undefined
      await refreshContext()
      policyVersion.value++
      grantVersion.value++
    }
  }))

  async function refreshContext() {
    const ctx = await adapter.loadContext()
    context.value = ctx
    if (!selectedPolicyId.value || !ctx.policies.some(p => p.id === selectedPolicyId.value)) selectedPolicyId.value = ctx.policies[0]?.id ?? 0
    if (!ctx.roles.some(r => r.id === selectedRoleId.value)) selectedRoleId.value = ctx.roles[0]?.id ?? 1
    if (ctx.departments.length && !ctx.departments.some(d => d.id === selectedDepartment.value)) selectedDepartment.value = ctx.departments[0]!.id
    if (ctx.users.length && !ctx.users.some(u => u.id === selectedUser.value)) selectedUser.value = ctx.users[0]!.id
    return ctx
  }

  async function load() {
    loading.value = true
    error.value = ''
    try {
      await refreshContext()
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      loading.value = false
    }
    try {
      canManageRoles.value = adapter.canManageRoles ? await adapter.canManageRoles() : Boolean(capabilities.value.policies.edit)
    } catch {
      canManageRoles.value = false
    }
  }

  if (options.immediate !== false) {
    onMounted(load)
  }

  function edit(policy?: AccessPolicy) {
    pendingAccessGen++
    pendingAssignTarget.value = null
    pendingSubjectAccess.value = undefined
    editing.value = policy
    error.value = ''
    Object.assign(draft, policy
      ? { code: policy.code, name: policy.name, description: policy.description, enabled: policy.enabled, rules: JSON.parse(JSON.stringify(policy.rules)), rowRules: JSON.parse(JSON.stringify(policy.rowRules)) }
      : { code: '', name: '', description: '', enabled: true, rules: [], rowRules: [] })
    editorOpen.value = true
  }

  function openNewPolicyForSubject(preset: { subjectType: AccessSubjectType, subjectId: number, includeChildren?: boolean }) {
    const gen = ++pendingAccessGen
    editing.value = undefined
    error.value = ''
    pendingSubjectAccess.value = undefined
    Object.assign(draft, { code: '', name: '', description: '', enabled: true, rules: [], rowRules: [] })
    pendingAssignTarget.value = {
      subjectType: preset.subjectType,
      subjectId: preset.subjectId,
      subjectLabel: subjectName({ subjectType: preset.subjectType, subjectId: preset.subjectId }),
      includeChildren: preset.subjectType === 'department' ? (preset.includeChildren ?? true) : false
    }
    editorOpen.value = true
    void adapter.fetchSubjectAccess(preset.subjectType, preset.subjectId)
      .then((detail) => {
        if (gen === pendingAccessGen) pendingSubjectAccess.value = detail
      })
      .catch(() => {
        if (gen === pendingAccessGen) pendingSubjectAccess.value = undefined
      })
  }

  async function runMutation(
    fn: () => Promise<void>,
    opts: { success?: string, versions?: Array<'rule' | 'policy' | 'grant'>, closeModal?: Ref<boolean> } = {}
  ) {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      await fn()
      if (opts.closeModal) opts.closeModal.value = false
      await refreshContext()
      if (opts.versions?.includes('rule')) ruleVersion.value++
      if (opts.versions?.includes('policy')) policyVersion.value++
      if (opts.versions?.includes('grant')) grantVersion.value++
      preview.value = undefined
      if (opts.success) toast.add({ title: opts.success, color: 'success', icon: 'i-lucide-check-circle-2' })
    } catch (cause) {
      error.value = (cause as Error).message
      toast.add({
        title: text('操作失败', 'Update failed'),
        description: error.value,
        color: 'error',
        icon: 'i-lucide-circle-alert'
      })
    } finally {
      busy.value = false
    }
  }

  const persistPolicyPayload = async (policy: AccessPolicy, nextRules: AccessPolicyRule[], nextRowRules: AccessPolicyRowRule[]) => {
    const saved = await adapter.savePolicy({
      id: policy.id,
      version: policy.version,
      code: policy.code,
      name: policy.name,
      description: policy.description,
      enabled: policy.enabled,
      rules: nextRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest)),
      rowRules: nextRowRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest))
    }, true)
    selectedPolicyId.value = saved.id
  }

  async function createPolicyAndBind(
    policyPayload: Record<string, any>,
    bindingPayload: (policyId: number) => Record<string, any>
  ): Promise<AccessPolicy> {
    const created = await adapter.savePolicy(policyPayload, false)
    try {
      await adapter.saveBinding(bindingPayload(created.id), false)
    } catch (err) {
      await adapter.deletePolicy(created.id).catch(() => undefined)
      throw err
    }
    return created
  }

  async function save() {
    const base = editing.value
    const assignTarget = !base && pendingAssignTarget.value ? { ...pendingAssignTarget.value } : null
    await runMutation(async () => {
      const policyPayload = {
        ...(base ? { id: base.id, version: base.version } : {}),
        code: draft.code.trim(),
        name: draft.name.trim(),
        description: draft.description,
        enabled: draft.enabled,
        rules: draft.rules.map(({ id, tableId, ...rest }) => {
          const cleanTableId = ['table', 'column'].includes(rest.resourceType)
            ? (rest.resourceType === 'table' ? rest.resourceId : tableId)
            : rest.resourceType === 'component' ? tableId : undefined
          return { ...(id > 0 ? { id } : {}), ...(cleanTableId ? { tableId: cleanTableId } : {}), ...rest }
        }),
        rowRules: draft.rowRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest))
      }
      const saved = assignTarget
        ? await createPolicyAndBind(policyPayload, policyId => ({
            policyId,
            subjectType: assignTarget.subjectType,
            subjectId: assignTarget.subjectId,
            includeChildren: assignTarget.subjectType === 'department' ? assignTarget.includeChildren : false,
            enabled: true,
            description: `${assignTarget.subjectType === 'role' ? text('角色授权绑定', 'Role binding') : assignTarget.subjectType === 'department' ? text('部门直绑', 'Dept binding') : text('成员直绑', 'User binding')} · ${assignTarget.subjectLabel}`
          }))
        : await adapter.savePolicy(policyPayload, Boolean(base))
      if (assignTarget) {
        pendingAssignTarget.value = null
        pendingSubjectAccess.value = undefined
      }
      selectedPolicyId.value = saved.id
    }, {
      success: assignTarget
        ? text(`策略已创建并授权给「${assignTarget.subjectLabel}」`, `Policy created and assigned to ${assignTarget.subjectLabel}`)
        : text('权限策略已保存', 'Policy saved'),
      versions: ['rule', 'policy', 'grant'],
      closeModal: editorOpen
    })
  }

  async function toggleEnabled(policy: AccessPolicy) {
    if (!capabilities.value.policies.edit) return
    await runMutation(
      () => adapter.savePolicy({ ...policy, enabled: !policy.enabled }, true).then(() => undefined),
      {
        success: !policy.enabled
          ? text(`已启用策略「${policy.name}」`, `Enabled policy "${policy.name}"`)
          : text(`已停用策略「${policy.name}」`, `Disabled policy "${policy.name}"`),
        versions: ['policy', 'grant']
      }
    )
  }

  function openRuleEditor(row?: AccessRuleRow, policyId?: number) {
    if (policyId) selectedPolicyId.value = policyId
    editingRule.value = row
    error.value = ''
    const defaultTableId = tableOptions.value[0]?.value || 1
    if (row?.rawRowRule) {
      Object.assign(ruleDraft, {
        resourceType: 'row' as AccessLayer, tableId: row.rawRowRule.tableId, resourceId: row.rawRowRule.tableId,
        action: row.rawRowRule.action, effect: 'allow' as AccessEffect, priority: 100, enabled: row.rawRowRule.enabled,
        conditions: JSON.parse(JSON.stringify(row.rawRowRule.conditions))
      })
    } else if (row?.rawRule) {
      Object.assign(ruleDraft, {
        resourceType: row.rawRule.resourceType, tableId: row.rawRule.tableId ?? defaultTableId, resourceId: row.rawRule.resourceId ?? defaultTableId,
        action: row.rawRule.action, effect: row.rawRule.effect, priority: row.rawRule.priority, enabled: row.rawRule.enabled, conditions: []
      })
    } else {
      Object.assign(ruleDraft, {
        resourceType: 'table' as AccessLayer, tableId: defaultTableId, resourceId: defaultTableId,
        action: 'view', effect: 'allow' as AccessEffect, priority: 100, enabled: true, conditions: []
      })
    }
    ruleEditorOpen.value = true
  }

  const resolvePolicy = (policyId?: number) => (policyId ? context.value?.policies.find(p => p.id === policyId) : undefined) ?? selectedPolicy.value

  async function saveRule() {
    const policy = selectedPolicy.value
    if (!policy) return
    await runMutation(async () => {
      const nextRules = [...policy.rules]
      const nextRowRules = [...policy.rowRules]
      if (ruleDraft.resourceType === 'row') {
        const nextRow: AccessPolicyRowRule = { id: editingRule.value?.kind === 'row' ? editingRule.value.rawId : 0, tableId: ruleDraft.tableId, action: ruleDraft.action, enabled: ruleDraft.enabled, conditions: ruleDraft.conditions }
        const idx = editingRule.value?.kind === 'row' ? nextRowRules.findIndex(r => r.id === editingRule.value!.rawId) : -1
        if (idx >= 0) nextRowRules.splice(idx, 1, nextRow)
        else nextRowRules.push(nextRow)
      } else {
        const rt = ruleDraft.resourceType as AccessRuleLayer
        const nextRule: AccessPolicyRule = {
          id: editingRule.value?.kind === 'rule' ? editingRule.value.rawId : 0,
          resourceType: rt,
          resourceId: ruleDraft.resourceId,
          ...(['table', 'column'].includes(rt) ? { tableId: rt === 'table' ? ruleDraft.resourceId : ruleDraft.tableId } : {}),
          action: ruleDraft.action,
          effect: ruleDraft.effect,
          priority: ruleDraft.priority,
          enabled: ruleDraft.enabled
        }
        const idx = editingRule.value?.kind === 'rule' ? nextRules.findIndex(r => r.id === editingRule.value!.rawId) : -1
        if (idx >= 0) nextRules.splice(idx, 1, nextRule)
        else nextRules.push(nextRule)
      }
      await persistPolicyPayload(policy, nextRules, nextRowRules)
    }, { success: text('规则已保存', 'Rule saved'), versions: ['rule', 'policy'], closeModal: ruleEditorOpen })
  }

  async function toggleRuleEnabled(row: AccessRuleRow, policyId?: number) {
    const policy = resolvePolicy(policyId)
    if (!policy || !capabilities.value.policies.edit) return
    await runMutation(() => persistPolicyPayload(
      policy,
      policy.rules.map(r => (row.kind === 'rule' && r.id === row.rawId ? { ...r, enabled: !r.enabled } : r)),
      policy.rowRules.map(r => (row.kind === 'row' && r.id === row.rawId ? { ...r, enabled: !r.enabled } : r))
    ), { success: text('规则状态已更新', 'Rule status updated'), versions: ['rule', 'policy'] })
  }

  async function deleteRule(row: AccessRuleRow, policyId?: number) {
    const policy = resolvePolicy(policyId)
    if (!policy || !capabilities.value.policies.edit) return
    await runMutation(() => persistPolicyPayload(
      policy,
      row.kind === 'rule' ? policy.rules.filter(r => r.id !== row.rawId) : policy.rules,
      row.kind === 'row' ? policy.rowRules.filter(r => r.id !== row.rawId) : policy.rowRules
    ), { success: text('规则已删除', 'Rule deleted'), versions: ['rule', 'policy'] })
  }

  async function setMenuRule(menuId: number, effect: AccessEffect | null, policyId?: number) {
    const policy = resolvePolicy(policyId)
    if (!policy || !capabilities.value.policies.edit) return
    await runMutation(() => {
      const remaining = policy.rules.filter(r => !(r.resourceType === 'menu' && r.resourceId === menuId && r.action === 'view'))
      if (effect) remaining.push({ id: 0, resourceType: 'menu', resourceId: menuId, action: 'view', effect, priority: effect === 'deny' ? 200 : 100, enabled: true })
      return persistPolicyPayload(policy, remaining, policy.rowRules)
    }, { success: text('菜单权限规则已更新', 'Menu rule updated'), versions: ['rule', 'policy'] })
  }

  const canDelegateGrants = computed(() => capabilities.value.policies.edit || capabilities.value.bindings.edit || Boolean(context.value?.canGrantAnySubject))

  async function toggleSubjectPolicyBinding(subjectType: AccessSubjectType, subjectId: number, policyId: number, includeChildren = false) {
    if (!canDelegateGrants.value) return
    const existing = (context.value?.bindings ?? []).find(b => b.subjectType === subjectType && b.subjectId === subjectId && b.policyId === policyId)
    const policyName = context.value?.policies.find(p => p.id === policyId)?.name ?? `#${policyId}`
    const sName = subjectName({ subjectType, subjectId })
    const unbinding = Boolean(existing && existing.enabled)
    await runMutation(async () => {
      if (existing && existing.enabled) await adapter.deleteBinding(existing.id)
      else if (existing) {
        await adapter.saveBinding({
          id: existing.id, version: existing.version, policyId: existing.policyId, subjectType: existing.subjectType, subjectId: existing.subjectId,
          ...(subjectType === 'department' ? { includeChildren: Boolean(existing.includeChildren) } : {}), enabled: true, description: existing.description
        }, true)
      } else {
        await adapter.saveBinding({
          policyId, subjectType, subjectId, ...(subjectType === 'department' ? { includeChildren } : {}), enabled: true,
          description: `${subjectType === 'role' ? text('角色授权绑定', 'Role binding') : subjectType === 'department' ? text('部门直绑', 'Dept binding') : text('成员直绑', 'User binding')} · ${sName}`
        }, false)
      }
    }, {
      success: unbinding
        ? text(`已取消「${sName}」的策略「${policyName}」`, `Unbound "${policyName}" from ${sName}`)
        : text(`已为「${sName}」绑定策略「${policyName}」`, `Bound "${policyName}" to ${sName}`),
      versions: ['grant']
    })
  }

  async function setDepartmentPolicyIncludeChildren(binding: AccessPolicyBinding, includeChildren: boolean) {
    if (!canDelegateGrants.value) return
    const deptName = subjectName({ subjectType: binding.subjectType, subjectId: binding.subjectId })
    await runMutation(() => adapter.saveBinding({ ...binding, includeChildren }, true), {
      success: includeChildren
        ? text(`已开启「${deptName}」策略下发子部门`, `Enabled sub-department cascade for ${deptName}`)
        : text(`已设为仅作用于「${deptName}」本部门`, `Restricted policy to ${deptName} only`),
      versions: ['grant']
    })
  }

  async function toggleUserDirectRole(userId: number, roleId: number, checked: boolean) {
    const user = context.value?.users.find(u => u.id === userId)
    if (!user || !canDelegateGrants.value) return
    const roleName = context.value?.roles.find(r => r.id === roleId)?.name ?? `#${roleId}`
    const nextRoleIds = checked ? [...new Set([...user.roles, roleId])] : user.roles.filter(id => id !== roleId)
    await runMutation(() => adapter.updateUserRoles(userId, user.version ?? 1, nextRoleIds), {
      success: checked
        ? text(`已为「${user.nickname}」分配角色「${roleName}」`, `Assigned "${roleName}" to ${user.nickname}`)
        : text(`已移除「${user.nickname}」的角色「${roleName}」`, `Removed "${roleName}" from ${user.nickname}`),
      versions: ['grant']
    })
  }

  async function setDepartmentSharedRoles(departmentId: number, roles: { roleId: number, includeChildren: boolean }[]) {
    if (!canDelegateGrants.value) return
    await runMutation(() => adapter.updateDepartmentRoles(departmentId, 0, roles), {
      success: text('部门共享角色已更新', 'Department shared roles updated'),
      versions: ['grant']
    })
  }

  function openExceptionBinding(preset?: { subjectType?: AccessSubjectType, subjectId?: number, resourceType?: AccessRuleLayer, tableId?: number, resourceId?: number }) {
    editingBinding.value = undefined
    bindingGrantMode.value = 'exception'
    error.value = ''
    const defaultTableId = preset?.tableId || tableOptions.value[0]?.value || 1
    const firstFieldId = context.value?.catalogue.tables.find(t => t.id === defaultTableId)?.fields[0]?.id ?? 1001
    const rType = preset?.resourceType ?? 'column'
    Object.assign(bindingDraft, { policyId: selectedPolicy.value?.id || context.value?.policies[0]?.id || 1, subjectType: preset?.subjectType ?? 'role', subjectId: preset?.subjectId ?? (roleOptions.value[0]?.value ?? 1), includeChildren: false, enabled: true, description: '' })
    Object.assign(exceptionDraft, { name: '', resourceType: rType, tableId: defaultTableId, resourceId: preset?.resourceId ?? firstFieldId, action: rType === 'role' ? 'assign' : rType === 'api' ? 'invoke' : 'view', effect: 'deny' as AccessEffect, priority: 200 })
    bindingEditorOpen.value = true
  }

  async function saveBinding() {
    await runMutation(async () => {
      if (!editingBinding.value && bindingGrantMode.value === 'exception') {
        const targetName = ruleResourceName({ resourceType: exceptionDraft.resourceType, resourceId: exceptionDraft.resourceId, tableId: exceptionDraft.tableId })
        const sName = subjectName({ subjectType: bindingDraft.subjectType, subjectId: bindingDraft.subjectId })
        const autoName = exceptionDraft.name.trim() || `${text('例外', 'Exception')} · ${exceptionDraft.effect === 'deny' ? text('拒绝', 'Deny') : text('允许', 'Allow')} ${sName} · ${targetName} (${actionLabel(exceptionDraft.action)})`
        await createPolicyAndBind({
          code: `quick-${Date.now().toString(36).slice(-5)}`,
          name: autoName,
          description: `${text('额外授权创建', 'Created via exception assignment')} · ${sName}`,
          enabled: true,
          rules: [{
            resourceType: exceptionDraft.resourceType,
            resourceId: exceptionDraft.resourceId,
            ...(['table', 'column'].includes(exceptionDraft.resourceType) ? { tableId: exceptionDraft.resourceType === 'table' ? exceptionDraft.resourceId : exceptionDraft.tableId } : {}),
            action: exceptionDraft.action,
            effect: exceptionDraft.effect,
            priority: exceptionDraft.priority,
            enabled: true
          }],
          rowRules: []
        }, policyId => ({
          policyId,
          subjectType: bindingDraft.subjectType,
          subjectId: bindingDraft.subjectId,
          ...(bindingDraft.subjectType === 'department' ? { includeChildren: Boolean(bindingDraft.includeChildren) } : {}),
          enabled: true,
          description: autoName
        }))
        return
      }
      await adapter.saveBinding({
        policyId: bindingDraft.policyId,
        subjectType: bindingDraft.subjectType,
        subjectId: bindingDraft.subjectId,
        ...(bindingDraft.subjectType === 'department' ? { includeChildren: Boolean(bindingDraft.includeChildren) } : {}),
        enabled: bindingDraft.enabled,
        description: bindingDraft.description,
        ...(editingBinding.value ? { id: editingBinding.value.id, version: editingBinding.value.version } : {})
      }, Boolean(editingBinding.value))
    }, {
      success: bindingGrantMode.value === 'exception' && !editingBinding.value ? text('额外授权已生效', 'Exception assignment applied') : text('策略分配已保存', 'Policy binding saved'),
      versions: bindingGrantMode.value === 'exception' && !editingBinding.value ? ['rule', 'policy', 'grant'] : ['grant'],
      closeModal: bindingEditorOpen
    })
  }

  async function openRoleModal(role?: { id: number, name: string, status: string, description?: string }) {
    editingRole.value = role
    Object.assign(roleDraft, role ? { name: role.name, description: role.description ?? '', status: role.status === 'inactive' ? 'inactive' : 'active' } : { name: '', description: '', status: 'active' })
    roleModalOpen.value = true
    if (role && adapter.getRoleDetail) {
      try {
        const fresh = await adapter.getRoleDetail(role.id)
        editingRole.value = { ...role, version: fresh.version, description: String(fresh.description ?? '') }
        roleDraft.description = String(fresh.description ?? '')
      } catch {
        // Keep snapshot if detail endpoint is restricted
      }
    }
  }

  async function saveRole() {
    if (roleBusy.value || !roleDraft.name.trim()) return
    roleBusy.value = true
    try {
      const payload = { name: roleDraft.name.trim(), description: roleDraft.description.trim() || roleDraft.name.trim(), status: roleDraft.status }
      if (editingRole.value) {
        if (!adapter.updateRole) throw new Error(text('当前适配器未配置角色更新接口', 'Role update is not configured on adapter'))
        await adapter.updateRole({ id: editingRole.value.id, version: Number(editingRole.value.version ?? 1), ...payload })
      } else {
        if (!adapter.createRole) throw new Error(text('当前适配器未配置角色创建接口', 'Role creation is not configured on adapter'))
        selectedRoleId.value = Number((await adapter.createRole(payload)).id)
      }
      roleModalOpen.value = false
      await refreshContext()
      grantVersion.value++
      toast.add({ title: editingRole.value ? text('角色已更新', 'Role updated') : text('角色已创建', 'Role created'), color: 'success', icon: 'i-lucide-check-circle-2' })
    } catch (err: any) {
      toast.add({ title: err?.message ?? text('保存失败', 'Save failed'), color: 'error', icon: 'i-lucide-circle-alert' })
    } finally {
      roleBusy.value = false
    }
  }

  async function deleteRole(roleId: number) {
    if (roleBusy.value) return
    roleBusy.value = true
    try {
      if (!adapter.deleteRole) throw new Error(text('当前适配器未配置角色删除接口', 'Role deletion is not configured on adapter'))
      await adapter.deleteRole(roleId)
      await refreshContext()
      grantVersion.value++
      toast.add({ title: text('角色已删除', 'Role deleted'), color: 'success', icon: 'i-lucide-check-circle-2' })
    } catch (err: any) {
      toast.add({ title: err?.message ?? text('删除失败', 'Delete failed'), color: 'error', icon: 'i-lucide-circle-alert' })
    } finally {
      roleBusy.value = false
    }
  }

  return {
    text, identity, context, capabilities, grantTab, selectedRoleId,
    policySearch, policyStatusFilter, policyTableFilter, loading, busy, error,
    editorOpen, editing, pendingAssignTarget, pendingSubjectAccess, ruleEditorOpen, editingRule, bindingEditorOpen, bindingGrantMode, editingBinding,
    canManageRoles, roleModalOpen, editingRole, roleBusy, roleDraft, preview, selectedUser, selectedDepartment,
    ruleVersion, grantVersion, policyVersion, draft, ruleDraft, bindingDraft, exceptionDraft,
    tableOptions, roleOptions, policyOptions, menuOptions, componentOptions, usersSelectSource,
    actionLabel, subjectName, policyBindingsFor, ruleResourceName, rowRuleTableName, formatRowScope, policiesSource,
    reload: load, refreshContext, edit, save, toggleEnabled, openRuleEditor, saveRule, toggleRuleEnabled, deleteRule, setMenuRule,
    toggleSubjectPolicyBinding, setDepartmentPolicyIncludeChildren, toggleUserDirectRole, setDepartmentSharedRoles,
    openExceptionBinding, openNewPolicyForSubject, saveBinding, openRoleModal, saveRole, deleteRole,
    querySubjects: adapter.querySubjects,
    queryPolicies: adapter.queryPolicies,
    fetchSubjectAccess: adapter.fetchSubjectAccess,
    fetchTargetPreview: adapter.fetchTargetPreview,
    newCondition
  }
}

export type AccessManagementState = ReturnType<typeof useAccessManagement>
export type { Filter }
