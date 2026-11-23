import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { effectScope } from 'vue'

// Resolve the source's bundler-style import when running directly under Node.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === './query' && context.parentURL?.includes('/infra/')) return nextResolve('./query.ts', context)
  if (specifier === './client' && context.parentURL?.includes('/infra/')) return nextResolve('./client.ts', context)
  return nextResolve(specifier, context)
} })
const { useResourceQuery } = await import('../../src/runtime/infra/useResourceQuery.ts')
const { useResourceAggregate } = await import('../../src/runtime/infra/useResourceAggregate.ts')
const { useInfraForm } = await import('../../src/runtime/infra/useInfraForm.ts')
const { InfraError } = await import('../../src/runtime/infra/client.ts')
const meta = { fields: [{ key: 'name', type: 'string', filterable: true, operators: ['eq'] }] }
const grants = { actions: { view: true, create: true }, columns: { name: { view: true } } }
function deferred() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}
test('capability refresh preserves the rendered layout until the replacement snapshot arrives', async () => {
  const scope = effectScope()
  let waiting
  const query = scope.run(() => useResourceQuery({
    metadata: async () => meta,
    permissions: () => waiting?.promise ?? Promise.resolve(grants),
    query: async () => ({ items: [{ name: 'Alice' }], total: 1 })
  }))
  try {
    await query.refresh()
    waiting = deferred()
    const refreshing = query.refresh(true)
    assert.equal(query.loading.value, true)
    assert.equal(query.metadata.value, meta)
    assert.equal(query.can('create'), true)
    assert.equal(query.canColumn('name', 'view'), true)
    waiting.resolve({ ...grants, actions: { view: true, create: false } })
    await refreshing
    assert.equal(query.can('create'), false)
    assert.equal(query.loading.value, false)
    query.invalidate()
    assert.equal(query.metadata.value, undefined)
    assert.equal(query.permission.value, undefined)
  } finally {
    scope.stop()
  }
})
test('an authorization failure during refresh still clears data and capabilities', async () => {
  const scope = effectScope()
  let denied = false
  const query = scope.run(() => useResourceQuery({
    metadata: async () => meta,
    permissions: async () => {
      if (denied) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return grants
    },
    query: async () => ({ items: [{ name: 'Alice' }], total: 1 })
  }))
  try {
    await query.refresh()
    denied = true
    await query.refresh(true)
    assert.equal(query.can('create'), false)
    assert.equal(query.metadata.value, undefined)
    assert.deepEqual(query.items.value, [])
  } finally {
    scope.stop()
  }
})

test('useResourceAggregate reactive state and useInfraForm 409 conflict resolution', async () => {
  const scope = effectScope()
  try {
    const agg = scope.run(() => useResourceAggregate({
      aggregate: async req => ({
        items: [{ region: 'east', total: req.metrics.length * 100 }],
        pageInfo: { hasMore: false, size: 10 },
        total: 1
      })
    }, {
      groupBy: ['region'],
      metrics: [{ name: 'total', op: 'sum', field: 'amount' }]
    }))
    await agg.refresh()
    assert.equal(agg.items.value.length, 1)
    assert.equal(agg.items.value[0].total, 100)

    let conflictAttempt = true
    const form = scope.run(() => useInfraForm({
      update: async (payload) => {
        if (conflictAttempt) {
          conflictAttempt = false
          throw new InfraError(409, {
            success: false,
            error: {
              kind: 'conflict',
              reason: 'resource.version_conflict',
              message: 'Version conflict'
            },
            requestId: 'req-409',
            showType: 2
          })
        }
        return { id: payload.id, version: payload.version + 1 }
      },
      detail: async id => ({ id, version: 5, status: 'inactive', amount: 15000 })
    }, {
      editableFields: ['status', 'amount']
    }))

    form.openEdit({ id: 10, version: 3, status: 'pending', amount: 12000 })
    form.draft.value.status = 'active'
    assert.equal(form.isDirty.value, true)
    assert.deepEqual(form.dirtyPatch.value, { status: 'active' })

    const firstReceipt = await form.submit()
    assert.equal(firstReceipt, undefined)
    assert.equal(form.conflictOpen.value, true)
    assert.equal(form.conflictRemote.value.version, 5)

    form.resolveConflictOverwriteVersion()
    assert.equal(form.conflictOpen.value, false)
    assert.equal(form.draft.value.version, 5)

    const secondReceipt = await form.submit()
    assert.deepEqual(secondReceipt, { id: 10, version: 6 })
  } finally {
    scope.stop()
  }
})
