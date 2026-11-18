import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { effectScope } from 'vue'

// Resolve the source's bundler-style import when running directly under Node.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === './query' && context.parentURL?.endsWith('/infra/useResourceQuery.ts')) return nextResolve('./query.ts', context)
  return nextResolve(specifier, context)
} })
const { useResourceQuery } = await import('../../src/runtime/infra/useResourceQuery.ts')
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
