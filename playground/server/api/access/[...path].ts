import { z } from 'zod'
import { accessCatalogue, accessPolicies, accessPreview, requestAccessActor, requireAccessManagement, resourceAccess, nextAccessPolicyId, tableAllowed, columnAllowed, roleAssignmentAllowed, apiAllowed, requireAccess, authorizeWrite, authorizeRead, scopedQuery } from '../../utils/access'
import { workspaceRows, workspaceSuccess, workspaceFailure, auditWorkspace, matches, queryWorkspace } from '../../utils/workspace'

const conditionSchema = z.object({ groupNo: z.number().int().min(1), joinType: z.enum(['and', 'or']), fieldKey: z.string().min(1), operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'like', 'start_like', 'end_like', 'is_null', 'is_not_null']), valueSource: z.enum(['literal', 'ctx']), valueLiteral: z.string().optional(), valueExpr: z.literal('ctx.userId').optional(), enabled: z.boolean() })
const policySchema = z.object({ id: z.number().int().positive().optional(), version: z.number().int().positive().optional(), name: z.string().trim().min(1).max(100), subjectType: z.enum(['user', 'role']), subjectId: z.number().int().positive(), resourceType: z.enum(['api', 'table', 'column', 'row', 'role']), resourceId: z.number().int().positive().optional(), tableId: z.number().int().positive().optional(), action: z.string(), effect: z.enum(['allow', 'deny']), priority: z.number().int().min(0).max(1000), enabled: z.boolean(), description: z.string().max(1000), conditions: z.array(conditionSchema).max(20) }).strict()
export default defineEventHandler(async (event) => {
  try {
    const path = getRouterParam(event, 'path') ?? ''
    const actor = requestAccessActor(event)
    requireAccessManagement(actor)
    if (path === 'context' && event.method === 'GET') {
      authorizeRead(actor, 'users', 'query')
      authorizeRead(actor, 'roles', 'query')
      const userQuery = scopedQuery(actor, 'users', { fields: ['id', 'version', 'nickname', 'username', 'status', 'roles'], page: { size: 500 } })
      const roleQuery = scopedQuery(actor, 'roles', { fields: ['id', 'name', 'status'], page: { size: 500 } })
      const users = queryWorkspace('users', userQuery).items.map(user => ({ ...user, roles: user.roles ?? [] }))
      const roles = queryWorkspace('roles', roleQuery).items
      const policyPermission = resourceAccess(actor, 'policies')
      const editablePolicyFields = ['name', 'subjectType', 'subjectId', 'resourceType', 'resourceId', 'tableId', 'action', 'effect', 'priority', 'enabled', 'conditions', 'description']
      const policyActions = { ...policyPermission.actions, create: policyPermission.actions.create && editablePolicyFields.every(field => policyPermission.columns[field]?.create), edit: policyPermission.actions.edit && editablePolicyFields.every(field => policyPermission.columns[field]?.edit) }
      const assignableRoles = workspaceRows('roles').filter(role => roleAssignmentAllowed(actor, role.id)).map(role => role.id)
      return workspaceSuccess({ catalogue: accessCatalogue, users, roles, canManage: policyActions.edit === true, policyActions, assignableRoles, canAssignRoles: policyActions.edit === true && tableAllowed(actor, 'users', 'edit') && columnAllowed(actor, 'users', 'roles', 'edit'), canInspect: tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.aggregate') })
    }
    if (path === 'policies' && event.method === 'GET') {
      const query = getQuery(event)
      const definitionFields = ['id', 'version', 'name', 'subjectType', 'subjectId', 'resourceType', 'resourceId', 'tableId', 'action', 'effect', 'priority', 'enabled', 'conditions', 'description']
      const scope = scopedQuery(actor, 'policies', { fields: definitionFields }).filter
      for (const field of [query.layer ? 'resourceType' : '', query.tableId ? 'tableId' : '', query.resourceId ? 'resourceId' : ''].filter(Boolean)) requireAccess(columnAllowed(actor, 'policies', field, 'filter'), '策略目录筛选字段权限拒绝')
      const tableId = Number(query.tableId)
      return workspaceSuccess(accessPolicies.filter((policy) => {
        const tableMatch = !tableId || policy.tableId === tableId
          || (policy.resourceType === 'table' && policy.resourceId === tableId)
          || (policy.resourceType === 'api' && accessCatalogue.apis.some(api => api.id === policy.resourceId && api.tableId === tableId))
        return matches(policy, scope) && (!query.layer || policy.resourceType === query.layer) && (!query.resourceId || policy.resourceId === Number(query.resourceId)) && tableMatch
      }))
    }
    if (path === 'preview' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.aggregate'), '需要 inspect_permissions 权限')
      const input = z.object({ userId: z.number().int().positive(), resource: z.string() }).parse(await readBody(event))
      return workspaceSuccess(accessPreview(input.userId, input.resource))
    }
    if (path === 'policies' && ['POST', 'PUT'].includes(event.method)) {
      requireAccessManagement(actor, event.method === 'POST' ? 'create' : 'edit')
      const input = policySchema.parse(await readBody(event))
      if (input.resourceType !== 'row' && input.conditions.length) workspaceFailure(422, 'validation.failed', '本示例仅支持行策略条件，其他层级请使用无条件策略')
      const subjects = workspaceRows(input.subjectType === 'user' ? 'users' : 'roles')
      if (!subjects.some(s => s.id === input.subjectId)) workspaceFailure(422, 'validation.failed', '授权对象不存在')
      const table = accessCatalogue.tables.find(t => t.id === (input.resourceType === 'table' ? input.resourceId : input.tableId))
      if (input.resourceType === 'role') {
        if (!workspaceRows('roles').some(role => role.id === input.resourceId) || input.action !== 'assign') workspaceFailure(422, 'validation.failed', '请选择明确的角色分配授权')
        delete input.tableId
        input.conditions = []
      } else if (input.resourceType === 'api') {
        if (!accessCatalogue.apis.some(a => a.id === input.resourceId) || input.action !== 'invoke') workspaceFailure(422, 'validation.failed', '请选择已登记接口，动作为 invoke')
        delete input.tableId
      } else {
        if (!table) workspaceFailure(422, 'validation.failed', '请选择已登记的表')
        input.tableId = table!.id
        const actions = input.resourceType === 'column' ? ['view', 'create', 'edit', 'filter', 'sort', 'export'] : ['view', 'create', 'edit', 'delete', 'export']
        if (!actions.includes(input.action)) workspaceFailure(422, 'validation.failed', '不支持的权限动作')
        if (input.resourceType === 'column' && !table!.fields.some(f => f.id === input.resourceId)) workspaceFailure(422, 'validation.failed', '列不属于所选表')
        if (input.resourceType === 'row') {
          delete input.resourceId
          if (!input.conditions.some(c => c.enabled)) workspaceFailure(422, 'validation.failed', '行权限至少需要一条有效条件')
          for (const c of input.conditions) {
            if (!table!.fields.some(f => f.key === c.fieldKey) || (c.valueSource === 'ctx' && c.valueExpr !== 'ctx.userId')) workspaceFailure(422, 'validation.failed', '无效的行条件字段或上下文')
            const field = table!.fields.find(f => f.key === c.fieldKey)!
            if (['number', 'integer', 'unsigned', 'decimal'].includes(field.type) && c.valueSource === 'literal' && !c.operator.startsWith('is_')) {
              const values = ['in', 'not_in'].includes(c.operator) ? (c.valueLiteral ?? '').split(',') : [c.valueLiteral ?? '']
              if (values.some(v => !v.trim() || !Number.isFinite(Number(v)))) workspaceFailure(422, 'validation.failed', '数值列条件必须填写有效数字')
            }
          }
        } else input.conditions = []
      }
      const old = input.id ? accessPolicies.find(p => p.id === input.id) : undefined
      if (event.method === 'PUT' && (!old || old.version !== input.version)) workspaceFailure(409, 'resource.version_conflict', '策略已更新，请刷新后重试')
      if (event.method === 'POST' && input.id) workspaceFailure(400, 'request.invalid', '新增策略不能携带 ID')
      authorizeWrite(actor, 'policies', input, old ? 'edit' : 'create')
      const saved = { ...input, id: old?.id ?? nextAccessPolicyId(), version: (old?.version ?? 0) + 1 }
      if (old) accessPolicies.splice(accessPolicies.indexOf(old), 1, saved)
      else accessPolicies.push(saved)
      auditWorkspace(old ? 'policy.update' : 'policy.create', 'policies')
      return workspaceSuccess(saved)
    }
    if (/^policies\/\d+$/.test(path) && event.method === 'DELETE') {
      requireAccessManagement(actor, 'delete')
      const id = Number(path.split('/')[1])
      const index = accessPolicies.findIndex(p => p.id === id)
      if (index < 0) workspaceFailure(404, 'resource.not_found', '策略不存在')
      authorizeWrite(actor, 'policies', { id }, 'delete')
      accessPolicies.splice(index, 1)
      auditWorkspace('policy.delete', 'policies')
      return workspaceSuccess()
    }
    if (/^users\/\d+\/roles$/.test(path) && event.method === 'PUT') {
      requireAccessManagement(actor, 'edit')
      requireAccess(tableAllowed(actor, 'users', 'edit') && columnAllowed(actor, 'users', 'roles', 'edit'), '需要用户编辑及角色列编辑权限')
      const input = z.object({ id: z.number().int().positive(), version: z.number().int().positive(), roles: z.array(z.object({ id: z.number().int().positive() })).max(20) }).strict().parse(await readBody(event))
      const id = Number(path.split('/')[1])
      const user = workspaceRows('users').find(u => u.id === id)
      if (id !== input.id || !user) workspaceFailure(404, 'resource.not_found', '用户不存在')
      if (user!.version !== input.version) workspaceFailure(409, 'resource.version_conflict', '用户已更新，请刷新后重试')
      const roles = [...new Set(input.roles.map(r => r.id))]
      authorizeWrite(actor, 'users', { id, version: input.version, roles }, 'edit')
      for (const roleId of new Set([...(user!.roles ?? []), ...roles])) requireAccess(roleAssignmentAllowed(actor, roleId), `无权分配或移除角色 #${roleId}`)
      if (roles.some(id => !workspaceRows('roles').some(r => r.id === id && r.status === 'active'))) workspaceFailure(422, 'validation.failed', '角色不存在或已停用')
      if (id === actor.id && !roles.includes(1)) workspaceFailure(403, 'permission.denied', 'Mock 权限管理会话需保留管理员角色')
      user!.roles = roles
      user!.version++
      user!.updatedAt = new Date().toISOString()
      auditWorkspace('user.roles.replace', 'users')
      return workspaceSuccess({ id, version: user!.version })
    }
    workspaceFailure(405, 'request.method_not_allowed', 'Unsupported access operation')
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      setResponseStatus(event, 422)
      return { success: false, requestId: 'mock-access-validation', error: { kind: 'validation', reason: 'validation.failed', message: error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') } }
    }
    if (error?.data?.success === false) {
      setResponseStatus(event, error.statusCode)
      return error.data
    }
    throw error
  }
})
