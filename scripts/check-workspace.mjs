import assert from 'node:assert/strict'

const root = process.env.V_NUXT_UI_BASE_URL ?? 'http://127.0.0.1:3000'
let checked = 0
async function request(path, method = 'GET', body, role = 'admin') {
  const response = await fetch(`${root}/api/workspace${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Demo-Role': role },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return {
    response,
    data: response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : await response.text()
  }
}
const resources = [
  'users',
  'roles',
  'departments',
  'policies',
  'audit',
  'orders'
]
for (const resource of resources) {
  const { data } = await request(`/${resource}/query-metadata`)
  assert.equal(data.success, true)
  assert.deepEqual(data.data.paginationModes, ['offset'])
  const result = await request(`/${resource}/query`, 'POST', {
    page: { number: 1, size: 2 },
    includeTotal: true
  })
  assert.equal(result.data.success, true)
  assert.ok(result.data.data.items.length <= 2)
  assert.ok(result.data.data.total > 0)
  checked++
}
const dateBounds = { start: '2026-11-05T16:00:00.000Z', end: '2026-11-06T16:00:00.000Z', includeEnd: false }
const allUsers = await request('/users/query', 'POST', { page: { number: 1, size: 500 } })
const usersInDay = await request('/users/query', 'POST', {
  filter: { field: 'createdAt', op: 'between', value: dateBounds },
  page: { number: 1, size: 500 }
})
const expectedUsers = allUsers.data.data.items.filter(({ createdAt }) =>
  Date.parse(createdAt) >= Date.parse(dateBounds.start) && Date.parse(createdAt) < Date.parse(dateBounds.end)
)
assert.deepEqual(usersInDay.data.data.items.map(({ id }) => id), expectedUsers.map(({ id }) => id))
checked++
const input = {
  title: 'Contract verification',
  customer: 'Mock customer',
  amount: 100,
  quantity: 1,
  region: 'east',
  status: 'active',
  description: ''
}
const created = await request('/orders', 'POST', input)
assert.equal(created.data.success, true)
const receipt = created.data.data
try {
  const updated = await request('/orders', 'PUT', {
    ...receipt,
    amount: 0,
    quantity: 0,
    description: ''
  })
  assert.equal(updated.data.data.version, 2)
  const detail = await request(`/orders/${receipt.id}`)
  assert.equal(detail.data.data.amount, 0)
  assert.equal(detail.data.data.quantity, 0)
  const stale = await request('/orders', 'PUT', { ...receipt, amount: 999 })
  assert.equal(stale.response.status, 409)
  assert.equal(stale.data.error.reason, 'resource.version_conflict')
  checked++
  const denied = await request('/orders', 'POST', input, 'viewer')
  assert.equal(denied.response.status, 403)
  const grants = await request(
    '/permissions/orders',
    'GET',
    undefined,
    'viewer'
  )
  assert.equal(grants.data.data.actions.edit, false)
  checked++
  const nullInput = await request('/orders', 'PUT', {
    id: receipt.id,
    version: 2,
    quantity: null
  })
  assert.equal(nullInput.response.status, 422)
  assert.equal(nullInput.data.error.reason, 'request.null_not_allowed')
  const rowHistory = await request('/row-records/history', 'POST', {
    tableName: 'orders',
    rowId: receipt.id,
    page: { mode: 'offset', number: 1, size: 10 }
  })
  assert.equal(rowHistory.data.success, true)
  assert.ok(rowHistory.data.data.items.length >= 2)
  assert.equal(rowHistory.data.data.items[0].operation, 'update')
  assert.equal(rowHistory.data.data.items[0].changes.amount.before, 100)
  assert.equal(rowHistory.data.data.items[0].changes.amount.after, 0)
  checked++
  const filtered = await request('/orders/query', 'POST', {
    filter: {
      and: [
        { field: 'id', op: 'eq', value: receipt.id },
        { field: 'amount', op: 'between', value: { start: 0, end: 0 } }
      ]
    },
    includeTotal: true
  })
  assert.equal(filtered.data.data.total, 1)
  checked++
  const batch = await request('/orders/batch', 'PUT', {
    items: [
      { id: receipt.id, version: 2, amount: 50 },
      { id: receipt.id, version: 1, amount: 100 }
    ]
  })
  assert.equal(batch.response.status, 409)
  assert.equal((await request(`/orders/${receipt.id}`)).data.data.amount, 0)
  checked++
  const exportResult = await request('/orders/export/all', 'POST', {
    filter: { field: 'id', op: 'eq', value: receipt.id }
  })
  assert.match(
    exportResult.response.headers.get('content-type'),
    /application\/x-ndjson/
  )
  const events = exportResult.data.trim().split('\n').map(JSON.parse)
  assert.equal(events.at(-1).type, 'complete')
  assert.equal(events.at(-1).count, 1)
  checked++
  const auditDenied = await request('/audit', 'POST', {})
  assert.equal(auditDenied.response.status, 403)
  const invalid = await request('/orders/query', 'POST', {
    fields: ['secret']
  })
  // Field access is checked before query validation; unknown fields grant no access.
  assert.equal(invalid.response.status, 403)
  assert.equal(invalid.data.error.reason, 'permission.denied')
  checked++
} finally {
  await request(`/orders/${receipt.id}`, 'DELETE')
}
console.log(`Workspace contract checks passed: ${checked} scenarios`)
