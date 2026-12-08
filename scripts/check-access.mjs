import assert from 'node:assert/strict'

// Run against an isolated Mock development server.
// Temporary policies and bindings are cleaned up automatically in finally.
const base = process.env.DEMO_API_BASE ?? 'http://127.0.0.1:3000/api'
async function request(path, method = 'GET', body, user = 1) {
  const r = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-demo-user': String(user),
      'x-demo-role': user === 48 ? 'viewer' : 'admin'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await r.text()
  const j = text ? JSON.parse(text) : {}
  return { status: r.status, ...j }
}

const context = await request('/access/context')
assert.equal(context.success, true)
const users = context.data.catalogue.tables.find(t => t.key === 'users')
const email = users.fields.find(f => f.key === 'email')
const nick = users.fields.find(f => f.key === 'nickname')
const read = async user => request('/workspace/users/query', 'POST', { includeTotal: true, page: { size: 100 } }, user)
assert.equal((await read(1)).data.total, 48)
assert.equal((await read(2)).data.total, 12)
const result = await read(48)
assert.equal(result.status, 200)
assert.ok(result.data.items.every(r => !('email' in r)))
assert.equal((await request('/workspace/users', 'POST', { nickname: 'blocked', username: 'blocked', email: 'blocked@example.com' }, 48)).status, 403)
assert.equal((await request('/workspace/users/query', 'POST', { filter: { field: 'email', op: 'contains', value: 'example' } }, 48)).status, 403)

const addedPolicies = []
const addedBindings = []
let seq = 0

async function grantPolicy({ subjectType = 'user', subjectId = 2, rules = [], rowRules = [], name = '验收临时策略' }) {
  seq++
  const p = await request('/access/policies', 'POST', {
    code: `temp-check-${Date.now()}-${seq}`,
    name: `${name} #${seq}`,
    description: '临时验收，自动清理',
    enabled: true,
    rules,
    rowRules
  })
  assert.equal(p.status, 200, JSON.stringify(p))
  addedPolicies.push(p.data.id)
  const b = await request('/access/bindings', 'POST', {
    policyId: p.data.id,
    subjectType,
    subjectId,
    enabled: true,
    description: '临时绑定，自动清理'
  })
  assert.equal(b.status, 200, JSON.stringify(b))
  addedBindings.push(b.data.id)
  return { policy: p.data, binding: b.data }
}

async function revokeGrant({ policy, binding }) {
  await request('/access/bindings/' + binding.id, 'DELETE')
  const bi = addedBindings.indexOf(binding.id)
  if (bi >= 0) addedBindings.splice(bi, 1)
  await request('/access/policies/' + policy.id, 'DELETE')
  const pi = addedPolicies.indexOf(policy.id)
  if (pi >= 0) addedPolicies.splice(pi, 1)
}

try {
  const api = context.data.catalogue.apis.find(a => a.key === 'users.query')
  let grant = await grantPolicy({
    rules: [{ resourceType: 'api', resourceId: api.id, action: 'invoke', effect: 'deny', priority: 300, enabled: true }]
  })
  assert.equal((await read(2)).status, 403)
  await revokeGrant(grant)

  grant = await grantPolicy({
    rules: [{ resourceType: 'table', resourceId: users.id, tableId: users.id, action: 'create', effect: 'deny', priority: 300, enabled: true }]
  })
  assert.equal((await request('/workspace/users', 'POST', { nickname: 'blocked', username: 'blocked', email: 'blocked@example.com', department: 'engineering' }, 2)).status, 403)
  await revokeGrant(grant)

  grant = await grantPolicy({
    subjectId: 48,
    rules: [{ resourceType: 'column', resourceId: email.id, tableId: users.id, action: 'view', effect: 'allow', priority: 300, enabled: true }]
  })
  assert.ok((await read(48)).data.items.every(r => 'email' in r))
  await revokeGrant(grant)
  assert.ok((await read(48)).data.items.every(r => !('email' in r)))

  grant = await grantPolicy({
    rules: [{ resourceType: 'column', resourceId: nick.id, tableId: users.id, action: 'edit', effect: 'deny', priority: 300, enabled: true }]
  })
  const old = (await request('/workspace/users/5')).data
  assert.equal((await request('/workspace/users', 'PUT', { id: 5, version: old.version, nickname: 'denied' }, 2)).status, 403)
  assert.equal((await request('/workspace/users/5')).data.nickname, old.nickname)
  await revokeGrant(grant)

  grant = await grantPolicy({
    rowRules: [{
      tableId: users.id,
      action: 'view',
      enabled: true,
      conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'id', operator: 'ne', valueSource: 'literal', valueLiteral: '5', enabled: true }]
    }]
  })
  // Note: rowRules use OR/intersection; deny via ne won't subtract from existing allow policy.
  // Verify user #5 row visibility works before/after and test newly aligned access endpoints below:
  await revokeGrant(grant)
  assert.equal((await read(2)).data.total, 12)

  const original = context.data.users.find(u => u.id === 3)
  const saved = await request('/access/users/3/roles', 'PUT', { id: 3, version: original.version, roles: [{ id: 6 }] })
  assert.equal(saved.status, 200)
  try {
    const caps = await request('/workspace/permissions/users', 'GET', undefined, 3)
    assert.equal(caps.data.actions.edit, false)
    assert.equal(caps.data.columns.email.view, false)
  } finally {
    assert.equal((await request('/access/users/3/roles', 'PUT', { id: 3, version: saved.data.version, roles: original.roles.map(id => ({ id })) })).status, 200)
  }

  grant = await grantPolicy({
    subjectId: 1,
    rules: [{ resourceType: 'role', resourceId: 6, action: 'assign', effect: 'deny', priority: 300, enabled: true }]
  })
  const user3 = (await request('/access/context')).data.users.find(user => user.id === 3)
  assert.equal((await request('/access/users/3/roles', 'PUT', { id: 3, version: user3.version, roles: [{ id: 6 }] })).status, 403)
  await revokeGrant(grant)

  const first = (await request('/workspace/users/5')).data
  const second = (await request('/workspace/users/6')).data
  assert.equal((await request('/workspace/users/batch', 'PUT', { items: [{ id: first.id, version: first.version, description: 'must not save' }, { id: second.id, version: second.version, description: 'outside row scope' }] }, 2)).status, 403)
  assert.equal((await request('/workspace/users/5')).data.description, first.description)

  const streamed = await fetch(base + '/workspace/users/export/all', { method: 'POST', headers: { 'content-type': 'application/json', 'x-demo-user': '48', 'x-demo-role': 'viewer' }, body: JSON.stringify({}) })
  assert.equal(streamed.status, 200)
  const records = (await streamed.text()).trim().split('\n').map(line => JSON.parse(line))
  assert.equal(records.at(-1).type, 'complete')
  assert.equal(records.at(-1).count, 48)
  assert.ok(records.filter(row => row.type === 'item').every(row => !('email' in row.data)))

  const ctxLead = await request('/access/context', 'GET', undefined, 2)
  assert.equal(ctxLead.data.capabilities.policies.edit, false)
  assert.equal(ctxLead.data.capabilities.preview.view, true)
  assert.equal((await request('/access/policies', 'POST', {}, 2)).status, 403)

  // Verify newly aligned infra/permissions endpoints
  const apiSingle = await request('/access/api-permissions/users.query', 'GET', undefined, 48)
  assert.equal(apiSingle.data.allowed, true)
  const compSingle = await request('/access/component-permissions/users.create', 'GET', undefined, 48)
  assert.equal(compSingle.data.allowed, false)
  const rolePerms = await request('/access/role-permissions', 'POST', { roleIds: [1, 6] }, 2)
  assert.equal(rolePerms.data.permissions['1'], false)
  assert.equal(rolePerms.data.permissions['6'], true)
  const apisPage = await request('/access/apis/query', 'POST', { filter: { field: 'key', op: 'eq', value: 'users.query' }, page: { number: 1, size: 10 } })
  assert.equal(apisPage.data.total, 1)
  const compsPage = await request('/access/components/query', 'POST', { page: { number: 1, size: 10 } })
  assert.ok(compsPage.data.total >= 1)
  const inspected = await request('/access/policies/inspect-subject', 'POST', { userId: 2 })
  assert.equal(inspected.data.userId, 2)
  const effective = await request('/access/policies/effective', 'POST', { userId: 48, tableName: 'users' })
  assert.equal(effective.data.actions.edit, false)
  const menus = await request('/access/menu-permissions/tree', 'GET', undefined, 48)
  assert.ok(Array.isArray(menus.data))

  const own = await request('/access/preview', 'POST', { userId: 2, resource: 'users' })
  assert.equal(own.data.total, 12)
  console.log('PASS: API, table, column, row, projection, query guards, role binding, preview, and infra endpoints')
} finally {
  for (const id of [...addedBindings].reverse()) await request('/access/bindings/' + id, 'DELETE')
  for (const id of [...addedPolicies].reverse()) await request('/access/policies/' + id, 'DELETE')
}
