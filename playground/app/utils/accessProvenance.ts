import {
  type AccessActor,
  type AccessContext,
  type AccessMatchedGrant,
  type AccessPolicy,
  type AccessPreview,
  type AccessRuleLayer,
  type AccessSubjectAccessDetail,
  SYSTEM_READONLY_FIELDS,
  accessDecision,
  collectDeptAncestors,
  collectDeptSubtree,
  departmentDelegationDecision,
  formatAccessRowConditions,
  resolveActorBindings,
  roleDelegationDecision,
  userDelegationDecision
} from '../../shared/access.ts'

export type PermissionCheckLayer = 'table' | 'column' | 'menu' | 'component' | 'api' | 'delegation'
export type ProvenanceTargetType = 'role' | 'department' | 'user'

export interface PermissionCheckItem {
  id: string
  layer: PermissionCheckLayer
  layerLabel: string
  label: string
  subtitle: string
  searchText: string
  resourceType: AccessRuleLayer
  resourceId: number
  action: string
  tableId?: number
  tableKey?: string
}

export interface PermissionTraceHop {
  kind: ProvenanceTargetType | 'ancestor_department' | 'policy' | 'permission'
  id: number | string
  label: string
  badge?: string
}

export interface PermissionTraceCandidate {
  grant: AccessMatchedGrant
  policy: AccessPolicy
  isWinner: boolean
  chains: PermissionTraceHop[][]
}

export interface PermissionTraceRowRule {
  id: number
  policyId: number
  policyName: string
  action: string
  scopeText: string
}

export interface PermissionTraceResult {
  item: PermissionCheckItem
  verdict: 'allow' | 'deny' | 'none'
  allowed: boolean
  reason: string
  blockedByMenuAncestor?: { id: number, name: string }
  missingPrerequisite?: string
  winner?: PermissionTraceCandidate
  candidates: PermissionTraceCandidate[]
  rowRules: PermissionTraceRowRule[]
  suggestedPolicies: AccessPolicy[]
}

export type ProvenanceGraphCol = -1 | 0 | 1 | 2 | 3 | 4

export interface ProvenanceGraphNode {
  id: string
  col: ProvenanceGraphCol
  kind: 'subject' | 'department' | 'role' | 'policy' | 'capability' | 'verdict'
  entityId?: number
  policyId?: number
  label: string
  subtitle: string
  badge?: string
  status?: 'allow' | 'deny' | 'none' | 'inherited'
  dimmed?: boolean
  x: number
  y: number
  width: number
  height: number
}

export interface ProvenanceGraphEdge {
  id: string
  from: string
  to: string
  path: string
  midX: number
  midY: number
  label?: string
  tone: 'default' | 'primary' | 'success' | 'error' | 'muted'
  dashed?: boolean
  dimmed?: boolean
}

export interface ProvenanceGraph {
  columns: { index: ProvenanceGraphCol, label: string, x: number }[]
  nodes: ProvenanceGraphNode[]
  edges: ProvenanceGraphEdge[]
  width: number
  height: number
}

export type TranslateFn = (zh: string, en: string) => string

const defaultTranslate: TranslateFn = zh => zh

const TABLE_ACTIONS = ['view', 'create', 'edit', 'delete', 'export'] as const
const COLUMN_ACTIONS = ['view', 'create', 'edit'] as const

function collectDeptRoles(
  context: AccessContext,
  activeRoleMap: Map<number, AccessContext['roles'][number]>,
  deptId: number,
  ancestorSet: Set<number>,
  roleSet: Set<number>,
  resolvedRoles: NonNullable<AccessActor['resolvedRoles']>
) {
  for (const dr of context.departmentRoles) {
    if (!(dr.departmentId === deptId || (dr.includeChildren && ancestorSet.has(dr.departmentId)))) continue
    const role = activeRoleMap.get(dr.roleId)
    if (!role) continue
    roleSet.add(role.id)
    resolvedRoles.push({ id: role.id, name: role.name, source: 'department', departmentId: dr.departmentId, viaAncestor: dr.departmentId !== deptId })
  }
}

export function buildTargetActorFromContext(
  context: AccessContext,
  targetType: ProvenanceTargetType,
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

  if (targetType === 'department') {
    const chain = collectDeptAncestors(targetId, context.departments)
    collectDeptRoles(context, activeRoleMap, targetId, new Set(chain.slice(1)), roleSet, resolvedRoles)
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
    collectDeptRoles(context, activeRoleMap, deptId, new Set(chain.slice(1)), roleSet, resolvedRoles)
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

export function buildPermissionCatalog(
  context: AccessContext,
  actionLabel: (action: string) => string,
  text: TranslateFn = defaultTranslate
): PermissionCheckItem[] {
  const items: PermissionCheckItem[] = []
  const tableLabelMap = new Map(context.catalogue.tables.map(t => [t.id, t]))

  for (const table of context.catalogue.tables) {
    for (const act of TABLE_ACTIONS) {
      const actText = actionLabel(act)
      items.push({
        id: `table:${table.id}:${act}`,
        layer: 'table',
        layerLabel: text('数据表', 'Table'),
        label: `${table.label} · ${actText}`,
        subtitle: `${table.key}.${act}`,
        searchText: `${table.label} ${table.key} ${actText} ${act} 数据表 table`.toLowerCase(),
        resourceType: 'table',
        resourceId: table.id,
        action: act,
        tableId: table.id,
        tableKey: table.key
      })
    }
  }

  for (const table of context.catalogue.tables) {
    for (const field of table.fields) {
      for (const act of COLUMN_ACTIONS) {
        const actText = actionLabel(act)
        items.push({
          id: `column:${field.id}:${act}`,
          layer: 'column',
          layerLabel: text('字段', 'Column'),
          label: `${table.label}.${field.label} · ${actText}`,
          subtitle: `${table.key}.${field.key} (${act})`,
          searchText: `${table.label} ${table.key} ${field.label} ${field.key} ${actText} ${act} 字段 column`.toLowerCase(),
          resourceType: 'column',
          resourceId: field.id,
          action: act,
          tableId: table.id,
          tableKey: table.key
        })
      }
    }
  }

  for (const menu of context.catalogue.menus) {
    if (!menu.enabled) continue
    const kindText = menu.type === 'catalog' ? text('目录', 'Catalog') : text('菜单', 'Menu')
    items.push({
      id: `menu:${menu.id}:view`,
      layer: 'menu',
      layerLabel: text('菜单', 'Menu'),
      label: `${kindText} · ${menu.name}`,
      subtitle: menu.path || menu.key,
      searchText: `${menu.name} ${menu.key} ${menu.path} 菜单 menu`.toLowerCase(),
      resourceType: 'menu',
      resourceId: menu.id,
      action: 'view'
    })
  }

  for (const comp of context.catalogue.components) {
    const tbl = comp.tableId ? tableLabelMap.get(comp.tableId) : undefined
    items.push({
      id: `component:${comp.id}:view`,
      layer: 'component',
      layerLabel: text('组件', 'UI'),
      label: tbl ? `${tbl.label} · ${comp.label}` : comp.label,
      subtitle: `${comp.kind} · ${comp.key}`,
      searchText: `${comp.label} ${comp.key} ${comp.kind} ${tbl?.label ?? ''} 组件 component button`.toLowerCase(),
      resourceType: 'component',
      resourceId: comp.id,
      action: 'view',
      tableId: comp.tableId,
      tableKey: tbl?.key
    })
  }

  for (const api of context.catalogue.apis) {
    items.push({
      id: `api:${api.id}:invoke`,
      layer: 'api',
      layerLabel: text('接口', 'API'),
      label: `${api.method} · ${api.label}`,
      subtitle: `${api.key} · ${api.pattern}`,
      searchText: `${api.label} ${api.key} ${api.pattern} ${api.method} 接口 api`.toLowerCase(),
      resourceType: 'api',
      resourceId: api.id,
      action: 'invoke'
    })
  }

  for (const role of context.roles) {
    items.push({
      id: `role:${role.id}:assign`,
      layer: 'delegation',
      layerLabel: text('委派', 'Delegation'),
      label: `${text('可分配角色', 'Assign role')} · ${role.name}`,
      subtitle: `role:${role.id}.assign`,
      searchText: `可分配角色 assign role ${role.name} 委派`.toLowerCase(),
      resourceType: 'role',
      resourceId: role.id,
      action: 'assign'
    })
    items.push({
      id: `role:${role.id}:grant`,
      layer: 'delegation',
      layerLabel: text('委派', 'Delegation'),
      label: `${text('可配置角色权限', 'Grant role')} · ${role.name}`,
      subtitle: `role:${role.id}.grant`,
      searchText: `可配置角色权限 grant role ${role.name} 委派`.toLowerCase(),
      resourceType: 'role',
      resourceId: role.id,
      action: 'grant'
    })
  }

  for (const dept of context.departments) {
    items.push({
      id: `department:${dept.id}:grant`,
      layer: 'delegation',
      layerLabel: text('委派', 'Delegation'),
      label: `${text('可授权部门', 'Grant dept')} · ${dept.name}`,
      subtitle: `dept:${dept.code}.grant`,
      searchText: `可授权部门 grant department ${dept.name} ${dept.code} 委派`.toLowerCase(),
      resourceType: 'department',
      resourceId: dept.id,
      action: 'grant'
    })
  }

  for (const user of context.users) {
    items.push({
      id: `user:${user.id}:grant`,
      layer: 'delegation',
      layerLabel: text('委派', 'Delegation'),
      label: `${text('可授权成员', 'Grant member')} · ${user.nickname}`,
      subtitle: `${user.username}${user.department ? ` · ${user.department}` : ''}`,
      searchText: `可授权成员 grant member user ${user.nickname} ${user.username} ${user.department ?? ''} 委派`.toLowerCase(),
      resourceType: 'user',
      resourceId: user.id,
      action: 'grant'
    })
  }

  return items
}

function resolveGrantChains(params: {
  context: AccessContext
  targetType: ProvenanceTargetType
  targetId: number
  actor: AccessActor
  detail?: AccessSubjectAccessDetail
  grant: AccessMatchedGrant
  item: PermissionCheckItem
  text: TranslateFn
}): PermissionTraceHop[][] {
  const { context, targetType, targetId, actor, detail, grant, item, text } = params
  const deptById = new Map(context.departments.map(d => [d.id, d]))
  const roleById = new Map(context.roles.map(r => [r.id, r]))
  const targetHop: PermissionTraceHop = { kind: 'permission', id: item.id, label: item.label, badge: item.layerLabel }
  const policyHop: PermissionTraceHop = {
    kind: 'policy',
    id: grant.policyId,
    label: grant.policyName,
    badge: grant.priority !== undefined ? `P${grant.priority}` : undefined
  }

  if (targetType === 'role') {
    const roleName = detail?.role?.name ?? roleById.get(targetId)?.name ?? `#${targetId}`
    return [[
      { kind: 'role', id: targetId, label: roleName, badge: text('当前角色', 'Role') },
      policyHop,
      targetHop
    ]]
  }

  if (targetType === 'department') {
    const deptName = detail?.department?.name ?? deptById.get(targetId)?.name ?? `#${targetId}`
    const rootHop: PermissionTraceHop = { kind: 'department', id: targetId, label: deptName, badge: text('当前部门', 'Dept') }
    if (grant.subjectType === 'department') {
      if (grant.subjectId === targetId) {
        return [[rootHop, { ...policyHop, badge: text('本部门直授', 'Direct') }, targetHop]]
      }
      const ancName = deptById.get(grant.subjectId)?.name ?? `#${grant.subjectId}`
      return [[
        rootHop,
        { kind: 'ancestor_department', id: grant.subjectId, label: ancName, badge: text('上级下发', 'Cascade') },
        policyHop,
        targetHop
      ]]
    }
    if (grant.subjectType === 'role') {
      const roleName = roleById.get(grant.subjectId)?.name ?? `#${grant.subjectId}`
      const matchingResolved = (actor.resolvedRoles ?? []).filter(r => r.id === grant.subjectId && r.source === 'department')
      if (!matchingResolved.length) {
        return [[rootHop, { kind: 'role', id: grant.subjectId, label: roleName, badge: text('共享角色', 'Shared role') }, policyHop, targetHop]]
      }
      return matchingResolved.map((rr) => {
        const hops: PermissionTraceHop[] = [rootHop]
        if (rr.viaAncestor && rr.departmentId) {
          hops.push({
            kind: 'ancestor_department',
            id: rr.departmentId,
            label: deptById.get(rr.departmentId)?.name ?? `#${rr.departmentId}`,
            badge: text('上级共享', 'Cascade role')
          })
        }
        hops.push({ kind: 'role', id: grant.subjectId, label: roleName, badge: rr.viaAncestor ? text('继承角色', 'Inherited') : text('部门角色', 'Dept role') })
        hops.push(policyHop, targetHop)
        return hops
      })
    }
    return [[rootHop, policyHop, targetHop]]
  }

  // Member ('user') provenance
  const userObj = context.users.find(u => u.id === targetId)
  const userName = detail?.user?.nickname ?? userObj?.nickname ?? `#${targetId}`
  const userHop: PermissionTraceHop = { kind: 'user', id: targetId, label: userName, badge: text('当前成员', 'Member') }

  if (grant.subjectType === 'user') {
    return [[userHop, { ...policyHop, badge: text('成员直授', 'Member direct') }, targetHop]]
  }

  if (grant.subjectType === 'department') {
    const hops: PermissionTraceHop[] = [userHop]
    const ownDept = userObj?.departmentId ? deptById.get(userObj.departmentId) : undefined
    if (ownDept) {
      hops.push({ kind: 'department', id: ownDept.id, label: ownDept.name, badge: text('所属部门', 'Own dept') })
    }
    if (!ownDept || grant.subjectId !== ownDept.id) {
      const anc = deptById.get(grant.subjectId)
      hops.push({
        kind: 'ancestor_department',
        id: grant.subjectId,
        label: anc?.name ?? `#${grant.subjectId}`,
        badge: text('上级下发', 'Cascade')
      })
    }
    hops.push(policyHop, targetHop)
    return [hops]
  }

  if (grant.subjectType === 'role') {
    const roleName = roleById.get(grant.subjectId)?.name ?? `#${grant.subjectId}`
    const chains: PermissionTraceHop[][] = []
    const resolved = (actor.resolvedRoles ?? []).filter(r => r.id === grant.subjectId)
    if (!resolved.length) {
      chains.push([userHop, { kind: 'role', id: grant.subjectId, label: roleName }, policyHop, targetHop])
      return chains
    }
    for (const rr of resolved) {
      const hops: PermissionTraceHop[] = [userHop]
      if (rr.source === 'department' && rr.departmentId) {
        const srcDept = deptById.get(rr.departmentId)
        hops.push({
          kind: rr.viaAncestor ? 'ancestor_department' : 'department',
          id: rr.departmentId,
          label: srcDept?.name ?? `#${rr.departmentId}`,
          badge: rr.viaAncestor ? text('上级部门', 'Ancestor') : text('所属部门', 'Own dept')
        })
      }
      hops.push({
        kind: 'role',
        id: grant.subjectId,
        label: roleName,
        badge: rr.source === 'user' ? text('直绑角色', 'Direct role') : text('部门共享角色', 'Dept role')
      })
      hops.push(policyHop, targetHop)
      chains.push(hops)
    }
    return chains
  }

  return [[userHop, policyHop, targetHop]]
}

export function evaluatePermissionTrace(params: {
  context: AccessContext
  targetType: ProvenanceTargetType
  targetId: number
  actor?: AccessActor
  detail?: AccessSubjectAccessDetail
  item: PermissionCheckItem
  actionLabel: (action: string) => string
  text?: TranslateFn
}): PermissionTraceResult {
  const { context, targetType, targetId, detail, item, actionLabel, text = defaultTranslate } = params
  const actor = params.actor ?? buildTargetActorFromContext(context, targetType, targetId)
  const policyById = new Map(context.policies.map(p => [p.id, p]))

  let dec: { allowed: boolean, trace: AccessMatchedGrant[], matched?: AccessMatchedGrant }
  if (item.resourceType === 'role') {
    dec = roleDelegationDecision(
      context.policies,
      context.bindings,
      actor,
      item.resourceId,
      item.action === 'grant' ? 'grant' : 'assign'
    )
  } else if (item.resourceType === 'department') {
    const ancestorDeptIds = collectDeptAncestors(item.resourceId, context.departments).slice(1)
    dec = departmentDelegationDecision(context.policies, context.bindings, actor, item.resourceId, ancestorDeptIds)
  } else if (item.resourceType === 'user') {
    const targetUser = context.users.find(u => u.id === item.resourceId)
    dec = userDelegationDecision(context.policies, context.bindings, actor, {
      id: item.resourceId,
      departmentId: targetUser?.departmentId
    })
  } else {
    dec = accessDecision(context.policies, context.bindings, actor, item.resourceType, item.resourceId, item.action)
  }

  const targetTable = item.tableId ? context.catalogue.tables.find(t => t.id === item.tableId) : undefined
  const targetField = targetTable?.fields.find(f => f.id === item.resourceId)
  const isSystemReadonlyWrite = item.resourceType === 'column'
    && (item.action === 'create' || item.action === 'edit')
    && Boolean(targetField && SYSTEM_READONLY_FIELDS.has(targetField.key))

  let effectiveAllowed = isSystemReadonlyWrite ? false : dec.allowed
  let blockedByMenuAncestor: { id: number, name: string } | undefined

  if (item.resourceType === 'menu' && effectiveAllowed) {
    const menuById = new Map(context.catalogue.menus.map(m => [m.id, m]))
    let parentId = menuById.get(item.resourceId)?.parentId
    const visited = new Set<number>([item.resourceId])
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId)
      const parentMenu = menuById.get(parentId)
      if (!parentMenu || !parentMenu.enabled) break
      const parentDec = accessDecision(context.policies, context.bindings, actor, 'menu', parentMenu.id, 'view')
      if (!parentDec.allowed) {
        effectiveAllowed = false
        blockedByMenuAncestor = { id: parentMenu.id, name: parentMenu.name }
        break
      }
      parentId = parentMenu.parentId
    }
  }

  // Prerequisite diagnostics (never alter direct rule trace, but warn admins cleanly)
  let missingPrerequisite: string | undefined
  if (effectiveAllowed && item.resourceType === 'table' && item.tableKey) {
    if (item.action === 'export') {
      const viewDec = accessDecision(context.policies, context.bindings, actor, 'table', item.resourceId, 'view')
      if (!viewDec.allowed) {
        missingPrerequisite = text(
          `当前主体虽匹配 ${actionLabel('export')} 规则，但缺少该表的「${actionLabel('view')}」基础权限`,
          `Export rule matched, but subject lacks base View permission on this table`
        )
      }
    }
    const apiActionKey = `${item.tableKey}.${item.action === 'view' ? 'query' : item.action}`
    const backingApi = context.catalogue.apis.find(a => a.key === apiActionKey)
    if (!missingPrerequisite && backingApi) {
      const apiDec = accessDecision(context.policies, context.bindings, actor, 'api', backingApi.id, 'invoke')
      if (!apiDec.allowed) {
        missingPrerequisite = text(
          `表权限已命中，但配套接口「${backingApi.label} (${backingApi.key})」未放行`,
          `Table grant matched, but backing API "${backingApi.key}" is not allowed`
        )
      }
    }
  } else if (effectiveAllowed && item.resourceType === 'column' && item.tableId) {
    const tableAction = item.action === 'create' ? 'create' : item.action === 'edit' ? 'edit' : 'view'
    const tblDec = accessDecision(context.policies, context.bindings, actor, 'table', item.tableId, tableAction)
    if (!tblDec.allowed) {
      missingPrerequisite = text(
        `字段已授权，但所属数据表缺少「${actionLabel(tableAction)}」权限`,
        `Column grant matched, but parent table lacks "${actionLabel(tableAction)}"`
      )
    }
  }

  const candidates: PermissionTraceCandidate[] = dec.trace
    .map((grant, idx) => {
      const policy = policyById.get(grant.policyId)
      if (!policy) return null
      return {
        grant,
        policy,
        isWinner: idx === 0,
        chains: resolveGrantChains({ context, targetType, targetId, actor, detail, grant, item, text })
      }
    })
    .filter((c): c is PermissionTraceCandidate => c !== null)

  const winner = candidates[0]

  const rowRules: PermissionTraceRowRule[] = []
  if (item.resourceType === 'table') {
    const rowActions = item.action === 'export'
      ? new Set(['view'])
      : (item.action === 'edit' || item.action === 'delete')
          ? new Set(['view', item.action])
          : new Set([item.action])
    for (const { policy } of resolveActorBindings(context.policies, context.bindings, actor)) {
      for (const rr of policy.rowRules) {
        if (rr.enabled && rr.tableId === item.resourceId && rowActions.has(rr.action)) {
          rowRules.push({
            id: rr.id,
            policyId: policy.id,
            policyName: policy.name,
            action: actionLabel(rr.action),
            scopeText: formatAccessRowConditions(rr)
          })
        }
      }
    }
  }

  let verdict: PermissionTraceResult['verdict']
  let reason: string
  if (isSystemReadonlyWrite) {
    verdict = 'deny'
    reason = text(
      `字段「${targetField!.label} (${targetField!.key})」为系统只读保护字段，禁止新增或编辑`,
      `System readonly field "${targetField!.key}" cannot be created or edited`
    )
  } else if (blockedByMenuAncestor) {
    verdict = 'deny'
    reason = text(
      `上级菜单「${blockedByMenuAncestor.name}」未放行，子节点在菜单树中被裁枝隐藏`,
      `Pruned because ancestor menu "${blockedByMenuAncestor.name}" is hidden`
    )
  } else if (effectiveAllowed && winner) {
    verdict = 'allow'
    reason = candidates.length > 1
      ? text(
          `由策略「${winner.policy.name}」(P${winner.grant.priority ?? 0}) 允许生效，并覆盖其余 ${candidates.length - 1} 条候选规则`,
          `Allowed by "${winner.policy.name}" (P${winner.grant.priority ?? 0}), overriding ${candidates.length - 1} other rule(s)`
        )
      : text(
          `由策略「${winner.policy.name}」(P${winner.grant.priority ?? 0}) 授予`,
          `Allowed by "${winner.policy.name}" (P${winner.grant.priority ?? 0})`
        )
  } else if (winner?.grant.effect === 'deny') {
    verdict = 'deny'
    reason = text(
      `被策略「${winner.policy.name}」(P${winner.grant.priority ?? 0}) 显式拒绝覆盖`,
      `Denied by "${winner.policy.name}" (P${winner.grant.priority ?? 0})`
    )
  } else {
    verdict = 'none'
    reason = text(
      '当前主体直授与继承的所有启用策略均未包含该权限规则（默认拒绝）',
      'No active policy bound to this subject grants this permission (default deny)'
    )
  }

  const suggestedPolicies = verdict === 'none'
    ? context.policies.filter(p => p.enabled && p.rules.some((r) => {
        if (!r.enabled || r.effect !== 'allow' || r.resourceType !== item.resourceType) return false
        if (r.resourceType === 'role' && r.action === item.action) return r.resourceId === item.resourceId || r.resourceId === 0
        if (r.resourceType === 'department') return r.resourceId === item.resourceId || r.resourceId === 0
        if (r.resourceType === 'user') return r.resourceId === item.resourceId || r.resourceId === 0
        return r.resourceId === item.resourceId && r.action === item.action
      }))
    : []

  return {
    item,
    verdict,
    allowed: effectiveAllowed,
    reason,
    blockedByMenuAncestor,
    missingPrerequisite,
    winner,
    candidates,
    rowRules,
    suggestedPolicies
  }
}

interface DraftNode {
  id: string
  col: ProvenanceGraphCol
  kind: ProvenanceGraphNode['kind']
  entityId?: number
  policyId?: number
  label: string
  subtitle: string
  badge?: string
  status?: ProvenanceGraphNode['status']
  dimmed?: boolean
}

interface DraftEdge {
  id: string
  from: string
  to: string
  label?: string
  tone: ProvenanceGraphEdge['tone']
  dashed?: boolean
  dimmed?: boolean
}

export function buildProvenanceGraph(params: {
  context: AccessContext
  targetType: ProvenanceTargetType
  targetId: number
  detail?: AccessSubjectAccessDetail
  preview?: AccessPreview
  traceResult?: PermissionTraceResult | null
  text?: TranslateFn
}): ProvenanceGraph {
  const { context, targetType, targetId, detail, preview, traceResult, text = defaultTranslate } = params
  const nodeMap = new Map<string, DraftNode>()
  const edgeMap = new Map<string, DraftEdge>()
  const deptById = new Map(context.departments.map(d => [d.id, d]))
  const roleById = new Map(context.roles.map(r => [r.id, r]))
  const policyById = new Map(context.policies.map(p => [p.id, p]))

  const addNode = (node: DraftNode) => {
    if (!nodeMap.has(node.id)) nodeMap.set(node.id, node)
  }
  const addEdge = (edge: DraftEdge) => {
    const existing = edgeMap.get(edge.id)
    if (!existing || (!edge.dimmed && existing.dimmed)) edgeMap.set(edge.id, edge)
  }

  // Column 0: Subject Root
  const rootId = `${targetType}:${targetId}`
  if (targetType === 'role') {
    const role = detail?.role ?? roleById.get(targetId)
    addNode({
      id: rootId,
      col: 0,
      kind: 'subject',
      entityId: targetId,
      label: role?.name ?? `#${targetId}`,
      subtitle: role?.status === 'inactive' ? text('停用角色', 'Inactive role') : text('启用角色', 'Active role'),
      badge: text('当前角色', 'Role')
    })
  } else if (targetType === 'department') {
    const dept = detail?.department ?? deptById.get(targetId)
    addNode({
      id: rootId,
      col: 0,
      kind: 'subject',
      entityId: targetId,
      label: dept?.name ?? `#${targetId}`,
      subtitle: dept?.code ?? text('目标部门', 'Department'),
      badge: text('当前部门', 'Dept')
    })
  } else {
    const user = context.users.find(u => u.id === targetId)
    addNode({
      id: rootId,
      col: 0,
      kind: 'subject',
      entityId: targetId,
      label: detail?.user?.nickname ?? user?.nickname ?? `#${targetId}`,
      subtitle: detail?.user?.username ?? user?.username ?? text('目标成员', 'Member'),
      badge: text('当前成员', 'Member')
    })
  }

  const candidateByPolicyId = new Map<number, PermissionTraceCandidate>()
  if (traceResult) {
    for (const c of traceResult.candidates) {
      if (!candidateByPolicyId.has(c.policy.id)) candidateByPolicyId.set(c.policy.id, c)
    }
  }

  const entries: AccessSubjectAccessDetail['policies'] = detail?.policies?.length
    ? detail.policies
    : targetType === 'role'
      ? context.bindings
          .filter(b => b.subjectType === 'role' && b.subjectId === targetId && b.enabled)
          .flatMap((b) => {
            const policy = policyById.get(b.policyId)
            return policy ? [{ policy, directBinding: b, effective: true }] : []
          })
      : []

  // Column -1: Shared departments using this Role (omit direct users/members)
  if (targetType === 'role') {
    const deptRoleLinks = context.departmentRoles.filter(dr => dr.roleId === targetId)
    const sharedDepts = deptRoleLinks.length
      ? deptRoleLinks.flatMap((dr) => {
          const dept = deptById.get(dr.departmentId)
          return dept ? [{ id: dept.id, name: dept.name, code: dept.code, badge: dr.includeChildren ? text('含子部门', 'Subtree') : text('仅本部门', 'Exact') }] : []
        })
      : (detail?.sharedDepartments ?? []).map(sd => ({ id: sd.id, name: sd.name, code: sd.code, badge: text('共享部门', 'Dept') }))
    for (const sd of sharedDepts) {
      const scopeDeptId = `scope-dept:${sd.id}`
      addNode({ id: scopeDeptId, col: -1, kind: 'department', entityId: sd.id, label: sd.name, subtitle: sd.code, badge: sd.badge, status: 'inherited' })
      addEdge({ id: `${scopeDeptId}->${rootId}`, from: scopeDeptId, to: rootId, dashed: true, label: text('部门共享', 'Dept shared'), tone: 'muted' })
    }
  }

  const ensureDeptNode = (deptId: number, label: string | undefined, badge: string, status?: ProvenanceGraphNode['status'], edgeLabel?: string, edgeDashed = false) => {
    const id = `dept:${deptId}`
    addNode({ id, col: 1, kind: 'department', entityId: deptId, label: label ?? deptById.get(deptId)?.name ?? `#${deptId}`, subtitle: deptById.get(deptId)?.code ?? '', badge, status })
    addEdge({ id: `${rootId}->${id}`, from: rootId, to: id, dashed: edgeDashed, label: edgeLabel, tone: 'default' })
    return id
  }
  const ensureRoleNode = (roleId: number, label: string, subtitle: string, badge: string, status?: ProvenanceGraphNode['status']) => {
    const id = `role:${roleId}`
    addNode({ id, col: 2, kind: 'role', entityId: roleId, label, subtitle, badge, status })
    return id
  }

  // Helper to resolve Col 1 nodes & edges from subject detail / entries
  if (targetType === 'user') {
    const userObj = context.users.find(u => u.id === targetId)
    if (userObj?.departmentId && deptById.has(userObj.departmentId)) {
      ensureDeptNode(userObj.departmentId, undefined, text('所属部门', 'Own dept'))
    }
  }

  for (const r of detail?.directRoles ?? []) {
    const rId = ensureRoleNode(r.roleId, r.roleName, text(`${r.policyCount} 条关联策略`, `${r.policyCount} policies`), targetType === 'department' ? text('部门共享角色', 'Dept role') : text('直绑角色', 'Direct role'))
    addEdge({ id: `${rootId}->${rId}`, from: rootId, to: rId, label: targetType === 'department' ? text('部门共享', 'Dept shared') : text('直绑角色', 'Direct role'), tone: 'primary' })
  }

  for (const ir of detail?.inheritedRoles ?? []) {
    const dId = ensureDeptNode(ir.sourceDeptId, ir.sourceDeptName, ir.viaAncestor ? text('上级部门', 'Ancestor') : text('所属部门', 'Own dept'), 'inherited', ir.viaAncestor ? text('继承上级', 'Inherited') : undefined, Boolean(ir.viaAncestor))
    const rId = ensureRoleNode(ir.roleId, ir.roleName, text(`${ir.policyCount} 条关联策略`, `${ir.policyCount} policies`), text('共享角色', 'Shared role'), 'inherited')
    addEdge({ id: `${dId}->${rId}`, from: dId, to: rId, dashed: true, label: text('共享', 'Shares'), tone: 'muted' })
  }

  // Link ancestor / direct department policy sources & policies
  for (const entry of entries) {
    const pol = entry.policy
    const policyNodeId = `policy:${pol.id}`
    const matchedCand = candidateByPolicyId.get(pol.id)
    const isFocusedMatch = !traceResult || Boolean(matchedCand)

    addNode({
      id: policyNodeId,
      col: 3,
      kind: 'policy',
      entityId: pol.id,
      policyId: pol.id,
      label: pol.name,
      subtitle: pol.code,
      badge: matchedCand
        ? `${matchedCand.grant.effect === 'deny' ? text('拒绝', 'Deny') : text('允许', 'Allow')} · P${matchedCand.grant.priority ?? 0}`
        : `${pol.rules.length} ${text('规则', 'rules')}`,
      status: matchedCand ? matchedCand.grant.effect : undefined,
      dimmed: traceResult ? !isFocusedMatch : false
    })

    if (entry.directBinding) {
      addEdge({
        id: `${rootId}->${policyNodeId}`,
        from: rootId,
        to: policyNodeId,
        label: targetType === 'role'
          ? text('角色绑定', 'Role bind')
          : targetType === 'department'
            ? text('部门直授', 'Dept direct')
            : text('成员直授', 'Direct'),
        tone: 'primary',
        dimmed: traceResult ? !isFocusedMatch : false
      })
    }

    const edgeDimmed = traceResult ? !isFocusedMatch : false
    for (const ur of entry.viaUserRoles ?? []) {
      const rId = ensureRoleNode(ur.roleId, ur.roleName, roleById.get(ur.roleId)?.status === 'active' ? text('启用', 'Active') : text('停用', 'Inactive'), text('直绑角色', 'Direct role'))
      addEdge({ id: `${rootId}->${rId}`, from: rootId, to: rId, label: targetType === 'user' ? text('直绑角色', 'Direct role') : undefined, tone: 'primary' })
      addEdge({ id: `${rId}->${policyNodeId}`, from: rId, to: policyNodeId, tone: 'default', dimmed: edgeDimmed })
    }

    for (const dr of entry.viaDeptRoles ?? []) {
      const dId = ensureDeptNode(dr.deptId, dr.deptName, dr.viaAncestor ? text('上级部门', 'Ancestor') : text('所属部门', 'Own dept'), dr.viaAncestor ? 'inherited' : undefined, undefined, dr.viaAncestor)
      const rId = ensureRoleNode(dr.roleId, dr.roleName, text('部门关联角色', 'Dept shared role'), text('共享角色', 'Shared role'), 'inherited')
      addEdge({ id: `${dId}->${rId}`, from: dId, to: rId, dashed: true, tone: 'muted' })
      addEdge({ id: `${rId}->${policyNodeId}`, from: rId, to: policyNodeId, tone: 'default', dimmed: edgeDimmed })
    }

    for (const dd of entry.viaDeptDirect ?? []) {
      const dId = ensureDeptNode(dd.deptId, dd.deptName, dd.viaAncestor ? text('上级下发', 'Ancestor') : text('所属部门', 'Own dept'), 'inherited', undefined, dd.viaAncestor)
      addEdge({ id: `${dId}->${policyNodeId}`, from: dId, to: policyNodeId, dashed: dd.viaAncestor, label: dd.viaAncestor ? text('下发策略', 'Cascade') : text('部门策略', 'Dept grant'), tone: 'default', dimmed: edgeDimmed })
    }

    for (const vr of entry.viaRoles ?? []) {
      const rId = ensureRoleNode(vr.roleId, vr.roleName, vr.viaDeptName ? `${text('经由', 'Via')} ${vr.viaDeptName}` : text('当前部门角色', 'Dept role'), vr.viaDeptId ? text('上级角色', 'Ancestor role') : text('部门角色', 'Dept role'), vr.viaDeptId ? 'inherited' : undefined)
      if (vr.viaDeptId) {
        const ancId = ensureDeptNode(vr.viaDeptId, vr.viaDeptName, text('上级部门', 'Ancestor'), 'inherited', undefined, true)
        addEdge({ id: `${ancId}->${rId}`, from: ancId, to: rId, dashed: true, tone: 'muted' })
      } else {
        addEdge({ id: `${rootId}->${rId}`, from: rootId, to: rId, label: targetType === 'user' ? text('直绑角色', 'Direct role') : undefined, tone: 'primary' })
      }
      addEdge({ id: `${rId}->${policyNodeId}`, from: rId, to: policyNodeId, tone: 'default', dimmed: edgeDimmed })
    }

    for (const va of entry.viaAncestors ?? []) {
      const ancId = ensureDeptNode(va.deptId, va.deptName, text('上级下发', 'Ancestor'), 'inherited', undefined, true)
      addEdge({ id: `${ancId}->${policyNodeId}`, from: ancId, to: policyNodeId, dashed: true, label: text('含子部门', 'Subtree'), tone: 'default', dimmed: edgeDimmed })
    }
  }

  // Column 4: Capabilities Overview OR Focused Permission Verdict
  if (traceResult) {
    const verdictNodeId = `verdict:${traceResult.item.id}`
    addNode({
      id: verdictNodeId,
      col: 4,
      kind: 'verdict',
      label: traceResult.item.label,
      subtitle: traceResult.blockedByMenuAncestor
        ? text(`上级菜单「${traceResult.blockedByMenuAncestor.name}」未放行`, 'Parent menu hidden')
        : traceResult.item.subtitle,
      badge: traceResult.verdict === 'allow'
        ? text('已允许', 'Allowed')
        : traceResult.verdict === 'deny'
          ? text('拒绝覆盖', 'Denied')
          : text('无权限', 'None'),
      status: traceResult.verdict
    })
    for (const cand of traceResult.candidates) {
      const pNodeId = `policy:${cand.policy.id}`
      addEdge({
        id: `${pNodeId}->${verdictNodeId}`,
        from: pNodeId,
        to: verdictNodeId,
        dashed: !cand.isWinner,
        label: cand.isWinner
          ? `${cand.grant.effect === 'deny' ? text('拒绝生效', 'Deny wins') : text('允许生效', 'Winner')} · P${cand.grant.priority ?? 0}`
          : `${text('被覆盖', 'Overridden')} · P${cand.grant.priority ?? 0}`,
        tone: cand.isWinner ? (cand.grant.effect === 'deny' ? 'error' : 'success') : 'muted'
      })
    }
  } else {
    const tablesCount = (preview?.tablesSummary ?? []).filter(t => t.hasAccess).length
    const menusCount = (preview?.menus ?? []).filter(m => m.allowed).length
    const compsCount = (preview?.allComponents ?? preview?.components ?? []).filter(c => c.allowed).length
    const apisCount = (preview?.allApis ?? preview?.apis ?? []).filter(a => a.allowed).length
    const delCount = preview?.delegation
      ? new Set([
        ...preview.delegation.assignableRoles.map(r => r.id),
        ...preview.delegation.grantableRoles.map(r => r.id)
      ]).size + (preview.delegation.grantableDepartments.length || preview.delegation.departmentScopeLabels.length) + preview.delegation.grantableUserCount
      : 0

    const capBuckets: {
      id: string
      label: string
      subtitle: string
      badge: string
      matchPolicy: (p: AccessPolicy) => boolean
    }[] = [
      {
        id: 'cap:tables',
        label: text('数据表与字段', 'Tables & fields'),
        subtitle: text(`已授权 ${tablesCount} 张数据表`, `${tablesCount} table(s) granted`),
        badge: String(tablesCount),
        matchPolicy: p => p.rules.some(r => r.enabled && (r.resourceType === 'table' || r.resourceType === 'column')) || p.rowRules.some(rr => rr.enabled)
      },
      {
        id: 'cap:menus',
        label: text('菜单与组件', 'Menus & UI'),
        subtitle: text(`${menusCount} 菜单 · ${compsCount} 组件`, `${menusCount} menus · ${compsCount} UI`),
        badge: String(menusCount + compsCount),
        matchPolicy: p => p.rules.some(r => r.enabled && (r.resourceType === 'menu' || r.resourceType === 'component'))
      },
      {
        id: 'cap:apis',
        label: text('接口能力', 'APIs'),
        subtitle: text(`允许 ${apisCount} 个接口`, `${apisCount} API(s) allowed`),
        badge: String(apisCount),
        matchPolicy: p => p.rules.some(r => r.enabled && r.resourceType === 'api')
      },
      {
        id: 'cap:delegation',
        label: text('授权委派范围', 'Delegation'),
        subtitle: delCount ? text(`${delCount} 项委派对象`, `${delCount} delegated scope(s)`) : text('无委派能力', 'No delegation'),
        badge: String(delCount),
        matchPolicy: p => p.rules.some(r => r.enabled && ['role', 'department', 'user'].includes(r.resourceType))
      }
    ]

    for (const bucket of capBuckets) {
      const matchedPolicies = entries.filter(e => bucket.matchPolicy(e.policy))
      if (!matchedPolicies.length && bucket.badge === '0') continue
      addNode({
        id: bucket.id,
        col: 4,
        kind: 'capability',
        label: bucket.label,
        subtitle: bucket.subtitle,
        badge: bucket.badge,
        status: Number(bucket.badge) > 0 ? 'allow' : 'none'
      })
      for (const e of matchedPolicies) {
        addEdge({
          id: `policy:${e.policy.id}->${bucket.id}`,
          from: `policy:${e.policy.id}`,
          to: bucket.id,
          tone: 'default'
        })
      }
    }
  }

  // If trace mode highlighted specific policies, dim Col 1 hops only connected to dimmed policies
  if (traceResult) {
    const activeTargets = new Set<string>([`verdict:${traceResult.item.id}`])
    for (const c of traceResult.candidates) activeTargets.add(`policy:${c.policy.id}`)
    // Propagate backwards from active policies to Col 1
    let changed = true
    while (changed) {
      changed = false
      for (const e of edgeMap.values()) {
        if (activeTargets.has(e.to) && !activeTargets.has(e.from)) {
          activeTargets.add(e.from)
          changed = true
        }
      }
    }
    for (const n of nodeMap.values()) {
      if (n.col !== 0 && !activeTargets.has(n.id)) n.dimmed = true
    }
    for (const e of edgeMap.values()) {
      if (!activeTargets.has(e.to) || !activeTargets.has(e.from)) e.dimmed = true
    }
  }

  // Layout geometry with compacted non-empty strict left-to-right columns
  const NODE_W = 160
  const COL_GAP = 80
  const START_X = 20
  const NODE_H = 56
  const ROW_GAP = 16
  const TOP_PAD = 48
  const BOTTOM_PAD = 24

  const slotOrder = [-1, 0, 1, 2, 3, 4] as const
  const byCol: Record<ProvenanceGraphCol, DraftNode[]> = { [-1]: [], 0: [], 1: [], 2: [], 3: [], 4: [] }
  for (const n of nodeMap.values()) byCol[n.col].push(n)
  for (const col of slotOrder) {
    byCol[col].sort((a, b) => Number(Boolean(a.dimmed)) - Number(Boolean(b.dimmed)))
  }

  const slotLabels: Record<ProvenanceGraphCol, string> = {
    [-1]: text('共享部门', 'Shared depts'),
    0: targetType === 'role' ? text('当前角色', 'Role') : targetType === 'department' ? text('当前部门', 'Department') : text('当前成员', 'Member'),
    1: text('所属 / 上级部门', 'Departments'),
    2: text('关联角色', 'Roles'),
    3: targetType === 'role' ? text('绑定策略', 'Policies') : text('命中策略', 'Policies'),
    4: traceResult ? text('目标权限', 'Permission') : text('生效能力', 'Capabilities')
  }
  const activeSlots = slotOrder.filter(s => byCol[s].length > 0)
  const slotX = new Map<ProvenanceGraphCol, number>()
  const slotIdxMap = new Map<ProvenanceGraphCol, number>()
  activeSlots.forEach((slot, idx) => {
    slotX.set(slot, START_X + idx * (NODE_W + COL_GAP))
    slotIdxMap.set(slot, idx)
  })

  const maxRows = Math.max(1, ...activeSlots.map(s => byCol[s].length))
  const contentHeight = maxRows * NODE_H + (maxRows - 1) * ROW_GAP

  const nodes: ProvenanceGraphNode[] = []
  const positionedById = new Map<string, ProvenanceGraphNode>()
  for (const col of activeSlots) {
    const colNodes = byCol[col]
    const colH = colNodes.length ? colNodes.length * NODE_H + (colNodes.length - 1) * ROW_GAP : 0
    const startY = TOP_PAD + Math.max(0, (contentHeight - colH) / 2)
    const x = slotX.get(col) ?? START_X
    colNodes.forEach((dn, idx) => {
      const node: ProvenanceGraphNode = {
        ...dn,
        x,
        y: Math.round(startY + idx * (NODE_H + ROW_GAP)),
        width: NODE_W,
        height: NODE_H
      }
      nodes.push(node)
      positionedById.set(node.id, node)
    })
  }

  interface RoutedEdgeSpec {
    de: DraftEdge
    from: ProvenanceGraphNode
    to: ProvenanceGraphNode
    corridorY?: number
  }

  const routedSpecs: RoutedEdgeSpec[] = []
  let topLaneCount = 0
  let bottomLaneCount = 0
  let minEdgeY = TOP_PAD
  let maxEdgeY = TOP_PAD + contentHeight

  for (const de of edgeMap.values()) {
    const from = positionedById.get(de.from)
    const to = positionedById.get(de.to)
    if (!from || !to) continue
    const fromIdx = slotIdxMap.get(from.col) ?? 0
    const toIdx = slotIdxMap.get(to.col) ?? 0
    let corridorY: number | undefined

    if (toIdx - fromIdx > 1) {
      const interNodes = nodes.filter((n) => {
        const sIdx = slotIdxMap.get(n.col) ?? -1
        return sIdx > fromIdx && sIdx < toIdx
      })
      if (interNodes.length) {
        const x1 = from.x + from.width
        const y1 = from.y + from.height / 2
        const x2 = to.x
        const y2 = to.y + to.height / 2
        const span = Math.max(1, x2 - x1)
        const hitsIntermediate = interNodes.some((n) => {
          const yL = y1 + (y2 - y1) * ((n.x - x1) / span)
          const yR = y1 + (y2 - y1) * ((n.x + n.width - x1) / span)
          const segMin = Math.min(yL, yR) - 10
          const segMax = Math.max(yL, yR) + 10
          return segMin <= n.y + n.height && segMax >= n.y
        })
        if (hitsIntermediate) {
          const obsMinY = Math.min(...interNodes.map(n => n.y))
          const obsMaxY = Math.max(...interNodes.map(n => n.y + n.height))
          const useTop = (y1 + y2) / 2 <= (obsMinY + obsMaxY) / 2
          corridorY = useTop
            ? obsMinY - 22 - (topLaneCount++) * 16
            : obsMaxY + 22 + (bottomLaneCount++) * 16
          minEdgeY = Math.min(minEdgeY, corridorY)
          maxEdgeY = Math.max(maxEdgeY, corridorY)
        }
      }
    }

    routedSpecs.push({ de, from, to, corridorY })
  }

  // Shift downward if top bypass corridor enters column header area (< 38px)
  const shiftY = minEdgeY < 38 ? 38 - minEdgeY : 0
  if (shiftY > 0) {
    for (const node of nodes) node.y += shiftY
  }

  // Spread target Y anchors vertically when multiple edges enter the same node so arrowheads do not overlap
  const incomingByTarget = new Map<string, RoutedEdgeSpec[]>()
  for (const spec of routedSpecs) {
    const list = incomingByTarget.get(spec.to.id) ?? []
    list.push(spec)
    incomingByTarget.set(spec.to.id, list)
  }
  const targetYMap = new Map<RoutedEdgeSpec, number>()
  for (const [targetIdKey, list] of incomingByTarget.entries()) {
    const to = positionedById.get(targetIdKey)!
    if (list.length === 1) {
      targetYMap.set(list[0]!, Math.round(to.y + to.height / 2))
      continue
    }
    const sorted = [...list].sort((a, b) => {
      const ay = a.corridorY !== undefined ? a.corridorY + shiftY : a.from.y + a.from.height / 2
      const by = b.corridorY !== undefined ? b.corridorY + shiftY : b.from.y + b.from.height / 2
      return ay - by
    })
    const topY = to.y + 14
    const botY = to.y + to.height - 14
    const step = (botY - topY) / (sorted.length - 1)
    sorted.forEach((spec, idx) => {
      targetYMap.set(spec, Math.round(topY + idx * step))
    })
  }

  const edges: ProvenanceGraphEdge[] = routedSpecs.map((spec) => {
    const { de, from, to, corridorY } = spec
    const x1 = from.x + from.width
    const y1 = from.y + from.height / 2
    // Offset x2 by 1.5px so FlowEdge arrow marker tip (refX=8, tip=10 on 9px marker) meets card border cleanly
    const x2 = to.x - 1.5
    const y2 = targetYMap.get(spec) ?? Math.round(to.y + to.height / 2)
    const cx = Math.round((x1 + x2) / 2)

    if (corridorY !== undefined) {
      const yLane = Math.round(corridorY + shiftY)
      const bend = Math.min(36, Math.round((x2 - x1) * 0.14))
      return {
        id: de.id,
        from: de.from,
        to: de.to,
        path: `M ${x1} ${y1} C ${x1 + 18} ${y1}, ${x1 + 14} ${yLane}, ${x1 + bend} ${yLane} L ${x2 - bend} ${yLane} C ${x2 - 14} ${yLane}, ${x2 - 18} ${y2}, ${x2} ${y2}`,
        midX: cx,
        midY: yLane,
        label: de.label,
        tone: de.tone,
        dashed: de.dashed,
        dimmed: de.dimmed
      }
    }

    return {
      id: de.id,
      from: de.from,
      to: de.to,
      path: `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`,
      midX: cx,
      midY: Math.round((y1 + y2) / 2),
      label: de.label,
      tone: de.tone,
      dashed: de.dashed,
      dimmed: de.dimmed
    }
  })

  const totalHeight = Math.max(240, Math.round(maxEdgeY + shiftY + BOTTOM_PAD))
  const lastX = activeSlots.length ? (slotX.get(activeSlots[activeSlots.length - 1]!) ?? START_X) : START_X
  return {
    columns: activeSlots.map(slot => ({ index: slot, label: slotLabels[slot], x: slotX.get(slot) ?? START_X })),
    nodes,
    edges,
    width: lastX + NODE_W + 24,
    height: totalHeight
  }
}
