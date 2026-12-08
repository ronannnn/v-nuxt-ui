import type { H3Event } from 'h3'
import { getHeader } from 'h3'
import { adminResources } from '../../shared/resources'
import type {
  AccessActor,
  AccessComponent,
  AccessContext,
  AccessDelegationSummary,
  AccessDepartment,
  AccessDepartmentRole,
  AccessFieldSemantic,
  AccessMatchedGrant,
  AccessMenu,
  AccessPaginatedResult,
  AccessPolicy,
  AccessPolicyBinding,
  AccessPolicyRowRule,
  AccessPolicyRule,
  AccessPolicySourceRef,
  AccessPreviewTargetType,
  AccessResolvedRole,
  AccessSubjectAccessDetail,
  AccessSubjectPolicyDetail,
  AccessSubjectQueryItem,
  AccessSubjectType
} from '../../shared/access'
import {
  accessDecision,
  accessRowFilter,
  apiTouchesTable,
  buildMenuTree,
  departmentDelegationDecision,
  resolveActorBindings,
  roleDelegationDecision,
  userDelegationDecision
} from '../../shared/access'
import type { Filter, QueryRequest, ResourcePermission, ColumnCapability, Sort } from '../../../src/runtime/infra/contracts'
import { matches, workspaceRows, workspaceMetadata, workspaceFailure, queryWorkspace } from './workspace'

type AccessTable = AccessContext['catalogue']['tables'][number]

function fieldSemantic(tableKey: string, fieldKey: string): AccessFieldSemantic | undefined {
  if (fieldKey === 'departmentId' || fieldKey === 'parentId' || (tableKey === 'departments' && fieldKey === 'id')) return 'department'
  if (fieldKey === 'createdBy' || fieldKey === 'updatedBy' || fieldKey === 'leaderId' || fieldKey === 'ownerId' || (tableKey === 'users' && fieldKey === 'id')) return 'user'
  if (fieldKey === 'username' || fieldKey === 'actor') return 'username'
  if (fieldKey === 'roleId') return 'role'
  return undefined
}

const resourceKeys = Object.keys(adminResources)
export const accessCatalogue: AccessContext['catalogue'] = {
  tables: resourceKeys.map((key, i) => ({
    id: i + 1,
    key,
    label: adminResources[key]!.label[0],
    fields: workspaceMetadata(key).fields.map((field, index) => ({
      id: (i + 1) * 1000 + index + 1,
      key: field.key,
      type: field.type,
      ...(fieldSemantic(key, field.key) ? { semantic: fieldSemantic(key, field.key) } : {}),
      ...(field.enum ? { enum: field.enum } : {}),
      label: adminResources[key]!.fields.find(f => f.key === field.key)?.label[0]
        ?? ({ id: 'ID', version: '版本', createdBy: '创建人', updatedBy: '更新人', createdAt: '创建时间', updatedAt: '更新时间' }[field.key] ?? field.key)
    }))
  })),
  apis: [],
  menus: [],
  menuTree: [],
  components: []
}
const userRoleTable = accessCatalogue.tables.find(t => t.key === 'users')!
userRoleTable.fields.push({ id: 1999, key: 'roles', label: '角色', type: 'array' })

const operations = [
  { key: 'query', label: '分页查询', method: 'POST', path: 'query' },
  { key: 'get', label: '单条详情', method: 'GET', path: ':id' },
  { key: 'create', label: '新增记录', method: 'POST', path: '' },
  { key: 'edit', label: '更新记录', method: 'PUT', path: '' },
  { key: 'delete', label: '删除记录', method: 'DELETE', path: ':id' },
  { key: 'export', label: '全量导出', method: 'POST', path: 'export/all' },
  { key: 'aggregate', label: '聚合统计', method: 'POST', path: 'aggregate' },
  { key: 'metadata', label: '字段元数据', method: 'GET', path: 'query-metadata' },
  { key: 'batch-create', label: '批量新增', method: 'POST', path: 'batch' },
  { key: 'batch-edit', label: '批量编辑', method: 'PUT', path: 'batch' },
  { key: 'batch-delete', label: '批量删除', method: 'POST', path: 'batch-delete' },
  { key: 'export-page', label: '当前页导出', method: 'POST', path: 'export' },
  { key: 'permissions', label: '权限快照', method: 'GET', path: '' }
]

const usersTable = accessCatalogue.tables.find(t => t.key === 'users')!
const policiesTable = accessCatalogue.tables.find(t => t.key === 'policies')!
const policyBindingsTable = accessCatalogue.tables.find(t => t.key === 'policy-bindings')!
const rolesTable = accessCatalogue.tables.find(t => t.key === 'roles')!
const departmentsTable = accessCatalogue.tables.find(t => t.key === 'departments')!
const ordersTable = accessCatalogue.tables.find(t => t.key === 'orders')!
const auditTable = accessCatalogue.tables.find(t => t.key === 'audit')!

accessCatalogue.apis = [
  ...accessCatalogue.tables.flatMap(table =>
    operations.map((op, i) => ({
      id: table.id * 100 + i + 1,
      tableId: table.id,
      tableIds: [table.id],
      key: `${table.key}.${op.key}`,
      label: `${table.label} · ${op.label}`,
      method: op.method,
      pattern: op.key === 'permissions'
        ? `/api/workspace/permissions/${table.key}`
        : `/api/workspace/${table.key}${op.path ? `/${op.path}` : ''}`
    }))
  ),
  // Multi-resource (cross-table) APIs
  {
    id: 9001,
    key: 'policies.effective',
    label: '有效权限穿透诊断',
    method: 'POST',
    pattern: '/api/access/preview',
    tableIds: [policiesTable.id, usersTable.id, rolesTable.id, departmentsTable.id]
  },
  {
    id: 9002,
    key: 'grants.subject-access',
    label: '主体授权聚合视图',
    method: 'POST',
    pattern: '/api/access/subject-access',
    tableIds: [policyBindingsTable.id, policiesTable.id, rolesTable.id, departmentsTable.id, usersTable.id]
  },
  {
    id: 9003,
    key: 'org.directory-tree',
    label: '组织成员架构树',
    method: 'GET',
    pattern: '/api/access/org/directory-tree',
    tableIds: [departmentsTable.id, usersTable.id]
  },
  {
    id: 9004,
    key: 'orders.customer-summary',
    label: '客户订单穿透汇总',
    method: 'POST',
    pattern: '/api/workspace/orders/customer-summary',
    tableIds: [ordersTable.id, usersTable.id]
  },
  // Table-independent (standalone) system APIs
  {
    id: 9101,
    key: 'auth.session',
    label: '当前登录会话身份',
    method: 'GET',
    pattern: '/api/auth/session',
    tableIds: []
  },
  {
    id: 9102,
    key: 'system.health',
    label: '系统健康与配额检查',
    method: 'GET',
    pattern: '/api/system/health',
    tableIds: []
  },
  {
    id: 9103,
    key: 'files.upload',
    label: '通用附件上传凭证',
    method: 'POST',
    pattern: '/api/files/upload',
    tableIds: []
  },
  {
    id: 9104,
    key: 'notifications.webhook-test',
    label: '通知通道连通测试',
    method: 'POST',
    pattern: '/api/notifications/webhook-test',
    tableIds: []
  }
]

accessCatalogue.menus = ([
  { id: 1, parentId: 0, key: 'overview', type: 'menu', name: '工作台', path: '/', icon: 'i-lucide-layout-dashboard', sort: 1, enabled: true },
  { id: 2, parentId: 0, key: 'system', type: 'catalog', name: '系统管理', path: '/examples/manage', icon: 'i-lucide-panels-top-left', sort: 2, enabled: true },
  { id: 3, parentId: 2, key: 'system.organization', type: 'menu', name: '组织与成员', path: '/examples/manage/organization', icon: 'i-lucide-building-2', sort: 1, enabled: true },
  { id: 5, parentId: 2, key: 'system.audit', type: 'menu', name: '操作日志', path: '/examples/manage/audit', icon: 'i-lucide-scroll-text', sort: 2, enabled: true },
  { id: 16, parentId: 0, key: 'access', type: 'catalog', name: '权限中心', path: '/examples/manage/access', icon: 'i-lucide-shield-check', sort: 3, enabled: true },
  { id: 17, parentId: 16, key: 'access.catalog', type: 'menu', name: '规则库', path: '/examples/manage/catalog', icon: 'i-lucide-book-open', sort: 1, enabled: true },
  { id: 4, parentId: 16, key: 'access.policies', type: 'menu', name: '权限策略', path: '/examples/manage/policies', icon: 'i-lucide-shield-check', sort: 2, enabled: true },
  { id: 18, parentId: 16, key: 'access.grants', type: 'menu', name: '授权管理', path: '/examples/manage/grants', icon: 'i-lucide-users', sort: 3, enabled: true },
  { id: 6, parentId: 0, key: 'business', type: 'catalog', name: '业务模块', path: '/examples', icon: 'i-lucide-briefcase', sort: 4, enabled: true },
  { id: 7, parentId: 6, key: 'business.orders', type: 'menu', name: '订单管理', path: '/examples/manage/orders', icon: 'i-lucide-shopping-bag', sort: 1, enabled: true },
  { id: 19, parentId: 6, key: 'business.inbound', type: 'menu', name: '入库订单', path: '/examples/inbound', icon: 'i-lucide-warehouse', sort: 2, enabled: true },
  { id: 9, parentId: 6, key: 'business.status', type: 'menu', name: '异常状态页', path: '/examples/status', icon: 'i-lucide-triangle-alert', sort: 3, enabled: true },
  { id: 10, parentId: 6, key: 'business.components', type: 'menu', name: '表单与组件', path: '/examples/components', icon: 'i-lucide-blocks', sort: 4, enabled: true },
  { id: 11, parentId: 0, key: 'settings', type: 'catalog', name: '系统设置', path: '/examples/settings', icon: 'i-lucide-settings-2', sort: 5, enabled: true },
  { id: 12, parentId: 11, key: 'settings.general', type: 'menu', name: '常规', path: '/examples/settings/general', icon: 'i-lucide-user-round', sort: 1, enabled: true },
  { id: 13, parentId: 11, key: 'settings.members', type: 'menu', name: '成员', path: '/examples/settings/members', icon: 'i-lucide-users', sort: 2, enabled: true },
  { id: 14, parentId: 11, key: 'settings.notifications', type: 'menu', name: '通知', path: '/examples/settings/notifications', icon: 'i-lucide-bell', sort: 3, enabled: true },
  { id: 15, parentId: 11, key: 'settings.security', type: 'menu', name: '安全', path: '/examples/settings/security', icon: 'i-lucide-shield', sort: 4, enabled: true }
] satisfies AccessMenu[])
accessCatalogue.menuTree = buildMenuTree(accessCatalogue.menus)

accessCatalogue.components = [
  { id: 1, key: 'users.create', kind: 'button', label: '新建成员', menuKey: '/examples/manage/organization', tableId: usersTable.id },
  { id: 2, key: 'users.export', kind: 'button', label: '导出成员', menuKey: '/examples/manage/organization', tableId: usersTable.id },
  { id: 3, key: 'users.batch-delete', kind: 'button', label: '批量删除成员', menuKey: '/examples/manage/organization', tableId: usersTable.id },
  { id: 4, key: 'users.roles.link', kind: 'link', label: '成员角色快捷入口', menuKey: '/examples/manage/organization', tableId: usersTable.id },
  { id: 5, key: 'departments.roles.link', kind: 'link', label: '部门共享角色入口', menuKey: '/examples/manage/organization', tableId: departmentsTable.id },
  { id: 6, key: 'policies.create', kind: 'button', label: '新建权限策略', menuKey: '/examples/manage/policies', tableId: policiesTable.id },
  { id: 7, key: 'policies.preview.tab', kind: 'tab', label: '权限预览页签', menuKey: '/examples/manage/grants', tableId: policiesTable.id },
  { id: 8, key: 'policies.bindings.section', kind: 'section', label: '成员与部门角色绑定区块', menuKey: '/examples/manage/grants', tableId: policiesTable.id }
] satisfies AccessComponent[]

export const departmentLeaders: Record<number, number[]> = {
  1: [1],
  2: [2],
  3: [3]
}

export function accessDepartments(): AccessDepartment[] {
  return workspaceRows('departments').map(d => ({
    id: d.id,
    code: d.code ?? `DEPT-${d.id}`,
    name: d.name,
    parentId: d.parentId ?? 0,
    leaderId: d.leaderId,
    owner: d.owner,
    leaderIds: [...new Set([...(departmentLeaders[d.id] ?? []), ...(d.leaderId ? [Number(d.leaderId)] : [])])],
    sort: d.sort ?? d.id,
    description: d.description ?? '',
    status: d.status
  }))
}

export const accessDepartmentRoles: AccessDepartmentRole[] = [
  { departmentId: 2, roleId: 4, includeChildren: true },
  { departmentId: 3, roleId: 3, includeChildren: true }
]

export const accessPolicies = workspaceRows('policies') as unknown as AccessPolicy[]
export const accessBindings = workspaceRows('policy-bindings') as unknown as AccessPolicyBinding[]
accessPolicies.splice(0)
accessBindings.splice(0)

let nextPolicyId = 1
let nextRuleId = 1
let nextRowRuleId = 1
let nextBindingId = 1

export function nextAccessPolicyId() {
  return nextPolicyId++
}
export function nextAccessPolicyRuleId() {
  return nextRuleId++
}
export function nextAccessPolicyRowRuleId() {
  return nextRowRuleId++
}
export function nextAccessBindingId() {
  return nextBindingId++
}

type RuleInput = Omit<AccessPolicyRule, 'id' | 'enabled' | 'priority'> & Partial<Pick<AccessPolicyRule, 'enabled' | 'priority'>>
type RowRuleInput = Omit<AccessPolicyRowRule, 'id' | 'enabled'> & Partial<Pick<AccessPolicyRowRule, 'enabled'>>

function makeRule(rule: RuleInput): AccessPolicyRule {
  return { id: nextAccessPolicyRuleId(), priority: 0, enabled: true, ...rule }
}

function makeRowRule(rule: RowRuleInput): AccessPolicyRowRule {
  return { id: nextAccessPolicyRowRuleId(), enabled: true, ...rule }
}

function buildTableCrudRules(tables: AccessTable[], options: { readOnly?: boolean } = {}): AccessPolicyRule[] {
  const out: AccessPolicyRule[] = []
  for (const table of tables) {
    const readOnly = options.readOnly || adminResources[table.key]!.readOnly
    for (const api of accessCatalogue.apis.filter(a => a.tableIds.length === 1 && a.tableIds[0] === table.id)) {
      if (readOnly && ['create', 'edit', 'delete', 'batch-create', 'batch-edit', 'batch-delete'].some(action => api.key.endsWith(`.${action}`))) continue
      out.push(makeRule({ resourceType: 'api', resourceId: api.id, tableId: table.id, action: 'invoke', effect: 'allow' }))
    }
    for (const action of readOnly ? ['view', 'export'] : ['view', 'create', 'edit', 'delete', 'export']) {
      out.push(makeRule({ resourceType: 'table', resourceId: table.id, tableId: table.id, action, effect: 'allow' }))
    }
    for (const field of table.fields) {
      const system = ['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'].includes(field.key)
      for (const action of readOnly || system ? ['view'] : ['view', 'create', 'edit']) {
        out.push(makeRule({ resourceType: 'column', resourceId: field.id, tableId: table.id, action, effect: 'allow' }))
      }
    }
  }
  return out
}

function seedPack(input: {
  code: string
  name: string
  description: string
  enabled?: boolean
  rules: AccessPolicyRule[]
  rowRules?: AccessPolicyRowRule[]
}) {
  const pack: AccessPolicy = {
    id: nextAccessPolicyId(),
    version: 1,
    code: input.code,
    name: input.name,
    description: input.description,
    enabled: input.enabled ?? true,
    rules: input.rules,
    rowRules: input.rowRules ?? []
  }
  accessPolicies.push(pack)
  return pack
}

function seedBinding(input: Omit<AccessPolicyBinding, 'id' | 'version' | 'enabled'> & { enabled?: boolean }) {
  const binding: AccessPolicyBinding = {
    id: nextAccessBindingId(),
    version: 1,
    enabled: input.enabled ?? true,
    ...input
  }
  accessBindings.push(binding)
  return binding
}

const effectiveApi = accessCatalogue.apis.find(a => a.key === 'policies.effective')!
const roleCatalogApis = ['roles.query', 'roles.metadata', 'roles.permissions'].map(k => accessCatalogue.apis.find(a => a.key === k)!)
const menuByKey = (key: string) => accessCatalogue.menus.find(m => m.key === key)!
const compByKey = (key: string) => accessCatalogue.components.find(c => c.key === key)!
const emailFieldId = usersTable.fields.find(f => f.key === 'email')!.id

// 1. System Admin Full Policy
const adminPolicy = seedPack({
  code: 'sys-admin-core',
  name: '系统管理全量权限',
  description: '覆盖全部接口、表、列、角色/部门/成员委派、导航菜单树与前端组件。',
  rules: [
    ...buildTableCrudRules(accessCatalogue.tables),
    ...[9001, 9002, 9003, 9004, 9101, 9102, 9103, 9104].map(id => makeRule({ resourceType: 'api', resourceId: id, action: 'invoke', effect: 'allow' })),
    makeRule({ resourceType: 'role', resourceId: 0, action: 'assign', effect: 'allow' }),
    makeRule({ resourceType: 'role', resourceId: 0, action: 'grant', effect: 'allow' }),
    makeRule({ resourceType: 'department', resourceId: 0, action: 'grant_all', effect: 'allow' }),
    makeRule({ resourceType: 'user', resourceId: 0, action: 'grant_all', effect: 'allow' }),
    ...accessCatalogue.menus.map(menu => makeRule({ resourceType: 'menu', resourceId: menu.id, action: 'view', effect: 'allow' })),
    ...accessCatalogue.components.map(comp => makeRule({ resourceType: 'component', resourceId: comp.id, tableId: comp.tableId, action: 'view', effect: 'allow' }))
  ]
})
seedBinding({ policyId: adminPolicy.id, subjectType: 'role', subjectId: 1, description: '系统管理员默认绑定全量策略' })

// 2. Org & Member Management Policy (Team Lead)
const leadMenuKeys = ['overview', 'system', 'system.organization', 'access', 'access.catalog', 'access.policies', 'access.grants', 'business', 'business.orders']
const leadCompKeys = ['users.create', 'users.export', 'users.roles.link', 'departments.roles.link', 'policies.preview.tab', 'policies.bindings.section']
const orgManagePolicy = seedPack({
  code: 'org-member-manage',
  name: '组织与成员管理',
  description: '允许管理所辖部门树成员及部门授权、分配常规角色、查看角色目录与策略中心。',
  rules: [
    ...buildTableCrudRules([usersTable, departmentsTable]),
    ...buildTableCrudRules([policiesTable, policyBindingsTable], { readOnly: true }),
    ...[9002, 9003, 9101, 9103].map(id => makeRule({ resourceType: 'api', resourceId: id, action: 'invoke', effect: 'allow' })),
    ...[3, 4, 5, 6].map(rid => makeRule({ resourceType: 'role', resourceId: rid, action: 'assign', effect: 'allow' })),
    makeRule({ resourceType: 'department', resourceId: 0, action: 'grant_managed', effect: 'allow' }),
    makeRule({ resourceType: 'user', resourceId: 0, action: 'grant_managed', effect: 'allow' }),
    makeRule({ resourceType: 'table', resourceId: rolesTable.id, tableId: rolesTable.id, action: 'view', effect: 'allow' }),
    ...rolesTable.fields.map(field => makeRule({ resourceType: 'column', resourceId: field.id, tableId: rolesTable.id, action: 'view', effect: 'allow' })),
    ...roleCatalogApis.map(api => makeRule({ resourceType: 'api', resourceId: api.id, tableId: rolesTable.id, action: 'invoke', effect: 'allow' })),
    ...leadMenuKeys.map(k => makeRule({ resourceType: 'menu', resourceId: menuByKey(k).id, action: 'view', effect: 'allow' })),
    ...leadCompKeys.map((k) => {
      const comp = compByKey(k)
      return makeRule({ resourceType: 'component', resourceId: comp.id, tableId: comp.tableId, action: 'view', effect: 'allow' })
    })
  ],
  rowRules: ['view', 'create', 'edit', 'delete'].map(action =>
    makeRowRule({
      tableId: usersTable.id,
      action,
      conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.managedDepartmentIds', enabled: true }]
    })
  )
})
seedBinding({ policyId: orgManagePolicy.id, subjectType: 'role', subjectId: 2, description: '团队负责人绑定组织与成员管理' })

// 3. Enterprise Directory Read-only & Field Masking Policy (Viewer)
const viewerMenuKeys = ['overview', 'system', 'system.organization', 'business', 'business.orders']
const viewerDenyCompKeys = ['users.create', 'users.batch-delete', 'policies.create']
const viewerDirectoryPolicy = seedPack({
  code: 'org-directory-readonly',
  name: '组织通讯录只读与脱敏',
  description: '以只读通讯录模式查看成员、部门与订单，高优先级隐藏邮箱、角色列及写入按钮。',
  rules: [
    ...buildTableCrudRules([usersTable, departmentsTable, ordersTable], { readOnly: true }),
    ...[9003, 9101].map(id => makeRule({ resourceType: 'api', resourceId: id, action: 'invoke', effect: 'allow' })),
    ...viewerMenuKeys.map(k => makeRule({ resourceType: 'menu', resourceId: menuByKey(k).id, action: 'view', effect: 'allow' })),
    ...viewerDenyCompKeys.map((k) => {
      const comp = compByKey(k)
      return makeRule({ resourceType: 'component', resourceId: comp.id, tableId: comp.tableId, action: 'view', effect: 'deny', priority: 100 })
    }),
    makeRule({ resourceType: 'column', resourceId: emailFieldId, tableId: usersTable.id, action: 'view', effect: 'deny', priority: 100 }),
    makeRule({ resourceType: 'column', resourceId: 1999, tableId: usersTable.id, action: 'view', effect: 'deny', priority: 100 })
  ],
  rowRules: [
    makeRowRule({
      tableId: ordersTable.id,
      action: 'view',
      conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'status', operator: 'eq', valueSource: 'literal', valueLiteral: 'active', enabled: true }]
    })
  ]
})
seedBinding({ policyId: viewerDirectoryPolicy.id, subjectType: 'role', subjectId: 6, description: '只读访客绑定企业通讯录只读策略' })

// 4. Business Orders & Workspace Operations Policy (reused across roles 2, 3, 4, 5)
const bizMenuKeys = ['overview', 'system', 'system.organization', 'business', 'business.orders', 'business.inbound', 'business.status', 'business.components', 'settings', 'settings.general', 'settings.members', 'settings.notifications', 'settings.security']
const bizOrdersPolicy = seedPack({
  code: 'biz-orders-ops',
  name: '业务模块读写权限',
  description: '可复用于产品、研发、运营及团队负责人的订单、图表与设置工作区权限。',
  rules: [
    ...buildTableCrudRules([ordersTable, auditTable]),
    ...buildTableCrudRules([usersTable, departmentsTable], { readOnly: true }),
    ...[9004, 9101, 9103].map(id => makeRule({ resourceType: 'api', resourceId: id, action: 'invoke', effect: 'allow' })),
    ...bizMenuKeys.map(k => makeRule({ resourceType: 'menu', resourceId: menuByKey(k).id, action: 'view', effect: 'allow' }))
  ]
})
for (const roleId of [2, 3, 4, 5]) {
  seedBinding({ policyId: bizOrdersPolicy.id, subjectType: 'role', subjectId: roleId, description: `角色 #${roleId} 复用业务模块权限` })
}

// 5. Department-inherited Export Component Policy
const engExportPolicy = seedPack({
  code: 'eng-export-component',
  name: '研发中心导出成员按钮',
  description: '授予研发中心及子部门成员“导出成员”按钮可见性。',
  rules: [
    makeRule({
      resourceType: 'component',
      resourceId: compByKey('users.export').id,
      tableId: usersTable.id,
      action: 'view',
      effect: 'allow'
    })
  ]
})
seedBinding({
  policyId: engExportPolicy.id,
  subjectType: 'department',
  subjectId: 2,
  includeChildren: true,
  description: '研发中心（含子部门）继承绑定'
})

// 5b. Regional Order Scope & High-Value Delete Protection (Row Rules Example)
const eastOrdersRowPolicy = seedPack({
  code: 'orders-east-region',
  name: '华东区订单与大额保护',
  description: '纯行范围策略示例：仅允许查看/编辑华东区订单（导出复用查看范围），且仅允许删除金额 < 50,000 的订单。',
  rules: [],
  rowRules: [
    ...['view', 'edit'].map(action =>
      makeRowRule({
        tableId: ordersTable.id,
        action,
        conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'region', operator: 'eq', valueSource: 'literal', valueLiteral: 'east', enabled: true }]
      })
    ),
    makeRowRule({
      tableId: ordersTable.id,
      action: 'delete',
      conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'amount', operator: 'lt', valueSource: 'literal', valueLiteral: '50000', enabled: true }]
    })
  ]
})
seedBinding({
  policyId: eastOrdersRowPolicy.id,
  subjectType: 'role',
  subjectId: 5,
  description: '运营专员绑定华东区订单行范围与大额删除保护'
})

// 6. Access Inspection Diagnostic Policy
const inspectPolicy = seedPack({
  code: 'access-inspect-preview',
  name: '权限预览诊断',
  description: '授予管理员与团队负责人使用“权限预览”诊断能力。',
  rules: [
    makeRule({ resourceType: 'table', resourceId: policiesTable.id, tableId: policiesTable.id, action: 'inspect_permissions', effect: 'allow' }),
    makeRule({ resourceType: 'api', resourceId: effectiveApi.id, tableId: policiesTable.id, action: 'invoke', effect: 'allow' })
  ]
})
for (const roleId of [1, 2]) {
  seedBinding({ policyId: inspectPolicy.id, subjectType: 'role', subjectId: roleId, description: `角色 #${roleId} 启用权限诊断` })
}

// Keep relationships in the mock user model, just like the backend's roles ID collection.
for (const user of workspaceRows('users')) {
  user.roles ??= user.id === 1 ? [1] : user.id === 48 ? [6] : [user.id === 2 ? 2 : 3 + user.id % 3]
  user.departmentId ??= user.department === 'engineering'
    ? (user.id > 2 && user.id % 8 === 6 ? 6 : user.id > 2 && user.id % 8 === 7 ? 7 : 2)
    : user.department === 'product'
      ? 3
      : user.department === 'operations'
        ? 4
        : 5
  if (user.id === 1) user.status = 'active'
}

function collectAncestors(deptId: number | undefined, depts: AccessDepartment[]) {
  const byId = new Map(depts.map(d => [d.id, d]))
  const out: number[] = []
  const seen = new Set<number>()
  let current = deptId
  while (current && !seen.has(current)) {
    seen.add(current)
    out.push(current)
    current = byId.get(current)?.parentId || undefined
  }
  return out
}

function collectSubtree(roots: number[], depts: AccessDepartment[]) {
  const childrenMap = new Map<number, number[]>()
  for (const d of depts) {
    if (!d.parentId) continue
    childrenMap.set(d.parentId, [...(childrenMap.get(d.parentId) ?? []), d.id])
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

export function accessActor(userId: number): AccessActor {
  const user = workspaceRows('users').find(u => u.id === userId)
  if (!user || user.status === 'inactive') workspaceFailure(403, 'permission.denied', '用户不存在或已停用')
  const depts = accessDepartments()
  const activeRoles = new Map(workspaceRows('roles').filter(r => r.status === 'active').map(r => [r.id, r]))
  const deptId: number | undefined = user!.departmentId
  const departmentIds = collectAncestors(deptId, depts)
  const departmentTreeIds = deptId ? collectSubtree([deptId], depts) : []
  const managedRoots = depts.filter(d => d.leaderIds.includes(userId)).map(d => d.id)
  const managedDepartmentIds = managedRoots.length ? collectSubtree(managedRoots, depts) : []

  const resolvedRoles: AccessResolvedRole[] = []
  const roleIdSet = new Set<number>()
  for (const rid of (user!.roles ?? []) as number[]) {
    const role = activeRoles.get(rid)
    if (!role) continue
    roleIdSet.add(rid)
    resolvedRoles.push({ id: rid, name: role.name, source: 'user' })
  }
  for (const binding of accessDepartmentRoles) {
    if (!deptId) continue
    const matchesDept = binding.departmentId === deptId || (binding.includeChildren && departmentIds.includes(binding.departmentId))
    if (!matchesDept) continue
    const role = activeRoles.get(binding.roleId)
    if (!role) continue
    roleIdSet.add(binding.roleId)
    resolvedRoles.push({
      id: binding.roleId,
      name: role.name,
      source: 'department',
      departmentId: binding.departmentId,
      viaAncestor: binding.departmentId !== deptId
    })
  }

  return {
    id: userId,
    username: user!.username,
    roles: [...roleIdSet],
    departmentId: deptId,
    departmentIds,
    departmentTreeIds,
    managedDepartmentIds,
    resolvedRoles
  }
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
  return !!api && accessDecision(accessPolicies, accessBindings, actor, 'api', api.id, 'invoke').allowed
}

export function componentAllowed(actor: AccessActor, key: string) {
  const comp = accessCatalogue.components.find(c => c.key === key)
  return !!comp && accessDecision(accessPolicies, accessBindings, actor, 'component', comp.id, 'view').allowed
}

export function menuAllowed(actor: AccessActor, menuId: number) {
  return accessDecision(accessPolicies, accessBindings, actor, 'menu', menuId, 'view').allowed
}

export function currentMenuTree(actor: AccessActor) {
  const decisions = new Map(
    accessCatalogue.menus.map(menu => [menu.id, accessDecision(accessPolicies, accessBindings, actor, 'menu', menu.id, 'view')])
  )
  return buildMenuTree(accessCatalogue.menus, decisions, true)
}

const SYSTEM_READONLY_FIELDS = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'])

export function tableAllowed(actor: AccessActor, resource: string, action: string) {
  return accessDecision(accessPolicies, accessBindings, actor, 'table', accessTable(resource).id, action).allowed
}

export function columnAllowed(actor: AccessActor, resource: string, field: string, action: string) {
  if ((action === 'create' || action === 'edit') && SYSTEM_READONLY_FIELDS.has(field)) return false
  if (!tableAllowed(actor, resource, action)) return false
  const column = accessTable(resource).fields.find(c => c.key === field)
  return !!column && accessDecision(accessPolicies, accessBindings, actor, 'column', column.id, action).allowed
}

export function requireAccess(allowed: boolean, message = '当前用户无此操作权限') {
  if (!allowed) workspaceFailure(403, 'permission.denied', message)
}

export function resourceAccess(actor: AccessActor, resource: string): ResourcePermission {
  const table = accessTable(resource)
  const actions: Record<string, boolean> = Object.fromEntries(
    ['view', 'create', 'edit', 'delete', 'export'].map(action => [
      action,
      tableAllowed(actor, resource, action) && apiAllowed(actor, `${resource}.${action === 'view' ? 'query' : action}`)
    ])
  )
  actions.export = Boolean(actions.export && actions.view)
  if (resource === 'policies') actions.inspect_permissions = tableAllowed(actor, 'policies', 'inspect_permissions')
  const activePairs = resolveActorBindings(accessPolicies, accessBindings, actor)
  return {
    resource,
    controlled: true,
    rowControlled: activePairs.some(({ policy }) => policy.rowRules.some(r => r.enabled && r.tableId === table.id)),
    actions,
    columns: Object.fromEntries(
      table.fields.map((f) => {
        const canView = Boolean(actions.view && columnAllowed(actor, resource, f.key, 'view'))
        return [
          f.key,
          {
            view: canView,
            create: Boolean(actions.create && columnAllowed(actor, resource, f.key, 'create')),
            edit: Boolean(actions.edit && columnAllowed(actor, resource, f.key, 'edit')),
            filter: canView,
            sort: canView,
            export: canView
          } satisfies ColumnCapability
        ]
      })
    )
  }
}

export function scopedMetadata(actor: AccessActor, resource: string) {
  const metadata = workspaceMetadata(resource)
  const fields = metadata.fields.map((f) => {
    const canView = columnAllowed(actor, resource, f.key, 'view')
    return {
      ...f,
      readable: canView,
      filterable: f.filterable && canView,
      sortable: f.sortable && canView,
      aggregatable: f.aggregatable && canView,
      groupable: f.groupable && canView
    }
  })
  if (resource === 'users') {
    fields.push({
      key: 'roles',
      type: 'unsigned_array',
      nullable: false,
      operators: [],
      aggregates: ['count'],
      readable: columnAllowed(actor, 'users', 'roles', 'view'),
      filterable: false,
      sortable: false,
      aggregatable: false,
      groupable: false
    })
  }
  return { ...metadata, fields }
}

export function authorizeRead(actor: AccessActor, resource: string, operation: string) {
  requireAccess(apiAllowed(actor, `${resource}.${operation}`), '接口权限拒绝：' + resource + '.' + operation)
  const isExport = ['export', 'export-page'].includes(operation)
  requireAccess(tableAllowed(actor, resource, 'view') && (!isExport || tableAllowed(actor, resource, 'export')), '表权限拒绝：' + resource)
}

export function scopedQuery(actor: AccessActor, resource: string, query: QueryRequest, action = 'view') {
  const baseFields = workspaceMetadata(resource).fields.map(f => f.key)
  const fields = resource === 'users' ? [...baseFields, 'roles', 'departmentId'] : baseFields
  for (const key of query.fields ?? []) requireAccess(columnAllowed(actor, resource, key, 'view'), '列读取权限拒绝：' + key)
  function checkFilter(filter?: Filter) {
    if (!filter) return
    if ('and' in filter) return filter.and.forEach(checkFilter)
    if ('or' in filter) return filter.or.forEach(checkFilter)
    if ('not' in filter) return checkFilter(filter.not)
    if ('field' in filter) requireAccess(columnAllowed(actor, resource, filter.field, 'view'), '列筛选权限拒绝：' + filter.field)
  }
  checkFilter(query.filter)
  for (const sort of query.sort ?? []) requireAccess(columnAllowed(actor, resource, sort.field, 'view'), '列排序权限拒绝：' + sort.field)
  const scope = accessRowFilter(accessPolicies, accessBindings, actor, accessTable(resource), action)
  return {
    ...query,
    fields: query.fields ?? fields.filter(key => columnAllowed(actor, resource, key, 'view')),
    filter: scope ? { and: [scope, ...(query.filter ? [query.filter] : [])] } as Filter : query.filter
  }
}

export function authorizeWrite(actor: AccessActor, resource: string, input: Record<string, any>, action: 'create' | 'edit' | 'delete', apiOperation: string = action) {
  requireAccess(apiAllowed(actor, `${resource}.${apiOperation}`), '接口写入权限拒绝')
  requireAccess(tableAllowed(actor, resource, action), '表写入权限拒绝')
  const old = input.id ? workspaceRows(resource).find(r => r.id === input.id) : undefined
  if (action !== 'delete') for (const key of Object.keys(input).filter(k => !['id', 'version'].includes(k))) requireAccess(columnAllowed(actor, resource, key, action), '列写入权限拒绝：' + key)
  const scope = accessRowFilter(accessPolicies, accessBindings, actor, accessTable(resource), action)
  if (scope) {
    if (old) requireAccess(matches(old, scope), '原记录不在可操作行范围内')
    if (action !== 'delete') {
      const candidate = {
        ...old,
        ...input,
        createdBy: old ? old.createdBy : actor.id,
        updatedBy: actor.id
      }
      requireAccess(matches(candidate, scope), '目标记录不在可操作行范围内')
    }
  }
}

export function requireAccessManagement(actor: AccessActor, action = 'view') {
  requireAccess(tableAllowed(actor, 'policies', action) && apiAllowed(actor, `policies.${action === 'view' ? 'query' : action}`), '需要权限策略管理授权')
}

export function accessUsers() {
  return workspaceRows('users').map((u) => {
    let resolvedRoles: AccessResolvedRole[]
    try {
      resolvedRoles = accessActor(u.id).resolvedRoles ?? []
    } catch {
      resolvedRoles = []
    }
    return {
      id: u.id,
      version: u.version,
      nickname: u.nickname,
      username: u.username,
      status: u.status,
      department: u.department,
      departmentId: u.departmentId,
      roles: [...(u.roles ?? [])],
      resolvedRoles
    }
  })
}

export function replaceDepartmentRoles(departmentId: number, roles: { roleId: number, includeChildren: boolean }[]) {
  for (let i = accessDepartmentRoles.length - 1; i >= 0; i--) {
    if (accessDepartmentRoles[i]!.departmentId === departmentId) accessDepartmentRoles.splice(i, 1)
  }
  const seen = new Set<number>()
  for (const item of roles) {
    if (seen.has(item.roleId)) continue
    seen.add(item.roleId)
    accessDepartmentRoles.push({ departmentId, roleId: item.roleId, includeChildren: Boolean(item.includeChildren) })
  }
  return accessDepartmentRoles.filter(r => r.departmentId === departmentId)
}

function evaluateResourceAccess(
  policies: AccessPolicy[],
  bindings: AccessPolicyBinding[],
  actor: AccessActor,
  resource: string
): ResourcePermission {
  const table = accessTable(resource)
  const canApi = (opKey: string) => {
    const api = accessCatalogue.apis.find(a => a.key === opKey)
    return !!api && accessDecision(policies, bindings, actor, 'api', api.id, 'invoke').allowed
  }
  const canTable = (act: string) => accessDecision(policies, bindings, actor, 'table', table.id, act).allowed
  const canCol = (fieldKey: string, act: string) => {
    if ((act === 'create' || act === 'edit') && SYSTEM_READONLY_FIELDS.has(fieldKey)) return false
    if (!canTable(act)) return false
    const col = table.fields.find(c => c.key === fieldKey)
    return !!col && accessDecision(policies, bindings, actor, 'column', col.id, act).allowed
  }
  const actions: Record<string, boolean> = Object.fromEntries(
    ['view', 'create', 'edit', 'delete', 'export'].map(action => [
      action,
      canTable(action) && canApi(`${resource}.${action === 'view' ? 'query' : action}`)
    ])
  )
  actions.export = Boolean(actions.export && actions.view)
  if (resource === 'policies') actions.inspect_permissions = canTable('inspect_permissions')
  const activePairs = resolveActorBindings(policies, bindings, actor)
  return {
    resource,
    controlled: true,
    rowControlled: activePairs.some(({ policy }) => policy.rowRules.some(r => r.enabled && r.tableId === table.id)),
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
          } satisfies ColumnCapability
        ]
      })
    )
  }
}

function formatRowRuleConditions(rowRule: AccessPolicyRowRule): string {
  const enabled = rowRule.conditions.filter(c => c.enabled)
  if (!enabled.length) return '—'
  return enabled
    .map(c => `${c.fieldKey} ${c.operator} ${c.valueSource === 'ctx' ? (c.valueExpr ?? 'ctx') : (c.valueLiteral ?? '')}`)
    .join(' · ')
}

function departmentActor(deptId: number): { actor: AccessActor, dept: AccessDepartment } {
  const depts = accessDepartments()
  const dept = depts.find(d => d.id === deptId)
  if (!dept) workspaceFailure(404, 'resource.not_found', `部门 #${deptId} 不存在`)
  const chain = collectAncestors(deptId, depts)
  const roleSet = new Set<number>()
  for (const dr of accessDepartmentRoles) {
    if (dr.departmentId === deptId || (dr.includeChildren && chain.slice(1).includes(dr.departmentId))) {
      roleSet.add(dr.roleId)
    }
  }
  return {
    dept: dept!,
    actor: {
      id: 0,
      roles: [...roleSet],
      departmentId: deptId,
      departmentIds: chain,
      departmentTreeIds: [deptId],
      managedDepartmentIds: []
    }
  }
}

export function accessSubjectPreview(targetType: AccessPreviewTargetType, targetId: number, resource: string) {
  const tableId = accessTable(resource).id
  let policies = accessPolicies
  let bindings = accessBindings
  let actor: AccessActor
  let user: ReturnType<typeof accessUsers>[number] | undefined
  let targetLabel: string
  let targetSubtitle: string
  let items: Record<string, any>[] = []
  let total: number | undefined

  if (targetType === 'user') {
    actor = accessActor(targetId)
    user = accessUsers().find(u => u.id === targetId)
    targetLabel = user?.nickname ?? `#${targetId}`
    targetSubtitle = user?.username ?? ''
  } else if (targetType === 'role') {
    const role = workspaceRows('roles').find(r => r.id === targetId)
    if (!role) workspaceFailure(404, 'resource.not_found', `角色 #${targetId} 不存在`)
    actor = { id: 0, roles: [targetId], departmentIds: [], departmentTreeIds: [], managedDepartmentIds: [] }
    targetLabel = role!.name
    targetSubtitle = role!.status === 'active' ? '启用' : '停用'
  } else if (targetType === 'department') {
    const res = departmentActor(targetId)
    actor = res.actor
    targetLabel = res.dept.name
    targetSubtitle = res.dept.code
  } else {
    const policy = accessPolicies.find(p => p.id === targetId)
    if (!policy) workspaceFailure(404, 'resource.not_found', `策略 #${targetId} 不存在`)
    const syntheticPolicy: AccessPolicy = { ...policy!, enabled: true }
    const syntheticBinding: AccessPolicyBinding = {
      id: 0,
      version: 1,
      policyId: policy!.id,
      subjectType: 'role',
      subjectId: 999999,
      enabled: true,
      description: ''
    }
    policies = [syntheticPolicy]
    bindings = [syntheticBinding]
    actor = { id: 0, roles: [999999], departmentIds: [], departmentTreeIds: [], managedDepartmentIds: [] }
    targetLabel = policy!.name
    targetSubtitle = policy!.code
  }

  const permission = evaluateResourceAccess(policies, bindings, actor, resource)
  if (targetType === 'user') {
    const result = permission.actions.view
      ? queryWorkspace(resource, scopedQuery(actor, resource, { includeTotal: true, page: { size: 5 } }))
      : { items: [], total: 0 }
    items = result.items
    total = result.total
  }

  const activePairs = resolveActorBindings(policies, bindings, actor)
  const matchedPolicySet = new Map<number, AccessPolicy>()
  const matchedBindingSet = new Map<number, AccessPolicyBinding>()
  const matchedGrants: AccessMatchedGrant[] = []
  const rowRules: { id: number, action: string, policyId: number, policyName: string, scopeText: string }[] = []

  const ruleMatchesTable = (rule: AccessPolicyRule) =>
    rule.enabled && (
      rule.tableId === tableId
      || (rule.resourceType === 'table' && rule.resourceId === tableId)
      || (rule.resourceType === 'api' && accessCatalogue.apis.some(a => a.id === rule.resourceId && apiTouchesTable(a, tableId)))
      || (rule.resourceType === 'component' && accessCatalogue.components.some(c => c.id === rule.resourceId && (!c.tableId || c.tableId === tableId)))
      || rule.resourceType === 'menu'
      || rule.resourceType === 'role'
      || rule.resourceType === 'department'
      || rule.resourceType === 'user'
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
        scopeText: formatRowRuleConditions(rowRule)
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

  const collectResourcePolicies = (
    resourceType: AccessPolicyRule['resourceType'],
    resourceId: number,
    matched?: AccessMatchedGrant
  ): AccessPolicySourceRef[] => {
    const map = new Map<number, AccessPolicySourceRef>()
    if (matched?.policyId && matched?.policyName) {
      map.set(matched.policyId, { id: matched.policyId, name: matched.policyName })
    }
    for (const { policy } of activePairs) {
      if (map.has(policy.id)) continue
      if (policy.rules.some(r => r.enabled && r.resourceType === resourceType && r.resourceId === resourceId)) {
        map.set(policy.id, { id: policy.id, name: policy.name })
      }
    }
    return [...map.values()]
  }

  const menuDecisions = new Map(
    accessCatalogue.menus.map((menu) => {
      const dec = accessDecision(policies, bindings, actor, 'menu', menu.id, 'view')
      return [menu.id, { ...dec, sourcePolicies: collectResourcePolicies('menu', menu.id, dec.matched) }]
    })
  )
  const tableLabelById = new Map(accessCatalogue.tables.map(t => [t.id, t.label]))
  const allApis = accessCatalogue.apis.map((api) => {
    const tableLabels = api.tableIds.map(id => tableLabelById.get(id) ?? `#${id}`)
    const tableLabel = tableLabels.length ? tableLabels.join(' · ') : '通用接口'
    const dec = accessDecision(policies, bindings, actor, 'api', api.id, 'invoke')
    return {
      ...api,
      tableLabels,
      tableLabel,
      ...dec,
      sourcePolicies: collectResourcePolicies('api', api.id, dec.matched)
    }
  })
  const allComponents = accessCatalogue.components.map((comp) => {
    const dec = accessDecision(policies, bindings, actor, 'component', comp.id, 'view')
    return {
      ...comp,
      tableLabel: comp.tableId ? (tableLabelById.get(comp.tableId) ?? `#${comp.tableId}`) : undefined,
      ...dec,
      sourcePolicies: collectResourcePolicies('component', comp.id, dec.matched)
    }
  })
  const tableActionNames = ['view', 'create', 'edit', 'delete', 'export'] as const
  const tablesSummary = accessCatalogue.tables.map((t) => {
    const perm = t.id === tableId ? permission : evaluateResourceAccess(policies, bindings, actor, t.key)
    const sourcePolicyMap = new Map<number, { id: number, name: string }>()
    const addSourcePolicy = (matched?: { policyId?: number, policyName?: string }) => {
      if (matched?.policyId && matched?.policyName && !sourcePolicyMap.has(matched.policyId)) {
        sourcePolicyMap.set(matched.policyId, { id: matched.policyId, name: matched.policyName })
      }
    }
    const actionSources: Record<string, ReturnType<typeof accessDecision>['matched']> = {}
    for (const act of tableActionNames) {
      const dec = accessDecision(policies, bindings, actor, 'table', t.id, act)
      actionSources[act] = dec.matched
      if (dec.matched) addSourcePolicy(dec.matched)
    }
    const columns = t.fields.map((f) => {
      const viewDec = accessDecision(policies, bindings, actor, 'column', f.id, 'view')
      const editDec = accessDecision(policies, bindings, actor, 'column', f.id, 'edit')
      const createDec = accessDecision(policies, bindings, actor, 'column', f.id, 'create')
      const matched = viewDec.matched ?? editDec.matched ?? createDec.matched
      if (matched) addSourcePolicy(matched)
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
    for (const api of tableApis) {
      if (api.matched) addSourcePolicy(api.matched)
    }
    const tableComps = allComponents.filter(c => c.tableId === t.id)
    for (const comp of tableComps) {
      if (comp.matched) addSourcePolicy(comp.matched)
    }
    const tableRowRules = activePairs.flatMap(({ policy }) =>
      policy.rowRules
        .filter(rr => rr.enabled && rr.tableId === t.id)
        .map((rr) => {
          addSourcePolicy({ policyId: policy.id, policyName: policy.name })
          return {
            id: rr.id,
            action: rr.action,
            policyId: policy.id,
            policyName: policy.name,
            scopeText: formatRowRuleConditions(rr)
          }
        })
    )
    const rowRuleCount = tableRowRules.length
    const tableFieldIdSet = new Set(t.fields.map(f => f.id))
    const tableApiIdSet = new Set(tableApis.map(a => a.id))
    const tableCompIdSet = new Set(tableComps.map(c => c.id))
    for (const { policy } of activePairs) {
      if (sourcePolicyMap.has(policy.id)) continue
      const hitsTable = policy.rules.some(r =>
        r.enabled && (
          (r.resourceType === 'table' && r.resourceId === t.id)
          || (r.resourceType === 'column' && (r.tableId === t.id || (typeof r.resourceId === 'number' && tableFieldIdSet.has(r.resourceId))))
          || (r.resourceType === 'api' && typeof r.resourceId === 'number' && tableApiIdSet.has(r.resourceId))
          || (r.resourceType === 'component' && typeof r.resourceId === 'number' && tableCompIdSet.has(r.resourceId))
        )
      )
      if (hitsTable) addSourcePolicy({ policyId: policy.id, policyName: policy.name })
    }
    const allowedApiCount = tableApis.filter(a => a.allowed).length
    const allowedComponentCount = tableComps.filter(c => c.allowed).length
    const hasAccess = Object.values(perm.actions).some(Boolean)
      || allowedColumnCount > 0
      || allowedApiCount > 0
      || allowedComponentCount > 0
      || rowRuleCount > 0
    return {
      id: t.id,
      key: t.key,
      label: t.label,
      actions: perm.actions,
      actionSources,
      hasAccess,
      allowedColumnCount,
      totalColumnCount: t.fields.length,
      allowedApiCount,
      totalApiCount: tableApis.length,
      allowedComponentCount,
      totalComponentCount: tableComps.length,
      rowRuleCount,
      sourcePolicies: [...sourcePolicyMap.values()],
      columns,
      rowRules: tableRowRules,
      apis: tableApis.map(a => ({
        id: a.id,
        key: a.key,
        label: a.label,
        method: a.method,
        pattern: a.pattern,
        tableIds: a.tableIds,
        tableLabels: a.tableLabels,
        allowed: a.allowed,
        matched: a.matched,
        sourcePolicies: a.sourcePolicies
      }))
    }
  })

  const allRoles = workspaceRows('roles')
  const roleSourceMap = new Map<number, { id: number, name: string }>()
  const deptSourceMap = new Map<number, { id: number, name: string }>()
  const userSourceMap = new Map<number, { id: number, name: string }>()
  const recordSource = (map: Map<number, { id: number, name: string }>, matched?: { policyId?: number, policyName?: string }) => {
    if (matched?.policyId && matched?.policyName && !map.has(matched.policyId)) {
      map.set(matched.policyId, { id: matched.policyId, name: matched.policyName })
    }
  }
  const assignableRoles = allRoles.flatMap((r) => {
    const dec = roleDelegationDecision(policies, bindings, actor, r.id, 'assign')
    if (!dec.allowed) return []
    recordSource(roleSourceMap, dec.matched)
    return [{ id: r.id, name: r.name, status: r.status, policyId: dec.matched?.policyId, policyName: dec.matched?.policyName }]
  })
  const grantableRoles = allRoles.flatMap((r) => {
    const dec = roleDelegationDecision(policies, bindings, actor, r.id, 'grant')
    if (!dec.allowed) return []
    recordSource(roleSourceMap, dec.matched)
    return [{ id: r.id, name: r.name, status: r.status, policyId: dec.matched?.policyId, policyName: dec.matched?.policyName }]
  })
  const allDepts = accessDepartments()
  const grantableDepartments = allDepts.flatMap((d) => {
    const dec = departmentDelegationDecision(policies, bindings, actor, d.id, collectAncestors(d.id, allDepts).slice(1))
    if (!dec.allowed) return []
    recordSource(deptSourceMap, dec.matched)
    return [{ id: d.id, name: d.name, code: d.code, policyId: dec.matched?.policyId, policyName: dec.matched?.policyName }]
  })
  const allUsers = workspaceRows('users')
  const grantableUsers = allUsers.filter(u => userDelegationDecision(policies, bindings, actor, { id: u.id, departmentId: u.departmentId }).allowed)

  const deptScopeSet = new Set<string>()
  const userScopeSet = new Set<string>()
  const specificUserSources = new Map<number, { policyId: number, policyName: string }>()
  for (const { policy } of activePairs) {
    for (const rule of policy.rules) {
      if (!rule.enabled || rule.effect !== 'allow') continue
      if (rule.resourceType === 'department' && (!rule.resourceId || rule.resourceId === 0)) {
        if (rule.action === 'grant_all') deptScopeSet.add('全部部门')
        else if (rule.action === 'grant_managed') deptScopeSet.add('本人负责部门及下级')
        else if (rule.action === 'grant_own_tree') deptScopeSet.add('本部门及下级')
        recordSource(deptSourceMap, { policyId: policy.id, policyName: policy.name })
      } else if (rule.resourceType === 'user') {
        if (!rule.resourceId || rule.resourceId === 0) {
          if (rule.action === 'grant_all') userScopeSet.add('全部成员')
          else if (rule.action === 'grant_managed') userScopeSet.add('本人负责部门及下级成员')
          else if (rule.action === 'grant_own_tree') userScopeSet.add('本部门及下级成员')
          recordSource(userSourceMap, { policyId: policy.id, policyName: policy.name })
        } else if (rule.action === 'grant') {
          specificUserSources.set(rule.resourceId, { policyId: policy.id, policyName: policy.name })
          recordSource(userSourceMap, { policyId: policy.id, policyName: policy.name })
        }
      }
    }
  }
  const specificUsers = allUsers
    .filter(u => specificUserSources.has(u.id))
    .map((u) => {
      const src = specificUserSources.get(u.id)
      return { id: u.id, nickname: u.nickname, username: u.username, policyId: src?.policyId, policyName: src?.policyName }
    })
  const delegation: AccessDelegationSummary = {
    assignableRoles,
    grantableRoles,
    grantableDepartments,
    departmentScopeLabels: [...deptScopeSet],
    userScopeLabels: [...userScopeSet],
    grantableUserCount: grantableUsers.length,
    totalUserCount: allUsers.length,
    specificUsers,
    roleSourcePolicies: [...roleSourceMap.values()],
    deptSourcePolicies: [...deptSourceMap.values()],
    userSourcePolicies: [...userSourceMap.values()],
    hasAnyDelegation: Boolean(
      assignableRoles.length
      || grantableRoles.length
      || grantableDepartments.length
      || deptScopeSet.size
      || userScopeSet.size
      || specificUsers.length
    )
  }

  return {
    targetType,
    targetId,
    targetLabel,
    targetSubtitle,
    user,
    actor,
    permission,
    apis: allApis.filter(a => apiTouchesTable(a, tableId)),
    menus: accessCatalogue.menus.map(menu => ({ ...menu, ...menuDecisions.get(menu.id)! })),
    menuTree: buildMenuTree(accessCatalogue.menus, menuDecisions, false),
    components: allComponents.filter(c => !c.tableId || c.tableId === tableId),
    tablesSummary,
    allApis,
    allComponents,
    delegation,
    items,
    total,
    rowRules,
    matchedGrants,
    matchedPolicies: [...matchedPolicySet.values()],
    matchedBindings: [...matchedBindingSet.values()]
  }
}

export function accessPreview(userId: number, resource: string) {
  return accessSubjectPreview('user', userId, resource)
}

export function queryAccessSubjects(
  actor: AccessActor,
  params: {
    subjectType: AccessSubjectType
    q?: string
    departmentId?: number
    filter?: Filter
    sort?: Sort[]
    page?: number
    pageSize?: number
  }
): AccessPaginatedResult<AccessSubjectQueryItem> {
  const q = (params.q ?? '').trim().toLowerCase()
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20))
  const start = (page - 1) * pageSize

  const finish = (rows: AccessSubjectQueryItem[]): AccessPaginatedResult<AccessSubjectQueryItem> => {
    let list = params.filter ? rows.filter(row => matches(row, params.filter)) : rows
    if (params.sort?.length) {
      list = [...list].sort((a, b) => {
        for (const s of params.sort!) {
          const av = (a as unknown as Record<string, any>)[s.field]
          const bv = (b as unknown as Record<string, any>)[s.field]
          if (av === bv) continue
          const cmp = av > bv ? 1 : -1
          return s.direction === 'desc' ? -cmp : cmp
        }
        return 0
      })
    }
    const items = list.slice(start, start + pageSize)
    return { items, total: list.length, page, pageSize, hasMore: start + items.length < list.length }
  }

  if (params.subjectType === 'role') {
    const canReadRoles = tableAllowed(actor, 'roles', 'view') && apiAllowed(actor, 'roles.query')
    if (!canReadRoles) return { items: [], total: 0, page, pageSize, hasMore: false }
    const allUsers = workspaceRows('users')
    const rows = queryWorkspace('roles', scopedQuery(actor, 'roles', { fields: ['id', 'name', 'status', 'description'], page: { size: 500 } }))
      .items
      .filter(r => !q || String(r.name ?? '').toLowerCase().includes(q))
      .map((r): AccessSubjectQueryItem => ({
        id: r.id,
        type: 'role',
        label: r.name,
        metaLabel: String(allUsers.filter(u => Array.isArray(u.roles) && u.roles.includes(r.id)).length),
        status: r.status,
        description: r.description,
        canGrant: subjectGrantAllowed(actor, 'role', r.id)
      }))
    return finish(rows)
  }

  if (params.subjectType === 'department') {
    const allUsers = workspaceRows('users')
    const depts = accessDepartments()
    const rows = depts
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
        memberCount: allUsers.filter(u => u.departmentId === d.id).length,
        canGrant: subjectGrantAllowed(actor, 'department', d.id)
      }))
    return finish(rows)
  }

  const canReadUsers = tableAllowed(actor, 'users', 'view') && apiAllowed(actor, 'users.query')
  if (!canReadUsers) return { items: [], total: 0, page, pageSize, hasMore: false }
  const deptsById = new Map(accessDepartments().map(d => [d.id, d]))
  const rows = queryWorkspace('users', scopedQuery(actor, 'users', { fields: ['id', 'version', 'nickname', 'username', 'status', 'departmentId'], page: { size: 500 } }))
    .items
    .filter((u) => {
      if (params.departmentId && u.departmentId !== params.departmentId) return false
      if (!q) return true
      return String(u.nickname ?? '').toLowerCase().includes(q) || String(u.username ?? '').toLowerCase().includes(q)
    })
    .map((u): AccessSubjectQueryItem => ({
      id: u.id,
      type: 'user',
      label: u.nickname,
      subtitle: u.username,
      metaLabel: u.username,
      status: u.status,
      departmentId: u.departmentId,
      version: u.version,
      description: u.departmentId ? deptsById.get(u.departmentId)?.name : undefined,
      canGrant: subjectGrantAllowed(actor, 'user', u.id)
    }))
  return finish(rows)
}

function policyTouchesTable(policy: AccessPolicy, tableId: number): boolean {
  if (policy.rowRules.some(rr => rr.tableId === tableId)) return true
  return policy.rules.some((r) => {
    if (r.tableId === tableId) return true
    if (r.resourceType === 'table' && r.resourceId === tableId) return true
    if (r.resourceType === 'api') return accessCatalogue.apis.some(a => a.id === r.resourceId && apiTouchesTable(a, tableId))
    if (r.resourceType === 'component') return accessCatalogue.components.some(c => c.id === r.resourceId && c.tableId === tableId)
    return false
  })
}

export function queryAccessPolicies(params: {
  q?: string
  status?: 'all' | 'enabled' | 'disabled'
  tableId?: number
  excludeIds?: number[]
  page?: number
  pageSize?: number
}): AccessPaginatedResult<AccessPolicy> {
  const q = (params.q ?? '').trim().toLowerCase()
  const excludeSet = new Set(params.excludeIds ?? [])
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20))
  const matched = accessPolicies.filter((p) => {
    if (excludeSet.has(p.id)) return false
    if (params.status === 'enabled' && !p.enabled) return false
    if (params.status === 'disabled' && p.enabled) return false
    if (params.tableId && params.tableId > 0 && !policyTouchesTable(p, params.tableId)) return false
    if (!q) return true
    return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
  })
  const start = (page - 1) * pageSize
  const items = matched.slice(start, start + pageSize)
  return { items, total: matched.length, page, pageSize, hasMore: start + items.length < matched.length }
}

export function getSubjectAccessDetail(subjectType: AccessSubjectType, subjectId: number, actor?: AccessActor): AccessSubjectAccessDetail {
  const policyById = new Map(accessPolicies.map(p => [p.id, p]))
  const roles = workspaceRows('roles')
  const roleById = new Map(roles.map(r => [r.id, r]))
  const depts = accessDepartments()
  const deptById = new Map(depts.map(d => [d.id, d]))
  const rolePolicyCount = (roleId: number) =>
    accessBindings.filter(b => b.subjectType === 'role' && b.subjectId === roleId && b.enabled).length
  const breadcrumb = (deptId?: number) => {
    const chain = collectAncestors(deptId, depts).map(id => deptById.get(id)?.name ?? `#${id}`)
    return chain.length ? [...chain].reverse().join(' / ') : '—'
  }

  if (subjectType === 'role') {
    const role = roleById.get(subjectId)
    if (!role) workspaceFailure(404, 'resource.not_found', `角色 #${subjectId} 不存在`)
    const directBindings = accessBindings.filter(b => b.subjectType === 'role' && b.subjectId === subjectId && b.enabled)
    const policies: AccessSubjectPolicyDetail[] = directBindings
      .map(b => ({ policy: policyById.get(b.policyId)!, directBinding: b, effective: true }))
      .filter(item => Boolean(item.policy))
    const allUsers = workspaceRows('users').filter(u => Array.isArray(u.roles) && u.roles.includes(subjectId))
    const sharedDepts = accessDepartmentRoles
      .filter(dr => dr.roleId === subjectId)
      .map(dr => deptById.get(dr.departmentId))
      .filter((d): d is AccessDepartment => Boolean(d))
    return {
      subjectType,
      subjectId,
      role: { id: role!.id, name: role!.name, status: role!.status, description: role!.description },
      policies,
      directMembers: allUsers.slice(0, 20).map(u => ({ id: u.id, nickname: u.nickname, username: u.username })),
      directMemberTotal: allUsers.length,
      sharedDepartments: sharedDepts.slice(0, 20).map(d => ({ id: d.id, name: d.name, code: d.code })),
      sharedDeptTotal: sharedDepts.length,
      canGrant: actor ? subjectGrantAllowed(actor, 'role', subjectId) : true
    }
  }

  if (subjectType === 'department') {
    const dept = deptById.get(subjectId)
    if (!dept) workspaceFailure(404, 'resource.not_found', `部门 #${subjectId} 不存在`)
    const ancestors = collectAncestors(subjectId, depts).slice(1)
    const directRoles = accessDepartmentRoles
      .filter(dr => dr.departmentId === subjectId)
      .map(dr => ({
        roleId: dr.roleId,
        roleName: roleById.get(dr.roleId)?.name ?? `#${dr.roleId}`,
        includeChildren: dr.includeChildren,
        policyCount: rolePolicyCount(dr.roleId),
        status: roleById.get(dr.roleId)?.status
      }))
    const inheritedRoles = ancestors.flatMap(ancId =>
      accessDepartmentRoles
        .filter(dr => dr.departmentId === ancId && dr.includeChildren)
        .map(dr => ({
          roleId: dr.roleId,
          roleName: roleById.get(dr.roleId)?.name ?? `#${dr.roleId}`,
          sourceDeptId: ancId,
          sourceDeptName: deptById.get(ancId)?.name ?? `#${ancId}`,
          policyCount: rolePolicyCount(dr.roleId)
        }))
    )

    const map = new Map<number, AccessSubjectPolicyDetail>()
    const ensureEntry = (policy: AccessPolicy) => {
      let item = map.get(policy.id)
      if (!item) {
        item = { policy, viaRoles: [], viaAncestors: [], effective: true }
        map.set(policy.id, item)
      }
      return item
    }

    for (const b of accessBindings) {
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
      } else if (b.subjectType === 'role') {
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
      department: {
        ...dept!,
        breadcrumb: breadcrumb(subjectId),
        memberCount: workspaceRows('users').filter(u => u.departmentId === subjectId).length
      },
      directRoles,
      inheritedRoles,
      policies: [...map.values()],
      canGrant: actor ? subjectGrantAllowed(actor, 'department', subjectId) : true
    }
  }

  const user = accessUsers().find(u => u.id === subjectId)
  if (!user) workspaceFailure(404, 'resource.not_found', `用户 #${subjectId} 不存在`)
  const deptChain = collectAncestors(user!.departmentId, depts)
  const deptRoles = (user!.resolvedRoles ?? []).filter(r => r.source === 'department')
  const map = new Map<number, AccessSubjectPolicyDetail>()
  const ensureEntry = (policy: AccessPolicy) => {
    let item = map.get(policy.id)
    if (!item) {
      item = { policy, viaUserRoles: [], viaDeptRoles: [], viaDeptDirect: [], effective: true }
      map.set(policy.id, item)
    }
    return item
  }

  for (const b of accessBindings) {
    if (!b.enabled) continue
    const policy = policyById.get(b.policyId)
    if (!policy) continue
    if (b.subjectType === 'user' && b.subjectId === subjectId) {
      ensureEntry(policy).directBinding = b
    } else if (b.subjectType === 'role') {
      if (user!.roles.includes(b.subjectId)) {
        ensureEntry(policy).viaUserRoles!.push({ roleId: b.subjectId, roleName: roleById.get(b.subjectId)?.name ?? `#${b.subjectId}` })
      }
      for (const dr of deptRoles) {
        if (dr.id === b.subjectId) {
          const dId = dr.departmentId ?? user!.departmentId ?? 0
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
      const isAncestor = b.subjectId !== user!.departmentId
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
    user: { ...user!, breadcrumb: breadcrumb(user!.departmentId) },
    directRoles: user!.roles.map(roleId => ({
      roleId,
      roleName: roleById.get(roleId)?.name ?? `#${roleId}`,
      policyCount: rolePolicyCount(roleId),
      status: roleById.get(roleId)?.status
    })),
    inheritedRoles: deptRoles.map(dr => ({
      roleId: dr.id,
      roleName: dr.name,
      sourceDeptId: dr.departmentId ?? user!.departmentId ?? 0,
      sourceDeptName: deptById.get(dr.departmentId ?? user!.departmentId ?? 0)?.name ?? `#${dr.departmentId}`,
      viaAncestor: dr.viaAncestor,
      policyCount: rolePolicyCount(dr.id)
    })),
    policies: [...map.values()],
    canGrant: actor ? subjectGrantAllowed(actor, 'user', subjectId) : true
  }
}

export function roleAssignmentAllowed(actor: AccessActor, roleId: number) {
  return roleDelegationDecision(accessPolicies, accessBindings, actor, roleId, 'assign').allowed
}

export function roleGrantAllowed(actor: AccessActor, roleId: number) {
  return roleDelegationDecision(accessPolicies, accessBindings, actor, roleId, 'grant').allowed
}

export function departmentGrantAllowed(actor: AccessActor, deptId: number) {
  const depts = accessDepartments()
  const ancestors = collectAncestors(deptId, depts).slice(1)
  return departmentDelegationDecision(accessPolicies, accessBindings, actor, deptId, ancestors).allowed
}

export function userGrantAllowed(actor: AccessActor, userId: number) {
  const target = workspaceRows('users').find(u => u.id === userId)
  if (!target) return false
  return userDelegationDecision(accessPolicies, accessBindings, actor, { id: target.id, departmentId: target.departmentId }).allowed
}

export function subjectGrantAllowed(actor: AccessActor, subjectType: AccessSubjectType, subjectId: number): boolean {
  if (tableAllowed(actor, 'policies', 'edit') && apiAllowed(actor, 'policies.edit')) return true
  if (subjectType === 'role') return roleGrantAllowed(actor, subjectId)
  if (subjectType === 'department') return departmentGrantAllowed(actor, subjectId)
  return userGrantAllowed(actor, subjectId)
}

let initialPoliciesSnapshot: AccessPolicy[] = []
let initialBindingsSnapshot: AccessPolicyBinding[] = []
let initialDeptRolesSnapshot: AccessDepartmentRole[] = []

function captureInitialSnapshots() {
  if (initialPoliciesSnapshot.length) return
  initialPoliciesSnapshot = JSON.parse(JSON.stringify(accessPolicies))
  initialBindingsSnapshot = JSON.parse(JSON.stringify(accessBindings))
  initialDeptRolesSnapshot = JSON.parse(JSON.stringify(accessDepartmentRoles))
}
captureInitialSnapshots()

export function resetAccessDemoState() {
  accessPolicies.splice(0, accessPolicies.length, ...JSON.parse(JSON.stringify(initialPoliciesSnapshot)))
  accessBindings.splice(0, accessBindings.length, ...JSON.parse(JSON.stringify(initialBindingsSnapshot)))
  accessDepartmentRoles.splice(0, accessDepartmentRoles.length, ...JSON.parse(JSON.stringify(initialDeptRolesSnapshot)))
  const adminUser = workspaceRows('users').find(u => u.id === 1)
  if (adminUser) {
    adminUser.status = 'active'
    adminUser.roles = [1]
  }
}
