import assert from 'node:assert/strict'
// Run against an isolated Mock development server
// Temporary policies are cleaned up.
const base = process.env.DEMO_API_BASE ?? 'http://127.0.0.1:3001/api'
async function request(path, method = 'GET', body, user = 1) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-demo-user': String(user), 'x-demo-role': 'admin' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const j = await r.json()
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
let result = await read(48)
assert.equal(result.status, 200)
assert.ok(result.data.items.every(r => !('email' in r)))
assert.equal((await request('/workspace/users', 'POST', { nickname: 'blocked', username: 'blocked', email: 'blocked@example.com' }, 48)).status, 403)
assert.equal((await request('/workspace/users/query', 'POST', { filter: { field: 'email', op: 'contains', value: 'example' } }, 48)).status, 403)
const added = []
async function policy(p) {
  const r = await request('/access/policies', 'POST', { name: '验收临时策略', subjectType: 'user', subjectId: 2, resourceType: 'table', resourceId: users.id, tableId: users.id, action: 'view', effect: 'deny', priority: 300, enabled: true, description: '临时验收，自动清理', conditions: [], ...p })
  assert.equal(r.status, 200, JSON.stringify(r))
  added.push(r.data.id)
  return r.data
}
try {
  const api = context.data.catalogue.apis.find(a => a.key === 'users.query')
  let p = await policy({ resourceType: 'api', resourceId: api.id, action: 'invoke' })
  assert.equal((await read(2)).status, 403)
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  p = await policy({ action: 'create' })
  assert.equal((await request('/workspace/users', 'POST', { nickname: 'blocked', username: 'blocked', email: 'blocked@example.com', department: 'engineering' }, 2)).status, 403)
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  p = await policy({ subjectId: 48, resourceType: 'column', resourceId: email.id, action: 'view', effect: 'allow' })
  assert.ok((await read(48)).data.items.every(r => 'email' in r))
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  assert.ok((await read(48)).data.items.every(r => !('email' in r)))
  p = await policy({ resourceType: 'column', resourceId: nick.id, action: 'edit' })
  const old = (await request('/workspace/users/5')).data
  assert.equal((await request('/workspace/users', 'PUT', { id: 5, version: old.version, nickname: 'denied' }, 2)).status, 403)
  assert.equal((await request('/workspace/users/5')).data.nickname, old.nickname)
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  p = await policy({ resourceType: 'row', resourceId: undefined, action: 'view', conditions: [{ groupNo: 1, joinType: 'and', fieldKey: 'id', operator: 'eq', valueSource: 'literal', valueLiteral: '5', enabled: true }] })
  assert.equal((await read(2)).data.total, 11)
  assert.equal((await request('/workspace/users/5', 'GET', undefined, 2)).status, 403)
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  assert.equal((await read(2)).data.total, 12)
  let original = context.data.users.find(u => u.id === 3)
  let saved = await request('/access/users/3/roles', 'PUT', { id: 3, version: original.version, roles: [{ id: 6 }] })
  assert.equal(saved.status, 200)
  try {
    const caps = await request('/workspace/permissions/users', 'GET', undefined, 3)
    assert.equal(caps.data.actions.edit, false)
    assert.equal(caps.data.columns.email.view, false)
  } finally {
    assert.equal((await request('/access/users/3/roles', 'PUT', { id: 3, version: saved.data.version, roles: original.roles.map(id => ({ id })) })).status, 200)
  }
  p = await policy({ subjectId: 1, resourceType: 'role', resourceId: 6, tableId: undefined, action: 'assign' })
  const user3 = (await request('/access/context')).data.users.find(user => user.id === 3)
  assert.equal((await request('/access/users/3/roles', 'PUT', { id: 3, version: user3.version, roles: [{ id: 6 }] })).status, 403)
  await request('/access/policies/' + p.id, 'DELETE')
  added.splice(added.indexOf(p.id), 1)
  const first = (await request('/workspace/users/5')).data
  const second = (await request('/workspace/users/6')).data
  assert.equal((await request('/workspace/users/batch', 'PUT', { items: [{ id: first.id, version: first.version, description: 'must not save' }, { id: second.id, version: second.version, description: 'outside row scope' }] }, 2)).status, 403)
  assert.equal((await request('/workspace/users/5')).data.description, first.description)
  const streamed = await fetch(base + '/workspace/users/export/all', { method: 'POST', headers: { 'content-type': 'application/json', 'x-demo-user': '48' }, body: JSON.stringify({}) })
  assert.equal(streamed.status, 200)
  const records = (await streamed.text()).trim().split('\n').map(line => JSON.parse(line))
  assert.equal(records.at(-1).type, 'complete')
  assert.equal(records.at(-1).count, 48)
  assert.ok(records.filter(row => row.type === 'item').every(row => !('email' in row.data)))
  const createdRole = await request('/workspace/roles', 'POST', { name: '角色绑定验收', description: 'temporary access check', status: 'active' })
  assert.equal(createdRole.status, 200)
  const created = await request('/workspace/users', 'POST', { nickname: '绑定验收', username: 'access-check-user', email: 'access-check@example.com', department: 'engineering', status: 'active', description: 'temporary access check' })
  assert.equal(created.status, 200)
  try {
    const freshContext = (await request('/access/context')).data
    assert.deepEqual(freshContext.users.find(user => user.id === created.data.id).roles, [])
    assert.equal(freshContext.assignableRoles.includes(createdRole.data.id), false)
    assert.equal((await request(`/access/users/${created.data.id}/roles`, 'PUT', { id: created.data.id, version: created.data.version, roles: [{ id: createdRole.data.id }] })).status, 403)
    const assignment = await policy({ subjectType: 'role', subjectId: 1, resourceType: 'role', resourceId: createdRole.data.id, tableId: undefined, action: 'assign', effect: 'allow' })
    assert.equal((await request('/access/context')).data.assignableRoles.includes(createdRole.data.id), true)
    const assigned = await request(`/access/users/${created.data.id}/roles`, 'PUT', { id: created.data.id, version: created.data.version, roles: [{ id: 6 }, { id: createdRole.data.id }] })
    assert.equal(assigned.status, 200)
    assert.equal((await request('/workspace/permissions/users', 'GET', undefined, created.data.id)).data.actions.edit, false)
    await request('/access/policies/' + assignment.id, 'DELETE')
    added.splice(added.indexOf(assignment.id), 1)
  } finally {
    assert.equal((await request(`/workspace/users/${created.data.id}`, 'DELETE')).status, 200)
    assert.equal((await request(`/workspace/roles/${createdRole.data.id}`, 'DELETE')).status, 200)
  }
  assert.equal((await request('/access/context', 'GET', undefined, 2)).status, 403)
  const own = await request('/access/preview', 'POST', { userId: 2, resource: 'users' })
  assert.equal(own.data.total, 12)
  console.log('PASS: API, table, column, row, projection, query guards, role binding, preview, and cleanup')
} finally {
  for (const id of added) await request('/access/policies/' + id, 'DELETE')
}
