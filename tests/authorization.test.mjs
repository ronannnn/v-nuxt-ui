import { getColumnKey, normalizeColumnPreferences } from '../src/runtime/utils/columns.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canAccess, canAccessColumn, permissionSettingsKey } from '../src/runtime/utils/permissions.ts'
import { pruneQueryTemplate, pruneWritePayload } from '../src/runtime/utils/transport.ts'

test('unavailable, missing and revoked grants deny', () => {
  assert.equal(canAccess(null, 'view'), false)
  assert.equal(canAccess({ actions: {} }, 'edit'), false)
  const snapshot = { controlled: true, actions: { view: true, edit: true }, columns: { name: { view: true }, salary: { view: false, edit: false } } }
  assert.equal(canAccessColumn(snapshot, 'salary', 'view'), false)
  assert.equal(canAccessColumn(snapshot, 'salary', 'edit'), false)
  assert.equal(canAccessColumn(snapshot, 'unknown', 'view'), false)
  assert.equal(canAccessColumn(snapshot, 'id', 'view'), true)
  snapshot.actions.view = false
  assert.equal(canAccessColumn(snapshot, 'name', 'view'), false)
})
test('public resources still require action grants and filter/export metadata', () => {
  const snapshot = { controlled: false, actions: { view: true, export: true }, columns: { name: { filter: true, export: true } } }
  assert.equal(canAccessColumn(snapshot, 'name', 'view'), true)
  assert.equal(canAccessColumn(snapshot, 'name', 'edit'), false)
  assert.equal(canAccessColumn(snapshot, 'name', 'filter'), true)
  assert.equal(canAccessColumn(snapshot, 'unknown', 'filter'), false)
  snapshot.actions.view = false
  assert.equal(canAccessColumn(snapshot, 'name', 'export'), false)
})
test('transport strips UI/audit fields and preserves null, false and zero patches', () => {
  const original = { id: 7, version: 2, amount: 0, enabled: false, name: null, createdBy: 99, creator: { id: 99 }, _isDirty: true }
  assert.deepEqual(pruneWritePayload(original), { id: 7, version: 2, amount: 0, enabled: false, name: null })
  assert.equal(original.createdBy, 99)
  const query = { whereQuery: { groups: [{ items: [{ field: 'name', opr: 'eq', value: '', extraData: { label: 'UI' }, whereQuerySection: 'advanced' }] }] } }
  assert.deepEqual(pruneQueryTemplate(query), { whereQuery: { groups: [{ items: [{ field: 'name', opr: 'eq', value: '' }] }] } })
  assert.equal(query.whereQuery.groups[0].items[0].extraData.label, 'UI')
})

test('preference storage is separated by identity and capabilities', () => {
  const snapshot = { resource: 'users', controlled: true, actions: { view: true }, columns: {} }
  assert.notEqual(permissionSettingsKey('users', 1, snapshot), permissionSettingsKey('users', 2, snapshot))
  assert.notEqual(permissionSettingsKey('users', 1, snapshot), permissionSettingsKey('users', 1, { ...snapshot, actions: { view: false } }))
  assert.equal(canAccessColumn({ ...snapshot, controlled: false, actions: { edit: true }, columns: { name: { edit: false } } }, 'name', 'edit'), false)
})

test('column preferences discard hidden and duplicate fields and retain computed IDs', () => {
  const defaults = [{ accessorKey: 'name', fixed: 'unfixed', checked: true }, { accessorKey: 'computed', fixed: 'unfixed', checked: true }]
  assert.deepEqual(normalizeColumnPreferences(defaults, [{ accessorKey: 'secret' }, { accessorKey: 'name', checked: false }, { accessorKey: 'name' }]), [{ ...defaults[0], checked: false }, defaults[1]])
  assert.equal(getColumnKey({ id: 'computed' }), 'computed')
})
