import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === './engine' && context.parentURL?.includes('/access/')) return nextResolve('./engine.ts', context)
  if (specifier === '../infra/local' && context.parentURL?.includes('/access/')) return nextResolve('../infra/local.ts', context)
  return nextResolve(specifier, context)
} })

const {
  buildLocalAccessPreview,
  buildLocalSubjectAccessDetail,
  createInfraAccessAdapter,
  queryLocalAccessPolicies,
  queryLocalAccessSubjects
} = await import('../../src/runtime/access/adapter.ts')

function createMockInfraClient() {
  const requests = []
  const client = {
    request: async (path, method = 'GET', body) => {
      requests.push({ path, method, body })
      if (path === '/tables/query' && method === 'POST') {
        assert.equal(body?.expand, undefined)
        const pageNo = body?.page?.number ?? 1
        if (pageNo === 1) {
          return {
            items: [{ id: 10, name: 'orders', label: 'Orders' }],
            pageInfo: { hasMore: true }
          }
        }
        return {
          items: [{ id: 11, name: 'customers', displayName: 'Customers' }],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/table-columns/query' && method === 'POST') {
        return {
          items: [{ id: 101, tableId: 10, columnKey: 'amount', label: 'Amount', dataType: 'number' }],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/policies/query' && method === 'POST') {
        assert.equal(body?.expand, undefined)
        return {
          items: [
            {
              id: 50,
              version: 3,
              code: 'ord-read',
              name: 'Order Reader',
              description: 'Read orders',
              enabled: true
            }
          ],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/policies/50' && method === 'GET') {
        return {
          id: 50,
          version: 3,
          code: 'ord-read',
          name: 'Order Reader',
          description: 'Read orders',
          enabled: true,
          rules: [
            { id: 1, resourceType: 'table', tableId: 10, resourceId: 10, action: 'view', effect: 'allow', priority: 100, enabled: true },
            { id: 2, resourceType: 'column', tableId: 10, resourceId: 101, action: 'view', effect: 'allow', priority: 100, enabled: true },
            { id: 3, resourceType: 'menu', resourceId: 30, action: 'view', effect: 'allow', priority: 100, enabled: true },
            { id: 4, resourceType: 'api', tableId: 10, resourceId: 20, action: 'invoke', effect: 'allow', priority: 100, enabled: true }
          ],
          rowRules: []
        }
      }
      if (path === '/policy-bindings/query' && method === 'POST') {
        return {
          items: [
            { id: 60, version: 1, policyId: 50, subjectType: 'role', subjectId: 2, includeChildren: false, enabled: true },
            { id: 61, version: 1, policyId: 50, subjectType: 'department', subjectId: 100, includeChildren: true, enabled: true }
          ],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/roles/query' && method === 'POST') {
        return {
          items: [
            { id: 2, version: 2, name: 'Operator', disabled: false, description: 'Ops' },
            { id: 3, version: 1, name: 'Legacy', disabled: true, description: 'Disabled role' }
          ],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/departments/query' && method === 'POST') {
        return {
          items: [
            { id: 100, version: 4, code: 'OPS', name: 'Operations', parentId: 0, leaderId: 1, disabled: false },
            { id: 101, version: 2, code: 'OPS-SUB', name: 'Sub Ops', parentId: 100, disabled: true }
          ],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/users/query' && method === 'POST') {
        return {
          items: [
            { id: 1, version: 5, username: 'alice', nickname: 'Alice', departmentId: 101, roleIds: [2], disabled: false },
            { id: 2, version: 1, username: 'bob', nickname: 'Bob', departmentId: 100, roleIds: [3], disabled: true }
          ],
          pageInfo: { hasMore: false }
        }
      }
      if (path === '/orders/query' && method === 'POST') {
        return { items: [{ id: 9001, amount: 88 }], total: 1 }
      }
      if (path === '/departments/100/roles' && method === 'PUT') {
        return { ok: true }
      }
      return {}
    },
    resource: (basePath, resourceName) => ({
      query: req => client.request(`${basePath}/query`, 'POST', req),
      metadata: async () => ({ fields: [] }),
      permissions: async () => ({
        resource: resourceName,
        controlled: true,
        rowControlled: false,
        actions: { view: true, create: true, edit: true, delete: false, export: false },
        columns: {}
      }),
      detail: async id => ({ id, version: 2, description: '' }),
      create: async payload => ({ id: 99, version: 1, ...payload }),
      update: async () => ({}),
      delete: async () => ({})
    }),
    system: () => ({
      me: async () => ({ id: 1, username: 'alice', nickname: 'Alice', departmentId: 101, roles: [{ id: 2, name: 'Operator' }] }),
      departmentRoles: async (deptId) => {
        if (deptId === 100) return { version: 7, roles: [{ roleId: 2, includeChildren: true }] }
        return { version: 2, roles: [] }
      }
    }),
    permissions: () => ({
      get: async resource => ({
        resource,
        controlled: true,
        rowControlled: false,
        actions: { view: true, create: true, edit: true, delete: false, export: false },
        columns: {}
      }),
      queryApis: async () => ({
        items: [{ id: 20, key: 'orders.query', label: 'Query Orders', method: 'POST', pattern: '/api/orders/query' }]
      }),
      queryComponents: async () => ({
        items: [{ id: 40, key: 'orders:export', name: 'Export', kind: 'button', pageKey: 'orders-page', tableId: 10 }]
      }),
      menuCatalogTree: async () => [
        { id: 30, parentId: 0, key: 'orders-page', type: 'menu', name: 'Orders Page', path: '/orders', sort: 1, children: [] }
      ]
    })
  }
  return { client, requests }
}

test('createInfraAccessAdapter normalizes infra DTOs, forwards department versions, and computes local previews', async () => {
  const { client, requests } = createMockInfraClient()
  const adapter = createInfraAccessAdapter(client)

  const ctx = await adapter.loadContext()
  assert.equal(ctx.roles.find(r => r.id === 3)?.status, 'inactive')
  assert.equal(ctx.departments.find(d => d.id === 101)?.status, 'inactive')
  assert.deepEqual(ctx.departments.find(d => d.id === 100)?.leaderIds, [1])
  assert.equal(ctx.departments.find(d => d.id === 100)?.owner, 'Alice')
  assert.equal(ctx.users.find(u => u.id === 2)?.status, 'disabled')
  assert.equal(ctx.catalogue.tables.length, 2)
  assert.equal(ctx.catalogue.tables[0]?.label, 'Orders')
  assert.equal(ctx.catalogue.tables[1]?.label, 'Customers')
  assert.equal(ctx.catalogue.tables[0]?.fields[0]?.key, 'amount')
  assert.equal(ctx.catalogue.tables[0]?.fields[0]?.label, 'Amount')
  assert.equal(ctx.policies[0]?.rules.length, 4)
  assert.deepEqual(ctx.catalogue.apis[0]?.tableIds, [10])
  assert.equal(ctx.catalogue.menus[0]?.name, 'Orders Page')
  assert.equal(ctx.departmentRoles[0]?.departmentId, 100)

  await adapter.updateDepartmentRoles(100, 0, [{ roleId: 2, includeChildren: true }])
  const putDeptRoles = requests.find(r => r.path === '/departments/100/roles' && r.method === 'PUT')
  assert.ok(putDeptRoles)
  assert.equal(putDeptRoles.body.version, 7)

  const detail = await adapter.fetchSubjectAccess('user', 1)
  assert.equal(detail.policies[0]?.policy.id, 50)
  assert.ok((detail.policies[0]?.viaUserRoles?.length ?? 0) + (detail.policies[0]?.viaDeptRoles?.length ?? 0) + (detail.policies[0]?.viaDeptDirect?.length ?? 0) >= 1)

  const preview = await adapter.fetchTargetPreview('user', 1, 'orders')
  assert.equal(preview.permission.actions.view, true)
  assert.equal(preview.items[0]?.id, 9001)
  assert.equal(preview.menus[0]?.allowed, true)
})

test('local access query and preview helpers paginate subjects, policies, and department inheritance', () => {
  const ctx = {
    identity: 'user:1',
    currentUser: { id: 1, username: 'alice', nickname: 'Alice', roles: ['Operator'] },
    capabilities: {
      policies: { view: true, create: true, edit: true, delete: false, export: false },
      bindings: { view: true, edit: true },
      preview: { view: true, impersonate: false }
    },
    catalogue: {
      tables: [{ id: 10, key: 'orders', label: 'Orders', fields: [{ id: 101, key: 'amount', label: 'Amount', type: 'number' }] }],
      apis: [{ id: 20, key: 'orders.query', label: 'Query Orders', method: 'POST', pattern: '/api/orders/query', tableId: 10, tableIds: [10] }],
      menus: [{ id: 30, parentId: 0, key: 'orders-page', type: 'menu', name: 'Orders Page', path: '/orders', sort: 1, enabled: true }],
      menuTree: [{ id: 30, parentId: 0, key: 'orders-page', type: 'menu', name: 'Orders Page', path: '/orders', sort: 1, enabled: true, children: [] }],
      components: []
    },
    policies: [
      {
        id: 50,
        version: 1,
        code: 'ord-read',
        name: 'Order Reader',
        description: '',
        enabled: true,
        rules: [
          { id: 1, resourceType: 'table', tableId: 10, resourceId: 10, action: 'view', effect: 'allow', priority: 100, enabled: true },
          { id: 4, resourceType: 'api', tableId: 10, resourceId: 20, action: 'invoke', effect: 'allow', priority: 100, enabled: true }
        ],
        rowRules: []
      }
    ],
    bindings: [
      { id: 61, version: 1, policyId: 50, subjectType: 'department', subjectId: 100, includeChildren: true, enabled: true, description: '' }
    ],
    roles: [{ id: 2, version: 1, name: 'Operator', status: 'active', description: '' }],
    departments: [
      { id: 100, code: 'OPS', name: 'Operations', parentId: 0, owner: 'Alice', leaderIds: [1], sort: 1, status: 'active' },
      { id: 101, code: 'OPS-SUB', name: 'Sub Ops', parentId: 100, owner: 'Alice', leaderIds: [], sort: 2, status: 'active' }
    ],
    departmentRoles: [],
    users: [{ id: 1, version: 1, nickname: 'Alice', username: 'alice', email: '', phone: '', status: 'active', departmentId: 101, department: 'Sub Ops', roles: [2], roleNames: ['Operator'] }],
    canGrantAnySubject: true
  }

  const usersPage = queryLocalAccessSubjects(ctx, { subjectType: 'user', q: 'ali', page: 1, pageSize: 10 })
  assert.equal(usersPage.total, 1)
  assert.equal(usersPage.items[0]?.description, 'Sub Ops')
  assert.equal(usersPage.items[0]?.canGrant, true)

  const policyPage = queryLocalAccessPolicies(ctx, { subjectType: 'department', subjectId: 101, onlyDirect: false, page: 1, size: 10 })
  assert.equal(policyPage.total, 1)

  const detail = buildLocalSubjectAccessDetail(ctx, 'department', 101)
  assert.equal(detail.policies[0]?.viaAncestors?.[0]?.deptId, 100)
  assert.equal(detail.policies[0]?.viaAncestors?.[0]?.includeChildren, true)

  const preview = buildLocalAccessPreview(ctx, 'policy', 50, 'orders')
  assert.equal(preview.permission.actions.view, true)
})
