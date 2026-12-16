import test from 'node:test'
import assert from 'node:assert/strict'
import {
  accessDecision,
  accessRowFilter,
  apiTouchesTable,
  bindingMatches,
  buildMenuTree,
  canDelegatePolicy,
  collectDeptAncestors,
  collectDeptSubtree,
  conditionFilter,
  conditionsToFilterState,
  createPolicyEvaluator,
  departmentDelegationDecision,
  effectiveWriteRowFilter,
  filterStateToConditions,
  formatAccessRowConditions,
  resolveEffectiveAllowedRuleSources,
  roleDelegationDecision,
  userDelegationDecision,
  wouldCreateDeptCycle
} from '../../src/runtime/access/engine.ts'
import { matchesFilter } from '../../src/runtime/infra/local.ts'

const actor = {
  id: 8,
  username: 'alice',
  roles: [2, 3],
  departmentId: 6,
  departmentIds: [6, 2, 1],
  departmentTreeIds: [6],
  managedDepartmentIds: [6]
}

const table = {
  id: 1,
  fields: [
    { key: 'id', type: 'number' },
    { key: 'department', type: 'string' },
    { key: 'departmentId', type: 'number' },
    { key: 'ownerId', type: 'number' },
    { key: 'ownerName', type: 'string' },
    { key: 'status', type: 'string' }
  ]
}

const pack = (id, overrides = {}) => ({
  id,
  version: 1,
  code: `pack-${id}`,
  name: `pack-${id}`,
  description: '',
  enabled: true,
  rules: [],
  rowRules: [],
  ...overrides
})

const rule = (id, overrides = {}) => ({
  id,
  resourceType: 'table',
  resourceId: 1,
  tableId: 1,
  action: 'view',
  effect: 'allow',
  priority: 100,
  enabled: true,
  ...overrides
})

const rowRule = (id, overrides = {}) => ({
  id,
  tableId: 1,
  action: 'view',
  enabled: true,
  conditions: [],
  ...overrides
})

const binding = (id, policyId, overrides = {}) => ({
  id,
  version: 1,
  policyId,
  subjectType: 'role',
  subjectId: 2,
  enabled: true,
  description: '',
  ...overrides
})

const cond = (overrides = {}) => ({
  groupNo: 1,
  joinType: 'and',
  fieldKey: 'department',
  operator: 'eq',
  valueSource: 'literal',
  valueLiteral: 'engineering',
  enabled: true,
  ...overrides
})

test('policy packs can be reused across multiple subjects and disabled independently from bindings', () => {
  const sharedPack = pack(1, { rules: [rule(1, { resourceType: 'table', resourceId: 1, action: 'view' })] })
  const roleBinding = binding(1, 1, { subjectType: 'role', subjectId: 2 })
  const userBinding = binding(2, 1, { subjectType: 'user', subjectId: 99 })

  const roleRes = accessDecision([sharedPack], [roleBinding, userBinding], actor, 'table', 1, 'view')
  assert.equal(roleRes.allowed, true)
  assert.equal(roleRes.matched?.bindingId, 1)

  const otherUser = { ...actor, id: 99, roles: [] }
  const userRes = accessDecision([sharedPack], [roleBinding, userBinding], otherUser, 'table', 1, 'view')
  assert.equal(userRes.allowed, true)
  assert.equal(userRes.matched?.bindingId, 2)

  // Disabling the binding stops role 2 without affecting user 99
  const disabledBinding = { ...roleBinding, enabled: false }
  assert.equal(accessDecision([sharedPack], [disabledBinding, userBinding], actor, 'table', 1, 'view').allowed, false)
  assert.equal(accessDecision([sharedPack], [disabledBinding, userBinding], otherUser, 'table', 1, 'view').allowed, true)

  // Disabling the pack stops all bound subjects
  const disabledPack = { ...sharedPack, enabled: false }
  assert.equal(accessDecision([disabledPack], [roleBinding, userBinding], actor, 'table', 1, 'view').allowed, false)
  assert.equal(accessDecision([disabledPack], [roleBinding, userBinding], otherUser, 'table', 1, 'view').allowed, false)
})

test('policy rules resolve highest priority across packs and deny wins equal-priority ties', () => {
  const packs = [
    pack(1, { rules: [rule(1, { effect: 'allow', priority: 100 })] }),
    pack(2, { rules: [rule(2, { effect: 'deny', priority: 100 })] })
  ]
  const bindings = [
    binding(1, 1, { subjectType: 'role', subjectId: 2 }),
    binding(2, 2, { subjectType: 'user', subjectId: 8 })
  ]
  const tied = accessDecision(packs, bindings, actor, 'table', 1, 'view')
  assert.equal(tied.allowed, false)
  assert.equal(tied.matched?.policyId, 2)

  const higherAllow = [
    pack(1, { rules: [rule(1, { effect: 'allow', priority: 200 })] }),
    pack(2, { rules: [rule(2, { effect: 'deny', priority: 100 })] })
  ]
  const won = accessDecision(higherAllow, bindings, actor, 'table', 1, 'view')
  assert.equal(won.allowed, true)
  assert.equal(won.matched?.policyId, 1)
})

test('all 7 capability/resource layers evaluate cleanly through 3-layer bindings', () => {
  const fullPack = pack(1, {
    rules: [
      rule(1, { resourceType: 'api', resourceId: 101, action: 'invoke' }),
      rule(2, { resourceType: 'table', resourceId: 1, action: 'view' }),
      rule(3, { resourceType: 'column', resourceId: 1001, tableId: 1, action: 'edit' }),
      rule(4, { resourceType: 'menu', resourceId: 3, action: 'view' }),
      rule(5, { resourceType: 'component', resourceId: 5, tableId: 1, action: 'view' }),
      rule(6, { resourceType: 'role', resourceId: 4, action: 'assign' })
    ]
  })
  const b = [binding(1, 1, { subjectType: 'role', subjectId: 2 })]

  assert.equal(accessDecision([fullPack], b, actor, 'api', 101, 'invoke').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'table', 1, 'view').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'column', 1001, 'edit').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'menu', 3, 'view').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'component', 5, 'view').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'role', 4, 'assign').allowed, true)
  assert.equal(accessDecision([fullPack], b, actor, 'role', 5, 'assign').allowed, false)
})

test('department policy bindings support exact match vs includeChildren with viaAncestor provenance', () => {
  const p = pack(1, { rules: [rule(1, { resourceType: 'component', resourceId: 2, action: 'view' })] })
  const localOnly = binding(1, 1, { subjectType: 'department', subjectId: 2, includeChildren: false })
  const subtree = binding(2, 1, { subjectType: 'department', subjectId: 2, includeChildren: true })

  assert.equal(bindingMatches(localOnly, actor).matched, false)
  assert.deepEqual(bindingMatches(subtree, actor), { matched: true, viaAncestor: true })

  assert.equal(accessDecision([p], [localOnly], actor, 'component', 2, 'view').allowed, false)
  const inherited = accessDecision([p], [subtree], actor, 'component', 2, 'view')
  assert.equal(inherited.allowed, true)
  assert.equal(inherited.matched?.viaAncestor, true)
})

test('row rules compose allow union with negation operators and export reuses view scope', () => {
  const deptPack = pack(1, {
    rowRules: [rowRule(1, {
      conditions: [
        cond(),
        cond({ fieldKey: 'id', operator: 'ne', valueLiteral: '5' })
      ]
    })]
  })
  const excludePack = pack(2, {
    rowRules: [rowRule(2, {
      conditions: [cond({ fieldKey: 'status', operator: 'not_in', valueLiteral: 'archived,deleted' })]
    })]
  })
  const bindings = [
    binding(1, 1, { subjectType: 'role', subjectId: 2 }),
    binding(2, 2, { subjectType: 'role', subjectId: 3 })
  ]

  const viewFilter = accessRowFilter([deptPack, excludePack], bindings, actor, table, 'view')
  assert.deepEqual(viewFilter, {
    or: [
      {
        and: [
          { field: 'department', op: 'eq', value: 'engineering' },
          { field: 'id', op: 'ne', value: 5 }
        ]
      },
      { field: 'status', op: 'not_in', value: ['archived', 'deleted'] }
    ]
  })
  assert.deepEqual(accessRowFilter([deptPack, excludePack], bindings, actor, table, 'export'), viewFilter)
  assert.equal(accessRowFilter([deptPack, excludePack], bindings, actor, table, 'edit'), undefined)
})

test('row condition groups keep AND-over-OR precedence and resolve all org ctx variables', () => {
  const p = pack(1, {
    rowRules: [
      rowRule(1, {
        conditions: [
          cond({ groupNo: 1, joinType: 'and', fieldKey: 'department', operator: 'eq', valueLiteral: 'engineering' }),
          cond({ groupNo: 1, joinType: 'and', fieldKey: 'status', operator: 'eq', valueLiteral: 'active' }),
          cond({ groupNo: 1, joinType: 'or', fieldKey: 'ownerId', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.userId' }),
          cond({ groupNo: 2, joinType: 'and', fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.departmentTreeIds' })
        ]
      })
    ]
  })
  const b = [binding(1, 1, { subjectType: 'role', subjectId: 2 })]

  assert.deepEqual(accessRowFilter([p], b, actor, table, 'view'), {
    and: [
      {
        or: [
          {
            and: [
              { field: 'department', op: 'eq', value: 'engineering' },
              { field: 'status', op: 'eq', value: 'active' }
            ]
          },
          { field: 'ownerId', op: 'eq', value: 8 }
        ]
      },
      { field: 'departmentId', op: 'in', value: [6] }
    ]
  })

  assert.deepEqual(conditionFilter(cond({ fieldKey: 'ownerName', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.username' }), actor), {
    field: 'ownerName',
    op: 'eq',
    value: 'alice'
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'departmentId', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.departmentId' }), actor), {
    field: 'departmentId',
    op: 'eq',
    value: 6
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.managedDepartmentIds' }), actor), {
    field: 'departmentId',
    op: 'in',
    value: [6]
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'createdBy', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.userId' }), actor), {
    field: 'createdBy',
    op: 'eq',
    value: 8
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'updatedBy', operator: 'in', valueLiteral: '1, 2, 8' }), actor), {
    field: 'updatedBy',
    op: 'in',
    value: [1, 2, 8]
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'departmentId', operator: 'in', valueLiteral: '2,6,7' }), actor), {
    field: 'departmentId',
    op: 'in',
    value: [2, 6, 7]
  })
  assert.deepEqual(conditionFilter(cond({ fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.departmentId' }), actor), {
    field: 'departmentId',
    op: 'in',
    value: [6]
  })
})

test('buildMenuTree builds hierarchical tree, prunes denied ancestors, and annotates diagnostic tree', () => {
  const menus = [
    { id: 1, parentId: 0, key: 'overview', type: 'menu', name: 'Overview', path: '/', sort: 1, enabled: true },
    { id: 2, parentId: 0, key: 'sys', type: 'catalog', name: 'System', path: '/sys', sort: 2, enabled: true },
    { id: 3, parentId: 2, key: 'sys.org', type: 'menu', name: 'Org', path: '/sys/org', sort: 1, enabled: true },
    { id: 4, parentId: 2, key: 'sys.policies', type: 'menu', name: 'Policies', path: '/sys/policies', sort: 2, enabled: true }
  ]
  const decisions = new Map([
    [1, { allowed: true }],
    [2, { allowed: false }],
    [3, { allowed: true }],
    [4, { allowed: true }]
  ])
  const pruned = buildMenuTree(menus, decisions, true)
  assert.equal(pruned.length, 1)
  assert.equal(pruned[0].key, 'overview')

  const diag = buildMenuTree(menus, decisions, false)
  assert.equal(diag.length, 2)
  assert.equal(diag[1].allowed, false)
  assert.equal(diag[1].children?.[0]?.allowed, false)
})

test('apiTouchesTable supports standalone, single-table, and multi-table APIs', () => {
  const standalone = { tableIds: [] }
  const single = { tableId: 2, tableIds: [2] }
  const multi = { tableIds: [1, 3] }

  assert.equal(apiTouchesTable(standalone, 1), false)
  assert.equal(apiTouchesTable(single, 2), true)
  assert.equal(apiTouchesTable(single, 1), false)
  assert.equal(apiTouchesTable(multi, 1), true)
  assert.equal(apiTouchesTable(multi, 3), true)
  assert.equal(apiTouchesTable(multi, 2), false)
})

test('delegation evaluators resolve role, department, and user grant scopes with deny override', () => {
  const p = pack(1, {
    rules: [
      rule(1, { resourceType: 'role', resourceId: 0, tableId: undefined, action: 'assign', effect: 'allow', priority: 100 }),
      rule(2, { resourceType: 'role', resourceId: 1, tableId: undefined, action: 'assign', effect: 'deny', priority: 100 }),
      rule(3, { resourceType: 'role', resourceId: 3, tableId: undefined, action: 'grant', effect: 'allow', priority: 100 }),
      rule(4, { resourceType: 'department', resourceId: 0, tableId: undefined, action: 'grant_managed', effect: 'allow', priority: 100 }),
      rule(5, { resourceType: 'department', resourceId: 2, tableId: undefined, action: 'grant_tree', effect: 'allow', priority: 100 }),
      rule(6, { resourceType: 'user', resourceId: 0, tableId: undefined, action: 'grant_managed', effect: 'allow', priority: 100 }),
      rule(7, { resourceType: 'user', resourceId: 99, tableId: undefined, action: 'grant', effect: 'allow', priority: 100 })
    ]
  })
  const b = [binding(1, 1, { subjectType: 'role', subjectId: 2 })]

  assert.equal(roleDelegationDecision([p], b, actor, 3, 'assign').allowed, true)
  assert.equal(roleDelegationDecision([p], b, actor, 1, 'assign').allowed, false)
  assert.equal(roleDelegationDecision([p], b, actor, 3, 'grant').allowed, true)
  assert.equal(roleDelegationDecision([p], b, actor, 4, 'grant').allowed, false)

  assert.equal(departmentDelegationDecision([p], b, actor, 6, [2, 1]).allowed, true)
  assert.equal(departmentDelegationDecision([p], b, actor, 7, [2, 1]).allowed, true)
  assert.equal(departmentDelegationDecision([p], b, actor, 5, [1]).allowed, false)

  assert.equal(userDelegationDecision([p], b, actor, { id: 12, departmentId: 6 }).allowed, true)
  assert.equal(userDelegationDecision([p], b, actor, { id: 15, departmentId: 5 }).allowed, false)
  assert.equal(userDelegationDecision([p], b, actor, { id: 99, departmentId: 5 }).allowed, true)
})

test('conditionFilter coerces numeric & boolean literals and fails closed on missing ctx scalars', () => {
  const richTable = {
    id: 5,
    fields: [
      { key: 'id', type: 'number' },
      { key: 'amount', type: 'number' },
      { key: 'archived', type: 'boolean' },
      { key: 'departmentId', type: 'number' },
      { key: 'ownerName', type: 'string' }
    ]
  }
  const p = pack(10, {
    rowRules: [
      rowRule(10, {
        tableId: 5,
        conditions: [
          cond({ fieldKey: 'amount', operator: 'lt', valueLiteral: '50000' }),
          cond({ fieldKey: 'archived', operator: 'eq', valueLiteral: 'false' })
        ]
      })
    ]
  })
  const b = [binding(1, 10, { subjectType: 'role', subjectId: 2 })]
  const rowF = accessRowFilter([p], b, actor, richTable, 'view')
  assert.equal(matchesFilter({ id: 1, amount: 9000, archived: false }, rowF), true)
  assert.equal(matchesFilter({ id: 2, amount: 60000, archived: false }, rowF), false)
  assert.equal(matchesFilter({ id: 3, amount: 9000, archived: true }, rowF), false)

  const listFilter = conditionFilter(cond({ fieldKey: 'amount', operator: 'in', valueLiteral: '100, 250' }), actor, 'number')
  assert.equal(matchesFilter({ amount: 100 }, listFilter), true)
  assert.equal(matchesFilter({ amount: 200 }, listFilter), false)

  const actorNoDept = { id: 12, roles: [], departmentIds: [], departmentTreeIds: [], managedDepartmentIds: [] }
  const eqMissingDept = conditionFilter(cond({ fieldKey: 'departmentId', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.departmentId' }), actorNoDept, 'number')
  const neMissingUser = conditionFilter(cond({ fieldKey: 'ownerName', operator: 'ne', valueSource: 'ctx', valueExpr: 'ctx.username' }), actorNoDept, 'string')
  assert.equal(matchesFilter({ id: 1, departmentId: null, ownerName: 'bob' }, eqMissingDept), false)
  assert.equal(matchesFilter({ id: 1, departmentId: 6, ownerName: 'bob' }, neMissingUser), false)
})

test('effectiveWriteRowFilter enforces AND(viewScope, actionScope) and accessRowFilter deduplicates repeated policy bindings', () => {
  const orderTable = {
    id: 5,
    fields: [
      { key: 'id', type: 'number' },
      { key: 'region', type: 'string' },
      { key: 'amount', type: 'number' }
    ]
  }
  const eastPack = pack(11, {
    rowRules: [
      rowRule(11, {
        tableId: 5,
        action: 'view',
        conditions: [cond({ fieldKey: 'region', operator: 'eq', valueLiteral: 'east' })]
      }),
      rowRule(12, {
        tableId: 5,
        action: 'delete',
        conditions: [cond({ fieldKey: 'amount', operator: 'lt', valueLiteral: '50000' })]
      })
    ]
  })
  const multiBindings = [
    binding(1, 11, { subjectType: 'role', subjectId: 2 }),
    binding(2, 11, { subjectType: 'user', subjectId: 8 })
  ]

  // Multi-binding match of the same policy produces a clean single clause
  assert.deepEqual(accessRowFilter([eastPack], multiBindings, actor, orderTable, 'view'), {
    field: 'region',
    op: 'eq',
    value: 'east'
  })

  // Edit falls back to viewScope when no explicit edit row rule exists
  const editScope = effectiveWriteRowFilter([eastPack], multiBindings, actor, orderTable, 'edit')
  assert.equal(matchesFilter({ id: 1, region: 'east', amount: 80000 }, editScope), true)
  assert.equal(matchesFilter({ id: 2, region: 'west', amount: 10000 }, editScope), false)

  // Delete requires both viewScope (region=east) and delete actionScope (amount<50000)
  const deleteScope = effectiveWriteRowFilter([eastPack], multiBindings, actor, orderTable, 'delete')
  assert.equal(matchesFilter({ id: 1, region: 'east', amount: 12000 }, deleteScope), true)
  assert.equal(matchesFilter({ id: 2, region: 'west', amount: 12000 }, deleteScope), false)
  assert.equal(matchesFilter({ id: 3, region: 'east', amount: 80000 }, deleteScope), false)

  // Create does not inherit viewScope
  assert.equal(effectiveWriteRowFilter([eastPack], multiBindings, actor, orderTable, 'create'), undefined)
})

test('conditionsToFilterState and filterStateToConditions perform lossless CNF and DNF round-trips', () => {
  const fields = [
    { key: 'department', type: 'string' },
    { key: 'status', type: 'string' },
    { key: 'ownerId', type: 'number' },
    { key: 'departmentId', type: 'number' }
  ]
  const tbl = { id: 1, fields }

  // 1. Single-group DNF: (department == engineering AND status == active) OR ownerId == ctx.userId
  const dnfConds = [
    cond({ groupNo: 1, joinType: 'and', fieldKey: 'department', operator: 'eq', valueLiteral: 'engineering' }),
    cond({ groupNo: 1, joinType: 'and', fieldKey: 'status', operator: 'eq', valueLiteral: 'active' }),
    cond({ groupNo: 1, joinType: 'or', fieldKey: 'ownerId', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.userId' })
  ]
  const dnfState = conditionsToFilterState(dnfConds, fields)
  assert.equal(dnfState.logic, 'or')
  assert.equal(dnfState.filters.length, 2)
  assert.ok('and' in dnfState.filters[0])

  const roundTrippedDnf = filterStateToConditions(dnfState.filters, dnfState.logic)
  const origFilter = accessRowFilter([pack(1, { rowRules: [rowRule(1, { conditions: dnfConds })] })], [binding(1, 1)], actor, tbl, 'view')
  const roundFilter = accessRowFilter([pack(1, { rowRules: [rowRule(1, { conditions: roundTrippedDnf })] })], [binding(1, 1)], actor, tbl, 'view')

  const sampleRows = [
    { id: 1, department: 'engineering', status: 'active', ownerId: 99, departmentId: 6 },
    { id: 2, department: 'finance', status: 'inactive', ownerId: 8, departmentId: 5 },
    { id: 3, department: 'engineering', status: 'inactive', ownerId: 99, departmentId: 6 }
  ]
  assert.deepEqual(
    sampleRows.map(r => matchesFilter(r, origFilter)),
    sampleRows.map(r => matchesFilter(r, roundFilter))
  )

  // 2. Multi-group CNF: (ownerId == 8 OR department == engineering) AND departmentId in ctx.departmentTreeIds
  const cnfConds = [
    cond({ groupNo: 1, joinType: 'and', fieldKey: 'departmentId', operator: 'in', valueSource: 'ctx', valueExpr: 'ctx.departmentTreeIds' }),
    cond({ groupNo: 2, joinType: 'or', fieldKey: 'ownerId', operator: 'eq', valueSource: 'ctx', valueExpr: 'ctx.userId' }),
    cond({ groupNo: 2, joinType: 'or', fieldKey: 'department', operator: 'eq', valueLiteral: 'engineering' })
  ]
  const cnfState = conditionsToFilterState(cnfConds, fields)
  assert.equal(cnfState.logic, 'and')
  const roundTrippedCnf = filterStateToConditions(cnfState.filters, cnfState.logic)
  const origCnfFilter = accessRowFilter([pack(2, { rowRules: [rowRule(2, { conditions: cnfConds })] })], [binding(1, 2)], actor, tbl, 'view')
  const roundCnfFilter = accessRowFilter([pack(2, { rowRules: [rowRule(2, { conditions: roundTrippedCnf })] })], [binding(1, 2)], actor, tbl, 'view')
  assert.deepEqual(
    sampleRows.map(r => matchesFilter(r, origCnfFilter)),
    sampleRows.map(r => matchesFilter(r, roundCnfFilter))
  )
})

test('canDelegatePolicy prevents privilege escalation and wouldCreateDeptCycle detects ancestor loops', () => {
  const depts = [
    { id: 1, parentId: 0 },
    { id: 2, parentId: 1 },
    { id: 3, parentId: 1 },
    { id: 6, parentId: 2 },
    { id: 7, parentId: 2 }
  ]
  const leadActor = {
    id: 2,
    username: 'lead',
    roles: [2],
    departmentId: 2,
    departmentIds: [2, 1],
    departmentTreeIds: [2, 6, 7],
    managedDepartmentIds: [2, 6, 7]
  }
  const leadOwnPack = pack(1, {
    rules: [
      rule(1, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'view' }),
      rule(2, { resourceType: 'component', resourceId: 2, tableId: 1, action: 'view' }),
      rule(3, { resourceType: 'role', resourceId: 3, tableId: undefined, action: 'assign' }),
      rule(4, { resourceType: 'department', resourceId: 0, tableId: undefined, action: 'grant_managed' })
    ]
  })
  const leadBindings = [binding(1, 1, { subjectType: 'role', subjectId: 2 })]

  const subsetPack = pack(2, {
    rules: [
      rule(10, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'view' }),
      rule(11, { resourceType: 'department', resourceId: 2, tableId: undefined, action: 'grant_tree' })
    ]
  })
  const escalatedAdminPack = pack(3, {
    rules: [
      rule(12, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'view' }),
      rule(13, { resourceType: 'role', resourceId: 0, tableId: undefined, action: 'assign' })
    ]
  })
  const outsideDeptPack = pack(4, {
    rules: [
      rule(14, { resourceType: 'department', resourceId: 1, tableId: undefined, action: 'grant_tree' })
    ]
  })
  const denyOnlyPack = pack(5, {
    rules: [
      rule(15, { resourceType: 'table', resourceId: 9, tableId: 9, action: 'delete', effect: 'deny', priority: 200 })
    ]
  })

  assert.equal(canDelegatePolicy([leadOwnPack], leadBindings, leadActor, subsetPack, depts), true)
  assert.equal(canDelegatePolicy([leadOwnPack], leadBindings, leadActor, denyOnlyPack, depts), true)
  assert.equal(canDelegatePolicy([leadOwnPack], leadBindings, leadActor, escalatedAdminPack, depts), false)
  assert.equal(canDelegatePolicy([leadOwnPack], leadBindings, leadActor, outsideDeptPack, depts), false)

  assert.equal(wouldCreateDeptCycle(2, 2, depts), true)
  assert.equal(wouldCreateDeptCycle(2, 6, depts), true)
  assert.equal(wouldCreateDeptCycle(1, 7, depts), true)
  assert.equal(wouldCreateDeptCycle(6, 3, depts), false)
  assert.equal(wouldCreateDeptCycle(2, 0, depts), false)
})

test('resolveEffectiveAllowedRuleSources excludes inherited allows overridden by higher-priority deny', () => {
  const allowPack = pack(1, {
    rules: [
      rule(1, { resourceType: 'column', resourceId: 1004, tableId: 1, action: 'view', effect: 'allow', priority: 100 }),
      rule(2, { resourceType: 'table', resourceId: 1, tableId: 1, action: 'view', effect: 'allow', priority: 100 })
    ]
  })
  const denyEmailPack = pack(2, {
    rules: [
      rule(3, { resourceType: 'column', resourceId: 1004, tableId: 1, action: 'view', effect: 'deny', priority: 200 })
    ]
  })
  const resolved = resolveEffectiveAllowedRuleSources([
    { policy: allowPack, label: 'allow' },
    { policy: denyEmailPack, label: 'deny' }
  ])
  assert.equal(resolved.has('column:1004:view'), false)
  assert.equal(resolved.get('table:1:view')?.[0]?.label, 'allow')
})

test('createPolicyEvaluator matches accessDecision and shared dept/row helpers work consistently', () => {
  const depts = [
    { id: 1, name: 'HQ', code: 'HQ', sort: 1, status: 'active', leaderIds: [] },
    { id: 2, name: 'Eng', code: 'ENG', parentId: 1, sort: 2, status: 'active', leaderIds: [] },
    { id: 6, name: 'Platform', code: 'PLAT', parentId: 2, sort: 3, status: 'active', leaderIds: [] }
  ]
  assert.deepEqual(collectDeptAncestors(6, depts), [6, 2, 1])
  assert.deepEqual(collectDeptSubtree([2], depts).sort((a, b) => a - b), [2, 6])

  assert.equal(formatAccessRowConditions({
    id: 1,
    tableId: 1,
    action: 'view',
    enabled: true,
    conditions: [
      { fieldKey: 'ownerId', operator: 'eq', valueSource: 'ctx', valueExpr: 'actor.id', enabled: true },
      { fieldKey: 'region', operator: 'eq', valueSource: 'literal', valueLiteral: 'CN', enabled: true },
      { fieldKey: 'ignored', operator: 'eq', valueSource: 'literal', valueLiteral: 'x', enabled: false }
    ]
  }), 'ownerId eq actor.id · region eq CN')
  assert.equal(formatAccessRowConditions({ id: 2, tableId: 1, action: 'view', enabled: true, conditions: [] }), '—')

  const p1 = pack(1, {
    rules: [
      rule(1, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'view', effect: 'allow', priority: 10 }),
      rule(2, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'export', effect: 'allow', priority: 10 })
    ]
  })
  const p2 = pack(2, {
    rules: [
      rule(3, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'export', effect: 'deny', priority: 50 }),
      rule(4, { resourceType: 'table', resourceId: 5, tableId: 5, action: 'delete', effect: 'allow', priority: 5 })
    ]
  })
  const b = [binding(1, 1, { subjectType: 'role', subjectId: 2 }), binding(2, 2, { subjectType: 'user', subjectId: 8 })]
  const evaluator = createPolicyEvaluator([p1, p2], b, actor)

  for (const action of ['view', 'export', 'delete', 'edit']) {
    const direct = accessDecision([p1, p2], b, actor, 'table', 5, action)
    const indexed = evaluator.decide('table', 5, action)
    assert.equal(indexed.allowed, direct.allowed)
    assert.equal(indexed.matched?.policyId, direct.matched?.policyId)
    assert.equal(indexed.trace.length, direct.trace.length)
  }
  assert.deepEqual(
    evaluator.sourcePoliciesOf('table', 5, evaluator.decide('table', 5, 'delete').matched).map(s => s.id),
    [2, 1]
  )
})
