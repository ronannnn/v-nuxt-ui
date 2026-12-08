import { z } from 'zod'
import {
  accessActor,
  accessBindings,
  accessCatalogue,
  accessDepartmentRoles,
  accessDepartments,
  accessPolicies,
  accessSubjectPreview,
  accessUsers,
  apiAllowed,
  authorizeWrite,
  columnAllowed,
  componentAllowed,
  currentMenuTree,
  departmentGrantAllowed,
  getSubjectAccessDetail,
  nextAccessBindingId,
  nextAccessPolicyId,
  nextAccessPolicyRowRuleId,
  nextAccessPolicyRuleId,
  queryAccessPolicies,
  queryAccessSubjects,
  replaceDepartmentRoles,
  requestAccessActor,
  requireAccess,
  requireAccessManagement,
  resetAccessDemoState,
  resourceAccess,
  roleAssignmentAllowed,
  roleGrantAllowed,
  scopedQuery,
  subjectGrantAllowed,
  tableAllowed,
  userGrantAllowed
} from '../../utils/access'
import { accessDecision, type AccessActor, type AccessPolicy, type AccessPolicyBinding, type AccessPolicyRowRule, type AccessPolicyRule } from '../../../shared/access'
import { adminResources } from '../../../shared/resources'
import { matchesFilter } from '../../../../src/runtime/infra/local'
import { workspaceRows, workspaceSuccess, workspaceFailure, auditWorkspace, queryWorkspace } from '../../utils/workspace'

function assertNoSelfLockout(actor: AccessActor, nextPolicies: AccessPolicy[], nextBindings: AccessPolicyBinding[]) {
  if (!tableAllowed(actor, 'policies', 'edit') || !tableAllowed(actor, 'policies', 'view')) return
  const policiesTable = accessCatalogue.tables.find(t => t.key === 'policies')!
  const queryApi = accessCatalogue.apis.find(a => a.key === 'policies.query')!
  const editApi = accessCatalogue.apis.find(a => a.key === 'policies.edit')!
  const policiesMenu = accessCatalogue.menus.find(m => m.path === '/examples/manage/policies')!
  const accessMenu = accessCatalogue.menus.find(m => m.key === 'access')!
  const stillAllowed = accessDecision(nextPolicies, nextBindings, actor, 'table', policiesTable.id, 'view').allowed
    && accessDecision(nextPolicies, nextBindings, actor, 'table', policiesTable.id, 'edit').allowed
    && accessDecision(nextPolicies, nextBindings, actor, 'api', queryApi.id, 'invoke').allowed
    && accessDecision(nextPolicies, nextBindings, actor, 'api', editApi.id, 'invoke').allowed
    && accessDecision(nextPolicies, nextBindings, actor, 'menu', accessMenu.id, 'view').allowed
    && accessDecision(nextPolicies, nextBindings, actor, 'menu', policiesMenu.id, 'view').allowed
  if (!stillAllowed) {
    workspaceFailure(403, 'permission.denied', '安全保护：不能停用、删除或解绑当前管理员赖以管理权限中心的策略')
  }
}

const conditionSchema = z.object({
  groupNo: z.number().int().min(1),
  joinType: z.enum(['and', 'or']),
  fieldKey: z.string().min(1),
  operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'like', 'start_like', 'end_like', 'is_null', 'is_not_null']),
  valueSource: z.enum(['literal', 'ctx']),
  valueLiteral: z.string().optional(),
  valueExpr: z.enum(['ctx.userId', 'ctx.username', 'ctx.departmentId', 'ctx.departmentTreeIds', 'ctx.managedDepartmentIds']).optional(),
  enabled: z.boolean()
})

const policyRuleSchema = z.object({
  id: z.number().int().positive().optional(),
  tableId: z.number().int().positive().optional(),
  resourceType: z.enum(['api', 'table', 'column', 'role', 'department', 'user', 'menu', 'component']),
  resourceId: z.number().int().nonnegative().optional(),
  action: z.string().min(1),
  effect: z.enum(['allow', 'deny']),
  priority: z.number().int().min(0).max(1000).default(0),
  enabled: z.boolean()
}).strict()

const policyRowRuleSchema = z.object({
  id: z.number().int().positive().optional(),
  tableId: z.number().int().positive(),
  action: z.string().min(1),
  enabled: z.boolean(),
  conditions: z.array(conditionSchema).max(20)
}).strict()

const policySchema = z.object({
  id: z.number().int().positive().optional(),
  version: z.number().int().positive().optional(),
  code: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000),
  enabled: z.boolean(),
  rules: z.array(policyRuleSchema).max(500),
  rowRules: z.array(policyRowRuleSchema).max(100)
}).strict()

const bindingSchema = z.object({
  id: z.number().int().positive().optional(),
  version: z.number().int().positive().optional(),
  policyId: z.number().int().positive(),
  subjectType: z.enum(['user', 'role', 'department']),
  subjectId: z.number().int().positive(),
  includeChildren: z.boolean().optional(),
  enabled: z.boolean(),
  description: z.string().max(1000).default('')
}).strict()

function validatePolicyPack(input: z.infer<typeof policySchema>): { rules: AccessPolicyRule[], rowRules: AccessPolicyRowRule[] } {
  const rules: AccessPolicyRule[] = input.rules.map((raw) => {
    const rule = { ...raw, id: raw.id ?? nextAccessPolicyRuleId() }
    if (rule.resourceType === 'role') {
      const rid = rule.resourceId ?? 0
      const validTarget = rid === 0 || workspaceRows('roles').some(role => role.id === rid)
      if (!validTarget || !['assign', 'grant'].includes(rule.action)) {
        workspaceFailure(422, 'validation.failed', '请选择明确的角色委派授权（分配或策略配置）')
      }
      rule.resourceId = rid
      delete rule.tableId
    } else if (rule.resourceType === 'department') {
      const did = rule.resourceId ?? 0
      if (did === 0) {
        if (!['grant_all', 'grant_managed', 'grant_own_tree'].includes(rule.action)) {
          workspaceFailure(422, 'validation.failed', '动态部门委派范围不支持该动作')
        }
      } else if (!workspaceRows('departments').some(d => d.id === did) || !['grant', 'grant_tree'].includes(rule.action)) {
        workspaceFailure(422, 'validation.failed', '请选择已登记部门及有效委派动作')
      }
      rule.resourceId = did
      delete rule.tableId
    } else if (rule.resourceType === 'user') {
      const uid = rule.resourceId ?? 0
      if (uid === 0) {
        if (!['grant_all', 'grant_managed', 'grant_own_tree'].includes(rule.action)) {
          workspaceFailure(422, 'validation.failed', '动态成员委派范围不支持该动作')
        }
      } else if (!workspaceRows('users').some(u => u.id === uid) || rule.action !== 'grant') {
        workspaceFailure(422, 'validation.failed', '请选择已登记成员，动作为 grant')
      }
      rule.resourceId = uid
      delete rule.tableId
    } else if (rule.resourceType === 'api') {
      if (!accessCatalogue.apis.some(a => a.id === rule.resourceId) || rule.action !== 'invoke') workspaceFailure(422, 'validation.failed', '请选择已登记接口，动作为 invoke')
      delete rule.tableId
    } else if (rule.resourceType === 'menu') {
      if (!accessCatalogue.menus.some(m => m.id === rule.resourceId) || rule.action !== 'view') workspaceFailure(422, 'validation.failed', '请选择已登记菜单，动作为 view')
      delete rule.tableId
    } else if (rule.resourceType === 'component') {
      const comp = accessCatalogue.components.find(c => c.id === rule.resourceId)
      if (!comp || rule.action !== 'view') workspaceFailure(422, 'validation.failed', '请选择已登记组件，动作为 view')
      if (comp!.tableId) rule.tableId = comp!.tableId
      else delete rule.tableId
    } else {
      const table = accessCatalogue.tables.find(t => t.id === (rule.resourceType === 'table' ? rule.resourceId : rule.tableId))
      if (!table) workspaceFailure(422, 'validation.failed', '请选择已登记的表')
      rule.tableId = table!.id
      const actions = rule.resourceType === 'column'
        ? ['view', 'create', 'edit']
        : ['view', 'create', 'edit', 'delete', 'export', 'inspect_permissions']
      if (!actions.includes(rule.action)) workspaceFailure(422, 'validation.failed', '不支持的权限动作')
      if (rule.resourceType === 'column' && !table!.fields.some(f => f.id === rule.resourceId)) workspaceFailure(422, 'validation.failed', '列不属于所选表')
    }
    return rule
  })

  const rowRules: AccessPolicyRowRule[] = input.rowRules.map((raw) => {
    const table = accessCatalogue.tables.find(t => t.id === raw.tableId)
    if (!table) workspaceFailure(422, 'validation.failed', '行规则请选择已登记的表')
    if (!['view', 'create', 'edit', 'delete'].includes(raw.action)) workspaceFailure(422, 'validation.failed', '不支持的行规则动作')
    if (!raw.conditions.some(c => c.enabled)) workspaceFailure(422, 'validation.failed', '行权限至少需要一条有效条件')
    for (const c of raw.conditions) {
      if (!table!.fields.some(f => f.key === c.fieldKey)) workspaceFailure(422, 'validation.failed', '无效的行条件字段')
      const field = table!.fields.find(f => f.key === c.fieldKey)!
      if (['number', 'integer', 'unsigned', 'decimal'].includes(field.type) && c.valueSource === 'literal' && !c.operator.startsWith('is_')) {
        const values = ['in', 'not_in'].includes(c.operator) ? (c.valueLiteral ?? '').split(',') : [c.valueLiteral ?? '']
        if (values.some(v => !v.trim() || !Number.isFinite(Number(v)))) workspaceFailure(422, 'validation.failed', '数值列条件必须填写有效数字')
      }
    }
    return { ...raw, id: raw.id ?? nextAccessPolicyRowRuleId() }
  })

  return { rules, rowRules }
}

export default defineEventHandler(async (event) => {
  try {
    const path = getRouterParam(event, 'path') ?? ''
    const actor = requestAccessActor(event)
    if (path === 'context' && event.method === 'GET') {
      const canReadUsers = tableAllowed(actor, 'users', 'view') && apiAllowed(actor, 'users.query')
      const canReadRoles = tableAllowed(actor, 'roles', 'view') && apiAllowed(actor, 'roles.query')
      const resolvedById = new Map(accessUsers().map(u => [u.id, u]))
      const userFields = ['id', 'version', 'nickname', 'username', 'status', 'departmentId']
      if (columnAllowed(actor, 'users', 'roles', 'view')) userFields.push('roles')
      const users = canReadUsers
        ? queryWorkspace('users', scopedQuery(actor, 'users', { fields: userFields, page: { size: 500 } })).items.map(user => ({
            ...user,
            roles: user.roles ?? [],
            departmentId: resolvedById.get(user.id)?.departmentId ?? user.departmentId,
            resolvedRoles: resolvedById.get(user.id)?.resolvedRoles ?? []
          }))
        : []
      const roles = canReadRoles
        ? queryWorkspace('roles', scopedQuery(actor, 'roles', { fields: ['id', 'name', 'status'], page: { size: 500 } })).items
        : []
      const policyPermission = resourceAccess(actor, 'policies')
      const editablePolicyFields = ['code', 'name', 'enabled', 'description', 'rules', 'rowRules']
      const policyActions = {
        ...policyPermission.actions,
        create: Boolean(policyPermission.actions.create && editablePolicyFields.every(field => policyPermission.columns[field]?.create)),
        edit: Boolean(policyPermission.actions.edit && editablePolicyFields.every(field => policyPermission.columns[field]?.edit)),
        delete: Boolean(policyPermission.actions.delete),
        export: Boolean(policyPermission.actions.export)
      }
      const assignableRoles = workspaceRows('roles').filter(role => roleAssignmentAllowed(actor, role.id)).map(role => role.id)
      const grantableRoles = workspaceRows('roles').filter(role => roleGrantAllowed(actor, role.id)).map(role => role.id)
      const grantableDepartments = accessDepartments().filter(dept => departmentGrantAllowed(actor, dept.id)).map(dept => dept.id)
      const canGrantAnySubject = Boolean(
        policyActions.edit
        || grantableRoles.length > 0
        || grantableDepartments.length > 0
        || workspaceRows('users').some(user => userGrantAllowed(actor, user.id))
      )
      const bindingsView = (canReadUsers && columnAllowed(actor, 'users', 'roles', 'view') && canReadRoles) || canGrantAnySubject
      const bindingsEdit = Boolean(
        policyActions.edit
        || canGrantAnySubject
        || (canReadUsers && tableAllowed(actor, 'users', 'edit') && apiAllowed(actor, 'users.edit') && columnAllowed(actor, 'users', 'roles', 'edit') && assignableRoles.length > 0)
      )
      const previewView = tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.effective')
      const capabilities = {
        policies: {
          view: Boolean(policyPermission.actions.view),
          create: policyActions.create,
          edit: policyActions.edit,
          delete: policyActions.delete,
          export: policyActions.export
        },
        bindings: { view: bindingsView, edit: bindingsEdit },
        preview: { view: previewView, impersonate: previewView }
      }
      return workspaceSuccess({
        catalogue: accessCatalogue,
        users,
        roles,
        departments: accessDepartments(),
        departmentRoles: accessDepartmentRoles,
        policies: accessPolicies,
        bindings: accessBindings,
        capabilities,
        canManage: policyActions.edit,
        policyActions,
        assignableRoles,
        grantableRoles,
        grantableDepartments,
        canGrantAnySubject,
        canAssignRoles: bindingsEdit,
        canInspect: previewView
      })
    }
    if (path === 'api-permissions' && event.method === 'POST') {
      const input = z.object({ keys: z.array(z.string().min(1)).min(1).max(200) }).parse(await readBody(event))
      const permissions = Object.fromEntries(input.keys.map(key => [key, apiAllowed(actor, key)]))
      return workspaceSuccess({ permissions })
    }
    if (path.startsWith('api-permissions/') && event.method === 'GET') {
      const key = decodeURIComponent(path.slice('api-permissions/'.length))
      if (!key) workspaceFailure(400, 'request.invalid', 'Missing API permission key')
      return workspaceSuccess({ resource: key, allowed: apiAllowed(actor, key) })
    }
    if (path === 'component-permissions' && event.method === 'POST') {
      const input = z.object({ keys: z.array(z.string().min(1)).min(1).max(200) }).parse(await readBody(event))
      const permissions = Object.fromEntries(input.keys.map(key => [key, componentAllowed(actor, key)]))
      return workspaceSuccess({ permissions })
    }
    if (path.startsWith('component-permissions/') && event.method === 'GET') {
      const key = decodeURIComponent(path.slice('component-permissions/'.length))
      if (!key) workspaceFailure(400, 'request.invalid', 'Missing component permission key')
      return workspaceSuccess({ resource: key, allowed: componentAllowed(actor, key) })
    }
    if (path === 'role-permissions' && event.method === 'POST') {
      const input = z.object({ roleIds: z.array(z.number().int().positive()).max(200) }).parse(await readBody(event))
      const permissions = Object.fromEntries(input.roleIds.map(id => [String(id), roleAssignmentAllowed(actor, id)]))
      return workspaceSuccess({ permissions })
    }
    if (path === 'apis/query' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'view') || apiAllowed(actor, 'policies.query'), '需要策略管理查看权限')
      const body = (await readBody(event)) ?? {}
      const rows = accessCatalogue.apis
        .map(api => ({ id: api.id, version: 1, key: api.key, method: api.method, pattern: api.pattern, enabled: true }))
        .filter(row => matchesFilter(row, body.filter))
      const number = Math.max(1, body.page?.number ?? 1)
      const size = Math.min(500, Math.max(1, body.page?.size ?? 20))
      const start = (number - 1) * size
      const items = rows.slice(start, start + size)
      return workspaceSuccess({
        items,
        total: rows.length,
        pageInfo: { hasMore: start + items.length < rows.length, size, number }
      })
    }
    if (path === 'components/query' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'view') || apiAllowed(actor, 'policies.query'), '需要策略管理查看权限')
      const body = (await readBody(event)) ?? {}
      const rows = accessCatalogue.components
        .map(comp => ({ id: comp.id, version: 1, key: comp.key, kind: comp.kind ?? 'button', label: comp.label, menuKey: comp.menuKey ?? null, enabled: true }))
        .filter(row => matchesFilter(row, body.filter))
      const number = Math.max(1, body.page?.number ?? 1)
      const size = Math.min(500, Math.max(1, body.page?.size ?? 20))
      const start = (number - 1) * size
      const items = rows.slice(start, start + size)
      return workspaceSuccess({
        items,
        total: rows.length,
        pageInfo: { hasMore: start + items.length < rows.length, size, number }
      })
    }
    if (path === 'policies/inspect-subject' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.effective'), '需要 inspect_permissions 权限')
      const input = z.object({ userId: z.number().int().positive() }).parse(await readBody(event))
      const target = accessActor(input.userId)
      return workspaceSuccess({
        userId: target.id,
        departmentId: target.departmentId ?? null,
        departmentIds: target.departmentIds,
        departmentTreeIds: target.departmentTreeIds,
        managedDepartmentIds: target.managedDepartmentIds,
        roles: target.resolvedRoles,
        roleIds: target.roles
      })
    }
    if (path === 'policies/effective' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.effective'), '需要 inspect_permissions 权限')
      const input = z.object({ userId: z.number().int().positive(), tableName: z.string().min(1) }).parse(await readBody(event))
      if (!adminResources[input.tableName]) workspaceFailure(404, 'resource.not_found', 'Unknown resource')
      return workspaceSuccess(resourceAccess(accessActor(input.userId), input.tableName))
    }
    if (path === 'menu-permissions/tree' && event.method === 'GET') {
      return workspaceSuccess(currentMenuTree(actor))
    }
    if (path === 'menu-resources/tree' && event.method === 'GET') {
      return workspaceSuccess(accessCatalogue.menuTree)
    }
    if (path === 'reset-demo' && event.method === 'POST') {
      resetAccessDemoState()
      return workspaceSuccess({ ok: true })
    }
    if (path === 'policies' && event.method === 'GET') {
      requireAccessManagement(actor, 'view')
      return workspaceSuccess(accessPolicies)
    }
    if (path === 'subjects/query' && event.method === 'POST') {
      const input = z.object({
        subjectType: z.enum(['role', 'department', 'user']),
        q: z.string().optional(),
        departmentId: z.number().int().positive().optional(),
        filter: z.any().optional(),
        sort: z.array(z.object({ field: z.string(), direction: z.enum(['asc', 'desc']) })).optional(),
        page: z.number().int().positive().optional(),
        pageSize: z.number().int().positive().max(100).optional()
      }).parse(await readBody(event))
      return workspaceSuccess(queryAccessSubjects(actor, input))
    }
    if (path === 'policies/query' && event.method === 'POST') {
      requireAccessManagement(actor, 'view')
      const input = z.object({
        q: z.string().optional(),
        status: z.enum(['all', 'enabled', 'disabled']).optional(),
        tableId: z.number().int().nonnegative().optional(),
        excludeIds: z.array(z.number().int().positive()).max(500).optional(),
        page: z.number().int().positive().optional(),
        pageSize: z.number().int().positive().max(100).optional()
      }).parse(await readBody(event))
      return workspaceSuccess(queryAccessPolicies(input))
    }
    if (path === 'subject-access' && event.method === 'POST') {
      const input = z.object({
        subjectType: z.enum(['role', 'department', 'user']),
        subjectId: z.number().int().positive()
      }).parse(await readBody(event))
      return workspaceSuccess(getSubjectAccessDetail(input.subjectType, input.subjectId, actor))
    }
    if (path === 'preview' && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.effective'), '需要 inspect_permissions 权限')
      const input = z.object({
        userId: z.number().int().positive().optional(),
        targetType: z.enum(['user', 'role', 'department', 'policy']).optional(),
        targetId: z.number().int().positive().optional(),
        resource: z.string()
      }).parse(await readBody(event))
      const targetType = input.targetType ?? 'user'
      const targetId = input.targetId ?? input.userId ?? 1
      return workspaceSuccess(accessSubjectPreview(targetType, targetId, input.resource))
    }
    if (path === 'policies/batch-delete' && event.method === 'POST') {
      requireAccessManagement(actor, 'delete')
      requireAccess(apiAllowed(actor, 'policies.batch-delete'), '需要批量删除策略接口权限')
      const input = z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) }).strict().parse(await readBody(event))
      for (const id of input.ids) {
        if (!accessPolicies.some(p => p.id === id)) workspaceFailure(404, 'resource.not_found', `策略包 #${id} 不存在`)
        authorizeWrite(actor, 'policies', { id }, 'delete', 'batch-delete')
      }
      const nextPolicies = accessPolicies.filter(p => !input.ids.includes(p.id))
      const nextBindings = accessBindings.filter(b => !input.ids.includes(b.policyId))
      assertNoSelfLockout(actor, nextPolicies, nextBindings)
      for (let i = accessPolicies.length - 1; i >= 0; i--) {
        if (input.ids.includes(accessPolicies[i]!.id)) accessPolicies.splice(i, 1)
      }
      for (let i = accessBindings.length - 1; i >= 0; i--) {
        if (input.ids.includes(accessBindings[i]!.policyId)) accessBindings.splice(i, 1)
      }
      auditWorkspace('policy.batch-delete', 'policies')
      return workspaceSuccess()
    }
    if (path === 'policies' && ['POST', 'PUT'].includes(event.method)) {
      requireAccessManagement(actor, event.method === 'POST' ? 'create' : 'edit')
      const input = policySchema.parse(await readBody(event))
      const { rules, rowRules } = validatePolicyPack(input)
      const old = input.id ? accessPolicies.find(p => p.id === input.id) : undefined
      if (event.method === 'PUT' && (!old || old.version !== input.version)) workspaceFailure(409, 'resource.version_conflict', '策略包已更新，请刷新后重试')
      if (event.method === 'POST' && input.id) workspaceFailure(400, 'request.invalid', '新增策略包不能携带 ID')
      if (accessPolicies.some(p => p.code === input.code && p.id !== input.id)) workspaceFailure(422, 'validation.failed', '策略编码已存在')
      authorizeWrite(actor, 'policies', input, old ? 'edit' : 'create')
      const saved: AccessPolicy = {
        id: old?.id ?? nextAccessPolicyId(),
        version: (old?.version ?? 0) + 1,
        code: input.code,
        name: input.name,
        description: input.description,
        enabled: input.enabled,
        rules,
        rowRules
      }
      if (old) {
        const nextPolicies = accessPolicies.map(p => (p.id === saved.id ? saved : p))
        assertNoSelfLockout(actor, nextPolicies, accessBindings)
        accessPolicies.splice(accessPolicies.indexOf(old), 1, saved)
      } else {
        accessPolicies.push(saved)
      }
      auditWorkspace(old ? 'policy.update' : 'policy.create', 'policies')
      return workspaceSuccess(saved)
    }
    if (/^policies\/\d+$/.test(path) && event.method === 'DELETE') {
      requireAccessManagement(actor, 'delete')
      const id = Number(path.split('/')[1])
      const index = accessPolicies.findIndex(p => p.id === id)
      if (index < 0) workspaceFailure(404, 'resource.not_found', '策略包不存在')
      authorizeWrite(actor, 'policies', { id }, 'delete')
      const nextPolicies = accessPolicies.filter(p => p.id !== id)
      const nextBindings = accessBindings.filter(b => b.policyId !== id)
      assertNoSelfLockout(actor, nextPolicies, nextBindings)
      accessPolicies.splice(index, 1)
      for (let i = accessBindings.length - 1; i >= 0; i--) {
        if (accessBindings[i]!.policyId === id) accessBindings.splice(i, 1)
      }
      auditWorkspace('policy.delete', 'policies')
      return workspaceSuccess()
    }
    if (path === 'bindings' && event.method === 'GET') {
      requireAccessManagement(actor, 'view')
      return workspaceSuccess(accessBindings)
    }
    if (path === 'bindings/batch-delete' && event.method === 'POST') {
      const input = z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) }).strict().parse(await readBody(event))
      for (const id of input.ids) {
        const b = accessBindings.find(item => item.id === id)
        if (!b) workspaceFailure(404, 'resource.not_found', `策略分配 #${id} 不存在`)
        requireAccess(subjectGrantAllowed(actor, b!.subjectType, b!.subjectId), '无权解除该授权对象的策略绑定')
      }
      const nextBindings = accessBindings.filter(b => !input.ids.includes(b.id))
      assertNoSelfLockout(actor, accessPolicies, nextBindings)
      for (let i = accessBindings.length - 1; i >= 0; i--) {
        if (input.ids.includes(accessBindings[i]!.id)) accessBindings.splice(i, 1)
      }
      auditWorkspace('policy-binding.batch-delete', 'policy-bindings')
      return workspaceSuccess()
    }
    if (path === 'bindings' && ['POST', 'PUT'].includes(event.method)) {
      const input = bindingSchema.parse(await readBody(event))
      if (!accessPolicies.some(p => p.id === input.policyId)) workspaceFailure(422, 'validation.failed', '关联的策略包不存在')
      const subjectResource = input.subjectType === 'user' ? 'users' : input.subjectType === 'department' ? 'departments' : 'roles'
      if (!workspaceRows(subjectResource).some(s => s.id === input.subjectId)) workspaceFailure(422, 'validation.failed', '授权对象不存在')
      requireAccess(subjectGrantAllowed(actor, input.subjectType, input.subjectId), '无权对该授权对象配置策略')
      const old = input.id ? accessBindings.find(b => b.id === input.id) : undefined
      if (event.method === 'PUT' && (!old || old.version !== input.version)) workspaceFailure(409, 'resource.version_conflict', '策略分配已更新，请刷新后重试')
      if (event.method === 'POST' && input.id) workspaceFailure(400, 'request.invalid', '新增策略分配不能携带 ID')
      const saved: AccessPolicyBinding = {
        id: old?.id ?? nextAccessBindingId(),
        version: (old?.version ?? 0) + 1,
        policyId: input.policyId,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        includeChildren: input.subjectType === 'department' ? Boolean(input.includeChildren) : undefined,
        enabled: input.enabled,
        description: input.description
      }
      if (old) {
        const nextBindings = accessBindings.map(b => (b.id === saved.id ? saved : b))
        assertNoSelfLockout(actor, accessPolicies, nextBindings)
        accessBindings.splice(accessBindings.indexOf(old), 1, saved)
      } else {
        accessBindings.push(saved)
      }
      auditWorkspace(old ? 'policy-binding.update' : 'policy-binding.create', 'policy-bindings')
      return workspaceSuccess(saved)
    }
    if (/^bindings\/\d+$/.test(path) && event.method === 'DELETE') {
      const id = Number(path.split('/')[1])
      const index = accessBindings.findIndex(b => b.id === id)
      if (index < 0) workspaceFailure(404, 'resource.not_found', '策略分配不存在')
      const target = accessBindings[index]!
      requireAccess(subjectGrantAllowed(actor, target.subjectType, target.subjectId), '无权解除该授权对象的策略绑定')
      const nextBindings = accessBindings.filter(b => b.id !== id)
      assertNoSelfLockout(actor, accessPolicies, nextBindings)
      accessBindings.splice(index, 1)
      auditWorkspace('policy-binding.delete', 'policy-bindings')
      return workspaceSuccess()
    }
    if (/^users\/\d+\/roles$/.test(path) && event.method === 'PUT') {
      const id = Number(path.split('/')[1])
      const canEditUsersTable = apiAllowed(actor, 'users.edit') && tableAllowed(actor, 'users', 'edit') && columnAllowed(actor, 'users', 'roles', 'edit')
      requireAccess(canEditUsersTable || userGrantAllowed(actor, id), '需要用户编辑及角色列编辑权限或成员委派授权')
      const input = z.object({ id: z.number().int().positive(), version: z.number().int().positive(), roles: z.array(z.object({ id: z.number().int().positive() })).max(20) }).strict().parse(await readBody(event))
      const user = workspaceRows('users').find(u => u.id === id)
      if (id !== input.id || !user) workspaceFailure(404, 'resource.not_found', '用户不存在')
      if (user!.version !== input.version) workspaceFailure(409, 'resource.version_conflict', '用户已更新，请刷新后重试')
      const roles = [...new Set(input.roles.map(r => r.id))]
      if (canEditUsersTable) authorizeWrite(actor, 'users', { id, version: input.version, roles }, 'edit')
      for (const roleId of new Set([...(user!.roles ?? []), ...roles])) requireAccess(roleAssignmentAllowed(actor, roleId), `无权分配或移除角色 #${roleId}`)
      if (roles.some(id => !workspaceRows('roles').some(r => r.id === id && r.status === 'active'))) workspaceFailure(422, 'validation.failed', '角色不存在或已停用')
      if (id === actor.id && !roles.includes(1)) workspaceFailure(403, 'permission.denied', 'Mock 权限管理会话需保留管理员角色')
      user!.roles = roles
      user!.version++
      user!.updatedAt = new Date().toISOString()
      auditWorkspace('user.roles.replace', 'users')
      return workspaceSuccess({ id, version: user!.version })
    }
    if (/^departments\/\d+\/roles$/.test(path)) {
      const deptId = Number(path.split('/')[1])
      if (!workspaceRows('departments').some(d => d.id === deptId)) workspaceFailure(404, 'resource.not_found', '部门不存在')
      if (event.method === 'GET') {
        requireAccess(tableAllowed(actor, 'departments', 'view') && apiAllowed(actor, 'departments.query'), '需要部门读取权限')
        return workspaceSuccess({ departmentId: deptId, roles: accessDepartmentRoles.filter(r => r.departmentId === deptId).map(({ roleId, includeChildren }) => ({ roleId, includeChildren })) })
      }
      if (event.method === 'PUT') {
        const canEditDeptsTable = apiAllowed(actor, 'departments.edit') && tableAllowed(actor, 'departments', 'edit')
        requireAccess(canEditDeptsTable || departmentGrantAllowed(actor, deptId), '需要部门编辑权限或部门委派授权')
        const input = z.object({ roles: z.array(z.object({ roleId: z.number().int().positive(), includeChildren: z.boolean() })).max(20) }).strict().parse(await readBody(event))
        const existing = accessDepartmentRoles.filter(r => r.departmentId === deptId).map(r => r.roleId)
        for (const roleId of new Set([...existing, ...input.roles.map(r => r.roleId)])) {
          requireAccess(roleAssignmentAllowed(actor, roleId), `无权分配或移除角色 #${roleId}`)
        }
        if (input.roles.some(r => !workspaceRows('roles').some(role => role.id === r.roleId && role.status === 'active'))) {
          workspaceFailure(422, 'validation.failed', '角色不存在或已停用')
        }
        const saved = replaceDepartmentRoles(deptId, input.roles)
        auditWorkspace('department.roles.replace', 'departments')
        return workspaceSuccess({ departmentId: deptId, roles: saved.map(({ roleId, includeChildren }) => ({ roleId, includeChildren })) })
      }
    }
    workspaceFailure(405, 'request.method_not_allowed', 'Unsupported access operation')
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      setResponseStatus(event, 422)
      return {
        success: false,
        requestId: crypto.randomUUID(),
        showType: 4,
        error: {
          kind: 'validation_failed',
          reason: 'validation.failed',
          message: error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '),
          fields: error.issues.map(i => ({
            field: i.path.join('.'),
            rule: i.code,
            value: null,
            message: i.message,
            expected: ''
          }))
        }
      }
    }
    if (error?.data?.success === false) {
      setResponseStatus(event, error.statusCode)
      return error.data
    }
    throw error
  }
})
