import assert from 'node:assert/strict'
import test from 'node:test'
import { resourceWhereFilters } from '../../src/runtime/utils/resourceWhere.ts'

test('original filters translate text operators and keep false and zero', () => {
  assert.deepEqual(resourceWhereFilters({ items: [
    { field: 'name', opr: 'like', value: '陈' },
    { field: 'id', opr: 'eq', value: 0 },
    { field: 'enabled', opr: 'eq', value: false },
    { field: 'empty', opr: 'eq', value: '' },
    { field: 'status', opr: 'in', value: [] }
  ] }), [
    { field: 'name', op: 'contains', value: '陈' },
    { field: 'id', op: 'eq', value: 0 },
    { field: 'enabled', op: 'eq', value: false }
  ])
})

test('original date filters preserve exclusive and partial bounds', () => {
  assert.deepEqual(resourceWhereFilters({ items: [
    { field: 'createdAt', opr: 'range_gt_lte', value: { start: '2026-11-01', end: '2026-11-08' } },
    { field: 'updatedAt', opr: 'range_gte_lt', value: { start: null, end: '2026-11-08' } },
    { field: 'deletedAt', opr: 'is_null' }
  ] }), [
    { field: 'createdAt', op: 'gt', value: '2026-11-01' },
    { field: 'createdAt', op: 'lte', value: '2026-11-08' },
    { field: 'updatedAt', op: 'lt', value: '2026-11-08' },
    { field: 'deletedAt', op: 'is_null' }
  ])
})

test('empty editor groups do not turn an OR query into an unconditional match', async () => {
  const { compactResourceFilters } = await import('../../src/runtime/utils/resourceWhere.ts')
  const rule = { field: 'enabled', op: 'eq', value: false }
  assert.deepEqual(compactResourceFilters([{ or: [{ and: [] }, { or: [] }, rule] }]), [{ or: [rule] }])
  assert.deepEqual(compactResourceFilters([{ and: [{ not: { or: [] } }] }]), [])
  assert.deepEqual(compactResourceFilters([{ not: { and: [rule] } }]), [{ not: { and: [rule] } }])
})

test('field filters constrain an advanced OR group instead of being replaced by it', async () => {
  const { combineResourceFilters } = await import('../../src/runtime/utils/resourceWhere.ts')
  const rule = { field: 'department', op: 'eq', value: 'engineering' }
  assert.deepEqual(combineResourceFilters({ items: [{ field: 'enabled', opr: 'eq', value: false }] }, [rule, { field: 'id', op: 'eq', value: 0 }], 'or'), {
    and: [{ field: 'enabled', op: 'eq', value: false }, { or: [rule, { field: 'id', op: 'eq', value: 0 }] }]
  })
  assert.deepEqual(combineResourceFilters({ items: [{ field: 'id', opr: 'eq', value: 0 }] }, [{ and: [] }]), { and: [{ field: 'id', op: 'eq', value: 0 }] })
  assert.equal(combineResourceFilters(undefined, [{ or: [] }]), undefined)
})

test('a unified draft skips blank rules in OR groups and retains partial ranges', async () => {
  const { compactResourceFilters } = await import('../../src/runtime/utils/resourceWhere.ts')
  const bound = { field: 'id', op: 'between', value: { start: 0, includeStart: true } }
  const empty = { field: 'description', op: 'is_empty' }
  assert.deepEqual(compactResourceFilters([{ or: [
    { field: 'name', op: 'contains', value: '' },
    { field: 'status', op: 'in', value: [] },
    { field: 'version', op: 'eq', value: null },
    { field: 'updatedAt', op: 'between', value: {} },
    { ...bound, value: { ...bound.value, end: '' } },
    empty
  ] }]), [{ or: [bound, empty] }])
})

test('a saved split filter restores as one editor tree with the same AND/OR semantics', async () => {
  const { restoreResourceFilterDraft } = await import('../../src/runtime/utils/resourceWhere.ts')
  const enabled = { field: 'enabled', op: 'eq', value: false }
  const rules = [{ field: 'id', op: 'eq', value: 0 }, { field: 'name', op: 'contains', value: 'Ada' }]
  assert.deepEqual(restoreResourceFilterDraft({
    rules,
    logic: 'or',
    combined: true,
    simpleQuery: { items: [{ field: 'enabled', opr: 'eq', value: false }] }
  }), { rules: [enabled, { or: rules }], logic: 'and' })
})
