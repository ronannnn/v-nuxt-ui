import type { Filter, ResourcePermission } from '../infra/contracts'

export const SYSTEM_READONLY_FIELDS = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'])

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

export interface AccessUser {
  id: number
  version: number
  nickname: string
  username: string
  email?: string
  phone?: string
  status: string
  department?: string
  departmentId?: number
  roles: number[]
  roleNames?: string[]
  resolvedRoles?: AccessResolvedRole[]
}

export interface AccessRole {
  id: number
  version?: number
  name: string
  status: string
  description?: string
}

export interface AccessContext {
  catalogue: {
    tables: { id: number, key: string, label: string, fields: { id: number, key: string, label: string, type: string, semantic?: AccessFieldSemantic, enum?: string[] }[] }[]
    apis: AccessApi[]
    menus: AccessMenu[]
    menuTree: AccessMenuTreeNode[]
    components: AccessComponent[]
  }
  currentUser?: { id: number, username: string, nickname: string, roles?: Array<number | string> }
  users: AccessUser[]
  roles: AccessRole[]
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
  actions: Partial<Record<string, boolean>>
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

function toMatchedGrant(
  policy: AccessPolicy,
  binding: AccessPolicyBinding,
  viaAncestor: boolean,
  rule: AccessPolicyRule
): AccessMatchedGrant {
  return {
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
}

function compareGrants(a: AccessMatchedGrant, b: AccessMatchedGrant): number {
  return ((b.priority ?? 0) - (a.priority ?? 0))
    || ((a.effect === 'deny' ? 0 : 1) - (b.effect === 'deny' ? 0 : 1))
    || (a.policyId - b.policyId)
    || ((a.ruleId ?? 0) - (b.ruleId ?? 0))
    || (a.bindingId - b.bindingId)
}

export function createPolicyEvaluator(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor
) {
  const activeBindings = resolveActorBindings(policies, bindings, actor)
  const ruleIndex = new Map<string, AccessMatchedGrant[]>()
  const resourceIndex = new Map<string, Map<number, AccessPolicySourceRef>>()

  for (const { policy, binding, viaAncestor } of activeBindings) {
    for (const rule of policy.rules) {
      if (!rule.enabled) continue
      const rKey = `${rule.resourceType}:${rule.resourceId ?? ''}`
      const fullKey = `${rKey}:${rule.action}`
      const grant = toMatchedGrant(policy, binding, viaAncestor, rule)
      const list = ruleIndex.get(fullKey)
      if (list) list.push(grant)
      else ruleIndex.set(fullKey, [grant])

      let srcMap = resourceIndex.get(rKey)
      if (!srcMap) {
        srcMap = new Map()
        resourceIndex.set(rKey, srcMap)
      }
      if (!srcMap.has(policy.id)) srcMap.set(policy.id, { id: policy.id, name: policy.name })
    }
  }
  for (const list of ruleIndex.values()) list.sort(compareGrants)

  const decide = (resourceType: AccessRuleLayer, resourceId: number | undefined, action: string) => {
    const trace = ruleIndex.get(`${resourceType}:${resourceId ?? ''}:${action}`) ?? []
    return { allowed: trace[0]?.effect === 'allow', trace, matched: trace[0] }
  }

  const sourcePoliciesOf = (
    resourceType: AccessRuleLayer,
    resourceId: number | undefined,
    matched?: AccessMatchedGrant
  ): AccessPolicySourceRef[] => {
    const indexed = resourceIndex.get(`${resourceType}:${resourceId ?? ''}`)
    if (!matched?.policyId || !matched?.policyName) return indexed ? [...indexed.values()] : []
    const out: AccessPolicySourceRef[] = [{ id: matched.policyId, name: matched.policyName }]
    if (indexed) {
      for (const ref of indexed.values()) {
        if (ref.id !== matched.policyId) out.push(ref)
      }
    }
    return out
  }

  return { activeBindings, decide, sourcePoliciesOf }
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
      candidates.push(toMatchedGrant(policy, binding, viaAncestor, rule))
    }
  }
  candidates.sort(compareGrants)
  return { allowed: candidates[0]?.effect === 'allow', trace: candidates, matched: candidates[0] }
}

function evaluateDelegation(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  resourceType: AccessRuleLayer,
  matchRule: (rule: AccessPolicyRule) => number | null
) {
  const candidates: { grant: AccessMatchedGrant, specificity: number }[] = []
  for (const { policy, binding, viaAncestor } of resolveActorBindings(policies, bindings, actor)) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.resourceType !== resourceType) continue
      const specificity = matchRule(rule)
      if (specificity !== null) {
        candidates.push({ specificity, grant: toMatchedGrant(policy, binding, viaAncestor, rule) })
      }
    }
  }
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
  return evaluateDelegation(policies, bindings, actor, 'role', rule =>
    rule.action === action && (rule.resourceId === roleId || rule.resourceId === 0)
      ? (rule.resourceId === roleId ? 0 : 1)
      : null
  )
}

export function departmentDelegationDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  deptId: number,
  ancestorDeptIds: number[] = []
) {
  return evaluateDelegation(policies, bindings, actor, 'department', (rule) => {
    if (rule.resourceId === deptId && (rule.action === 'grant' || rule.action === 'grant_tree')) return 0
    if (rule.resourceId && rule.resourceId > 0 && ancestorDeptIds.includes(rule.resourceId) && rule.action === 'grant_tree') return 1
    if (!rule.resourceId || rule.resourceId === 0) {
      if (rule.action === 'grant_all') return 2
      if (rule.action === 'grant_managed' && actor.managedDepartmentIds.includes(deptId)) return 2
      if (rule.action === 'grant_own_tree' && actor.departmentTreeIds.includes(deptId)) return 2
    }
    return null
  })
}

export function userDelegationDecision(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  targetUser: { id: number, departmentId?: number }
) {
  return evaluateDelegation(policies, bindings, actor, 'user', (rule) => {
    if (rule.resourceId === targetUser.id && rule.action === 'grant') return 0
    if (!rule.resourceId || rule.resourceId === 0) {
      if (rule.action === 'grant_all') return 1
      if (rule.action === 'grant_managed' && targetUser.departmentId && actor.managedDepartmentIds.includes(targetUser.departmentId)) return 1
      if (rule.action === 'grant_own_tree' && targetUser.departmentId && actor.departmentTreeIds.includes(targetUser.departmentId)) return 1
    }
    return null
  })
}

export function collectDeptAncestors(
  deptId: number | undefined,
  depts: Pick<AccessDepartment, 'id' | 'parentId'>[]
): number[] {
  if (!deptId) return []
  const byId = new Map(depts.map(d => [d.id, d]))
  const out: number[] = []
  const seen = new Set<number>()
  let cursor: number | undefined = deptId
  while (cursor && !seen.has(cursor)) {
    const dept = byId.get(cursor)
    if (!dept) break
    seen.add(cursor)
    out.push(cursor)
    cursor = dept.parentId || undefined
  }
  return out
}

export function collectDeptSubtree(
  roots: number[],
  depts: Pick<AccessDepartment, 'id' | 'parentId'>[]
): number[] {
  const childrenMap = new Map<number, number[]>()
  for (const d of depts) {
    if (d.parentId) childrenMap.set(d.parentId, [...(childrenMap.get(d.parentId) ?? []), d.id])
  }
  const out: number[] = []
  const seen = new Set<number>()
  const queue = [...roots]
  while (queue.length) {
    const id = queue.shift()!
    if (seen.has(id)) continue
    seen.add(id)
    out.push(id)
    for (const child of childrenMap.get(id) ?? []) queue.push(child)
  }
  return out
}

export function formatAccessRowConditions(rowRule: Pick<AccessPolicyRowRule, 'conditions'>): string {
  const enabled = rowRule.conditions.filter(c => c.enabled)
  if (!enabled.length) return '—'
  return enabled
    .map(c => `${c.fieldKey} ${c.operator} ${c.valueSource === 'ctx' ? (c.valueExpr ?? 'ctx') : (c.valueLiteral ?? '')}`)
    .join(' · ')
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

export function conditionFilter(c: AccessCondition, actor: AccessActor, fieldType?: string): Filter {
  const numericTypes = new Set(['number', 'integer', 'unsigned', 'decimal'])
  const resolvedType = fieldType
    ?? (c.fieldKey === 'id' || c.fieldKey.endsWith('Id') || c.fieldKey === 'createdBy' || c.fieldKey === 'updatedBy'
      ? 'number'
      : 'string')
  const isNumeric = numericTypes.has(resolvedType)
  const isBoolean = resolvedType === 'boolean'
  const raw = c.valueSource === 'ctx' ? resolveCtxValue(c.valueExpr, actor) : c.valueLiteral ?? ''
  if (c.operator === 'is_null' || c.operator === 'is_not_null') {
    return { field: c.fieldKey, op: c.operator }
  }
  if (c.valueSource === 'ctx' && raw == null) {
    return { field: 'id', op: 'in', value: [] }
  }
  const parse = (v: unknown) => {
    if (isNumeric && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
    if (isBoolean && typeof v === 'string') {
      const low = v.trim().toLowerCase()
      if (low === 'true') return true
      if (low === 'false') return false
    }
    return v
  }
  let value: unknown
  if (c.operator === 'in' || c.operator === 'not_in') {
    if (Array.isArray(raw)) value = raw.map(parse)
    else if (typeof raw === 'number' || typeof raw === 'boolean') value = [raw]
    else value = String(raw ?? '').split(',').map(v => v.trim()).filter(Boolean).map(parse)
  } else if (Array.isArray(raw)) {
    if (raw.length === 0) return { field: 'id', op: 'in', value: [] }
    value = raw[0]
  } else {
    value = parse(raw)
  }
  const op = ({ like: 'contains', start_like: 'starts_with', end_like: 'ends_with' } as Record<string, string>)[c.operator] ?? c.operator
  return { field: c.fieldKey, op: op as any, value: value as any }
}

export function accessRowFilter(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  table: { id: number, fields: { key: string, type: string }[] },
  action: string
): Filter | undefined {
  const effectiveAction = action === 'export' ? 'view' : action
  const fieldTypeByKey = new Map(table.fields.map(f => [f.key, f.type]))
  const rows: AccessPolicyRowRule[] = []
  const seenPolicyIds = new Set<number>()
  for (const { policy } of resolveActorBindings(policies, bindings, actor)) {
    if (seenPolicyIds.has(policy.id)) continue
    seenPolicyIds.add(policy.id)
    for (const rule of policy.rowRules) {
      if (rule.enabled && rule.tableId === table.id && rule.action === effectiveAction) rows.push(rule)
    }
  }
  const group = (r: AccessPolicyRowRule): Filter | undefined => {
    const groups = new Map<number, AccessCondition[]>()
    for (const c of r.conditions.filter(c => c.enabled)) groups.set(c.groupNo, [...(groups.get(c.groupNo) ?? []), c])
    const filters = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => {
      const andChunks: Filter[][] = [[conditionFilter(list[0]!, actor, fieldTypeByKey.get(list[0]!.fieldKey))]]
      for (const item of list.slice(1)) {
        const f = conditionFilter(item, actor, fieldTypeByKey.get(item.fieldKey))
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

export function effectiveWriteRowFilter(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  table: { id: number, fields: { key: string, type: string }[] },
  action: 'create' | 'edit' | 'delete'
): Filter | undefined {
  if (action === 'create') {
    return accessRowFilter(policies, bindings, actor, table, 'create')
  }
  const viewScope = accessRowFilter(policies, bindings, actor, table, 'view')
  const actionScope = accessRowFilter(policies, bindings, actor, table, action)
  if (viewScope && actionScope) return { and: [viewScope, actionScope] }
  return actionScope ?? viewScope
}

export function wouldCreateDeptCycle(
  deptId: number,
  nextParentId: number | undefined,
  depts: Pick<AccessDepartment, 'id' | 'parentId'>[]
): boolean {
  return Boolean(nextParentId && nextParentId > 0 && (nextParentId === deptId || collectDeptAncestors(nextParentId, depts).includes(deptId)))
}

export function canDelegatePolicy(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  targetPolicy: Pick<AccessPolicy, 'rules'>,
  allDepartments: Pick<AccessDepartment, 'id' | 'parentId'>[],
  allUsers: { id: number, departmentId?: number }[] = []
): boolean {
  const userDeptById = new Map(allUsers.map(u => [u.id, u.departmentId]))
  const evaluator = createPolicyEvaluator(policies, bindings, actor)

  for (const rule of targetPolicy.rules) {
    if (!rule.enabled || rule.effect !== 'allow') continue
    if (rule.resourceType === 'role') {
      const act = rule.action === 'grant' ? 'grant' : 'assign'
      const ok = rule.resourceId && rule.resourceId > 0
        ? roleDelegationDecision(policies, bindings, actor, rule.resourceId, act).allowed
        : evaluator.decide('role', 0, act).allowed
      if (!ok) return false
      continue
    }
    if (rule.resourceType === 'department') {
      if (rule.resourceId && rule.resourceId > 0) {
        const targetIds = rule.action === 'grant_tree' ? collectDeptSubtree([rule.resourceId], allDepartments) : [rule.resourceId]
        for (const tid of targetIds) {
          if (!departmentDelegationDecision(policies, bindings, actor, tid, collectDeptAncestors(tid, allDepartments).slice(1)).allowed) return false
        }
      } else if (!evaluator.decide('department', 0, rule.action).allowed && !evaluator.decide('department', 0, 'grant_all').allowed) {
        return false
      }
      continue
    }
    if (rule.resourceType === 'user') {
      if (rule.resourceId && rule.resourceId > 0) {
        if (!userDelegationDecision(policies, bindings, actor, { id: rule.resourceId, departmentId: userDeptById.get(rule.resourceId) }).allowed) return false
      } else if (!evaluator.decide('user', 0, rule.action).allowed && !evaluator.decide('user', 0, 'grant_all').allowed) {
        return false
      }
      continue
    }
    if (!evaluator.decide(rule.resourceType, rule.resourceId, rule.action).allowed) return false
  }
  return true
}

export function resolveEffectiveAllowedRuleSources<T extends { policy: AccessPolicy }>(entries: T[]): Map<string, T[]> {
  const buckets = new Map<string, Array<{ entry: T, rule: AccessPolicyRule }>>()
  for (const entry of entries) {
    if (!entry.policy.enabled) continue
    for (const rule of entry.policy.rules) {
      if (!rule.enabled) continue
      const key = `${rule.resourceType}:${rule.resourceId ?? 0}:${rule.action}`
      const list = buckets.get(key)
      if (list) list.push({ entry, rule })
      else buckets.set(key, [{ entry, rule }])
    }
  }
  const allowed = new Map<string, T[]>()
  for (const [key, list] of buckets.entries()) {
    list.sort((a, b) =>
      ((b.rule.priority ?? 0) - (a.rule.priority ?? 0))
      || ((a.rule.effect === 'deny' ? 0 : 1) - (b.rule.effect === 'deny' ? 0 : 1))
      || (a.entry.policy.id - b.entry.policy.id)
      || (a.rule.id - b.rule.id)
    )
    if (list[0]?.rule.effect !== 'allow') continue
    const winEntries: T[] = []
    const seenPolicyIds = new Set<number>()
    for (const item of list) {
      if (item.rule.effect !== 'allow') continue
      if (seenPolicyIds.has(item.entry.policy.id)) continue
      seenPolicyIds.add(item.entry.policy.id)
      winEntries.push(item.entry)
    }
    allowed.set(key, winEntries)
  }
  return allowed
}

const NUMERIC_CONDITION_TYPES = new Set(['number', 'integer', 'unsigned', 'decimal'])

function toAstFilterOp(op: AccessCondition['operator']): string {
  if (op === 'like') return 'contains'
  if (op === 'start_like') return 'starts_with'
  if (op === 'end_like') return 'ends_with'
  return op
}

function toAccessConditionOp(op: string): AccessCondition['operator'] {
  if (op === 'contains') return 'like'
  if (op === 'starts_with') return 'start_like'
  if (op === 'ends_with') return 'end_like'
  return op as AccessCondition['operator']
}

function isAstCtxExpr(val: unknown): val is AccessConditionValueExpr {
  return typeof val === 'string' && val.startsWith('ctx.')
}

function conditionToAstFilter(c: AccessCondition, fields: { key: string, type: string }[]): Filter {
  const op = toAstFilterOp(c.operator)
  if (op === 'is_null' || op === 'is_not_null') return { field: c.fieldKey, op }
  if (c.valueSource === 'ctx') {
    const expr = c.valueExpr ?? 'ctx.userId'
    if (op === 'in' || op === 'not_in') return { field: c.fieldKey, op, value: [expr] } as Filter
    return { field: c.fieldKey, op, value: expr } as Filter
  }
  const raw = c.valueLiteral ?? ''
  if (op === 'in' || op === 'not_in') {
    const parts = raw ? raw.split(',').map(v => v.trim()).filter(Boolean) : []
    return { field: c.fieldKey, op, value: parts } as Filter
  }
  const field = fields.find(f => f.key === c.fieldKey)
  if (field && NUMERIC_CONDITION_TYPES.has(field.type)) {
    const num = raw.trim() ? Number(raw) : null
    return { field: c.fieldKey, op, value: Number.isFinite(num) ? num : null } as Filter
  }
  return { field: c.fieldKey, op, value: raw } as Filter
}

function astLeafToCondition(rule: Filter, groupNo: number, joinType: 'and' | 'or'): AccessCondition | null {
  if (!('field' in rule)) return null
  const op = toAccessConditionOp(rule.op)
  if (op === 'is_null' || op === 'is_not_null') {
    return { groupNo, joinType, fieldKey: rule.field, operator: op, valueSource: 'literal', valueLiteral: '', enabled: true }
  }
  const value = 'value' in rule ? rule.value : undefined
  if (isAstCtxExpr(value)) {
    return { groupNo, joinType, fieldKey: rule.field, operator: op, valueSource: 'ctx', valueExpr: value, enabled: true }
  }
  if (Array.isArray(value) && value.length === 1 && isAstCtxExpr(value[0])) {
    return { groupNo, joinType, fieldKey: rule.field, operator: op, valueSource: 'ctx', valueExpr: value[0], enabled: true }
  }
  const literal = Array.isArray(value)
    ? value.map(v => String(v)).join(',')
    : value == null
      ? ''
      : String(value)
  return { groupNo, joinType, fieldKey: rule.field, operator: op, valueSource: 'literal', valueLiteral: literal, enabled: true }
}

export function conditionsToFilterState(
  list: AccessCondition[],
  fields: { key: string, type: string }[]
): { filters: Filter[], logic: 'and' | 'or' } {
  const enabled = list.filter(c => c.enabled)
  if (!enabled.length) return { filters: [], logic: 'and' }
  const groups = new Map<number, AccessCondition[]>()
  for (const c of enabled) {
    const g = groups.get(c.groupNo) ?? []
    g.push(c)
    groups.set(c.groupNo, g)
  }
  const sorted = [...groups.entries()].sort((a, b) => a[0] - b[0])
  const buildChunks = (items: AccessCondition[]): Filter[][] => {
    const chunks: Filter[][] = [[conditionToAstFilter(items[0]!, fields)]]
    for (const item of items.slice(1)) {
      const f = conditionToAstFilter(item, fields)
      if (item.joinType === 'or') chunks.push([f])
      else chunks[chunks.length - 1]!.push(f)
    }
    return chunks
  }

  if (sorted.length === 1) {
    const [, items] = sorted[0]!
    const chunks = buildChunks(items)
    if (chunks.length === 1) {
      return { filters: chunks[0]!, logic: 'and' }
    }
    return {
      filters: chunks.map(c => c.length > 1 ? { and: c } : c[0]!),
      logic: 'or'
    }
  }

  const topFilters: Filter[] = []
  for (const [, items] of sorted) {
    const chunks = buildChunks(items)
    if (chunks.length === 1) {
      topFilters.push(...chunks[0]!)
    } else {
      topFilters.push({ or: chunks.map(c => c.length > 1 ? { and: c } : c[0]!) })
    }
  }
  return { filters: topFilters, logic: 'and' }
}

export function filterStateToConditions(filters: Filter[], logic: 'and' | 'or'): AccessCondition[] {
  if (logic === 'or') {
    const out: AccessCondition[] = []
    for (const item of filters) {
      if ('field' in item) {
        const cond = astLeafToCondition(item, 1, 'or')
        if (cond) out.push(cond)
      } else if ('and' in item) {
        let first = true
        for (const sub of item.and) {
          const cond = astLeafToCondition(sub, 1, first ? 'or' : 'and')
          if (cond) {
            out.push(cond)
            first = false
          }
        }
      } else if ('or' in item) {
        for (const sub of item.or) {
          const cond = astLeafToCondition(sub, 1, 'or')
          if (cond) out.push(cond)
        }
      }
    }
    return out
  }

  const flatLeaves: AccessCondition[] = []
  const out: AccessCondition[] = []
  let groupCursor = 1
  for (const item of filters) {
    if ('field' in item) {
      const cond = astLeafToCondition(item, 1, 'and')
      if (cond) flatLeaves.push(cond)
    } else if ('and' in item || 'or' in item) {
      const subJoin: 'and' | 'or' = 'or' in item ? 'or' : 'and'
      const subList = 'or' in item ? item.or : item.and
      groupCursor += 1
      for (const sub of subList) {
        if ('field' in sub) {
          const cond = astLeafToCondition(sub, groupCursor, subJoin)
          if (cond) out.push(cond)
        } else if (subJoin === 'or' && 'and' in sub) {
          let first = true
          for (const leaf of sub.and) {
            const cond = astLeafToCondition(leaf, groupCursor, first ? 'or' : 'and')
            if (cond) {
              out.push(cond)
              first = false
            }
          }
        }
      }
    }
  }
  return [...flatLeaves, ...out]
}

export function buildActorFromAccessContext(
  context: AccessContext,
  targetType: AccessSubjectType,
  targetId: number
): AccessActor {
  if (targetType === 'role') {
    return {
      id: 0,
      roles: [targetId],
      departmentIds: [],
      departmentTreeIds: [],
      managedDepartmentIds: [],
      resolvedRoles: context.roles
        .filter(r => r.id === targetId)
        .map(r => ({ id: r.id, name: r.name, source: 'user' as const }))
    }
  }

  const activeRoleMap = new Map(context.roles.filter(r => r.status === 'active').map(r => [r.id, r]))
  const resolvedRoles: NonNullable<AccessActor['resolvedRoles']> = []
  const roleSet = new Set<number>()

  const collectDeptRoles = (deptId: number, ancestorSet: Set<number>) => {
    for (const dr of context.departmentRoles) {
      if (!(dr.departmentId === deptId || (dr.includeChildren && ancestorSet.has(dr.departmentId)))) continue
      const role = activeRoleMap.get(dr.roleId)
      if (!role) continue
      roleSet.add(role.id)
      resolvedRoles.push({
        id: role.id,
        name: role.name,
        source: 'department',
        departmentId: dr.departmentId,
        viaAncestor: dr.departmentId !== deptId
      })
    }
  }

  if (targetType === 'department') {
    const chain = collectDeptAncestors(targetId, context.departments)
    collectDeptRoles(targetId, new Set(chain.slice(1)))
    return {
      id: 0,
      roles: [...roleSet],
      departmentId: targetId,
      departmentIds: chain,
      departmentTreeIds: collectDeptSubtree([targetId], context.departments),
      managedDepartmentIds: [],
      resolvedRoles
    }
  }

  const user = context.users.find(u => u.id === targetId)
  const deptId = user?.departmentId
  const chain = collectDeptAncestors(deptId, context.departments)
  const managedRoots = context.departments.filter(d => d.leaderIds.includes(targetId)).map(d => d.id)

  for (const rid of user?.roles ?? []) {
    const role = activeRoleMap.get(rid)
    if (!role) continue
    roleSet.add(rid)
    resolvedRoles.push({ id: rid, name: role.name, source: 'user' })
  }
  if (deptId) {
    collectDeptRoles(deptId, new Set(chain.slice(1)))
  }

  return {
    id: targetId,
    username: user?.username,
    roles: [...roleSet],
    departmentId: deptId,
    departmentIds: chain,
    departmentTreeIds: deptId ? collectDeptSubtree([deptId], context.departments) : [],
    managedDepartmentIds: managedRoots.length ? collectDeptSubtree(managedRoots, context.departments) : [],
    resolvedRoles: user?.resolvedRoles?.length ? user.resolvedRoles : resolvedRoles
  }
}
