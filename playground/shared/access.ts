import type { Filter, ResourcePermission } from '../../src/runtime/infra/contracts'

export type AccessLayer = 'api' | 'table' | 'column' | 'row' | 'role'
export interface AccessCondition {
  groupNo: number
  joinType: 'and' | 'or'
  fieldKey: string
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'like' | 'start_like' | 'end_like' | 'is_null' | 'is_not_null'
  valueSource: 'literal' | 'ctx'
  valueLiteral?: string
  valueExpr?: 'ctx.userId'
  enabled: boolean
}
export interface AccessPolicy {
  id: number
  version: number
  name: string
  subjectType: 'user' | 'role'
  subjectId: number
  resourceType: AccessLayer
  resourceId?: number
  tableId?: number
  action: string
  effect: 'allow' | 'deny'
  priority: number
  enabled: boolean
  description: string
  conditions: AccessCondition[]
}
export interface AccessActor { id: number, roles: number[] }
export interface AccessTable {
  id: number
  key: string
  label: string
  fields: { id: number, key: string, label: string, type: string }[]
}
export interface AccessApi { id: number, tableId: number, key: string, method: string, path: string }
export interface AccessCatalogue { tables: AccessTable[], apis: AccessApi[] }
export interface AccessUser { id: number, version: number, nickname: string, username: string, status: string, roles: number[] }
export interface AccessContext { catalogue: AccessCatalogue, users: AccessUser[], roles: { id: number, name: string, status: string }[], canManage: boolean, canAssignRoles: boolean, canInspect: boolean, assignableRoles: number[], policyActions: ResourcePermission['actions'] }
export interface AccessPreview {
  user: AccessUser
  permission: ResourcePermission
  apis: (AccessApi & { allowed: boolean, trace: AccessPolicy[] })[]
  items: Record<string, unknown>[]
  total: number
  matchedPolicies: AccessPolicy[]
}

export function subjectMatches(policy: AccessPolicy, actor: AccessActor) {
  return policy.enabled && (policy.subjectType === 'user' ? policy.subjectId === actor.id : actor.roles.includes(policy.subjectId))
}

/** Table, column and API policies use the first matching priority, not blanket deny overrides. */
export function accessDecision(policies: AccessPolicy[], actor: AccessActor, type: AccessLayer, resourceId: number, action: string) {
  const matching = policies.filter(p => subjectMatches(p, actor) && p.resourceType === type && p.resourceId === resourceId && p.action === action)
    .sort((a, b) => b.priority - a.priority || (a.effect === b.effect ? a.id - b.id : a.effect === 'deny' ? -1 : 1))
  return { allowed: matching[0]?.effect === 'allow', trace: matching }
}

export function conditionFilter(condition: AccessCondition, actor: AccessActor, table: AccessTable): Filter {
  const field = condition.fieldKey
  if (condition.operator === 'is_null' || condition.operator === 'is_not_null') return { field, op: condition.operator }
  const type = table.fields.find(f => f.key === field)?.type
  const parse = (value: string) => ['number', 'integer', 'unsigned', 'decimal'].includes(type ?? '') ? Number(value) : type === 'boolean' ? value === 'true' : value
  const value = condition.valueSource === 'ctx' ? actor.id : ['in', 'not_in'].includes(condition.operator) ? (condition.valueLiteral ?? '').split(',').map(v => parse(v.trim())) : parse(condition.valueLiteral ?? '')
  const op = condition.operator === 'like' ? 'contains' : condition.operator === 'start_like' ? 'starts_with' : condition.operator === 'end_like' ? 'ends_with' : condition.operator
  return { field, op, value } as Filter
}

/** Row scopes are the union of allows minus the union of denies, independently of priority. */
export function accessRowFilter(policies: AccessPolicy[], actor: AccessActor, table: AccessTable, action: string): Filter | undefined {
  const matching = policies.filter(p => subjectMatches(p, actor) && p.resourceType === 'row' && p.tableId === table.id && p.action === action)
  if (!matching.length) return undefined
  const scope = (policy: AccessPolicy): Filter => {
    const groups = new Map<number, AccessCondition[]>()
    for (const c of policy.conditions.filter(c => c.enabled)) groups.set(c.groupNo, [...(groups.get(c.groupNo) ?? []), c])
    const filters = [...groups.entries()].sort(([a], [b]) => a - b).map(([, conditions]) => {
      // Match the backend's SQL connector precedence: AND before OR, groups joined by AND.
      const terms: Filter[][] = []
      for (const condition of conditions) {
        if (!terms.length || condition.joinType === 'or') terms.push([])
        terms[terms.length - 1]!.push(conditionFilter(condition, actor, table))
      }
      const disjunctions: Filter[] = terms.map(term => term.length === 1 ? term[0]! : { and: term })
      return disjunctions.length === 1 ? disjunctions[0]! : { or: disjunctions } as Filter
    })
    return filters.length === 1 ? filters[0]! : filters.length ? { and: filters } : { field: 'id', op: 'in', value: [] }
  }
  const allows = matching.filter(p => p.effect === 'allow').map(scope)
  const denies = matching.filter(p => p.effect === 'deny').map(scope)
  const allowed: Filter = allows.length === 1 ? allows[0]! : allows.length ? { or: allows } : { field: 'id', op: 'in', value: [] }
  if (!denies.length) return allowed
  return { and: [allowed, { not: denies.length === 1 ? denies[0]! : { or: denies } }] }
}
