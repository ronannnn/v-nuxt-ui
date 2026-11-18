import assert from 'node:assert/strict'
import test from 'node:test'
import { accessDecision, accessRowFilter, conditionFilter } from '../../playground/shared/access.ts'

const actor = { id: 8, roles: [2, 3] }
const table = { id: 1, key: 'users', label: '用户', fields: [{ id: 1001, key: 'id', label: 'ID', type: 'integer' }, { id: 1002, key: 'department', label: '部门', type: 'string' }] }
const policy = (id, extra = {}) => ({ id, version: 1, name: 'test', subjectType: 'role', subjectId: 2, resourceType: 'table', resourceId: 1, action: 'view', effect: 'allow', priority: 0, enabled: true, description: '', conditions: [], ...extra })
const condition = (extra = {}) => ({ groupNo: 1, joinType: 'and', fieldKey: 'id', operator: 'eq', valueSource: 'literal', valueLiteral: '5', enabled: true, ...extra })

test('higher priority user allow can override a lower priority role deny', () => {
  const result = accessDecision([policy(1, { effect: 'deny', priority: 100 }), policy(2, { subjectType: 'user', subjectId: 8, priority: 200 })], actor, 'table', 1, 'view')
  assert.equal(result.allowed, true)
  assert.equal(result.trace[0].id, 2)
})

test('equal priority denies win, disabled or unrelated subjects do not match', () => {
  const policies = [policy(1), policy(2, { subjectId: 3, effect: 'deny' }), policy(3, { subjectType: 'user', subjectId: 99, priority: 900 }), policy(4, { enabled: false, priority: 999 })]
  const result = accessDecision(policies, actor, 'table', 1, 'view')
  assert.equal(result.allowed, false)
  assert.deepEqual(result.trace.map(p => p.id), [2, 1])
  assert.equal(accessDecision(policies, actor, 'table', 2, 'view').allowed, false)
})

test('role assignment checks use an exact role ID', () => {
  const policies = [policy(1, { resourceType: 'role', resourceId: 4, action: 'assign' })]
  assert.equal(accessDecision(policies, actor, 'role', 4, 'assign').allowed, true)
  assert.equal(accessDecision(policies, actor, 'role', 5, 'assign').allowed, false)
})

test('row scope subtracts denies regardless of their lower priority', () => {
  const policies = [policy(1, { resourceType: 'row', tableId: 1, priority: 999, conditions: [condition({ fieldKey: 'department', valueLiteral: 'engineering' })] }), policy(2, { resourceType: 'row', tableId: 1, effect: 'deny', priority: 0, conditions: [condition()] })]
  assert.deepEqual(accessRowFilter(policies, actor, table, 'view'), { and: [{ field: 'department', op: 'eq', value: 'engineering' }, { not: { field: 'id', op: 'eq', value: 5 } }] })
  assert.equal(accessRowFilter(policies, actor, table, 'edit'), undefined)
})

test('row context uses the evaluated actor and preserves numeric literal types', () => {
  assert.deepEqual(conditionFilter(condition({ valueSource: 'ctx', valueExpr: 'ctx.userId', valueLiteral: '999' }), actor, table), { field: 'id', op: 'eq', value: 8 })
  assert.deepEqual(conditionFilter(condition({ operator: 'in', valueLiteral: '1, 5' }), actor, table), { field: 'id', op: 'in', value: [1, 5] })
  assert.deepEqual(conditionFilter(condition({ operator: 'is_null' }), actor, table), { field: 'id', op: 'is_null' })
})

test('row policies with no allow produce an empty scope rather than broadening access', () => {
  const scope = accessRowFilter([policy(1, { resourceType: 'row', tableId: 1, effect: 'deny', conditions: [condition()] })], actor, table, 'view')
  assert.deepEqual(scope.and[0], { field: 'id', op: 'in', value: [] })
})

test('row conditions preserve backend AND precedence and AND across numbered groups', () => {
  const policies = [policy(1, { resourceType: 'row', tableId: 1, conditions: [
    condition({ valueLiteral: '1' }),
    condition({ joinType: 'or', valueLiteral: '2' }),
    condition({ joinType: 'and', valueLiteral: '3' }),
    condition({ groupNo: 2, fieldKey: 'department', valueLiteral: 'engineering' })
  ] })]
  assert.deepEqual(accessRowFilter(policies, actor, table, 'view'), { and: [
    { or: [{ field: 'id', op: 'eq', value: 1 }, { and: [{ field: 'id', op: 'eq', value: 2 }, { field: 'id', op: 'eq', value: 3 }] }] },
    { field: 'department', op: 'eq', value: 'engineering' }
  ] })
})
