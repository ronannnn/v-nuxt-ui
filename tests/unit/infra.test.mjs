import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createInfraClient,
  consumeInfraExport,
  InfraError
} from '../../src/runtime/infra/client.ts'
import {
  createDirtyPatch,
  validateQuery,
  rowsToCSV
} from '../../src/runtime/infra/query.ts'
import {
  createLocalQuerySource,
  matchesFilter
} from '../../src/runtime/infra/local.ts'

const ok = data =>
  Response.json({ success: true, code: 0, showType: 0, data })
const failure = (status, reason) =>
  Response.json(
    {
      success: false,
      error: {
        kind: status === 401 ? 'unauthenticated' : 'conflict',
        reason,
        message: reason,
        fields: [{ field: 'items[0].email', message: 'Invalid' }]
      },
      requestId: 'test-request',
      showType: 4
    },
    { status }
  )
const stream = chunks =>
  new ReadableStream({
    start(controller) {
      chunks.forEach(chunk => controller.enqueue(chunk))
      controller.close()
    }
  })

test('infra keeps business failures and HTTP status, fields and request id', async () => {
  const client = createInfraClient({
    fetch: async () => failure(409, 'resource.version_conflict')
  })
  await assert.rejects(
    client.request('/users'),
    error =>
      error instanceof InfraError
      && error.status === 409
      && error.reason === 'resource.version_conflict'
      && error.fields[0].field === 'items[0].email'
      && error.requestId === 'test-request'
  )
  await assert.rejects(
    createInfraClient({
      fetch: async () => failure(200, 'permission.denied')
    }).request('/users'),
    InfraError
  )
  await assert.rejects(
    createInfraClient({
      fetch: async () =>
        new Response('<html>gateway error</html>', { status: 502 })
    }).request('/users'),
    /Unexpected response/
  )
})

test('concurrent token rejections rotate once, replay once, and do not retry business conflicts', async () => {
  let pair = { accessToken: 'old', refreshToken: 'refresh-old' }
  let refreshes = 0
  let conflicts = 0
  const fetcher = async (url, init) => {
    if (url.endsWith('/auth/refresh')) {
      refreshes++
      await new Promise(resolve => setTimeout(resolve, 10))
      return ok({ accessToken: 'new', refreshToken: 'refresh-new' })
    }
    if (url.endsWith('/conflict')) {
      conflicts++
      return failure(409, 'resource.version_conflict')
    }
    return init.headers.get('authorization') === 'Bearer old'
      ? failure(401, 'auth.access_token_invalid')
      : ok({ name: 'Alice' })
  }
  const client = createInfraClient({
    fetch: fetcher,
    session: {
      get: () => pair,
      set: (next) => {
        pair = next
      }
    }
  })
  const [first, second] = await Promise.all([
    client.request('/users'),
    client.request('/users')
  ])
  assert.equal(first.name, 'Alice')
  assert.deepEqual(first, second)
  assert.equal(refreshes, 1)
  assert.equal(pair.refreshToken, 'refresh-new')
  await assert.rejects(client.request('/conflict', 'PUT', {}), InfraError)
  assert.equal(conflicts, 1)
})

test('refresh dependency failure preserves session; invalid refresh clears it', async () => {
  for (const status of [503, 401]) {
    let pair = { accessToken: 'old', refreshToken: 'refresh' }
    const client = createInfraClient({
      fetch: async url =>
        url.endsWith('/auth/refresh')
          ? failure(
              status,
              status === 401 ? 'auth.refresh_token_invalid' : 'db.unavailable'
            )
          : failure(401, 'auth.access_token_invalid'),
      session: {
        get: () => pair,
        set: (next) => {
          pair = next
        }
      }
    })
    await assert.rejects(client.request('/users'), InfraError)
    assert.equal(pair === null, status === 401)
  }
})

test('logout during a refresh cannot restore the old identity', async () => {
  let pair = { accessToken: 'old', refreshToken: 'refresh' }
  let release
  const blocked = new Promise((resolve) => {
    release = resolve
  })
  const client = createInfraClient({
    fetch: async (url) => {
      if (url.endsWith('/auth/refresh')) {
        await blocked
        return ok({ accessToken: 'new', refreshToken: 'new-refresh' })
      }
      return failure(401, 'auth.access_token_invalid')
    },
    session: {
      get: () => pair,
      set: (next) => {
        pair = next
      }
    }
  })
  const pending = client.request('/users')
  await new Promise(resolve => setTimeout(resolve, 0))
  pair = null
  release()
  await assert.rejects(pending, InfraError)
  assert.equal(pair, null)
})

test('resource routes remain explicit and writes preserve presence', async () => {
  let captured
  const client = createInfraClient({
    baseURL: '/custom',
    fetch: async (url, init) => {
      captured = { url, body: init.body }
      return ok({ id: 7, version: 3 })
    }
  })
  const resource = client.resource('/members', 'company_users')
  await resource.update({
    id: 7,
    version: 2,
    enabled: false,
    amount: 0,
    notes: null
  })
  assert.equal(captured.url, '/custom/members')
  assert.deepEqual(JSON.parse(captured.body), {
    id: 7,
    version: 2,
    enabled: false,
    amount: 0,
    notes: null
  })
  assert.throws(
    () => resource.update({ id: 7, version: 0 }),
    /positive id and version/
  )
  await resource.permissions()
  assert.equal(captured.url, '/custom/permissions/company_users')
})

test('NDJSON export handles split UTF-8, split lines and requires complete', async () => {
  const bytes = new TextEncoder().encode(
    '{"type":"item","data":{"name":"你好"}}\n{"type":"complete","count":1}\n'
  )
  const rows = []
  const count = await consumeInfraExport(
    stream([...bytes].map(b => new Uint8Array([b]))),
    row => rows.push(row)
  )
  assert.equal(count, 1)
  assert.equal(rows[0].name, '你好')
  await assert.rejects(
    consumeInfraExport(
      stream([new TextEncoder().encode('{"type":"item","data":1}\n')]),
      () => {}
    ),
    /before completion/
  )
  await assert.rejects(
    consumeInfraExport(
      stream([
        new TextEncoder().encode(
          '{"type":"error","message":"Revoked","count":0}\n'
        )
      ]),
      () => {}
    ),
    /Revoked/
  )
  await assert.rejects(
    consumeInfraExport(
      stream([new TextEncoder().encode('{"type":"complete","count":3}\n')]),
      () => {}
    ),
    /Invalid export event/
  )
})

test('dirty patch preserves intentional empty values and never leaks read-only fields', () => {
  assert.deepEqual(
    createDirtyPatch(
      { id: 1, enabled: true, count: 8, notes: 'old', name: 'same' },
      { id: 99, enabled: false, count: 0, notes: null, name: 'same' },
      ['enabled', 'count', 'notes', 'name']
    ),
    { enabled: false, count: 0, notes: null }
  )
})

test('metadata rejects denied filters, unknown fields and unsupported pagination', () => {
  const metadata = {
    fields: [
      {
        key: 'name',
        readable: true,
        sortable: true,
        filterable: true,
        operators: ['contains', 'is_null']
      },
      {
        key: 'salary',
        readable: false,
        sortable: false,
        filterable: false,
        operators: []
      }
    ],
    paginationModes: ['offset'],
    maxPageSize: 50,
    relations: []
  }
  assert.doesNotThrow(() =>
    validateQuery({ filter: { field: 'name', op: 'is_null' } }, metadata)
  )
  for (const query of [
    { fields: ['salary'] },
    { fields: [] },
    { sort: [{ field: 'salary', direction: 'asc' }] },
    { filter: { field: 'name', op: 'eq', value: 'x' } },
    { filter: { field: 'name', op: 'is_null', value: null } },
    { filter: { and: [] } },
    { page: { mode: 'cursor', size: 20 } },
    { page: { size: 100 } }
  ])
    assert.throws(() => validateQuery(query, metadata))
})

test('CSV quotes values and neutralizes spreadsheet formulas', () => {
  const csv = rowsToCSV(
    [{ name: '=SUM(A1)', note: 'a,"b"\nc', zero: 0, flag: false }],
    ['name', 'note', 'zero', 'flag']
  )
  assert.match(csv, /'=SUM/)
  assert.match(csv, /a,""b""/)
  assert.match(csv, /"0","false"/)
})

test('views, audit, permissions and system domain clients target the canonical infra routes', async () => {
  const calls = []
  const client = createInfraClient({
    baseURL: '/api/v1',
    fetch: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined })
      return ok({ id: 1, version: 1, items: [], pageInfo: { hasMore: false, size: 10 } })
    }
  })
  await client.views().list('orders', { after: 5, size: 20 })
  await client.views().detail(9, 'orders')
  await client.views().delete(9, { resource: 'orders', version: 2 })
  await client.views().mergedColumns('orders')
  await client.views().saveColumnOverrides({ resource: 'orders', configs: [] })
  await client.audit().rowHistory({ tableName: 'orders', rowId: 42, page: { mode: 'offset', number: 1, size: 10 } })
  await client.permissions().api('orders.query')
  await client.permissions().apis({ keys: ['orders.query', 'policies.query'] })
  await client.permissions().evaluateTable({ userId: 1, tableName: 'orders', action: 'view' })
  await client.permissions().effectiveTable({ userId: 1, tableName: 'orders' })
  await client.system().changePassword({ oldPassword: 'old', newPassword: 'new' })
  await client.system().resetPassword(7)
  await client.system().me()
  await client.permissions().component('users.create')
  await client.permissions().components({ keys: ['users.create', 'users.export'] })
  await client.permissions().evaluateComponent({ userId: 2, key: 'users.create' })
  await client.permissions().evaluateComponents({ userId: 2, keys: ['users.create'] })
  await client.permissions().inspectSubject({ userId: 2 })
  await client.permissions().menuTree()
  await client.permissions().menuCatalogTree()
  await client.permissions().evaluateMenuTree({ userId: 2 })
  await client.system().departmentRoles(10)
  await client.system().updateDepartmentRoles(10, [{ roleId: 3, includeChildren: true }])
  await client.resource('policy-bindings').query({ page: { mode: 'offset', number: 1, size: 10 } })

  assert.equal(calls[0].url, '/api/v1/query-views/?resource=orders&after=5&size=20')
  assert.equal(calls[1].url, '/api/v1/query-views/9?resource=orders')
  assert.equal(calls[2].url, '/api/v1/query-views/9')
  assert.equal(calls[2].method, 'DELETE')
  assert.deepEqual(calls[2].body, { resource: 'orders', version: 2 })
  assert.equal(calls[3].url, '/api/v1/column-metas/merged?resource=orders')
  assert.equal(calls[4].url, '/api/v1/column-metas/user-overrides')
  assert.equal(calls[4].method, 'POST')
  assert.equal(calls[5].url, '/api/v1/row-records/history')
  assert.equal(calls[5].method, 'POST')
  assert.equal(calls[6].url, '/api/v1/api-permissions/orders.query')
  assert.equal(calls[7].url, '/api/v1/api-permissions')
  assert.equal(calls[7].method, 'POST')
  assert.deepEqual(calls[7].body, { keys: ['orders.query', 'policies.query'] })
  assert.equal(calls[8].url, '/api/v1/policies/evaluate/table')
  assert.equal(calls[9].url, '/api/v1/policies/effective')
  assert.equal(calls[10].url, '/api/v1/users/pwd/change')
  assert.equal(calls[10].method, 'PUT')
  assert.equal(calls[11].url, '/api/v1/users/pwd/reset/7')
  assert.equal(calls[11].method, 'PUT')
  assert.equal(calls[12].url, '/api/v1/auth/me')
  assert.equal(calls[13].url, '/api/v1/component-permissions/users.create')
  assert.equal(calls[14].url, '/api/v1/component-permissions')
  assert.equal(calls[14].method, 'POST')
  assert.deepEqual(calls[14].body, { keys: ['users.create', 'users.export'] })
  assert.equal(calls[15].url, '/api/v1/policies/evaluate/component')
  assert.equal(calls[16].url, '/api/v1/policies/evaluate/components')
  assert.equal(calls[17].url, '/api/v1/policies/inspect-subject')
  assert.equal(calls[18].url, '/api/v1/menu-permissions/tree')
  assert.equal(calls[18].method, 'GET')
  assert.equal(calls[19].url, '/api/v1/menu-resources/tree')
  assert.equal(calls[19].method, 'GET')
  assert.equal(calls[20].url, '/api/v1/policies/evaluate/menu-tree')
  assert.equal(calls[20].method, 'POST')
  assert.equal(calls[21].url, '/api/v1/departments/10/roles')
  assert.equal(calls[21].method, 'GET')
  assert.equal(calls[22].url, '/api/v1/departments/10/roles')
  assert.equal(calls[22].method, 'PUT')
  assert.deepEqual(calls[22].body, { roles: [{ roleId: 3, includeChildren: true }] })
  assert.equal(calls[23].url, '/api/v1/policy-bindings/query')
  assert.equal(calls[23].method, 'POST')
})

test('matchesFilter evaluates composite filters, range bounds, arrays and custom normalizers', () => {
  const row = {
    name: 'Platform Core',
    age: 12,
    tags: ['alpha', 'beta'],
    createdAt: '2026-11-06T08:00:00.000Z',
    note: null
  }
  assert.equal(matchesFilter(row, { and: [{ field: 'name', op: 'contains', value: 'core' }, { field: 'tags', op: 'contains_any', value: ['beta', 'gamma'] }] }), true)
  assert.equal(matchesFilter(row, { field: 'tags', op: 'contains_all', value: ['alpha', 'gamma'] }), false)
  assert.equal(matchesFilter(row, { field: 'note', op: 'is_null' }), true)
  assert.equal(matchesFilter(row, { field: 'age', op: 'between', value: { start: 10, end: 12, includeEnd: false } }), false)
  assert.equal(matchesFilter(row, {
    field: 'createdAt',
    op: 'between',
    value: { start: '2026-11-06T00:00:00.000Z', end: '2026-11-07T00:00:00.000Z', includeEnd: false }
  }, {
    normalizeValue: (field, value) => field === 'createdAt' && typeof value === 'string' ? Date.parse(value) : value
  }), true)
  assert.equal(matchesFilter(row, { relation: 'users', exists: true }, { onUnsupportedRelation: () => false }), false)
  assert.equal(matchesFilter(row, { field: 'name', op: 'unknown_op' }, { onUnsupportedOperator: () => false }), false)
})

test('createLocalQuerySource filters, sorts with nulls, paginates and merges permissions', async () => {
  const source = createLocalQuerySource({
    resource: 'items',
    rows: [
      { id: 1, name: 'Beta', rank: 2 },
      { id: 2, name: 'Alpha', rank: null },
      { id: 3, name: 'Gamma', rank: 1 },
      { id: 4, name: 'Delta', rank: 3 }
    ],
    fields: [
      { key: 'name', type: 'string', nullable: false, operators: ['contains'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
      { key: 'rank', type: 'number', nullable: true, operators: ['gte'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false }
    ],
    permissions: { actions: { view: true, create: true } }
  })
  const sorted = await source.query({
    sort: [{ field: 'rank', direction: 'asc' }],
    page: { mode: 'offset', number: 1, size: 2 }
  })
  assert.deepEqual(sorted.items.map(item => item.id), [2, 3])
  assert.equal(sorted.total, 4)
  assert.equal(sorted.pageInfo.hasMore, true)
  const filtered = await source.query({
    filter: { field: 'name', op: 'contains', value: 'a' }
  })
  assert.equal(filtered.total, 4)
  const meta = await source.metadata()
  assert.deepEqual(meta.paginationModes, ['offset'])
  const perms = await source.permissions()
  assert.equal(perms.actions.create, true)
  assert.equal(perms.columns.name.filter, true)
})
