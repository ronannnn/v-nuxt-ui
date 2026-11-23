import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { parseDateStrict, calendarQuarter } from '../../src/runtime/utils/date.ts'
import { createRequestGate } from '../../src/runtime/utils/requestGate.ts'
import { buildRowTree, treeifyModels } from '../../src/runtime/utils/tree.ts'
import { componentEntries } from '../../src/registrations/components.ts'
import { importEntries } from '../../src/registrations/imports.ts'
import { isSafeRelativeRedirect } from '../../src/runtime/utils/redirect.ts'
import { filterPermittedMenus } from '../../src/runtime/utils/menu.ts'
import { cronToCn } from '../../src/runtime/utils/cron.ts'
import { filterNumberAndDot, uuid } from '../../src/runtime/utils/string.ts'
import { validateQuery } from '../../src/runtime/infra/query.ts'

test('date input rejects overflow dates and accepts leap dates', () => {
  for (const value of ['2026-02-31', '2026-13-01', '2026-00-10', '2026-2-3', '2025-02-29']) assert.equal(parseDateStrict(value).isValid(), false, value)
  assert.equal(parseDateStrict('2024-02-29').format('YYYY-MM-DD'), '2024-02-29')
  assert.equal(parseDateStrict('2026-12-31').format('YYYY-MM-DD'), '2026-12-31')
})
test('all twelve calendar months map to quarters', () => {
  assert.deepEqual(Array.from({ length: 12 }, (_, month) => calendarQuarter(month)), [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4])
})
test('superseded and dismissed option requests cannot commit late responses', async () => {
  const gate = createRequestGate()
  let releaseOld
  const oldResult = new Promise((resolve) => {
    releaseOld = resolve
  })
  const oldToken = gate.next()
  const pending = oldResult.then(value => gate.isCurrent(oldToken) ? value : undefined)
  const latest = gate.next()
  releaseOld(['stale'])
  assert.equal(await pending, undefined)
  assert.equal(gate.isCurrent(latest), true)
  gate.invalidate()
  assert.equal(gate.isCurrent(latest), false)
})
test('directory migrations preserve every existing component name and path', () => {
  const before = JSON.parse(readFileSync(new URL('../fixtures/component-names.json', import.meta.url)))
  const names = componentEntries.map(entry => entry.name)
  for (const name of before) assert.ok(names.includes(name), `Missing component: ${name}`)
  assert.equal(new Set(names).size, names.length)
  for (const entry of componentEntries) assert.ok(existsSync(new URL(`../../src/runtime/${entry.path}`, import.meta.url)), entry.path)
})
test('auto-import registry points to existing modules with unique export names', () => {
  const names = importEntries.map(entry => entry.name)
  assert.equal(new Set(names).size, names.length)
  for (const entry of importEntries) {
    assert.ok(existsSync(new URL(`../../src/runtime/${entry.path}.ts`, import.meta.url)), entry.path)
  }
})

test('resource trees retain source order and promote rows with missing parents', () => {
  const rows = [
    { id: 3, parent: 1 },
    { id: 1, parent: 0 },
    { id: 9, parent: 99 },
    { id: 2, parent: 1 },
    { id: 8, parent: 8 }
  ]
  const tree = buildRowTree(rows, row => row.id, row => row.parent)
  assert.deepEqual(tree.map(row => row.id), [1, 9])
  assert.deepEqual(tree[0].subRows.map(row => row.id), [3, 2])
  assert.equal(Object.hasOwn(rows[0], 'subRows'), false)
})

test('legacy model trees retain the requested root and ignore recursive cycles', () => {
  const rows = [{ id: 1, parent: 0 }, { id: 0, parent: 1 }, { id: 3, parent: 99 }]
  assert.deepEqual(treeifyModels(rows, 'id', 'parent'), [
    { id: 1, parent: 0, children: [{ id: 0, parent: 1, children: [] }] }
  ])
})

test('isSafeRelativeRedirect rejects external and malformed redirect targets', () => {
  assert.equal(isSafeRelativeRedirect('/dashboard'), true)
  assert.equal(isSafeRelativeRedirect('/items?tab=1#top'), true)
  assert.equal(isSafeRelativeRedirect('//evil.com'), false)
  assert.equal(isSafeRelativeRedirect('/\\evil.com'), false)
  assert.equal(isSafeRelativeRedirect('https://evil.com'), false)
  assert.equal(isSafeRelativeRedirect('javascript:alert(1)'), false)
  assert.equal(isSafeRelativeRedirect(''), false)
  assert.equal(isSafeRelativeRedirect(null), false)
})

test('filterPermittedMenus keeps parents with matching nested children and omits empty groups', () => {
  const menus = [
    {
      label: 'System',
      children: [
        { label: 'Users', to: '/users' },
        { label: 'Roles', to: '/roles' }
      ]
    },
    {
      label: 'Hidden',
      children: [
        { label: 'Secrets', to: '/secrets' }
      ]
    }
  ]
  const filtered = filterPermittedMenus(menus, new Set(['/roles']))
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].label, 'System')
  assert.deepEqual(filtered[0].children?.map(child => child.to), ['/roles'])
})

test('cronToCn rejects invalid steps, wraps negative tz offsets, and handles Sunday=7', () => {
  assert.equal(cronToCn('*/abc * * * *'), null)
  assert.equal(cronToCn('0 1 * * 1', -3), '每周日 22点')
  assert.equal(cronToCn('0 9 * * 7', 0), '每周日 9点')
})

test('string utilities tolerate null inputs and produce v4 UUIDs', () => {
  assert.equal(filterNumberAndDot(null), '')
  assert.equal(filterNumberAndDot('a1.2b'), '1.2')
  assert.match(uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
})

test('validateQuery enforces field uniqueness, pagination mode rules, and filter constraints', () => {
  const metadata = {
    maxPageSize: 100,
    paginationModes: ['offset', 'cursor'],
    relations: [],
    fields: [
      { key: 'name', type: 'string', readable: true, filterable: true, sortable: true, operators: ['eq', 'in', 'between'] }
    ]
  }
  assert.throws(() => validateQuery({ fields: ['name', 'name'] }, metadata), /Duplicate field/)
  assert.throws(() => validateQuery({ page: { mode: 'cursor', number: 1, after: 'abc' } }, metadata), /Cursor pagination/)
  assert.throws(() => validateQuery({ filter: { field: 'name', op: 'in', value: ['a', null] } }, metadata), /must not contain null/)
  assert.throws(() => validateQuery({ filter: { field: 'name', op: 'between', value: { start: 'z', end: 'a' } } }, metadata), /Range start exceeds end/)
  const oversized = { and: Array.from({ length: 101 }, () => ({ field: 'name', op: 'eq', value: 'x' })) }
  assert.throws(() => validateQuery({ filter: oversized }, metadata), /node limit/)
})

test('parseCsvRows handles BOM, CRLF, quoted commas, escaped quotes and multiline cells', async () => {
  const { parseCsvRows } = await import('../../src/runtime/utils/csv.ts')
  const csv = '\uFEFFname,note,amount\r\n"Nuxt, Vue","line1\n""quoted""",100\r\nBob,simple,200\r\n'
  assert.deepEqual(parseCsvRows(csv), [
    ['name', 'note', 'amount'],
    ['Nuxt, Vue', 'line1\n"quoted"', '100'],
    ['Bob', 'simple', '200']
  ])
})
