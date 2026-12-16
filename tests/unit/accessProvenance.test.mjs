import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === './engine' && context.parentURL?.includes('/access/')) return nextResolve('./engine.ts', context)
  return nextResolve(specifier, context)
} })

const {
  buildPermissionCatalog,
  buildProvenanceGraph,
  buildTargetActorFromContext,
  evaluatePermissionTrace
} = await import('../../src/runtime/access/provenance.ts')

const actionLabel = a => ({ view: '可查看', create: '可新增', edit: '可编辑', delete: '可删除', export: '可导出', invoke: '调用', assign: '分配', grant: '授权' }[a] ?? a)

const context = {
  catalogue: {
    tables: [
      {
        id: 1,
        key: 'users',
        label: '用户管理',
        fields: [
          { id: 101, key: 'id', label: 'ID', type: 'number' },
          { id: 102, key: 'phone', label: '手机号', type: 'string' }
        ]
      }
    ],
    apis: [
      { id: 201, key: 'users.query', label: '分页查询', method: 'POST', pattern: '/api/users/query', tableId: 1, tableIds: [1] }
    ],
    menus: [
      { id: 301, parentId: 0, key: 'system', type: 'catalog', name: '系统管理', path: '/system', sort: 1, enabled: true },
      { id: 302, parentId: 301, key: 'users', type: 'menu', name: '用户列表', path: '/system/users', sort: 2, enabled: true }
    ],
    menuTree: [],
    components: [
      { id: 401, key: 'users.export', kind: 'button', label: '导出按钮', menuKey: 'users', tableId: 1 }
    ]
  },
  users: [
    { id: 10, version: 1, nickname: '林知远', username: 'lin', status: 'active', department: '应用研发', departmentId: 3, roles: [2] }
  ],
  roles: [
    { id: 1, name: '研发工程师', status: 'active' },
    { id: 2, name: '只读审计员', status: 'active' }
  ],
  departments: [
    { id: 2, code: 'RD', name: '研发中心', parentId: 0, owner: '王总', leaderIds: [], sort: 1, description: '', status: 'active' },
    { id: 3, code: 'APP', name: '应用研发', parentId: 2, owner: '林知远', leaderIds: [10], sort: 2, description: '', status: 'active' }
  ],
  departmentRoles: [
    { departmentId: 2, roleId: 1, includeChildren: true }
  ],
  policies: [
    {
      id: 1,
      version: 1,
      code: 'rd-base',
      name: '研发基础读写',
      description: '',
      enabled: true,
      rules: [
        { id: 1, resourceType: 'table', resourceId: 1, tableId: 1, action: 'view', effect: 'allow', priority: 10, enabled: true },
        { id: 2, resourceType: 'api', resourceId: 201, tableId: 1, action: 'invoke', effect: 'allow', priority: 10, enabled: true },
        { id: 3, resourceType: 'column', resourceId: 102, tableId: 1, action: 'edit', effect: 'allow', priority: 10, enabled: true },
        { id: 4, resourceType: 'menu', resourceId: 302, action: 'view', effect: 'allow', priority: 10, enabled: true }
      ],
      rowRules: [
        {
          id: 91,
          tableId: 1,
          action: 'view',
          enabled: true,
          conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.departmentTreeIds', enabled: true }]
        }
      ]
    },
    {
      id: 2,
      version: 1,
      code: 'audit-mask',
      name: '脱敏拒绝策略',
      description: '',
      enabled: true,
      rules: [
        { id: 5, resourceType: 'column', resourceId: 102, tableId: 1, action: 'edit', effect: 'deny', priority: 50, enabled: true },
        { id: 6, resourceType: 'role', resourceId: 1, action: 'assign', effect: 'allow', priority: 20, enabled: true }
      ],
      rowRules: []
    },
    {
      id: 3,
      version: 1,
      code: 'dept-ui',
      name: '研发导出按钮',
      description: '',
      enabled: true,
      rules: [
        { id: 7, resourceType: 'component', resourceId: 401, tableId: 1, action: 'view', effect: 'allow', priority: 10, enabled: true }
      ],
      rowRules: []
    }
  ],
  bindings: [
    { id: 1, version: 1, policyId: 1, subjectType: 'role', subjectId: 1, enabled: true, description: '' },
    { id: 2, version: 1, policyId: 2, subjectType: 'role', subjectId: 2, enabled: true, description: '' },
    { id: 3, version: 1, policyId: 3, subjectType: 'department', subjectId: 2, includeChildren: true, enabled: true, description: '' }
  ],
  capabilities: {
    policies: { view: true, create: true, edit: true, delete: true, export: true },
    bindings: { view: true, edit: true },
    preview: { view: true, impersonate: true }
  },
  canManage: true,
  policyActions: {},
  assignableRoles: [1, 2],
  grantableRoles: [1, 2],
  grantableDepartments: [2, 3],
  canGrantAnySubject: true,
  canAssignRoles: true,
  canInspect: true
}

test('buildPermissionCatalog covers all 6 permission layers with searchable text', () => {
  const catalog = buildPermissionCatalog(context, actionLabel)
  assert.ok(catalog.some(i => i.id === 'table:1:view'))
  assert.ok(catalog.some(i => i.id === 'column:102:edit'))
  assert.ok(catalog.some(i => i.id === 'menu:302:view'))
  assert.ok(catalog.some(i => i.id === 'component:401:view'))
  assert.ok(catalog.some(i => i.id === 'api:201:invoke'))
  assert.ok(catalog.some(i => i.id === 'role:1:assign'))
  assert.ok(catalog.some(i => i.id === 'department:3:grant'))
  assert.ok(catalog.some(i => i.id === 'user:10:grant'))
})

test('evaluatePermissionTrace resolves multi-hop provenance, deny override, ancestor menu pruning, and row rules', () => {
  const catalog = buildPermissionCatalog(context, actionLabel)
  const byId = new Map(catalog.map(i => [i.id, i]))

  // 1. Table view via ancestor department shared role + row scope rules
  const tableView = evaluatePermissionTrace({
    context,
    targetType: 'user',
    targetId: 10,
    item: byId.get('table:1:view'),
    actionLabel
  })
  assert.equal(tableView.verdict, 'allow')
  assert.equal(tableView.allowed, true)
  assert.equal(tableView.rowRules.length, 1)
  assert.deepEqual(
    tableView.candidates[0].chains[0].map(h => h.kind),
    ['user', 'ancestor_department', 'role', 'policy', 'permission']
  )

  // 2. Column edit denied by higher priority deny policy overriding inherited allow
  const colEdit = evaluatePermissionTrace({
    context,
    targetType: 'user',
    targetId: 10,
    item: byId.get('column:102:edit'),
    actionLabel
  })
  assert.equal(colEdit.verdict, 'deny')
  assert.equal(colEdit.allowed, false)
  assert.equal(colEdit.candidates.length, 2)
  assert.equal(colEdit.winner.policy.id, 2)
  assert.equal(colEdit.candidates[1].isWinner, false)

  // 3. Menu child blocked because ancestor catalog menu (301) has no allow rule
  const childMenu = evaluatePermissionTrace({
    context,
    targetType: 'user',
    targetId: 10,
    item: byId.get('menu:302:view'),
    actionLabel
  })
  assert.equal(childMenu.verdict, 'deny')
  assert.equal(childMenu.blockedByMenuAncestor?.id, 301)

  // 4. Component allowed via cascading ancestor department direct binding
  const compTrace = evaluatePermissionTrace({
    context,
    targetType: 'user',
    targetId: 10,
    item: byId.get('component:401:view'),
    actionLabel
  })
  assert.equal(compTrace.verdict, 'allow')
  assert.deepEqual(
    compTrace.candidates[0].chains[0].map(h => h.label),
    ['林知远', '应用研发', '研发中心', '研发导出按钮', '用户管理 · 导出按钮']
  )
})

test('buildProvenanceGraph builds deduplicated DAG with valid Bezier edges and focused permission highlighting', () => {
  const catalog = buildPermissionCatalog(context, actionLabel)
  const colEdit = evaluatePermissionTrace({
    context,
    targetType: 'user',
    targetId: 10,
    item: catalog.find(i => i.id === 'column:102:edit'),
    actionLabel
  })

  const detail = {
    subjectType: 'user',
    subjectId: 10,
    user: { ...context.users[0], breadcrumb: '研发中心 / 应用研发' },
    directRoles: [{ roleId: 2, roleName: '只读审计员', policyCount: 1 }],
    inheritedRoles: [{ roleId: 1, roleName: '研发工程师', sourceDeptId: 2, sourceDeptName: '研发中心', viaAncestor: true, policyCount: 1 }],
    policies: [
      { policy: context.policies[0], viaDeptRoles: [{ roleId: 1, roleName: '研发工程师', deptId: 2, deptName: '研发中心', viaAncestor: true }], effective: true },
      { policy: context.policies[1], viaUserRoles: [{ roleId: 2, roleName: '只读审计员' }], effective: true },
      { policy: context.policies[2], viaDeptDirect: [{ deptId: 2, deptName: '研发中心', includeChildren: true, viaAncestor: true }], effective: true }
    ]
  }

  const graph = buildProvenanceGraph({
    context,
    targetType: 'user',
    targetId: 10,
    detail,
    traceResult: colEdit
  })

  // Node IDs are unique and laid out strictly left-to-right across compacted columns
  const nodeIds = graph.nodes.map(n => n.id)
  assert.equal(new Set(nodeIds).size, nodeIds.length)
  assert.ok(graph.nodes.some(n => n.id === 'user:10' && n.col === 0))
  assert.ok(graph.nodes.some(n => n.id === 'dept:2' && n.col === 1))
  assert.ok(graph.nodes.some(n => n.id === 'role:1' && n.col === 2))
  assert.ok(graph.nodes.some(n => n.id === 'policy:2' && n.col === 3))
  assert.ok(graph.nodes.some(n => n.id === 'verdict:column:102:edit' && n.col === 4 && n.status === 'deny'))

  const byId = new Map(graph.nodes.map(n => [n.id, n]))
  assert.ok(graph.edges.every(e => byId.get(e.from).x + byId.get(e.from).width < byId.get(e.to).x))

  // Policy 3 is unrelated to column:102:edit and should be dimmed, while policies 1 & 2 are active
  const p2 = graph.nodes.find(n => n.id === 'policy:2')
  const p3 = graph.nodes.find(n => n.id === 'policy:3')
  assert.equal(p2.dimmed, false)
  assert.equal(p3.dimmed, true)

  // Every edge starts with SVG cubic Bezier command M and connects valid endpoints
  assert.ok(graph.edges.every(e => e.path.startsWith('M ') && e.path.includes(' C ')))

  // Skip-column edge (user:10 -> role:2) must carry direct-role label and bypass Col 1 (dept:2) outside its bounding box
  const skipEdge = graph.edges.find(e => e.from === 'user:10' && e.to === 'role:2')
  const deptNode = byId.get('dept:2')
  assert.ok(skipEdge && deptNode)
  assert.equal(skipEdge.label, '直绑角色')
  assert.ok(
    skipEdge.midY < deptNode.y - 10 || skipEdge.midY > deptNode.y + deptNode.height + 10,
    `expected skipEdge corridor midY (${skipEdge.midY}) outside intermediate dept box [${deptNode.y}, ${deptNode.y + deptNode.height}]`
  )

  // Multi-incoming target (verdict node) spreads incoming edge endpoints vertically instead of colliding
  const verdictEdges = graph.edges.filter(e => e.to === 'verdict:column:102:edit')
  assert.equal(verdictEdges.length, 2)
  const endYs = verdictEdges.map(e => Number(e.path.split(' ').pop()))
  assert.notEqual(endYs[0], endYs[1])

  // Edges start flush at source card right border and end flush at target left border with arrow compensation
  for (const edge of graph.edges) {
    const tokens = edge.path.split(' ')
    const x1 = Number(tokens[1])
    const x2 = Number(tokens[tokens.length - 2])
    const fromNode = byId.get(edge.from)
    const toNode = byId.get(edge.to)
    assert.equal(x1, fromNode.x + fromNode.width)
    assert.ok(x2 >= toNode.x - 2 && x2 <= toNode.x)
  }
})

test('buildProvenanceGraph keeps role graphs free of users and department graphs focused on own provenance', () => {
  const catalog = buildPermissionCatalog(context, actionLabel)
  const tableView = evaluatePermissionTrace({
    context,
    targetType: 'role',
    targetId: 1,
    item: catalog.find(i => i.id === 'table:1:view'),
    actionLabel
  })

  // Role graph without explicit detail falls back to context.bindings and shows shared departments only (no user nodes)
  const roleGraph = buildProvenanceGraph({
    context,
    targetType: 'role',
    targetId: 1,
    traceResult: tableView
  })
  const roleById = new Map(roleGraph.nodes.map(n => [n.id, n]))
  assert.ok(roleById.get('scope-dept:2')?.col === -1)
  assert.equal(roleGraph.nodes.some(n => n.id.startsWith('scope-user:') || n.id.startsWith('scope-members')), false)
  assert.ok(roleById.get('role:1')?.col === 0)
  assert.ok(roleById.get('policy:1')?.col === 3)
  assert.ok(roleById.get('verdict:table:1:view')?.col === 4 && roleById.get('verdict:table:1:view')?.status === 'allow')
  assert.ok(roleGraph.edges.every(e => roleById.get(e.from).x + roleById.get(e.from).width < roleById.get(e.to).x))
  assert.ok(roleGraph.edges.every(e => e.path.startsWith('M ') && e.path.includes(' C ')))

  // Parent department graph omits child departments/members and labels shared role link as 部门共享
  const deptDetail = {
    subjectType: 'department',
    subjectId: 2,
    department: context.departments[0],
    directRoles: [{ roleId: 1, roleName: '研发工程师', includeChildren: true, policyCount: 1 }],
    policies: [
      { policy: context.policies[0], viaRoles: [{ roleId: 1, roleName: '研发工程师' }], effective: true },
      { policy: context.policies[2], directBinding: context.bindings[2], effective: true }
    ]
  }
  const deptGraph = buildProvenanceGraph({
    context,
    targetType: 'department',
    targetId: 2,
    detail: deptDetail
  })
  const deptById = new Map(deptGraph.nodes.map(n => [n.id, n]))
  assert.equal(deptGraph.nodes.some(n => n.col === -1), false)
  assert.ok(deptById.get('department:2')?.col === 0)
  assert.ok(deptById.get('role:1')?.col === 2)
  assert.ok(deptById.get('policy:1')?.col === 3)
  assert.equal(deptGraph.edges.find(e => e.from === 'department:2' && e.to === 'role:1')?.label, '部门共享')
  assert.ok(deptGraph.edges.every(e => deptById.get(e.from).x + deptById.get(e.from).width < deptById.get(e.to).x))
  assert.ok(deptGraph.edges.every(e => e.path.startsWith('M ') && e.path.includes(' C ')))

  // Child department shows inherited upstream parent department on itself
  const childDeptGraph = buildProvenanceGraph({
    context,
    targetType: 'department',
    targetId: 3,
    detail: {
      subjectType: 'department',
      subjectId: 3,
      department: context.departments[1],
      inheritedRoles: [{ roleId: 1, roleName: '研发工程师', sourceDeptId: 2, sourceDeptName: '研发中心', viaAncestor: true, policyCount: 1 }],
      policies: [
        { policy: context.policies[2], viaAncestors: [{ deptId: 2, deptName: '研发中心' }], effective: true }
      ]
    }
  })
  const childById = new Map(childDeptGraph.nodes.map(n => [n.id, n]))
  assert.equal(childDeptGraph.nodes.some(n => n.col === -1), false)
  assert.ok(childById.get('dept:2')?.col === 1)
})

test('evaluatePermissionTrace handles write row rules, system readonly fields, and full department subtrees', () => {
  const deptActor = buildTargetActorFromContext(context, 'department', 2)
  assert.deepEqual(deptActor.departmentTreeIds, [2, 3])

  const extContext = {
    ...context,
    policies: [
      {
        ...context.policies[0],
        rules: [
          ...context.policies[0].rules,
          { id: 11, resourceType: 'table', resourceId: 1, tableId: 1, action: 'edit', effect: 'allow', priority: 10, enabled: true },
          { id: 12, resourceType: 'column', resourceId: 101, tableId: 1, action: 'edit', effect: 'allow', priority: 10, enabled: true }
        ],
        rowRules: [
          ...context.policies[0].rowRules,
          {
            id: 92,
            tableId: 1,
            action: 'edit',
            enabled: true,
            conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'id', operator: 'ne', valueSource: 'literal', valueLiteral: '1', enabled: true }]
          }
        ]
      },
      ...context.policies.slice(1)
    ]
  }
  const catalog = buildPermissionCatalog(extContext, actionLabel)
  const byId = new Map(catalog.map(i => [i.id, i]))

  // Edit table inherits both view & edit row rules
  const tableEdit = evaluatePermissionTrace({
    context: extContext,
    targetType: 'user',
    targetId: 10,
    item: byId.get('table:1:edit'),
    actionLabel
  })
  assert.equal(tableEdit.verdict, 'allow')
  assert.equal(tableEdit.rowRules.length, 2)

  // System readonly column 'id' stays denied on edit/create despite explicit rule
  const idEdit = evaluatePermissionTrace({
    context: extContext,
    targetType: 'user',
    targetId: 10,
    item: byId.get('column:101:edit'),
    actionLabel
  })
  assert.equal(idEdit.verdict, 'deny')
  assert.equal(idEdit.allowed, false)
})
