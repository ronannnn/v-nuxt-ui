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
import { buildConcaveWingGeometry, computeTabSeamRadius, cubicBezierEase } from '../../src/runtime/utils/tabSeam.ts'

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

test('tab seam radius stays rounded outside 2R and shrinks lockstep inside [0, 2R]', () => {
  assert.equal(computeTabSeamRadius(0, 8, true), 0)
  assert.equal(computeTabSeamRadius(-4, 8, true), 0)
  assert.equal(computeTabSeamRadius(10, 8, true), 5)
  assert.equal(computeTabSeamRadius(18, 8, true), 8)
  assert.equal(computeTabSeamRadius(18, 10, true), 9)
  assert.equal(computeTabSeamRadius(0, 8, false), 8)
  assert.equal(computeTabSeamRadius(4, 10, false), 10)
})

test('concave wing geometry hides below 0.5px and builds valid fillet paths at positive radii', () => {
  assert.equal(buildConcaveWingGeometry(0), null)
  assert.equal(buildConcaveWingGeometry(0.5), null)
  const geo = buildConcaveWingGeometry(8)
  assert.ok(geo)
  assert.equal(geo.width, 9)
  assert.equal(geo.height, 8)
  assert.equal(geo.insetInlineStart, -8)
  assert.equal(geo.viewBox, '0 0 9 8')
  assert.equal(geo.fillPath, 'M 0 8 L 0 7.5 A 7.5 7.5 0 0 0 7.5 0 L 9 0 L 9 8 Z')
  assert.equal(geo.strokePath, 'M 0 7.5 A 7.5 7.5 0 0 0 7.5 0')
})

test('cubicBezierEase evaluates endpoints cleanly and progresses monotonically', () => {
  assert.equal(cubicBezierEase(0.22, 1, 0.36, 1, 0), 0)
  assert.equal(cubicBezierEase(0.22, 1, 0.36, 1, 1), 1)
  let prev = 0
  for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const val = cubicBezierEase(0.22, 1, 0.36, 1, t)
    assert.ok(val > prev && val < 1, `expected monotonic progression at t=${t}, got ${val}`)
    prev = val
  }
})
