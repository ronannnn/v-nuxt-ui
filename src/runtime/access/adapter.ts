import type { ComputedRef, Ref } from 'vue'
import type { createInfraClient } from '../infra/client'
import type { Filter, MenuNode, QueryMetadata, QueryRequest, ResourcePermission, Sort } from '../infra/contracts'
import { matchesFilter } from '../infra/local'
import type { QuerySource } from '../infra/useResourceQuery'
import {
  type AccessActor,
  type AccessCapabilities,
  type AccessContext,
  type AccessDelegationSummary,
  type AccessDepartment,
  type AccessMatchedGrant,
  type AccessPolicy,
  type AccessPolicyBinding,
  type AccessPolicyRule,
  type AccessPolicySourceRef,
  type AccessPreview,
  type AccessPreviewTargetType,
  type AccessPaginatedResult,
  type AccessSubjectAccessDetail,
  type AccessSubjectPolicyDetail,
  type AccessSubjectQueryItem,
  type AccessSubjectType,
  type AccessUser,
  SYSTEM_READONLY_FIELDS,
  apiTouchesTable,
  buildActorFromAccessContext,
  buildMenuTree,
  collectDeptAncestors,
  createPolicyEvaluator,
  departmentDelegationDecision,
  formatAccessRowConditions,
  roleDelegationDecision,
  userDelegationDecision
} from './engine'

export interface AccessRoleFormPayload {
  name: string
  description: string
  status: 'active' | 'inactive'
}

export interface AccessManagementAdapter {
  identity?: ComputedRef<string> | Ref<string>
  loadContext: () => Promise<AccessContext>
  canManageRoles?: () => Promise<boolean>
  querySubjects: (params: {
    subjectType: AccessSubjectType
    q?: string
    departmentId?: number
    filter?: Filter
    sort?: Sort[]
    page?: number
    pageSize?: number
  }) => Promise<AccessPaginatedResult<AccessSubjectQueryItem>>
  queryPolicies: (params: {
    q?: string
    status?: 'all' | 'enabled' | 'disabled'
    tableId?: number
    excludeIds?: number[]
    page?: number
    pageSize?: number
  }) => Promise<AccessPaginatedResult<AccessPolicy>>
  fetchSubjectAccess: (subjectType: AccessSubjectType, subjectId: number) => Promise<AccessSubjectAccessDetail>
  fetchTargetPreview: (targetType: AccessPreviewTargetType, targetId: number, resource: string) => Promise<AccessPreview>
  policiesMetadata?: (signal?: AbortSignal) => Promise<QueryMetadata>
  policiesPermissions?: (signal?: AbortSignal) => Promise<ResourcePermission>
  savePolicy: (payload: Record<string, any>, isUpdate: boolean) => Promise<AccessPolicy>
  deletePolicy: (id: number) => Promise<void>
  batchDeletePolicies: (ids: number[]) => Promise<void>
  saveBinding: (payload: Record<string, any>, isUpdate: boolean) => Promise<void>
  deleteBinding: (id: number) => Promise<void>
  updateUserRoles: (userId: number, version: number, roleIds: number[]) => Promise<void>
  updateDepartmentRoles: (
    departmentId: number,
    version: number,
    roles: Array<{ roleId: number, includeChildren: boolean }>
  ) => Promise<void>
  getRoleDetail?: (roleId: number) => Promise<{ id: number, version?: number, description?: string }>
  createRole?: (payload: AccessRoleFormPayload) => Promise<{ id: number }>
  updateRole?: (payload: AccessRoleFormPayload & { id: number, version: number }) => Promise<void>
  deleteRole?: (roleId: number) => Promise<void>
  usersSource?: QuerySource<any>
  onMutated?: () => void | Promise<void>
}

export interface InfraAccessPaths {
  policies?: string
  bindings?: string
  tables?: string
  columns?: string
  roles?: string
  departments?: string
  users?: string
}

export interface InfraAccessAdapterOptions {
  identity?: ComputedRef<string> | Ref<string>
  paths?: InfraAccessPaths
  mapApiTableIds?: (api: { id: number, key: string, method: string, pattern: string }, tables: AccessContext['catalogue']['tables']) => number[]
  updateUserRoles?: (client: InfraClientInstance, userId: number, version: number, roleIds: number[]) => Promise<void>
  onMutated?: () => void | Promise<void>
}

export interface AccessBffAdapterOptions {
  client: InfraClientInstance
  workspaceResource?: (name: string) => {
    metadata: (signal?: AbortSignal) => Promise<QueryMetadata>
    permissions: (signal?: AbortSignal) => Promise<ResourcePermission>
    detail: (id: number) => Promise<Record<string, any>>
    create: (payload: Record<string, any>) => Promise<{ id: number, version: number }>
    update: (payload: Record<string, any> & { id: number, version: number }) => Promise<unknown>
    delete: (id: number) => Promise<unknown>
  }
  identity?: ComputedRef<string> | Ref<string>
  usersSource?: QuerySource<any>
  onMutated?: () => void | Promise<void>
}

type InfraClientInstance = ReturnType<typeof createInfraClient>

export function filterAndSortLocalRows<T extends Record<string, any>>(
  rows: T[],
  opts: { filter?: Filter, sort?: Sort[] }
): T[] {
  let list = opts.filter ? rows.filter(row => matchesFilter(row, opts.filter)) : [...rows]
  if (opts.sort?.length) {
    list = [...list].sort((a, b) => {
      for (const s of opts.sort!) {
        const av = a[s.field]
        const bv = b[s.field]
        if (av === bv) continue
        if (av === undefined || av === null) return s.direction === 'desc' ? 1 : -1
        if (bv === undefined || bv === null) return s.direction === 'desc' ? -1 : 1
        const cmp = av > bv ? 1 : -1
        return s.direction === 'desc' ? -cmp : cmp
      }
      return 0
    })
  }
  return list
}

function paginateLocalRows<T extends Record<string, any>>(
  rows: T[],
  opts: { filter?: Filter, sort?: Sort[], page?: number, pageSize?: number }
): AccessPaginatedResult<T> {
  const list = filterAndSortLocalRows(rows, opts)
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.max(1, Math.min(opts.pageSize ?? 20, 500))
  const start = (page - 1) * pageSize
  const items = list.slice(start, start + pageSize)
  return {
    items,
    total: list.length,
    page,
    pageSize,
    hasMore: start + items.length < list.length
  }
}

function isSubjectGrantAllowed(
  context: AccessContext,
  actor: AccessActor | undefined,
  subjectType: AccessSubjectType,
  subjectId: number
): boolean {
  if (!actor) return Boolean(context.capabilities.policies.edit || context.capabilities.bindings.edit || context.canGrantAnySubject)
  if (context.capabilities.policies.edit && context.capabilities.bindings.edit && context.canGrantAnySubject) return true
  if (subjectType === 'user' && subjectId === actor.id) return false
  if (subjectType === 'role') return roleDelegationDecision(context.policies, context.bindings, actor, subjectId, 'grant').allowed
  if (subjectType === 'department') {
    const ancestors = collectDeptAncestors(subjectId, context.departments).slice(1)
    return departmentDelegationDecision(context.policies, context.bindings, actor, subjectId, ancestors).allowed
  }
  const target = context.users.find(u => u.id === subjectId)
  return Boolean(target && userDelegationDecision(context.policies, context.bindings, actor, { id: target.id, departmentId: target.departmentId }).allowed)
}

function evaluateLocalResourceCapability(
  context: AccessContext,
  evaluator: ReturnType<typeof createPolicyEvaluator>,
  apiIdByKey: Map<string, number>,
  resource: string
): ResourcePermission {
  const table = context.catalogue.tables.find(t => t.key === resource) ?? context.catalogue.tables[0]
  if (!table) {
    return { resource, controlled: false, rowControlled: false, actions: {}, columns: {} }
  }
  const canApi = (opKey: string) => {
    const id = apiIdByKey.get(opKey)
    return id !== undefined && evaluator.decide('api', id, 'invoke').allowed
  }
  const canTable = (act: string) => evaluator.decide('table', table.id, act).allowed
  const canCol = (fieldKey: string, act: string) => {
    if ((act === 'create' || act === 'edit') && SYSTEM_READONLY_FIELDS.has(fieldKey)) return false
    if (!canTable(act)) return false
    const col = table.fields.find(c => c.key === fieldKey)
    return !!col && evaluator.decide('column', col.id, act).allowed
  }
  const actions: Record<string, boolean> = Object.fromEntries(
    ['view', 'create', 'edit', 'delete', 'export'].map(action => [
      action,
      canTable(action) && (apiIdByKey.has(`${resource}.${action === 'view' ? 'query' : action}`)
        ? canApi(`${resource}.${action === 'view' ? 'query' : action}`)
        : true)
    ])
  )
  actions.export = Boolean(actions.export && actions.view)
  if (resource === 'policies') actions.inspect_permissions = canTable('inspect_permissions')

  return {
    resource,
    controlled: true,
    rowControlled: evaluator.activeBindings.some(({ policy }) => policy.rowRules.some(r => r.enabled && r.tableId === table.id)),
    actions,
    columns: Object.fromEntries(
      table.fields.map((f) => {
        const canView = Boolean(actions.view && canCol(f.key, 'view'))
        return [
          f.key,
          {
            view: canView,
            create: Boolean(actions.create && canCol(f.key, 'create')),
            edit: Boolean(actions.edit && canCol(f.key, 'edit')),
            filter: canView,
            sort: canView,
            export: canView
          }
        ]
      })
    )
  }
}

function summarizeLocalDelegation(
  context: AccessContext,
  actor: AccessActor,
  activePairs: Array<{ policy: AccessPolicy }>
): AccessDelegationSummary {
  const roleSourceMap = new Map<number, AccessPolicySourceRef>()
  const deptSourceMap = new Map<number, AccessPolicySourceRef>()
  const userSourceMap = new Map<number, AccessPolicySourceRef>()
  const recordSource = (map: Map<number, AccessPolicySourceRef>, matched?: { policyId?: number, policyName?: string }) => {
    if (matched?.policyId && matched?.policyName && !map.has(matched.policyId)) {
      map.set(matched.policyId, { id: matched.policyId, name: matched.policyName })
    }
  }
  const collectRoles = (act: 'assign' | 'grant') => context.roles.flatMap((r) => {
    const dec = roleDelegationDecision(context.policies, context.bindings, actor, r.id, act)
    if (!dec.allowed) return []
    recordSource(roleSourceMap, dec.matched)
    return [{ id: r.id, name: r.name, status: r.status, policyId: dec.matched?.policyId, policyName: dec.matched?.policyName }]
  })
  const assignableRoles = collectRoles('assign')
  const grantableRoles = collectRoles('grant')
  const grantableDepartments = context.departments.flatMap((d) => {
    const dec = departmentDelegationDecision(context.policies, context.bindings, actor, d.id, collectDeptAncestors(d.id, context.departments).slice(1))
    if (!dec.allowed) return []
    recordSource(deptSourceMap, dec.matched)
    return [{ id: d.id, name: d.name, code: d.code, policyId: dec.matched?.policyId, policyName: dec.matched?.policyName }]
  })
  const grantableUsers = context.users.filter(u =>
    userDelegationDecision(context.policies, context.bindings, actor, { id: u.id, departmentId: u.departmentId }).allowed
  )

  const deptScopeSet = new Set<string>()
  const userScopeSet = new Set<string>()
  const specificUserSources = new Map<number, { policyId: number, policyName: string }>()
  const scopeLabels: Record<string, string> = { grant_all: '全部部门', grant_managed: '本人负责部门及下级', grant_own_tree: '本部门及下级' }
  const userScopeLabelsMap: Record<string, string> = { grant_all: '全部成员', grant_managed: '本人负责部门及下级成员', grant_own_tree: '本部门及下级成员' }

  for (const { policy } of activePairs) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.effect !== 'allow') continue
      if (rule.resourceType === 'department' && !rule.resourceId && scopeLabels[rule.action]) {
        deptScopeSet.add(scopeLabels[rule.action]!)
        recordSource(deptSourceMap, { policyId: policy.id, policyName: policy.name })
      } else if (rule.resourceType === 'user') {
        if (!rule.resourceId && userScopeLabelsMap[rule.action]) {
          userScopeSet.add(userScopeLabelsMap[rule.action]!)
          recordSource(userSourceMap, { policyId: policy.id, policyName: policy.name })
        } else if (rule.resourceId && rule.action === 'grant') {
          specificUserSources.set(rule.resourceId, { policyId: policy.id, policyName: policy.name })
          recordSource(userSourceMap, { policyId: policy.id, policyName: policy.name })
        }
      }
    }
  }
  const specificUsers = context.users
    .filter(u => specificUserSources.has(u.id) && userDelegationDecision(context.policies, context.bindings, actor, { id: u.id, departmentId: u.departmentId }).allowed)
    .map(u => ({ id: u.id, nickname: u.nickname, username: u.username, ...specificUserSources.get(u.id) }))

  return {
    assignableRoles,
    grantableRoles,
    grantableDepartments,
    departmentScopeLabels: [...deptScopeSet],
    userScopeLabels: [...userScopeSet],
    grantableUserCount: grantableUsers.length,
    totalUserCount: context.users.length,
    specificUsers,
    roleSourcePolicies: [...roleSourceMap.values()],
    deptSourcePolicies: [...deptSourceMap.values()],
    userSourcePolicies: [...userSourceMap.values()],
    hasAnyDelegation: Boolean(assignableRoles.length || grantableRoles.length || grantableDepartments.length || deptScopeSet.size || userScopeSet.size || specificUsers.length)
  }
}

export function buildLocalAccessPreview(
  context: AccessContext,
  targetType: AccessPreviewTargetType,
  targetId: number,
  resource: string,
  opts?: { sampleItems?: Record<string, any>[], sampleTotal?: number }
): AccessPreview {
  const table = context.catalogue.tables.find(t => t.key === resource) ?? context.catalogue.tables[0]
  const tableId = table?.id ?? 0
  let policies = context.policies
  let bindings = context.bindings
  let actor: AccessActor
  let user: AccessUser | undefined
  let targetLabel: string
  let targetSubtitle: string

  if (targetType === 'user') {
    actor = buildActorFromAccessContext(context, 'user', targetId)
    user = context.users.find(u => u.id === targetId)
    targetLabel = user?.nickname ?? `#${targetId}`
    targetSubtitle = user?.username ?? ''
  } else if (targetType === 'role') {
    const role = context.roles.find(r => r.id === targetId)
    actor = buildActorFromAccessContext(context, 'role', targetId)
    targetLabel = role?.name ?? `#${targetId}`
    targetSubtitle = role?.status === 'inactive' ? '停用' : '启用'
  } else if (targetType === 'department') {
    const dept = context.departments.find(d => d.id === targetId)
    actor = buildActorFromAccessContext(context, 'department', targetId)
    targetLabel = dept?.name ?? `#${targetId}`
    targetSubtitle = dept?.code ?? ''
  } else {
    const policy = context.policies.find(p => p.id === targetId)
    policies = policy ? [{ ...policy, enabled: true }] : []
    bindings = policy
      ? [{ id: 0, version: 1, policyId: policy.id, subjectType: 'role', subjectId: 999999, enabled: true, description: '' }]
      : []
    actor = { id: 0, roles: [999999], departmentIds: [], departmentTreeIds: [], managedDepartmentIds: [] }
    targetLabel = policy?.name ?? `#${targetId}`
    targetSubtitle = policy?.code ?? ''
  }

  const scopedContext: AccessContext = policies === context.policies ? context : { ...context, policies, bindings }
  const evaluator = createPolicyEvaluator(policies, bindings, actor)
  const apiIdByKey = new Map(context.catalogue.apis.map(a => [a.key, a.id]))
  const permission = evaluateLocalResourceCapability(scopedContext, evaluator, apiIdByKey, table?.key ?? resource)

  const activePairs = evaluator.activeBindings
  const matchedPolicySet = new Map<number, AccessPolicy>()
  const matchedBindingSet = new Map<number, AccessPolicyBinding>()
  const matchedGrants: AccessMatchedGrant[] = []
  const rowRules: AccessPreview['rowRules'] = []

  const apiById = new Map(context.catalogue.apis.map(a => [a.id, a]))
  const compById = new Map(context.catalogue.components.map(c => [c.id, c]))
  const ruleMatchesTable = (rule: AccessPolicyRule) =>
    rule.enabled && (
      rule.tableId === tableId
      || (rule.resourceType === 'table' && rule.resourceId === tableId)
      || (rule.resourceType === 'api' && Boolean(rule.resourceId && apiById.get(rule.resourceId) && apiTouchesTable(apiById.get(rule.resourceId)!, tableId)))
      || (rule.resourceType === 'component' && Boolean(rule.resourceId && compById.get(rule.resourceId) && (!compById.get(rule.resourceId)!.tableId || compById.get(rule.resourceId)!.tableId === tableId)))
      || ['menu', 'role', 'department', 'user'].includes(rule.resourceType)
    )

  for (const { policy, binding, viaAncestor } of activePairs) {
    let matchedAny = false
    for (const rule of policy.rules) {
      if (!ruleMatchesTable(rule)) continue
      matchedAny = true
      matchedGrants.push({
        policyId: policy.id,
        policyCode: policy.code,
        policyName: policy.name,
        bindingId: binding.id,
        subjectType: binding.subjectType,
        subjectId: binding.subjectId,
        includeChildren: binding.includeChildren,
        viaAncestor,
        ruleId: rule.id,
        effect: rule.effect,
        priority: rule.priority
      })
    }
    for (const rowRule of policy.rowRules) {
      if (!rowRule.enabled || rowRule.tableId !== tableId) continue
      matchedAny = true
      rowRules.push({
        id: rowRule.id,
        action: rowRule.action,
        policyId: policy.id,
        policyName: policy.name,
        scopeText: formatAccessRowConditions(rowRule)
      })
      matchedGrants.push({
        policyId: policy.id,
        policyCode: policy.code,
        policyName: policy.name,
        bindingId: binding.id,
        subjectType: binding.subjectType,
        subjectId: binding.subjectId,
        includeChildren: binding.includeChildren,
        viaAncestor,
        rowRuleId: rowRule.id,
        effect: 'allow'
      })
    }
    if (matchedAny) {
      matchedPolicySet.set(policy.id, policy)
      matchedBindingSet.set(binding.id, binding)
    }
  }

  const menuDecisions = new Map(
    context.catalogue.menus.map((menu) => {
      const dec = evaluator.decide('menu', menu.id, 'view')
      return [menu.id, { ...dec, sourcePolicies: evaluator.sourcePoliciesOf('menu', menu.id, dec.matched) }]
    })
  )
  const tableLabelById = new Map(context.catalogue.tables.map(t => [t.id, t.label]))
  const allApis = context.catalogue.apis.map((api) => {
    const tableLabels = api.tableIds.map(id => tableLabelById.get(id) ?? `#${id}`)
    const dec = evaluator.decide('api', api.id, 'invoke')
    return {
      ...api,
      tableLabels,
      tableLabel: tableLabels.length ? tableLabels.join(' · ') : '通用接口',
      ...dec,
      sourcePolicies: evaluator.sourcePoliciesOf('api', api.id, dec.matched)
    }
  })
  const allComponents = context.catalogue.components.map((comp) => {
    const dec = evaluator.decide('component', comp.id, 'view')
    return {
      ...comp,
      tableLabel: comp.tableId ? (tableLabelById.get(comp.tableId) ?? `#${comp.tableId}`) : undefined,
      ...dec,
      sourcePolicies: evaluator.sourcePoliciesOf('component', comp.id, dec.matched)
    }
  })

  const tableActionNames = ['view', 'create', 'edit', 'delete', 'export'] as const
  const tablesSummary = context.catalogue.tables.map((t) => {
    const perm = t.id === tableId ? permission : evaluateLocalResourceCapability(scopedContext, evaluator, apiIdByKey, t.key)
    const sourcePolicyMap = new Map<number, AccessPolicySourceRef>()
    const addSourcePolicy = (matched?: { policyId?: number, policyName?: string }) => {
      if (matched?.policyId && matched?.policyName && !sourcePolicyMap.has(matched.policyId)) {
        sourcePolicyMap.set(matched.policyId, { id: matched.policyId, name: matched.policyName })
      }
    }
    const actionSources: Record<string, AccessMatchedGrant | undefined> = {}
    for (const act of tableActionNames) {
      const dec = evaluator.decide('table', t.id, act)
      actionSources[act] = dec.matched
      for (const ref of evaluator.sourcePoliciesOf('table', t.id, dec.matched)) sourcePolicyMap.set(ref.id, ref)
    }
    const columns = t.fields.map((f) => {
      const matched = evaluator.decide('column', f.id, 'view').matched
        ?? evaluator.decide('column', f.id, 'edit').matched
        ?? evaluator.decide('column', f.id, 'create').matched
      for (const ref of evaluator.sourcePoliciesOf('column', f.id, matched)) sourcePolicyMap.set(ref.id, ref)
      return {
        id: f.id,
        key: f.key,
        label: f.label,
        view: Boolean(perm.columns[f.key]?.view),
        create: Boolean(perm.columns[f.key]?.create),
        edit: Boolean(perm.columns[f.key]?.edit),
        policyId: matched?.policyId,
        policyName: matched?.policyName,
        effect: matched?.effect
      }
    })
    const allowedColumnCount = columns.filter(c => c.view || c.create || c.edit).length
    const tableApis = allApis.filter(a => apiTouchesTable(a, t.id))
    for (const api of tableApis) for (const ref of api.sourcePolicies) sourcePolicyMap.set(ref.id, ref)
    const tableComps = allComponents.filter(c => c.tableId === t.id)
    for (const comp of tableComps) for (const ref of comp.sourcePolicies) sourcePolicyMap.set(ref.id, ref)
    const tableRowRules = activePairs.flatMap(({ policy }) =>
      policy.rowRules.filter(rr => rr.enabled && rr.tableId === t.id).map((rr) => {
        addSourcePolicy({ policyId: policy.id, policyName: policy.name })
        return { id: rr.id, action: rr.action, policyId: policy.id, policyName: policy.name, scopeText: formatAccessRowConditions(rr) }
      })
    )
    const allowedApiCount = tableApis.filter(a => a.allowed).length
    const allowedComponentCount = tableComps.filter(c => c.allowed).length
    return {
      id: t.id,
      key: t.key,
      label: t.label,
      actions: perm.actions,
      actionSources,
      hasAccess: Object.values(perm.actions).some(Boolean)
        || allowedColumnCount > 0
        || allowedApiCount > 0
        || allowedComponentCount > 0
        || tableRowRules.length > 0,
      allowedColumnCount,
      totalColumnCount: t.fields.length,
      allowedApiCount,
      totalApiCount: tableApis.length,
      allowedComponentCount,
      totalComponentCount: tableComps.length,
      rowRuleCount: tableRowRules.length,
      sourcePolicies: [...sourcePolicyMap.values()],
      columns,
      rowRules: tableRowRules,
      apis: tableApis
    }
  })

  return {
    targetType,
    targetId,
    targetLabel,
    targetSubtitle,
    user,
    actor,
    permission,
    apis: allApis.filter(a => apiTouchesTable(a, tableId)),
    menus: context.catalogue.menus.map(menu => ({ ...menu, ...menuDecisions.get(menu.id)! })),
    menuTree: buildMenuTree(context.catalogue.menus, menuDecisions, false),
    components: allComponents.filter(c => !c.tableId || c.tableId === tableId),
    tablesSummary,
    allApis,
    allComponents,
    delegation: summarizeLocalDelegation(scopedContext, actor, activePairs),
    items: opts?.sampleItems ?? [],
    total: opts?.sampleTotal,
    rowRules,
    matchedGrants,
    matchedPolicies: [...matchedPolicySet.values()],
    matchedBindings: [...matchedBindingSet.values()]
  }
}

export function buildLocalSubjectAccessDetail(
  context: AccessContext,
  subjectType: AccessSubjectType,
  subjectId: number,
  currentActor?: AccessActor
): AccessSubjectAccessDetail {
  const policyById = new Map(context.policies.map(p => [p.id, p]))
  const roleById = new Map(context.roles.map(r => [r.id, r]))
  const activeRoleIds = new Set(context.roles.filter(r => r.status === 'active').map(r => r.id))
  const deptById = new Map(context.departments.map(d => [d.id, d]))
  const rolePolicyCount = (roleId: number) =>
    context.bindings.filter(b => b.subjectType === 'role' && b.subjectId === roleId && b.enabled).length
  const breadcrumb = (deptId?: number) => {
    const chain = collectDeptAncestors(deptId, context.departments).map(id => deptById.get(id)?.name ?? `#${id}`)
    return chain.length ? [...chain].reverse().join(' / ') : '—'
  }
  const canGrant = isSubjectGrantAllowed(context, currentActor, subjectType, subjectId)

  if (subjectType === 'role') {
    const role = roleById.get(subjectId)
    const directBindings = context.bindings.filter(b => b.subjectType === 'role' && b.subjectId === subjectId && b.enabled)
    const isRoleActive = role?.status === 'active'
    const policies: AccessSubjectPolicyDetail[] = directBindings
      .map((b) => {
        const policy = policyById.get(b.policyId)!
        return { policy, directBinding: b, effective: Boolean(policy?.enabled && isRoleActive) }
      })
      .filter(item => Boolean(item.policy))
    const allUsers = context.users.filter(u => Array.isArray(u.roles) && u.roles.includes(subjectId))
    const sharedDepts = context.departmentRoles
      .filter(dr => dr.roleId === subjectId)
      .map(dr => deptById.get(dr.departmentId))
      .filter((d): d is AccessDepartment => Boolean(d))
    return {
      subjectType,
      subjectId,
      role: role ? { id: role.id, name: role.name, status: role.status, description: role.description } : undefined,
      policies,
      directMembers: allUsers.slice(0, 20).map(u => ({ id: u.id, nickname: u.nickname, username: u.username })),
      directMemberTotal: allUsers.length,
      sharedDepartments: sharedDepts.slice(0, 20).map(d => ({ id: d.id, name: d.name, code: d.code })),
      sharedDeptTotal: sharedDepts.length,
      canGrant
    }
  }

  const createPolicyMap = (initArrays: () => Partial<AccessSubjectPolicyDetail>) => {
    const map = new Map<number, AccessSubjectPolicyDetail>()
    const ensureEntry = (policy: AccessPolicy) => {
      let item = map.get(policy.id)
      if (!item) {
        item = { policy, ...initArrays(), effective: Boolean(policy.enabled) }
        map.set(policy.id, item)
      }
      return item
    }
    return { map, ensureEntry }
  }

  if (subjectType === 'department') {
    const dept = deptById.get(subjectId)
    const ancestors = collectDeptAncestors(subjectId, context.departments).slice(1)
    const directRoles = context.departmentRoles
      .filter(dr => dr.departmentId === subjectId)
      .map(dr => ({
        roleId: dr.roleId,
        roleName: roleById.get(dr.roleId)?.name ?? `#${dr.roleId}`,
        includeChildren: dr.includeChildren,
        policyCount: rolePolicyCount(dr.roleId),
        status: roleById.get(dr.roleId)?.status
      }))
    const inheritedRoles = ancestors.flatMap(ancId =>
      context.departmentRoles
        .filter(dr => dr.departmentId === ancId && dr.includeChildren)
        .map(dr => ({
          roleId: dr.roleId,
          roleName: roleById.get(dr.roleId)?.name ?? `#${dr.roleId}`,
          sourceDeptId: ancId,
          sourceDeptName: deptById.get(ancId)?.name ?? `#${ancId}`,
          policyCount: rolePolicyCount(dr.roleId)
        }))
    )

    const { map, ensureEntry } = createPolicyMap(() => ({ viaRoles: [], viaAncestors: [] }))
    for (const b of context.bindings) {
      if (!b.enabled) continue
      const policy = policyById.get(b.policyId)
      if (!policy) continue
      if (b.subjectType === 'department' && b.subjectId === subjectId) {
        ensureEntry(policy).directBinding = b
      } else if (b.subjectType === 'department' && b.includeChildren && ancestors.includes(b.subjectId)) {
        ensureEntry(policy).viaAncestors!.push({
          deptId: b.subjectId,
          deptName: deptById.get(b.subjectId)?.name ?? `#${b.subjectId}`,
          includeChildren: Boolean(b.includeChildren)
        })
      } else if (b.subjectType === 'role' && activeRoleIds.has(b.subjectId)) {
        if (directRoles.some(r => r.roleId === b.subjectId)) {
          ensureEntry(policy).viaRoles!.push({ roleId: b.subjectId, roleName: roleById.get(b.subjectId)?.name ?? `#${b.subjectId}` })
        }
        for (const ir of inheritedRoles) {
          if (ir.roleId === b.subjectId) {
            ensureEntry(policy).viaRoles!.push({
              roleId: b.subjectId,
              roleName: ir.roleName,
              viaDeptId: ir.sourceDeptId,
              viaDeptName: ir.sourceDeptName
            })
          }
        }
      }
    }

    return {
      subjectType,
      subjectId,
      department: dept
        ? {
            ...dept,
            breadcrumb: breadcrumb(subjectId),
            memberCount: context.users.filter(u => u.departmentId === subjectId).length
          }
        : undefined,
      directRoles,
      inheritedRoles,
      policies: [...map.values()],
      canGrant
    }
  }

  const user = context.users.find(u => u.id === subjectId)
  const deptChain = collectDeptAncestors(user?.departmentId, context.departments)
  const targetActor = buildActorFromAccessContext(context, 'user', subjectId)
  const deptRoles = (targetActor.resolvedRoles ?? []).filter(r => r.source === 'department')
  const { map, ensureEntry } = createPolicyMap(() => ({ viaUserRoles: [], viaDeptRoles: [], viaDeptDirect: [] }))

  for (const b of context.bindings) {
    if (!b.enabled) continue
    const policy = policyById.get(b.policyId)
    if (!policy) continue
    if (b.subjectType === 'user' && b.subjectId === subjectId) {
      ensureEntry(policy).directBinding = b
    } else if (b.subjectType === 'role') {
      if (user?.roles.includes(b.subjectId) && activeRoleIds.has(b.subjectId)) {
        ensureEntry(policy).viaUserRoles!.push({ roleId: b.subjectId, roleName: roleById.get(b.subjectId)?.name ?? `#${b.subjectId}` })
      }
      for (const dr of deptRoles) {
        if (dr.id === b.subjectId) {
          const dId = dr.departmentId ?? user?.departmentId ?? 0
          ensureEntry(policy).viaDeptRoles!.push({
            roleId: dr.id,
            roleName: dr.name,
            deptId: dId,
            deptName: deptById.get(dId)?.name ?? `#${dId}`,
            viaAncestor: Boolean(dr.viaAncestor)
          })
        }
      }
    } else if (b.subjectType === 'department' && deptChain.includes(b.subjectId)) {
      const isAncestor = b.subjectId !== user?.departmentId
      if (!isAncestor || b.includeChildren) {
        ensureEntry(policy).viaDeptDirect!.push({
          deptId: b.subjectId,
          deptName: deptById.get(b.subjectId)?.name ?? `#${b.subjectId}`,
          includeChildren: Boolean(b.includeChildren),
          viaAncestor: isAncestor
        })
      }
    }
  }

  return {
    subjectType,
    subjectId,
    user: user ? { ...user, breadcrumb: breadcrumb(user.departmentId) } : undefined,
    directRoles: (user?.roles ?? []).map(roleId => ({
      roleId,
      roleName: roleById.get(roleId)?.name ?? `#${roleId}`,
      policyCount: rolePolicyCount(roleId),
      status: roleById.get(roleId)?.status
    })),
    inheritedRoles: deptRoles.map(dr => ({
      roleId: dr.id,
      roleName: dr.name,
      sourceDeptId: dr.departmentId ?? user?.departmentId ?? 0,
      sourceDeptName: deptById.get(dr.departmentId ?? user?.departmentId ?? 0)?.name ?? `#${dr.departmentId}`,
      viaAncestor: dr.viaAncestor,
      policyCount: rolePolicyCount(dr.id)
    })),
    policies: [...map.values()],
    canGrant
  }
}

export function queryLocalAccessSubjects(
  context: AccessContext,
  params: {
    subjectType: AccessSubjectType
    q?: string
    departmentId?: number
    filter?: Filter
    sort?: Sort[]
    page?: number
    pageSize?: number
  },
  currentActor?: AccessActor
): AccessPaginatedResult<AccessSubjectQueryItem> {
  const q = (params.q ?? '').trim().toLowerCase()
  const finish = (rows: AccessSubjectQueryItem[]) => paginateLocalRows(rows, params)

  if (params.subjectType === 'role') {
    const rows = context.roles
      .filter(r => !q || r.name.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q))
      .map((r): AccessSubjectQueryItem => ({
        id: r.id,
        type: 'role',
        label: r.name,
        status: r.status,
        description: r.description,
        metaLabel: String(context.users.filter(u => u.roles.includes(r.id)).length),
        canGrant: isSubjectGrantAllowed(context, currentActor, 'role', r.id)
      }))
    return finish(rows)
  }

  if (params.subjectType === 'department') {
    const rows = [...context.departments]
      .filter(d => !q || d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
      .sort((a, b) => a.sort - b.sort || a.id - b.id)
      .map((d): AccessSubjectQueryItem => ({
        id: d.id,
        type: 'department',
        label: d.name,
        subtitle: d.code,
        metaLabel: d.code,
        status: d.status,
        parentId: d.parentId,
        code: d.code,
        owner: d.owner,
        memberCount: context.users.filter(u => u.departmentId === d.id).length,
        canGrant: isSubjectGrantAllowed(context, currentActor, 'department', d.id)
      }))
    return finish(rows)
  }

  const deptsById = new Map(context.departments.map(d => [d.id, d]))
  const rows = context.users
    .filter(u =>
      (!params.departmentId || u.departmentId === params.departmentId)
      && (!q || u.nickname.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
    )
    .map((u): AccessSubjectQueryItem => ({
      id: u.id,
      type: 'user',
      label: u.nickname,
      subtitle: u.username,
      metaLabel: u.username,
      status: u.status,
      departmentId: u.departmentId,
      version: u.version,
      description: u.departmentId ? (deptsById.get(u.departmentId)?.name ?? u.department) : u.department,
      canGrant: isSubjectGrantAllowed(context, currentActor, 'user', u.id)
    }))
  return finish(rows)
}

export function queryLocalAccessPolicies(
  context: AccessContext,
  params: {
    q?: string
    status?: 'all' | 'enabled' | 'disabled'
    tableId?: number
    excludeIds?: number[]
    page?: number
    pageSize?: number
  }
): AccessPaginatedResult<AccessPolicy> {
  const q = (params.q ?? '').trim().toLowerCase()
  const excludeSet = new Set(params.excludeIds ?? [])
  const touchesTable = (policy: AccessPolicy, tableId: number) =>
    policy.rowRules.some(rr => rr.tableId === tableId) || policy.rules.some(r =>
      r.tableId === tableId
      || (r.resourceType === 'table' && r.resourceId === tableId)
      || (r.resourceType === 'api' && context.catalogue.apis.some(a => a.id === r.resourceId && apiTouchesTable(a, tableId)))
      || (r.resourceType === 'component' && context.catalogue.components.some(c => c.id === r.resourceId && c.tableId === tableId))
    )
  const matched = context.policies.filter(p =>
    !excludeSet.has(p.id)
    && (params.status !== 'enabled' || p.enabled)
    && (params.status !== 'disabled' || !p.enabled)
    && (!(params.tableId && params.tableId > 0) || touchesTable(p, params.tableId))
    && (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q))
  )
  return paginateLocalRows(matched, { page: params.page, pageSize: params.pageSize })
}

function flattenInfraMenus(nodes: MenuNode[], out: AccessContext['catalogue']['menus'] = []): AccessContext['catalogue']['menus'] {
  for (const n of nodes) {
    out.push({
      id: n.id,
      parentId: n.parentId ?? 0,
      key: n.key,
      type: n.type,
      name: n.name,
      path: n.path ?? '',
      icon: n.icon,
      sort: n.sort,
      enabled: n.enabled !== false
    })
    if (n.children?.length) flattenInfraMenus(n.children, out)
  }
  return out
}

function toAccessMenuTree(nodes: MenuNode[]): AccessContext['catalogue']['menuTree'] {
  return nodes.map(n => ({
    id: n.id,
    parentId: n.parentId ?? 0,
    key: n.key,
    type: n.type,
    name: n.name,
    path: n.path ?? '',
    icon: n.icon,
    sort: n.sort,
    enabled: n.enabled !== false,
    children: n.children?.length ? toAccessMenuTree(n.children) : []
  }))
}

async function collectAllPages<T>(
  fetchPage: (pageNumber: number) => Promise<{ items?: T[], pageInfo?: { hasMore?: boolean } }>,
  maxPages = 10
): Promise<T[]> {
  const all: T[] = []
  try {
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber++) {
      const res = await fetchPage(pageNumber)
      const batch = Array.isArray(res?.items) ? res.items : []
      all.push(...batch)
      if (!res?.pageInfo?.hasMore || batch.length === 0) break
    }
    return all
  } catch {
    return all
  }
}

async function queryAllInfraRows(
  client: InfraClientInstance,
  basePath: string,
  req: QueryRequest = {}
): Promise<Record<string, any>[]> {
  const endpoint = `${basePath.replace(/\/$/, '')}/query`
  const size = req.page?.size ?? 500
  return collectAllPages(pageNumber =>
    client.request<{ items?: Record<string, any>[], pageInfo?: { hasMore?: boolean } }>(
      endpoint,
      'POST',
      { ...req, page: { mode: 'offset', number: pageNumber, size } }
    )
  )
}

export function createInfraAccessAdapter(
  client: InfraClientInstance,
  options: InfraAccessAdapterOptions = {}
): AccessManagementAdapter {
  const paths = {
    policies: options.paths?.policies ?? '/policies',
    bindings: options.paths?.bindings ?? '/policy-bindings',
    tables: options.paths?.tables ?? '/tables',
    columns: options.paths?.columns ?? '/table-columns',
    roles: options.paths?.roles ?? '/roles',
    departments: options.paths?.departments ?? '/departments',
    users: options.paths?.users ?? '/users'
  }

  let latestContext: AccessContext | undefined
  const deptVersions = new Map<number, number>()
  const policiesRes = client.resource<Record<string, any>>(paths.policies, 'policies')
  const rolesRes = client.resource<Record<string, any>>(paths.roles, 'roles')
  const usersRes = client.resource<Record<string, any>>(paths.users, 'users')

  async function loadContext(): Promise<AccessContext> {
    const [me, policyPerm, bindingPerm, tableRows, columnRows, apiItems, compItems, menuTreeNodes, rawPolicyRows, rawBindingRows, rawRoles, rawDepts, rawUsers] = await Promise.all([
      client.system().me().catch(() => undefined),
      client.permissions().get('policies').catch((): ResourcePermission => ({ resource: 'policies', controlled: true, rowControlled: false, actions: {}, columns: {} })),
      client.permissions().get('policy-bindings').catch((): ResourcePermission => ({ resource: 'policy-bindings', controlled: true, rowControlled: false, actions: {}, columns: {} })),
      queryAllInfraRows(client, paths.tables),
      queryAllInfraRows(client, paths.columns),
      collectAllPages(pageNumber => client.permissions().queryApis({ page: { mode: 'offset', number: pageNumber, size: 500 } })),
      collectAllPages(pageNumber => client.permissions().queryComponents({ page: { mode: 'offset', number: pageNumber, size: 500 } })),
      client.permissions().menuCatalogTree().catch(() => [] as MenuNode[]),
      queryAllInfraRows(client, paths.policies),
      queryAllInfraRows(client, paths.bindings),
      queryAllInfraRows(client, paths.roles),
      queryAllInfraRows(client, paths.departments),
      queryAllInfraRows(client, paths.users)
    ])

    // Hydrate detail for policies if list query omitted nested rules/rowRules
    const fullPolicies = await Promise.all(rawPolicyRows.map(async (row) => {
      if (Array.isArray(row.rules) && Array.isArray(row.rowRules)) return row
      try {
        return await client.request<Record<string, any>>(`${paths.policies}/${row.id}`, 'GET')
      } catch {
        return row
      }
    }))

    const colsByTable = new Map<number, Record<string, any>[]>()
    for (const c of columnRows) {
      const tid = Number(c.tableId ?? c.table_id ?? 0)
      if (tid > 0) colsByTable.set(tid, [...(colsByTable.get(tid) ?? []), c])
    }

    const tables: AccessContext['catalogue']['tables'] = tableRows.map((t) => {
      const rawCols = Array.isArray(t.columns) && t.columns.length ? t.columns : (colsByTable.get(t.id) ?? [])
      return {
        id: Number(t.id),
        key: String(t.name ?? t.key ?? ''),
        label: String(t.label || t.displayName || t.name || `#${t.id}`),
        fields: rawCols.map((c: Record<string, any>) => ({
          id: Number(c.id),
          key: String(c.columnKey ?? c.key ?? ''),
          label: String(c.label || c.displayName || c.columnKey || c.key || `#${c.id}`),
          type: String(c.dataType ?? c.type ?? 'string')
        }))
      }
    })
    const tableByKey = new Map(tables.map(t => [t.key, t]))

    const apis: AccessContext['catalogue']['apis'] = apiItems.map((a: any) => {
      const prefix = String(a.key ?? '').split('.')[0]
      const guessedTable = prefix ? tableByKey.get(prefix) : undefined
      const tableIds = options.mapApiTableIds
        ? options.mapApiTableIds(a, tables)
        : (Array.isArray(a.tableIds) ? a.tableIds : (guessedTable ? [guessedTable.id] : []))
      return {
        id: Number(a.id),
        key: String(a.key ?? ''),
        label: String(a.label ?? a.key ?? ''),
        method: String(a.method ?? 'POST'),
        pattern: String(a.pattern ?? ''),
        tableId: tableIds.length === 1 ? tableIds[0] : undefined,
        tableIds
      }
    })

    const components: AccessContext['catalogue']['components'] = compItems.map((c: any) => ({
      id: Number(c.id),
      key: String(c.key ?? ''),
      kind: c.kind ?? 'button',
      label: String(c.label ?? c.name ?? c.key ?? ''),
      menuKey: c.pageKey || c.menuKey || undefined,
      tableId: typeof c.tableId === 'number' ? c.tableId : undefined
    }))

    const menus = flattenInfraMenus(menuTreeNodes)
    const menuTree = toAccessMenuTree(menuTreeNodes)

    const policies: AccessPolicy[] = fullPolicies.map((p: Record<string, any>) => ({
      id: Number(p.id),
      version: Number(p.version ?? 1),
      code: String(p.code ?? `policy-${p.id}`),
      name: String(p.name ?? p.code ?? `#${p.id}`),
      description: String(p.description ?? ''),
      enabled: p.enabled !== false,
      expiresAt: p.expiresAt ?? undefined,
      rules: Array.isArray(p.rules)
        ? p.rules.map((r: any) => ({
            id: Number(r.id ?? 0),
            resourceType: r.resourceType,
            tableId: r.tableId ?? undefined,
            resourceId: r.resourceId !== undefined && r.resourceId !== null ? Number(r.resourceId) : undefined,
            action: String(r.action ?? 'view'),
            effect: r.effect === 'deny' ? 'deny' : 'allow',
            priority: Number(r.priority ?? 100),
            enabled: r.enabled !== false
          }))
        : [],
      rowRules: Array.isArray(p.rowRules)
        ? p.rowRules.map((rr: any) => ({
            id: Number(rr.id ?? 0),
            tableId: Number(rr.tableId),
            action: String(rr.action ?? 'view'),
            enabled: rr.enabled !== false,
            conditions: Array.isArray(rr.conditions) ? rr.conditions : []
          }))
        : []
    }))

    const bindings: AccessPolicyBinding[] = rawBindingRows.map((b: Record<string, any>) => ({
      id: Number(b.id),
      version: Number(b.version ?? 1),
      policyId: Number(b.policyId),
      subjectType: b.subjectType,
      subjectId: Number(b.subjectId),
      includeChildren: Boolean(b.includeChildren),
      enabled: b.enabled !== false,
      expiresAt: b.expiresAt ?? undefined,
      description: String(b.description ?? '')
    }))

    const roles: AccessContext['roles'] = rawRoles.map((r: Record<string, any>) => ({
      id: Number(r.id),
      version: Number(r.version ?? 1),
      name: String(r.name ?? `#${r.id}`),
      status: (r.disabled === true || r.status === 'inactive') ? 'inactive' : 'active',
      description: String(r.description ?? '')
    }))

    const userById = new Map(rawUsers.map(u => [Number(u.id), u]))
    deptVersions.clear()
    const departments: AccessDepartment[] = rawDepts.map((d: Record<string, any>) => {
      const id = Number(d.id)
      const version = Number(d.version ?? 1)
      deptVersions.set(id, version)
      const leaderIds = Array.isArray(d.leaderIds)
        ? d.leaderIds.map(Number)
        : (typeof d.leaderId === 'number' && d.leaderId > 0 ? [d.leaderId] : [])
      const leaderUser = leaderIds.length ? userById.get(leaderIds[0]!) : undefined
      return {
        id,
        code: String(d.code ?? `DEPT-${id}`),
        name: String(d.name ?? `#${id}`),
        parentId: Number(d.parentId ?? 0),
        owner: String(d.owner ?? leaderUser?.nickname ?? leaderUser?.username ?? ''),
        leaderIds,
        sort: Number(d.sort ?? id),
        description: String(d.description ?? ''),
        status: (d.disabled === true || d.status === 'inactive') ? 'inactive' : 'active'
      }
    })
    const deptById = new Map(departments.map(d => [d.id, d]))

    const departmentRoles: AccessContext['departmentRoles'] = []
    await Promise.all(departments.map(async (dept) => {
      try {
        const state = await client.system().departmentRoles(dept.id) as { version?: number, roles?: Array<{ roleId: number, includeChildren: boolean }> }
        if (typeof state.version === 'number' && state.version > 0) {
          deptVersions.set(dept.id, state.version)
        }
        for (const dr of state.roles ?? []) {
          departmentRoles.push({
            departmentId: dept.id,
            roleId: Number(dr.roleId),
            includeChildren: Boolean(dr.includeChildren)
          })
        }
      } catch {
        // Ignore when department role inspection is restricted
      }
    }))

    const users: AccessUser[] = rawUsers.map((u: Record<string, any>) => {
      const departmentId = u.departmentId ? Number(u.departmentId) : undefined
      const rolesList = Array.isArray(u.roleIds)
        ? u.roleIds.map(Number)
        : (Array.isArray(u.roles) ? u.roles.map((r: any) => Number(typeof r === 'object' ? r.id : r)) : [])
      return {
        id: Number(u.id),
        version: Number(u.version ?? 1),
        nickname: String(u.nickname ?? u.name ?? u.username ?? `#${u.id}`),
        username: String(u.username ?? ''),
        email: String(u.email ?? ''),
        phone: String(u.phone ?? ''),
        status: (u.disabled === true || u.status === 'inactive' || u.status === 'disabled') ? 'disabled' : 'active',
        department: String(u.department ?? (departmentId ? deptById.get(departmentId)?.name ?? '' : '')),
        departmentId,
        roles: rolesList
      }
    })

    const capabilities: AccessCapabilities = {
      policies: {
        view: Boolean(policyPerm.actions.view),
        create: Boolean(policyPerm.actions.create),
        edit: Boolean(policyPerm.actions.edit),
        delete: Boolean(policyPerm.actions.delete),
        export: Boolean(policyPerm.actions.export)
      },
      bindings: {
        view: Boolean(bindingPerm.actions.view || policyPerm.actions.view),
        edit: Boolean(bindingPerm.actions.edit || policyPerm.actions.create || policyPerm.actions.edit)
      },
      preview: {
        view: Boolean(policyPerm.actions.inspect_permissions),
        impersonate: false
      }
    }

    const currentUserId = Number(me?.id ?? 0)
    const matchedCurrent = users.find(u => u.id === currentUserId)
    const baseCtx: AccessContext = {
      currentUser: {
        id: currentUserId,
        nickname: String(me?.nickname ?? matchedCurrent?.nickname ?? me?.username ?? ''),
        username: String(me?.username ?? matchedCurrent?.username ?? ''),
        roles: matchedCurrent?.roles ?? []
      },
      capabilities,
      catalogue: { tables, apis, menus, menuTree, components },
      roles,
      policies,
      bindings,
      departments,
      departmentRoles,
      users,
      canManage: capabilities.policies.view || capabilities.bindings.view || capabilities.preview.view,
      policyActions: Object.fromEntries(Object.entries(policyPerm.actions).map(([k, v]) => [k, Boolean(v)])),
      assignableRoles: [],
      grantableRoles: [],
      grantableDepartments: [],
      canGrantAnySubject: capabilities.policies.edit && capabilities.bindings.edit,
      canAssignRoles: false,
      canInspect: capabilities.preview.view
    }
    const actor = currentUserId > 0 ? buildActorFromAccessContext(baseCtx, 'user', currentUserId) : undefined
    if (actor) {
      baseCtx.assignableRoles = roles.filter(r => roleDelegationDecision(policies, bindings, actor, r.id, 'assign').allowed).map(r => r.id)
      baseCtx.grantableRoles = roles.filter(r => roleDelegationDecision(policies, bindings, actor, r.id, 'grant').allowed).map(r => r.id)
      baseCtx.grantableDepartments = departments
        .filter(d => departmentDelegationDecision(policies, bindings, actor, d.id, collectDeptAncestors(d.id, departments).slice(1)).allowed)
        .map(d => d.id)
      baseCtx.canAssignRoles = baseCtx.assignableRoles.length > 0 || capabilities.policies.edit
    }
    latestContext = baseCtx
    return baseCtx
  }

  const currentActor = (): AccessActor | undefined =>
    latestContext?.currentUser && latestContext.currentUser.id > 0
      ? buildActorFromAccessContext(latestContext, 'user', latestContext.currentUser.id)
      : undefined

  return {
    identity: options.identity,
    loadContext,
    canManageRoles: async () => {
      try {
        const perm = await rolesRes.permissions()
        return perm.actions.create === true || perm.actions.edit === true
      } catch {
        return false
      }
    },
    querySubjects: async (params) => {
      const ctx = latestContext ?? await loadContext()
      return queryLocalAccessSubjects(ctx, params, currentActor())
    },
    queryPolicies: async (params) => {
      const ctx = latestContext ?? await loadContext()
      return queryLocalAccessPolicies(ctx, params)
    },
    fetchSubjectAccess: async (subjectType, subjectId) => {
      const ctx = latestContext ?? await loadContext()
      return buildLocalSubjectAccessDetail(ctx, subjectType, subjectId, currentActor())
    },
    fetchTargetPreview: async (targetType, targetId, resource) => {
      const ctx = latestContext ?? await loadContext()
      let sampleItems: Record<string, any>[] = []
      let sampleTotal: number | undefined
      if (targetType === 'user') {
        const tableRes = client.resource<Record<string, any>>(`/${resource}`, resource)
        const queryRes = await tableRes.query({ includeTotal: true, page: { mode: 'offset', number: 1, size: 5 } }).catch(() => undefined)
        if (queryRes) {
          sampleItems = queryRes.items
          sampleTotal = queryRes.total
        }
      }
      return buildLocalAccessPreview(ctx, targetType, targetId, resource, { sampleItems, sampleTotal })
    },
    policiesMetadata: signal => policiesRes.metadata(signal),
    policiesPermissions: async (signal) => {
      const perm = await policiesRes.permissions(signal)
      return {
        ...perm,
        actions: {
          ...perm.actions,
          ...(latestContext?.capabilities.policies ?? {})
        }
      }
    },
    savePolicy: async (payload, isUpdate) => {
      const saved = await client.request<Record<string, any>>(paths.policies, isUpdate ? 'PUT' : 'POST', payload)
      await options.onMutated?.()
      return {
        ...payload,
        id: Number(saved?.id ?? payload.id),
        version: Number(saved?.version ?? payload.version ?? 1),
        rules: Array.isArray(saved?.rules) ? saved.rules : (payload.rules ?? []),
        rowRules: Array.isArray(saved?.rowRules) ? saved.rowRules : (payload.rowRules ?? [])
      } as AccessPolicy
    },
    deletePolicy: async (id) => {
      await client.request(`${paths.policies}/${id}`, 'DELETE')
      await options.onMutated?.()
    },
    batchDeletePolicies: async (ids) => {
      await client.request(`${paths.policies}/batch-delete`, 'POST', { ids })
      await options.onMutated?.()
    },
    saveBinding: async (payload, isUpdate) => {
      await client.request(paths.bindings, isUpdate ? 'PUT' : 'POST', payload)
      await options.onMutated?.()
    },
    deleteBinding: async (id) => {
      await client.request(`${paths.bindings}/${id}`, 'DELETE')
      await options.onMutated?.()
    },
    updateUserRoles: async (userId, version, roleIds) => {
      if (options.updateUserRoles) {
        await options.updateUserRoles(client, userId, version, roleIds)
      } else {
        await client.request(`${paths.users}/${userId}/roles`, 'PUT', {
          id: userId,
          version,
          roles: roleIds.map(id => ({ id }))
        })
      }
      await options.onMutated?.()
    },
    updateDepartmentRoles: async (departmentId, version, roles) => {
      const effectiveVersion = version > 0 ? version : (deptVersions.get(departmentId) || 1)
      await client.request(`${paths.departments}/${departmentId}/roles`, 'PUT', {
        version: effectiveVersion,
        roles
      })
      await options.onMutated?.()
    },
    getRoleDetail: async (roleId) => {
      const fresh = await rolesRes.detail(roleId)
      return { id: Number(fresh.id ?? roleId), version: Number(fresh.version ?? 1), description: String(fresh.description ?? '') }
    },
    createRole: async (payload) => {
      const res = await rolesRes.create({ name: payload.name, description: payload.description, disabled: payload.status === 'inactive' })
      await options.onMutated?.()
      return { id: Number(res.id) }
    },
    updateRole: async (payload) => {
      await rolesRes.update({ id: payload.id, version: payload.version, name: payload.name, description: payload.description, disabled: payload.status === 'inactive' })
      await options.onMutated?.()
    },
    deleteRole: async (roleId) => {
      await rolesRes.delete(roleId)
      await options.onMutated?.()
    },
    usersSource: usersRes
  }
}

export function createAccessBffAdapter(options: AccessBffAdapterOptions): AccessManagementAdapter {
  const { client, workspaceResource } = options
  const policiesRes = workspaceResource?.('policies')
  const rolesRes = workspaceResource?.('roles')
  return {
    identity: options.identity,
    loadContext: () => client.request<AccessContext>('/context'),
    canManageRoles: rolesRes
      ? async () => {
        try {
          const rolePerm = await rolesRes.permissions()
          return rolePerm.actions.create === true || rolePerm.actions.edit === true
        } catch {
          return false
        }
      }
      : undefined,
    querySubjects: params => client.request<AccessPaginatedResult<AccessSubjectQueryItem>>('/subjects/query', 'POST', params),
    queryPolicies: params => client.request<AccessPaginatedResult<AccessPolicy>>('/policies/query', 'POST', params),
    fetchSubjectAccess: (subjectType, subjectId) =>
      client.request<AccessSubjectAccessDetail>('/subject-access', 'POST', { subjectType, subjectId }),
    fetchTargetPreview: (targetType, targetId, resource) =>
      client.request<AccessPreview>('/preview', 'POST', { targetType, targetId, resource }),
    policiesMetadata: policiesRes ? signal => policiesRes.metadata(signal) : undefined,
    policiesPermissions: policiesRes ? signal => policiesRes.permissions(signal) : undefined,
    savePolicy: async (payload, isUpdate) => {
      const res = await client.request<AccessPolicy>('/policies', isUpdate ? 'PUT' : 'POST', payload)
      await options.onMutated?.()
      return res
    },
    deletePolicy: async (id) => {
      await client.request(`/policies/${id}`, 'DELETE')
      await options.onMutated?.()
    },
    batchDeletePolicies: async (ids) => {
      await client.request('/policies/batch-delete', 'POST', { ids })
      await options.onMutated?.()
    },
    saveBinding: async (payload, isUpdate) => {
      await client.request('/bindings', isUpdate ? 'PUT' : 'POST', payload)
      await options.onMutated?.()
    },
    deleteBinding: async (id) => {
      await client.request(`/bindings/${id}`, 'DELETE')
      await options.onMutated?.()
    },
    updateUserRoles: async (userId, version, roleIds) => {
      await client.request(`/users/${userId}/roles`, 'PUT', { id: userId, version, roles: roleIds.map(id => ({ id })) })
      await options.onMutated?.()
    },
    updateDepartmentRoles: async (departmentId, _version, roles) => {
      await client.request(`/departments/${departmentId}/roles`, 'PUT', { roles })
      await options.onMutated?.()
    },
    getRoleDetail: rolesRes
      ? async (roleId) => {
        const fresh = await rolesRes.detail(roleId)
        return { id: Number(fresh.id ?? roleId), version: Number(fresh.version ?? 1), description: String(fresh.description ?? '') }
      }
      : undefined,
    createRole: rolesRes
      ? async (payload) => {
        const res = await rolesRes.create(payload)
        await options.onMutated?.()
        return { id: Number(res.id) }
      }
      : undefined,
    updateRole: rolesRes
      ? async (payload) => {
        await rolesRes.update(payload)
        await options.onMutated?.()
      }
      : undefined,
    deleteRole: rolesRes
      ? async (roleId) => {
        await rolesRes.delete(roleId)
        await options.onMutated?.()
      }
      : undefined,
    usersSource: options.usersSource,
    onMutated: options.onMutated
  }
}
