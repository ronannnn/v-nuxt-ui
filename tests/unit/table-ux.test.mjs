import test from 'node:test'
import assert from 'node:assert/strict'
import {
  collectFilterFields,
  computeRangeSelectionIndices,
  formatFilterChipValue,
  formatIsoTimestamp,
  hasFilterField,
  serializeFilterSnapshot
} from '../../src/runtime/utils/tableFilterMeta.ts'
import { removeMatchingDraftRule } from '../../src/runtime/utils/resourceWhere.ts'

test('collectFilterFields walks nested and/or/not filter trees', () => {
  const fields = collectFilterFields({
    and: [
      { field: 'status', op: 'eq', value: 'active' },
      {
        or: [
          { field: 'role', op: 'in', value: ['admin', 'editor'] },
          { not: { field: 'deletedAt', op: 'is_null' } }
        ]
      }
    ]
  })
  assert.deepEqual([...fields].sort(), ['deletedAt', 'role', 'status'])
  assert.deepEqual([...collectFilterFields(undefined)], [])
})

test('formatFilterChipValue formats scalar, between, array, boolean, and unary values', () => {
  assert.equal(formatFilterChipValue('is_null', undefined), undefined)
  assert.equal(formatFilterChipValue('eq', true, { yes: '是', no: '否' }), '是')
  assert.equal(formatFilterChipValue('between', { start: 10, end: 50 }), '10 ~ 50')
  assert.equal(formatFilterChipValue('between', { start: 10 }), '10 ~ …')
  assert.equal(formatFilterChipValue('in', ['a', 'b', 'c', 'd']), 'a, b (+2)')
  assert.equal(formatFilterChipValue('in', []), undefined)
})

test('formatFilterChipValue maps scalar and array choice values through valueLabels', () => {
  const labels = new Map([
    [JSON.stringify('product'), '产品设计'],
    [JSON.stringify('engineering'), '研发中心'],
    [JSON.stringify(1), '启用']
  ])
  assert.equal(formatFilterChipValue('eq', 'product', undefined, labels), '产品设计')
  assert.equal(formatFilterChipValue('in', ['product', 'engineering'], undefined, labels), '产品设计, 研发中心')
  assert.equal(formatFilterChipValue('eq', 1, undefined, labels), '启用')
})

test('formatIsoTimestamp and formatFilterChipValue format UTC ISO dates and ranges cleanly', () => {
  assert.equal(formatIsoTimestamp('2026-11-06T16:00:00.000Z'), '2026-11-07')
  assert.equal(formatIsoTimestamp('2026-11-10T15:59:59.999Z'), '2026-11-10')
  assert.equal(formatIsoTimestamp('2026-11-07T06:30:00.000Z'), '2026-11-07 14:30')
  assert.equal(
    formatFilterChipValue('between', { start: '2026-11-06T16:00:00.000Z', end: '2026-11-10T15:59:59.999Z' }),
    '2026-11-07 ~ 2026-11-10'
  )
  assert.equal(formatFilterChipValue('gte', '2026-11-06T16:00:00.000Z'), '2026-11-07')
})

test('serializeFilterSnapshot normalizes search whitespace for dirty checks', () => {
  const a = serializeFilterSnapshot([{ field: 'name', op: 'contains', value: 'foo' }], 'and', '  bar  ')
  const b = serializeFilterSnapshot([{ field: 'name', op: 'contains', value: 'foo' }], 'and', 'bar')
  const c = serializeFilterSnapshot([{ field: 'name', op: 'contains', value: 'foo' }], 'or', 'bar')
  assert.equal(a, b)
  assert.notEqual(a, c)
})

test('computeRangeSelectionIndices returns ascending inclusive indices in both directions', () => {
  assert.deepEqual(computeRangeSelectionIndices(2, 5), [2, 3, 4, 5])
  assert.deepEqual(computeRangeSelectionIndices(5, 2), [2, 3, 4, 5])
  assert.deepEqual(computeRangeSelectionIndices(3, 3), [3])
})

test('hasFilterField detects fields in top-level and nested condition groups', () => {
  const rules = [
    { field: 'name', op: 'contains', value: 'alice' },
    {
      or: [
        { field: 'status', op: 'eq', value: 'active' },
        { not: { field: 'archivedAt', op: 'is_null' } }
      ]
    }
  ]
  assert.equal(hasFilterField(rules, 'name'), true)
  assert.equal(hasFilterField(rules, 'status'), true)
  assert.equal(hasFilterField(rules, 'archivedAt'), true)
  assert.equal(hasFilterField(rules, 'email'), false)
  assert.equal(hasFilterField([], 'name'), false)
})

test('removing an applied rule preserves edited and incomplete draft conditions', () => {
  const original = { field: 'title', op: 'contains', value: 'Platform' }
  const pending = { field: 'customer', op: 'contains', value: 'Acme' }
  const incomplete = { field: 'status', op: 'eq', value: null }

  assert.deepEqual(removeMatchingDraftRule([incomplete, pending, { ...original }], [original], 0), [incomplete, pending])
  assert.deepEqual(removeMatchingDraftRule([pending, incomplete], [original], 0), [pending, incomplete])
})

test('removing an applied duplicate ignores incomplete rules while locating its occurrence', () => {
  const rule = { field: 'amount', op: 'between', value: { start: 0 } }
  const incomplete = { field: 'title', op: 'contains', value: null }
  const code = { field: 'id', op: 'eq', value: 2 }
  assert.deepEqual(removeMatchingDraftRule([{ ...rule }, incomplete, code, { ...rule }], [rule, { ...rule }], 1),
    [rule, incomplete, code])
})
