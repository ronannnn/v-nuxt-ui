import { z } from 'zod'
import {
  EDITABLE_POLICY_FIELDS,
  accessActor,
  accessBindings,
  accessCatalogue,
  accessDepartmentRoles,
  accessDepartments,
  accessPolicies,
  accessSubjectPreview,
  accessTable,
  accessUsers,
  apiAllowed,
  assertNoSelfLockout,
  authorizeWrite,
  columnAllowed,
  componentAllowed,
  currentMenuTree,
  departmentGrantAllowed,
  getSubjectAccessDetail,
  isPolicyAdmin,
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
import { SYSTEM_READONLY_FIELDS, accessRowFilter, canDelegatePolicy, type AccessActor, type AccessPolicy, type AccessPolicyBinding, type AccessPolicyRowRule, type AccessPolicyRule } from '../../../shared/access'
import { adminResources } from '../../../shared/resources'
import { matches, paginateAndSort, removeWhere, workspaceRows, workspaceSuccess, workspaceFailure, auditWorkspace, queryWorkspace } from '../../utils/workspace'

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
      if (rule.resourceType === 'table' && rule.action === 'inspect_permissions' && table!.key !== 'policies') {
        workspaceFailure(422, 'validation.failed', '仅策略表支持 inspect_permissions 动作')
      }
      if (rule.resourceType === 'column') {
        const col = table!.fields.find(f => f.id === rule.resourceId)
        if (!col) workspaceFailure(422, 'validation.failed', '列不属于所选表')
        if (['create', 'edit'].includes(rule.action) && SYSTEM_READONLY_FIELDS.has(col!.key)) {
          workspaceFailure(422, 'validation.failed', '系统只读字段不支持新增或编辑权限')
        }
      }
    }
    return rule
  })

  const dedupedRules: AccessPolicyRule[] = []
  const seenRuleKeys = new Set<string>()
  for (const r of rules) {
    const dedupKey = `${r.resourceType}|${r.resourceId ?? ''}|${r.tableId ?? ''}|${r.action}|${r.effect}|${r.priority}|${r.enabled}`
    if (seenRuleKeys.has(dedupKey)) continue
    seenRuleKeys.add(dedupKey)
    dedupedRules.push(r)
  }

  const rowRules: AccessPolicyRowRule[] = input.rowRules.map((raw) => {
    const table = accessCatalogue.tables.find(t => t.id === raw.tableId)
    if (!table) workspaceFailure(422, 'validation.failed', '行规则请选择已登记的表')
    if (!['view', 'create', 'edit', 'delete'].includes(raw.action)) workspaceFailure(422, 'validation.failed', '不支持的行规则动作')
    if (!raw.conditions.some(c => c.enabled)) workspaceFailure(422, 'validation.failed', '行权限至少需要一条有效条件')
    for (const c of raw.conditions) {
      const field = table!.fields.find(f => f.key === c.fieldKey)
      if (!field) workspaceFailure(422, 'validation.failed', '无效的行条件字段')
      if (c.valueSource === 'ctx') {
        if (!c.valueExpr) workspaceFailure(422, 'validation.failed', '动态上下文条件必须选择上下文变量')
        if (['ctx.departmentTreeIds', 'ctx.managedDepartmentIds'].includes(c.valueExpr!) && !['in', 'not_in'].includes(c.operator)) {
          workspaceFailure(422, 'validation.failed', '部门集合上下文变量仅支持包含(in)或不包含(not_in)操作符')
        }
      } else if (!c.operator.startsWith('is_')) {
        if (!(c.valueLiteral ?? '').trim()) workspaceFailure(422, 'validation.failed', '行条件固定值不能为空')
        if (['number', 'integer', 'unsigned', 'decimal'].includes(field!.type)) {
          const values = ['in', 'not_in'].includes(c.operator) ? (c.valueLiteral ?? '').split(',') : [c.valueLiteral ?? '']
          if (values.some(v => !v.trim() || !Number.isFinite(Number(v)))) workspaceFailure(422, 'validation.failed', '数值列条件必须填写有效数字')
        }
      }
    }
    return { ...raw, id: raw.id ?? nextAccessPolicyRowRuleId() }
  })

  return { rules: dedupedRules, rowRules }
}

const requireInspect = (actor: AccessActor) =>
  requireAccess(tableAllowed(actor, 'policies', 'inspect_permissions') && apiAllowed(actor, 'policies.effective'), '需要 inspect_permissions 权限')

async function handleKeyPermissions(
  event: any,
  path: string,
  prefix: string,
  checker: (key: string) => boolean,
  missingLabel: string
) {
  if (path === prefix && event.method === 'POST') {
    const input = z.object({ keys: z.array(z.string().min(1)).min(1).max(200) }).parse(await readBody(event))
    return workspaceSuccess({ permissions: Object.fromEntries(input.keys.map(key => [key, checker(key)])) })
  }
  if (path.startsWith(`${prefix}/`) && event.method === 'GET') {
    const key = decodeURIComponent(path.slice(prefix.length + 1))
    if (!key) workspaceFailure(400, 'request.invalid', missingLabel)
    return workspaceSuccess({ resource: key, allowed: checker(key) })
  }
  return null
}

export default defineEventHandler(async (event) => {
  try {
    const path = getRouterParam(event, 'path') ?? ''
    const actor = requestAccessActor(event)
    if (path === 'context' && event.method === 'GET') {
      const canReadUsers = tableAllowed(actor, 'users', 'view') && apiAllowed(actor, 'users.query')
      const canReadRoles = tableAllowed(actor, 'roles', 'view') && apiAllowed(actor, 'roles.query')
      const canReadDepts = tableAllowed(actor, 'departments', 'view') && apiAllowed(actor, 'departments.query')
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
      const deptScope = canReadDepts ? accessRowFilter(accessPolicies, accessBindings, actor, accessTable('departments'), 'view') : undefined
      const departments = canReadDepts
        ? accessDepartments().filter(d => !deptScope || matches(d, deptScope))
        : []
      const policyPermission = resourceAccess(actor, 'policies')
      const policyActions = {
        ...policyPermission.actions,
        create: Boolean(policyPermission.actions.create && EDITABLE_POLICY_FIELDS.every(field => policyPermission.columns[field]?.create)),
        edit: Boolean(policyPermission.actions.edit && EDITABLE_POLICY_FIELDS.every(field => policyPermission.columns[field]?.edit)),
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
      const canViewPolicies = Boolean(policyPermission.actions.view || canGrantAnySubject)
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
        departments,
        departmentRoles: bindingsView ? accessDepartmentRoles : [],
        policies: canViewPolicies ? accessPolicies : [],
        bindings: bindingsView ? accessBindings : [],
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
    const keyPermRes = await handleKeyPermissions(event, path, 'api-permissions', key => apiAllowed(actor, key), 'Missing API permission key')
      ?? await handleKeyPermissions(event, path, 'component-permissions', key => componentAllowed(actor, key), 'Missing component permission key')
    if (keyPermRes) return keyPermRes
    if (path === 'role-permissions' && event.method === 'POST') {
      const input = z.object({ roleIds: z.array(z.number().int().positive()).max(200) }).parse(await readBody(event))
      return workspaceSuccess({ permissions: Object.fromEntries(input.roleIds.map(id => [String(id), roleAssignmentAllowed(actor, id)])) })
    }
    if ((path === 'apis/query' || path === 'components/query') && event.method === 'POST') {
      requireAccess(tableAllowed(actor, 'policies', 'view') && apiAllowed(actor, 'policies.query'), '需要策略管理查看权限')
      const body = (await readBody(event)) ?? {}
      const rows: Record<string, unknown>[] = path === 'apis/query'
        ? accessCatalogue.apis.map(api => ({ id: api.id, version: 1, key: api.key, method: api.method, pattern: api.pattern, enabled: true }))
        : accessCatalogue.components.map(comp => ({ id: comp.id, version: 1, key: comp.key, kind: comp.kind ?? 'button', label: comp.label, menuKey: comp.menuKey ?? null, enabled: true }))
      const res = paginateAndSort(rows, { filter: body.filter, page: body.page?.number, pageSize: body.page?.size, maxPageSize: 500 })
      return workspaceSuccess({ items: res.items, total: res.total, pageInfo: { hasMore: res.hasMore, size: res.pageSize, number: res.page } })
    }
    if (path === 'policies/inspect-subject' && event.method === 'POST') {
      requireInspect(actor)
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
      requireInspect(actor)
      const input = z.object({ userId: z.number().int().positive(), tableName: z.string().min(1) }).parse(await readBody(event))
      if (!adminResources[input.tableName]) workspaceFailure(404, 'resource.not_found', 'Unknown resource')
      return workspaceSuccess(resourceAccess(accessActor(input.userId), input.tableName))
    }
    if (path === 'menu-permissions/tree' && event.method === 'GET') {
      return workspaceSuccess(currentMenuTree(actor))
    }
    if (path === 'menu-resources/tree' && event.method === 'GET') {
      requireAccess(tableAllowed(actor, 'policies', 'view') && apiAllowed(actor, 'policies.query'), '需要策略管理查看权限')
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
      const canManageView = tableAllowed(actor, 'policies', 'view') && apiAllowed(actor, 'policies.query')
      const hasSubjectApi = apiAllowed(actor, 'grants.subject-access')
      const canDelegate = subjectGrantAllowed(actor, input.subjectType, input.subjectId)
      requireAccess(canManageView || hasSubjectApi || canDelegate, '无权查看该授权对象的权限详情')
      if (input.subjectType === 'user' && !canManageView) {
        requireAccess(tableAllowed(actor, 'users', 'view') && apiAllowed(actor, 'users.query'), '需要成员读取权限')
        const targetUser = workspaceRows('users').find(u => u.id === input.subjectId)
        if (!targetUser) workspaceFailure(404, 'resource.not_found', `用户 #${input.subjectId} 不存在`)
        const userScope = accessRowFilter(accessPolicies, accessBindings, actor, accessTable('users'), 'view')
        requireAccess(!userScope || matches(targetUser!, userScope), '该成员不在可见行范围内')
      }
      return workspaceSuccess(getSubjectAccessDetail(input.subjectType, input.subjectId, actor))
    }
    if (path === 'preview' && event.method === 'POST') {
      requireInspect(actor)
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
      assertNoSelfLockout(actor, { policies: nextPolicies, bindings: nextBindings })
      removeWhere(accessPolicies, p => input.ids.includes(p.id))
      removeWhere(accessBindings, b => input.ids.includes(b.policyId))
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
        assertNoSelfLockout(actor, { policies: nextPolicies })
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
      assertNoSelfLockout(actor, { policies: nextPolicies, bindings: nextBindings })
      accessPolicies.splice(index, 1)
      removeWhere(accessBindings, b => b.policyId === id)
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
      assertNoSelfLockout(actor, { bindings: nextBindings })
      removeWhere(accessBindings, b => input.ids.includes(b.id))
      auditWorkspace('policy-binding.batch-delete', 'policy-bindings')
      return workspaceSuccess()
    }
    if (path === 'bindings' && ['POST', 'PUT'].includes(event.method)) {
      const input = bindingSchema.parse(await readBody(event))
      const targetPolicy = accessPolicies.find(p => p.id === input.policyId)
      if (!targetPolicy) workspaceFailure(422, 'validation.failed', '关联的策略包不存在')
      const subjectResource = input.subjectType === 'user' ? 'users' : input.subjectType === 'department' ? 'departments' : 'roles'
      if (!workspaceRows(subjectResource).some(s => s.id === input.subjectId)) workspaceFailure(422, 'validation.failed', '授权对象不存在')
      const old = input.id ? accessBindings.find(b => b.id === input.id) : undefined
      if (event.method === 'PUT' && (!old || old.version !== input.version)) workspaceFailure(409, 'resource.version_conflict', '策略分配已更新，请刷新后重试')
      if (event.method === 'POST' && input.id) workspaceFailure(400, 'request.invalid', '新增策略分配不能携带 ID')
      if (old) requireAccess(subjectGrantAllowed(actor, old.subjectType, old.subjectId), '无权修改原授权对象的策略绑定')
      requireAccess(subjectGrantAllowed(actor, input.subjectType, input.subjectId), '无权对该授权对象配置策略')
      const duplicate = accessBindings.find(b =>
        b.policyId === input.policyId
        && b.subjectType === input.subjectType
        && b.subjectId === input.subjectId
        && b.id !== old?.id
      )
      if (duplicate) workspaceFailure(409, 'resource.conflict', '该对象已绑定此策略，请直接编辑现有绑定')
      if (!isPolicyAdmin(actor) && !canDelegatePolicy(accessPolicies, accessBindings, actor, targetPolicy!, accessDepartments(), workspaceRows('users'))) {
        workspaceFailure(403, 'permission.denied', '委派授权不能授予超出本人现有权限范围的策略')
      }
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
        assertNoSelfLockout(actor, { bindings: nextBindings })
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
      assertNoSelfLockout(actor, { bindings: nextBindings })
      accessBindings.splice(index, 1)
      auditWorkspace('policy-binding.delete', 'policy-bindings')
      return workspaceSuccess()
    }
    if (/^users\/\d+\/roles$/.test(path) && event.method === 'PUT') {
      const id = Number(path.split('/')[1])
      if (id === actor.id && !isPolicyAdmin(actor)) {
        workspaceFailure(403, 'permission.denied', '委派授权禁止修改本人角色')
      }
      const canEditUsersTable = apiAllowed(actor, 'users.edit') && tableAllowed(actor, 'users', 'edit') && columnAllowed(actor, 'users', 'roles', 'edit')
      requireAccess(canEditUsersTable || userGrantAllowed(actor, id), '需要用户编辑及角色列编辑权限或成员委派授权')
      const input = z.object({ id: z.number().int().positive(), version: z.number().int().positive(), roles: z.array(z.object({ id: z.number().int().positive() })).max(20) }).strict().parse(await readBody(event))
      const user = workspaceRows('users').find(u => u.id === id)
      if (id !== input.id || !user) workspaceFailure(404, 'resource.not_found', '用户不存在')
      if (user!.version !== input.version) workspaceFailure(409, 'resource.version_conflict', '用户已更新，请刷新后重试')
      const roles = [...new Set(input.roles.map(r => r.id))]
      if (canEditUsersTable) authorizeWrite(actor, 'users', { id, version: input.version, roles }, 'edit')
      for (const roleId of new Set([...(user!.roles ?? []), ...roles])) requireAccess(roleAssignmentAllowed(actor, roleId), `无权分配或移除角色 #${roleId}`)
      if (roles.some(roleId => !workspaceRows('roles').some(r => r.id === roleId && r.status === 'active'))) workspaceFailure(422, 'validation.failed', '角色不存在或已停用')
      const simulatedUsers = workspaceRows('users').map(u => (u.id === id ? { ...u, roles } : u))
      assertNoSelfLockout(actor, { users: simulatedUsers })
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
        const simulatedDeptRoles = [
          ...accessDepartmentRoles.filter(r => r.departmentId !== deptId),
          ...input.roles.map(r => ({ departmentId: deptId, roleId: r.roleId, includeChildren: Boolean(r.includeChildren) }))
        ]
        assertNoSelfLockout(actor, { departmentRoles: simulatedDeptRoles })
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
