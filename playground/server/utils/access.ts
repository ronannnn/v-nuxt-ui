import type { H3Event } from 'h3'
import { getHeader } from 'h3'
import { adminResources } from '../../shared/resources'
import type { AccessActor, AccessCatalogue, AccessPolicy, AccessTable } from '../../shared/access'
import { accessDecision, accessRowFilter, subjectMatches } from '../../shared/access'
import type { Filter, QueryRequest, ResourcePermission, ColumnCapability } from '../../../src/runtime/infra/contracts'
import { matches, workspaceRows, workspaceMetadata, workspaceFailure, queryWorkspace } from './workspace'

const resourceKeys = Object.keys(adminResources)
export const accessCatalogue: AccessCatalogue = {
  tables: resourceKeys.map((key, i) => ({
    id: i + 1, key, label: adminResources[key]!.label[0],
    fields: workspaceMetadata(key).fields.map((field, index) => ({ id: (i + 1) * 1000 + index + 1, key: field.key, type: field.type, label: adminResources[key]!.fields.find(f => f.key === field.key)?.label[0] ?? ({ id: 'ID', version: '版本', createdAt: '创建时间', updatedAt: '更新时间' }[field.key] ?? field.key) }))
  })),
  apis: []
}
const userRoleTable = accessCatalogue.tables.find(t => t.key === 'users')!
userRoleTable.fields.push({ id: 1999, key: 'roles', label: '角色', type: 'array' })
const operations = [{ key: 'query', method: 'POST', path: 'query' }, { key: 'get', method: 'GET', path: ':id' }, { key: 'create', method: 'POST', path: '' }, { key: 'edit', method: 'PUT', path: '' }, { key: 'delete', method: 'DELETE', path: ':id' }, { key: 'export', method: 'POST', path: 'export/all' }, { key: 'aggregate', method: 'POST', path: 'aggregate' }, { key: 'metadata', method: 'GET', path: 'query-metadata' }]
operations.push({ key: 'batch-create', method: 'POST', path: 'batch' }, { key: 'batch-edit', method: 'PUT', path: 'batch' }, { key: 'batch-delete', method: 'POST', path: 'batch-delete' }, { key: 'export-page', method: 'POST', path: 'export' }, { key: 'permissions', method: 'GET', path: '' })
accessCatalogue.apis = accessCatalogue.tables.flatMap(table => operations.map((op, i) => ({ id: table.id * 100 + i + 1, tableId: table.id, key: `${table.key}.${op.key}`, method: op.method, path: op.key === 'permissions' ? `/api/workspace/permissions/${table.key}` : `/api/workspace/${table.key}${op.path ? `/${op.path}` : ''}` })))

export const accessPolicies = workspaceRows('policies') as unknown as AccessPolicy[]
accessPolicies.splice(0)
let nextId = 1
function seed(policy: Omit<AccessPolicy, 'id' | 'version' | 'enabled' | 'description' | 'conditions'> & Partial<Pick<AccessPolicy, 'conditions'>>) {
  accessPolicies.push({ id: nextId++, version: 1, enabled: true, description: 'Mock 初始授权，可在权限中心维护', conditions: [], ...policy })
}
for (const roleId of [1, 2, 3, 4, 5, 6]) {
  for (const table of accessCatalogue.tables) {
    if (roleId !== 1 && ['policies', 'roles', 'menus'].includes(table.key)) continue
    const readOnly = roleId === 6 || adminResources[table.key]!.readOnly
    for (const api of accessCatalogue.apis.filter(a => a.tableId === table.id)) {
      if (readOnly && ['create', 'edit', 'delete', 'batch-create', 'batch-edit', 'batch-delete'].some(action => api.key.endsWith(`.${action}`))) continue
      seed({ name: `${table.label} · ${api.key} 调用`, subjectType: 'role', subjectId: roleId, resourceType: 'api', resourceId: api.id, action: 'invoke', effect: 'allow', priority: 0 })
    }
    for (const action of readOnly ? ['view', 'export'] : ['view', 'create', 'edit', 'delete', 'export']) seed({ name: `${table.label} · ${action}`, subjectType: 'role', subjectId: roleId, resourceType: 'table', resourceId: table.id, tableId: table.id, action, effect: 'allow', priority: 0 })
    for (const field of table.fields) {
      const system = ['id', 'version', 'createdAt', 'updatedAt'].includes(field.key)
      for (const action of readOnly || system ? ['view', 'filter', 'sort', 'export'] : ['view', 'create', 'edit', 'filter', 'sort', 'export']) seed({ name: `${table.label} · ${field.label} · ${action}`, subjectType: 'role', subjectId: roleId, resourceType: 'column', resourceId: field.id, tableId: table.id, action, effect: 'allow', priority: 0 })
    }
  }
}
for (const role of workspaceRows('roles')) seed({ name: `分配角色 · ${role.name}`, subjectType: 'role', subjectId: 1, resourceType: 'role', resourceId: role.id, action: 'assign', effect: 'allow', priority: 0 })
seed({ name: '检查权限结果', subjectType: 'role', subjectId: 1, resourceType: 'table', resourceId: accessCatalogue.tables.find(t => t.key === 'policies')!.id, action: 'inspect_permissions', effect: 'allow', priority: 0 })
// Keep relationships in the mock user model, just like the backend's roles ID collection.
for (const user of workspaceRows('users')) {
  user.roles ??= user.id === 1 ? [1] : user.id === 48 ? [6] : [user.id === 2 ? 2 : 3 + user.id % 3]
  if (user.id === 1) user.status = 'active'
}
const usersTable = accessCatalogue.tables.find(t => t.key === 'users')!
for (const action of ['view', 'create', 'edit', 'delete', 'export']) seed({ name: `团队负责人限定研发中心成员 · ${action}`, subjectType: 'role', subjectId: 2, resourceType: 'row', tableId: usersTable.id, action, effect: 'allow', priority: 100, conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'department', operator: 'eq', valueSource: 'literal', valueLiteral: 'engineering', enabled: true }] })
for (const action of ['view', 'export', 'filter', 'sort']) seed({ name: `只读访客隐藏邮箱 · ${action}`, subjectType: 'role', subjectId: 6, resourceType: 'column', tableId: usersTable.id, resourceId: usersTable.fields.find(f => f.key === 'email')!.id, action, effect: 'deny', priority: 100 })

export function accessActor(userId: number): AccessActor {
  const user = workspaceRows('users').find(u => u.id === userId)
  if (!user || user.status === 'inactive') workspaceFailure(403, 'permission.denied', '用户不存在或已停用')
  return { id: userId, roles: (user!.roles ?? []).filter((id: number) => workspaceRows('roles').some(r => r.id === id && r.status === 'active')) }
}
export function requestAccessActor(event: H3Event) {
  return accessActor(getHeader(event, 'x-demo-role') === 'viewer' ? 48 : Number(getHeader(event, 'x-demo-user') || 1))
}
export function accessTable(resource: string): AccessTable {
  const table = accessCatalogue.tables.find(t => t.key === resource)
  if (!table) workspaceFailure(404, 'resource.not_found', 'Unknown resource')
  return table!
}
export function apiAllowed(actor: AccessActor, key: string) {
  const api = accessCatalogue.apis.find(a => a.key === key)
  return !!api && accessDecision(accessPolicies, actor, 'api', api.id, 'invoke').allowed
}
export function tableAllowed(actor: AccessActor, resource: string, action: string) {
  return accessDecision(accessPolicies, actor, 'table', accessTable(resource).id, action).allowed
}
export function columnAllowed(actor: AccessActor, resource: string, field: string, action: string) {
  const column = accessTable(resource).fields.find(c => c.key === field)
  return !!column && accessDecision(accessPolicies, actor, 'column', column.id, action).allowed
}
export function requireAccess(allowed: boolean, message = '当前用户无此操作权限') {
  if (!allowed) workspaceFailure(403, 'permission.denied', message)
}
export function resourceAccess(actor: AccessActor, resource: string): ResourcePermission {
  const actions = Object.fromEntries(['view', 'create', 'edit', 'delete', 'export'].map(action => [action, tableAllowed(actor, resource, action) && apiAllowed(actor, `${resource}.${action === 'view' ? 'query' : action}`)]))
  return { resource, controlled: true, rowControlled: accessPolicies.some(p => p.resourceType === 'row' && p.tableId === accessTable(resource).id && subjectMatches(p, actor)), actions, columns: Object.fromEntries(accessTable(resource).fields.map(f => [f.key, Object.fromEntries(['view', 'create', 'edit', 'filter', 'sort', 'export'].map(action => [action, columnAllowed(actor, resource, f.key, action)])) as unknown as ColumnCapability])) }
}
export function scopedMetadata(actor: AccessActor, resource: string) {
  const metadata = workspaceMetadata(resource)
  return { ...metadata, fields: metadata.fields.map(f => ({ ...f, readable: columnAllowed(actor, resource, f.key, 'view'), filterable: columnAllowed(actor, resource, f.key, 'filter'), sortable: columnAllowed(actor, resource, f.key, 'sort'), aggregatable: columnAllowed(actor, resource, f.key, 'view'), groupable: columnAllowed(actor, resource, f.key, 'view') })) }
}
export function authorizeRead(actor: AccessActor, resource: string, operation: string) {
  requireAccess(apiAllowed(actor, `${resource}.${operation}`), '接口权限拒绝：' + resource + '.' + operation)
  requireAccess(tableAllowed(actor, resource, ['export', 'export-page'].includes(operation) ? 'export' : 'view'), '表权限拒绝：' + resource)
}
export function scopedQuery(actor: AccessActor, resource: string, query: QueryRequest, action = 'view') {
  const fields = workspaceMetadata(resource).fields.map(f => f.key)
  for (const key of query.fields ?? []) requireAccess(columnAllowed(actor, resource, key, action === 'export' ? 'export' : 'view'), '列读取权限拒绝：' + key)
  function checkFilter(filter?: Filter) {
    if (!filter) return
    if ('and' in filter) return filter.and.forEach(checkFilter)
    if ('or' in filter) return filter.or.forEach(checkFilter)
    if ('not' in filter) return checkFilter(filter.not)
    if ('field' in filter) requireAccess(columnAllowed(actor, resource, filter.field, 'filter'), '列筛选权限拒绝：' + filter.field)
  }
  checkFilter(query.filter)
  for (const sort of query.sort ?? []) requireAccess(columnAllowed(actor, resource, sort.field, 'sort'), '列排序权限拒绝：' + sort.field)
  const scope = accessRowFilter(accessPolicies, actor, accessTable(resource), action)
  return { ...query, fields: query.fields ?? fields.filter(key => columnAllowed(actor, resource, key, 'view') && (action !== 'export' || columnAllowed(actor, resource, key, 'export'))), filter: scope ? { and: [scope, ...(query.filter ? [query.filter] : [])] } as Filter : query.filter }
}
export function authorizeWrite(actor: AccessActor, resource: string, input: Record<string, any>, action: 'create' | 'edit' | 'delete', apiOperation: string = action) {
  requireAccess(apiAllowed(actor, `${resource}.${apiOperation}`), '接口写入权限拒绝')
  requireAccess(tableAllowed(actor, resource, action), '表写入权限拒绝')
  const old = input.id ? workspaceRows(resource).find(r => r.id === input.id) : undefined
  if (action !== 'delete') for (const key of Object.keys(input).filter(k => !['id', 'version'].includes(k))) requireAccess(columnAllowed(actor, resource, key, action), '列写入权限拒绝：' + key)
  const scope = accessRowFilter(accessPolicies, actor, accessTable(resource), action)
  if (scope) {
    if (old) requireAccess(matches(old, scope), '原记录不在可操作行范围内')
    if (action !== 'delete') requireAccess(matches({ ...old, ...input }, scope), '目标记录不在可操作行范围内')
  }
}
export function requireAccessManagement(actor: AccessActor, action = 'view') {
  requireAccess(tableAllowed(actor, 'policies', action) && apiAllowed(actor, `policies.${action === 'view' ? 'query' : action}`), '需要权限策略管理授权')
}
export function accessUsers() {
  return workspaceRows('users').map(u => ({ id: u.id, version: u.version, nickname: u.nickname, username: u.username, status: u.status, roles: [...(u.roles ?? [])] }))
}
export function accessPreview(userId: number, resource: string) {
  const actor = accessActor(userId)
  const permission = resourceAccess(actor, resource)
  const result = permission.actions.view ? queryWorkspace(resource, scopedQuery(actor, resource, { includeTotal: true, page: { size: 5 } })) : { items: [], total: 0 }
  const matchedPolicies = accessPolicies.filter(p => (p.subjectType === 'user' ? p.subjectId === userId : actor.roles.includes(p.subjectId)) && p.enabled && (p.tableId === accessTable(resource).id || (p.resourceType === 'table' && p.resourceId === accessTable(resource).id) || (p.resourceType === 'api' && accessCatalogue.apis.some(a => a.id === p.resourceId && a.tableId === accessTable(resource).id))))
  return { user: accessUsers().find(u => u.id === userId), permission, apis: accessCatalogue.apis.filter(a => a.tableId === accessTable(resource).id).map(api => ({ ...api, ...accessDecision(accessPolicies, actor, 'api', api.id, 'invoke') })), ...result, matchedPolicies }
}
export function nextAccessPolicyId() {
  return nextId++
}

export function roleAssignmentAllowed(actor: AccessActor, roleId: number) {
  return accessDecision(accessPolicies, actor, 'role', roleId, 'assign').allowed
}
