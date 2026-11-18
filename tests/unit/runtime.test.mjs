import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { parseDateStrict, calendarQuarter } from '../../src/runtime/utils/date.ts'
import { createRequestGate } from '../../src/runtime/utils/requestGate.ts'
import { buildRowTree, treeifyModels } from '../../src/runtime/utils/tree.ts'
import { componentEntries } from '../../src/registrations/components.ts'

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
