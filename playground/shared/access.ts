import type { Filter, ResourcePermission } from '../../src/runtime/infra/contracts'

export type AccessLayer = 'api' | 'table' | 'column' | 'row' | 'role' | 'department' | 'user' | 'menu' | 'component'
export type AccessRuleLayer = 'api' | 'table' | 'column' | 'role' | 'department' | 'user' | 'menu' | 'component'
export type AccessSubjectType = 'user' | 'role' | 'department'
export type AccessEffect = 'allow' | 'deny'
export type AccessFieldSemantic = 'user' | 'department' | 'username' | 'role'
export type AccessConditionValueExpr = 'ctx.userId' | 'ctx.username' | 'ctx.departmentId' | 'ctx.departmentTreeIds' | 'ctx.managedDepartmentIds'

export interface AccessCondition {
  groupNo: number
  joinType: 'and' | 'or'
  fieldKey: string
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'like' | 'start_like' | 'end_like' | 'is_null' | 'is_not_null'
  valueSource: 'literal' | 'ctx'
  valueLiteral?: string
  valueExpr?: AccessConditionValueExpr
  enabled: boolean
}

export interface AccessPolicyRule {
  id: number
  tableId?: number
  resourceType: AccessRuleLayer
  resourceId?: number
  action: string
  effect: AccessEffect
  priority: number
  enabled: boolean
}

export interface AccessPolicyRowRule {
  id: number
  tableId: number
  action: string
  enabled: boolean
  conditions: AccessCondition[]
}

export interface AccessPolicy {
  id: number
  version: number
  code: string
  name: string
  description: string
  enabled: boolean
  rules: AccessPolicyRule[]
  rowRules: AccessPolicyRowRule[]
}

export interface AccessPolicyBinding {
  id: number
  version: number
  policyId: number
  subjectType: AccessSubjectType
  subjectId: number
  includeChildren?: boolean
  enabled: boolean
  description: string
}

export interface AccessMatchedGrant {
  policyId: number
  policyCode: string
  policyName: string
  bindingId: number
  subjectType: AccessSubjectType
  subjectId: number
  includeChildren?: boolean
  viaAncestor?: boolean
  ruleId?: number
  rowRuleId?: number
  effect: AccessEffect
  priority?: number
}

export interface AccessResolvedRole {
  id: number
  name: string
  source: 'user' | 'department'
  departmentId?: number
  viaAncestor?: boolean
}

export interface AccessActor {
  id: number
  username?: string
  roles: number[]
  departmentId?: number
  departmentIds: number[]
  departmentTreeIds: number[]
  managedDepartmentIds: number[]
  resolvedRoles?: AccessResolvedRole[]
}

export interface AccessDepartment {
  id: number
  code: string
  name: string
  parentId: number
  leaderId?: number
  owner: string
  leaderIds: number[]
  sort: number
  description: string
  status: string
}

export interface AccessDepartmentRole {
  departmentId: number
  roleId: number
  includeChildren: boolean
}

export interface AccessMenu {
  id: number
  parentId: number
  key: string
  type: 'catalog' | 'menu'
  name: string
  path: string
  icon?: string
  sort: number
  enabled: boolean
}

export interface AccessMenuTreeNode extends AccessMenu {
  allowed?: boolean
  matched?: AccessMatchedGrant
  sourcePolicies?: AccessPolicySourceRef[]
  children?: AccessMenuTreeNode[]
}

export interface AccessComponent {
  id: number
  key: string
  kind: 'button' | 'link' | 'tab' | 'section'
  label: string
  menuKey?: string
  tableId?: number
}

export interface AccessApi {
  id: number
  key: string
  label: string
  method: string
  pattern: string
  tableId?: number
  tableIds: number[]
}

export function apiTouchesTable(api: Pick<AccessApi, 'tableId' | 'tableIds'>, tableId: number): boolean {
  return api.tableIds.includes(tableId) || api.tableId === tableId
}

export interface AccessCapabilities {
  policies: { view: boolean, create: boolean, edit: boolean, delete: boolean, export: boolean }
  bindings: { view: boolean, edit: boolean }
  preview: { view: boolean, impersonate: boolean }
}

export interface AccessContext {
  catalogue: {
    tables: { id: number, key: string, label: string, fields: { id: number, key: string, label: string, type: string, semantic?: AccessFieldSemantic, enum?: string[] }[] }[]
    apis: AccessApi[]
    menus: AccessMenu[]
    menuTree: AccessMenuTreeNode[]
    components: AccessComponent[]
  }
  users: { id: number, version: number, nickname: string, username: string, status: string, department?: string, departmentId?: number, roles: number[], resolvedRoles?: AccessResolvedRole[] }[]
  roles: { id: number, name: string, status: string }[]
  departments: AccessDepartment[]
  departmentRoles: AccessDepartmentRole[]
  policies: AccessPolicy[]
  bindings: AccessPolicyBinding[]
  capabilities: AccessCapabilities
  canManage: boolean
  policyActions: Record<string, boolean>
  assignableRoles: number[]
  grantableRoles: number[]
  grantableDepartments: number[]
  canGrantAnySubject: boolean
  canAssignRoles: boolean
  canInspect: boolean
}

export type AccessPreviewTargetType = 'user' | 'role' | 'department' | 'policy'

export interface AccessSubjectQueryItem {
  id: number
  type: AccessSubjectType
  label: string
  subtitle?: string
  metaLabel?: string
  status?: string
  departmentId?: number
  parentId?: number
  code?: string
  owner?: string
  memberCount?: number
  description?: string
  version?: number
  canGrant?: boolean
}

export interface AccessPaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface AccessSubjectPolicyDetail {
  policy: AccessPolicy
  directBinding?: AccessPolicyBinding
  viaUserRoles?: { roleId: number, roleName: string }[]
  viaDeptRoles?: { roleId: number, roleName: string, deptId: number, deptName: string, viaAncestor: boolean }[]
  viaDeptDirect?: { deptId: number, deptName: string, includeChildren: boolean, viaAncestor: boolean }[]
  viaRoles?: { roleId: number, roleName: string, viaDeptId?: number, viaDeptName?: string }[]
  viaAncestors?: { deptId: number, deptName: string, includeChildren: boolean }[]
  effective: boolean
}

export interface AccessSubjectAccessDetail {
  subjectType: AccessSubjectType
  subjectId: number
  role?: { id: number, name: string, status: string, description?: string }
  department?: AccessDepartment & { breadcrumb: string, memberCount: number }
  user?: AccessContext['users'][number] & { breadcrumb: string }
  directRoles?: { roleId: number, roleName: string, includeChildren?: boolean, policyCount: number, status?: string }[]
  inheritedRoles?: { roleId: number, roleName: string, sourceDeptId: number, sourceDeptName: string, viaAncestor?: boolean, policyCount: number }[]
  policies: AccessSubjectPolicyDetail[]
  directMembers?: { id: number, nickname: string, username: string }[]
  directMemberTotal?: number
  sharedDepartments?: { id: number, name: string, code: string }[]
  sharedDeptTotal?: number
  canGrant?: boolean
}

export interface AccessPreviewTableColumn {
  id: number
  key: string
  label: string
  view: boolean
  create: boolean
  edit: boolean
  policyId?: number
  policyName?: string
  effect?: AccessEffect
}

export interface AccessPolicySourceRef {
  id: number
  name: string
}

export interface AccessPreviewTableSummary {
  id: number
  key: string
  label: string
  actions: Record<string, boolean>
  actionSources?: Record<string, AccessMatchedGrant | undefined>
  hasAccess: boolean
  allowedColumnCount: number
  totalColumnCount: number
  allowedApiCount: number
  totalApiCount: number
  allowedComponentCount: number
  totalComponentCount: number
  rowRuleCount: number
  sourcePolicies?: AccessPolicySourceRef[]
  columns: AccessPreviewTableColumn[]
  rowRules: { id: number, action: string, policyId: number, policyName: string, scopeText: string }[]
  apis: { id: number, key: string, label: string, method: string, pattern: string, tableIds: number[], tableLabels: string[], allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] }[]
}

export interface AccessDelegationSummary {
  assignableRoles: { id: number, name: string, status: string, policyId?: number, policyName?: string }[]
  grantableRoles: { id: number, name: string, status: string, policyId?: number, policyName?: string }[]
  grantableDepartments: { id: number, name: string, code: string, policyId?: number, policyName?: string }[]
  departmentScopeLabels: string[]
  userScopeLabels: string[]
  grantableUserCount: number
  totalUserCount: number
  specificUsers: { id: number, nickname: string, username: string, policyId?: number, policyName?: string }[]
  roleSourcePolicies?: AccessPolicySourceRef[]
  deptSourcePolicies?: AccessPolicySourceRef[]
  userSourcePolicies?: AccessPolicySourceRef[]
  hasAnyDelegation: boolean
}

export interface AccessPreview {
  targetType?: AccessPreviewTargetType
  targetId?: number
  targetLabel?: string
  targetSubtitle?: string
  user?: AccessContext['users'][number]
  actor?: AccessActor
  permission: ResourcePermission
  apis: { id: number, key: string, label: string, method: string, pattern: string, tableIds: number[], tableLabels: string[], allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] }[]
  menus: (AccessMenu & { allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] })[]
  menuTree: AccessMenuTreeNode[]
  components: (AccessComponent & { allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] })[]
  tablesSummary?: AccessPreviewTableSummary[]
  allApis?: { id: number, key: string, label: string, method: string, pattern: string, tableId?: number, tableIds: number[], tableLabel: string, tableLabels: string[], allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] }[]
  allComponents?: (AccessComponent & { tableLabel?: string, allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] })[]
  delegation?: AccessDelegationSummary
  items: Record<string, any>[]
  total?: number
  rowRules?: { id: number, action: string, policyId: number, policyName: string, scopeText: string }[]
  matchedGrants: AccessMatchedGrant[]
  matchedPolicies: AccessPolicy[]
  matchedBindings: AccessPolicyBinding[]
}

export function bindingMatches(binding: AccessPolicyBinding, actor: AccessActor): { matched: boolean, viaAncestor: boolean } {
  if (binding.subjectType === 'user') return { matched: binding.subjectId === actor.id, viaAncestor: false }
  if (binding.subjectType === 'role') return { matched: actor.roles.includes(binding.subjectId), viaAncestor: false }
  if (binding.subjectType === 'department') {
    if (binding.includeChildren) {
      const matched = actor.departmentIds.includes(binding.subjectId)
      return { matched, viaAncestor: matched && actor.departmentId !== binding.subjectId }
    }
    return { matched: actor.departmentId === binding.subjectId, viaAncestor: false }
  }
  return { matched: false, viaAncestor: false }
}

export function resolveActorBindings(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor
) {
  const byId = new Map(policies.map(p => [p.id, p]))
  const active: { policy: AccessPolicy, binding: AccessPolicyBinding, viaAncestor: boolean }[] = []
  for (const binding of bindings) {
    if (!binding.enabled) continue
    const policy = byId.get(binding.policyId)
    if (!policy || !policy.enabled) continue
    const match = bindingMatches(binding, actor)
    if (match.matched) active.push({ policy, binding, viaAncestor: match.viaAncestor })
  }
  return active
}

export function accessDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  resourceType: AccessRuleLayer,
  resourceId: number | undefined,
  action: string
) {
  const candidates: AccessMatchedGrant[] = []
  for (const { policy, binding, viaAncestor } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.resourceType !== resourceType || rule.resourceId !== resourceId || rule.action !== action) continue
      candidates.push({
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
  }
  candidates.sort((a, b) =>
    ((b.priority ?? 0) - (a.priority ?? 0))
    || ((a.effect === 'deny' ? 0 : 1) - (b.effect === 'deny' ? 0 : 1))
    || (a.policyId - b.policyId)
    || ((a.ruleId ?? 0) - (b.ruleId ?? 0))
    || (a.bindingId - b.bindingId)
  )
  return { allowed: candidates[0]?.effect === 'allow', trace: candidates, matched: candidates[0] }
}

interface DelegationCandidate {
  grant: AccessMatchedGrant
  specificity: number
}

function resolveDelegationCandidates(candidates: DelegationCandidate[]) {
  candidates.sort((a, b) =>
    ((b.grant.priority ?? 0) - (a.grant.priority ?? 0))
    || ((a.grant.effect === 'deny' ? 0 : 1) - (b.grant.effect === 'deny' ? 0 : 1))
    || (a.specificity - b.specificity)
    || (a.grant.policyId - b.grant.policyId)
    || ((a.grant.ruleId ?? 0) - (b.grant.ruleId ?? 0))
    || (a.grant.bindingId - b.grant.bindingId)
  )
  const trace = candidates.map(c => c.grant)
  return { allowed: trace[0]?.effect === 'allow', trace, matched: trace[0] }
}

export function roleDelegationDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  roleId: number,
  action: 'assign' | 'grant' = 'assign'
) {
  const candidates: DelegationCandidate[] = []
  for (const { policy, binding, viaAncestor } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.resourceType !== 'role' || rule.action !== action) continue
      const isSpecific = rule.resourceId === roleId
      const isWildcard = rule.resourceId === 0
      if (!isSpecific && !isWildcard) continue
      candidates.push({
        specificity: isSpecific ? 0 : 1,
        grant: {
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
        }
      })
    }
  }
  return resolveDelegationCandidates(candidates)
}

export function departmentDelegationDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  deptId: number,
  ancestorDeptIds: number[] = []
) {
  const candidates: DelegationCandidate[] = []
  for (const { policy, binding, viaAncestor } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.resourceType !== 'department') continue
      let specificity: number | null = null
      if (rule.resourceId === deptId && (rule.action === 'grant' || rule.action === 'grant_tree')) {
        specificity = 0
      } else if (rule.resourceId && rule.resourceId > 0 && ancestorDeptIds.includes(rule.resourceId) && rule.action === 'grant_tree') {
        specificity = 1
      } else if (!rule.resourceId || rule.resourceId === 0) {
        if (rule.action === 'grant_all') specificity = 2
        else if (rule.action === 'grant_managed' && actor.managedDepartmentIds.includes(deptId)) specificity = 2
        else if (rule.action === 'grant_own_tree' && actor.departmentTreeIds.includes(deptId)) specificity = 2
      }
      if (specificity === null) continue
      candidates.push({
        specificity,
        grant: {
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
        }
      })
    }
  }
  return resolveDelegationCandidates(candidates)
}

export function userDelegationDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  targetUser: { id: number, departmentId?: number }
) {
  const candidates: DelegationCandidate[] = []
  for (const { policy, binding, viaAncestor } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.resourceType !== 'user') continue
      let specificity: number | null = null
      if (rule.resourceId === targetUser.id && rule.action === 'grant') {
        specificity = 0
      } else if (!rule.resourceId || rule.resourceId === 0) {
        if (rule.action === 'grant_all') specificity = 1
        else if (rule.action === 'grant_managed' && Boolean(targetUser.departmentId && actor.managedDepartmentIds.includes(targetUser.departmentId))) specificity = 1
        else if (rule.action === 'grant_own_tree' && Boolean(targetUser.departmentId && actor.departmentTreeIds.includes(targetUser.departmentId))) specificity = 1
      }
      if (specificity === null) continue
      candidates.push({
        specificity,
        grant: {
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
        }
      })
    }
  }
  return resolveDelegationCandidates(candidates)
}

export function buildMenuTree(
  menus: AccessMenu[],
  decisions?: Map<number, { allowed: boolean, matched?: AccessMatchedGrant, sourcePolicies?: AccessPolicySourceRef[] }>,
  pruneDenied = false
): AccessMenuTreeNode[] {
  const enabledMenus = menus.filter(m => m.enabled)
  const byId = new Map(enabledMenus.map(m => [m.id, m]))
  const childrenMap = new Map<number, AccessMenu[]>()
  const roots: AccessMenu[] = []
  for (const m of enabledMenus) {
    if (m.parentId && byId.has(m.parentId)) {
      childrenMap.set(m.parentId, [...(childrenMap.get(m.parentId) ?? []), m])
    } else {
      roots.push(m)
    }
  }
  const bySort = (a: AccessMenu, b: AccessMenu) => (a.sort - b.sort) || (a.id - b.id)
  roots.sort(bySort)
  for (const list of childrenMap.values()) list.sort(bySort)

  const build = (item: AccessMenu, ancestorAllowed: boolean, visiting: Set<number>): AccessMenuTreeNode | null => {
    if (visiting.has(item.id)) return null
    visiting.add(item.id)
    const decision = decisions?.get(item.id)
    const effective = decisions ? ancestorAllowed && Boolean(decision?.allowed) : ancestorAllowed
    if (pruneDenied && !effective) {
      visiting.delete(item.id)
      return null
    }
    const children = (childrenMap.get(item.id) ?? [])
      .map(c => build(c, effective, visiting))
      .filter((c): c is AccessMenuTreeNode => c !== null)
    visiting.delete(item.id)
    return {
      ...item,
      ...(decisions ? { allowed: effective, matched: decision?.matched, sourcePolicies: decision?.sourcePolicies } : {}),
      ...(children.length ? { children } : {})
    }
  }
  return roots
    .map(r => build(r, true, new Set<number>()))
    .filter((n): n is AccessMenuTreeNode => n !== null)
}

function resolveCtxValue(expr: AccessConditionValueExpr | undefined, actor: AccessActor): unknown {
  if (expr === 'ctx.userId') return actor.id
  if (expr === 'ctx.username') return actor.username ?? null
  if (expr === 'ctx.departmentId') return actor.departmentId ?? null
  if (expr === 'ctx.departmentTreeIds') return actor.departmentTreeIds
  if (expr === 'ctx.managedDepartmentIds') return actor.managedDepartmentIds
  return null
}

export function conditionFilter(c: AccessCondition, actor: AccessActor): Filter {
  const fieldType = c.fieldKey === 'id' || c.fieldKey.endsWith('Id') || c.fieldKey === 'createdBy' || c.fieldKey === 'updatedBy' ? 'number' : 'string'
  const raw = c.valueSource === 'ctx' ? resolveCtxValue(c.valueExpr, actor) : c.valueLiteral ?? ''
  const parse = (v: unknown) => (fieldType === 'number' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v)
  let value: unknown
  if (c.operator === 'in' || c.operator === 'not_in') {
    if (Array.isArray(raw)) value = raw.map(parse)
    else if (typeof raw === 'number') value = [raw]
    else value = String(raw ?? '').split(',').map(v => v.trim()).filter(Boolean).map(parse)
  } else {
    value = Array.isArray(raw) ? raw[0] ?? null : parse(raw)
  }
  const op = ({ like: 'contains', start_like: 'starts_with', end_like: 'ends_with' } as Record<string, string>)[c.operator] ?? c.operator
  return c.operator === 'is_null' || c.operator === 'is_not_null'
    ? { field: c.fieldKey, op: c.operator }
    : { field: c.fieldKey, op: op as any, value: value as any }
}

export function accessRowFilter(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  table: { id: number, fields: { key: string, type: string }[] },
  action: string
): Filter | undefined {
  const effectiveAction = action === 'export' ? 'view' : action
  const rows: AccessPolicyRowRule[] = []
  for (const { policy } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rowRules) {
      if (rule.enabled && rule.tableId === table.id && rule.action === effectiveAction) rows.push(rule)
    }
  }
  const group = (r: AccessPolicyRowRule): Filter | undefined => {
    const groups = new Map<number, AccessCondition[]>()
    for (const c of r.conditions.filter(c => c.enabled)) groups.set(c.groupNo, [...(groups.get(c.groupNo) ?? []), c])
    const filters = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => {
      const andChunks: Filter[][] = [[conditionFilter(list[0]!, actor)]]
      for (const item of list.slice(1)) {
        const f = conditionFilter(item, actor)
        if (item.joinType === 'or') andChunks.push([f])
        else andChunks[andChunks.length - 1]!.push(f)
      }
      const chunkFilters = andChunks.map(chunk => chunk.length > 1 ? { and: chunk } : chunk[0]!)
      return chunkFilters.length > 1 ? { or: chunkFilters } : chunkFilters[0]!
    })
    return filters.length > 1 ? { and: filters } : filters[0]
  }
  const allow = rows.map(group).filter(Boolean) as Filter[]
  if (!allow.length) return rows.length ? { field: 'id', op: 'in', value: [] } : undefined
  return allow.length > 1 ? { or: allow } : allow[0]
}
