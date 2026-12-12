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
import {
  buildFlowLaneIndex,
  buildFlowTimelineBoard,
  parseFlowTimeLabelMs,
  resolveFlowFocusState
} from '../../src/runtime/utils/flowLaneGraph.ts'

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

test('flowLaneGraph indexes nodes, markers, downstream edges, and focus sets', () => {
  const sampleGraph = {
    viewWidth: 1200,
    viewHeight: 400,
    parties: [
      { id: 'all', label: 'All' },
      { id: 'customs', label: 'Customs' }
    ],
    root: { id: 'root', lane: 'root', x: 70, y: 200, title: 'Start', status: 'done' },
    lanes: [
      {
        id: 'docs',
        name: 'Docs',
        color: '#2563eb',
        y: 160,
        nodes: [
          { id: 'd1', lane: 'docs', x: 300, y: 160, title: 'D1', status: 'done', prereqs: ['root'], parties: ['customs'] }
        ]
      }
    ],
    gateNode: { id: 'gate', lane: 'trunk', x: 500, y: 200, title: 'Gate', status: 'in_progress', prereqs: ['d1'] },
    timeMarkers: [
      { id: 'tm1', kind: 'deadline', x: 420, title: 'Cut-off', timeLabel: '12-16 12:00', status: 'done', targets: ['gate'], parties: ['customs'] }
    ],
    edges: [['root', 'd1'], ['d1', 'gate']]
  }

  const index = buildFlowLaneIndex(sampleGraph)
  assert.equal(index.nodes.length, 3)
  assert.equal(index.timeMarkers.length, 1)
  assert.deepEqual(index.nexts.d1, ['gate'])
  assert.deepEqual(index.nexts.tm1, ['gate'])
  assert.equal(index.partyCounts.all, 4)
  assert.equal(index.partyCounts.customs, 2)

  const focus = resolveFlowFocusState(index, 'gate', 'all')
  assert.equal(focus.focusItem?.id, 'gate')
  assert.equal(focus.preSet.has('d1'), true)
  assert.equal(focus.isPartySpotlight, false)

  const spotlight = resolveFlowFocusState(index, '', 'customs')
  assert.equal(spotlight.focusItem, null)
  assert.equal(spotlight.isPartySpotlight, true)
})

test('buildFlowTimelineBoard parses real dates, scales day>week>month, folds done runs, and avoids collisions', () => {
  const refMs = Date.UTC(2026, 11, 10)
  assert.equal(parseFlowTimeLabelMs('实 12-16 06:40', refMs), Date.UTC(2026, 11, 16, 6, 40))
  assert.equal(parseFlowTimeLabelMs('箱5逼近12-20', refMs), Date.UTC(2026, 11, 20, 12, 0))
  assert.equal(parseFlowTimeLabelMs('结关 01-05', refMs), Date.UTC(2027, 0, 5, 12, 0))
  assert.equal(parseFlowTimeLabelMs('待前置', refMs), null)

  const ganttGraph = {
    viewWidth: 2000,
    viewHeight: 420,
    timeline: {
      startDate: '2026-12-09',
      endDate: '2027-01-03',
      currentDate: '2026-12-18',
      defaultScale: 'day'
    },
    root: { id: 'root', lane: 'docs', x: 70, y: 160, title: '接单建档', timeLabel: '12-12 09:30', status: 'done' },
    lanes: [
      {
        id: 'docs',
        name: '单证换单',
        color: '#2563eb',
        y: 160,
        nodes: [
          { id: 'd1', lane: 'docs', x: 300, y: 160, title: '收集单证', timeLabel: '实 12-13 10:30', status: 'done', prereqs: ['root'] },
          { id: 'd2', lane: 'docs', x: 500, y: 160, title: 'AI校验', timeLabel: '实 12-13 14:20', status: 'done', prereqs: ['d1'] },
          { id: 'd3', lane: 'docs', x: 750, y: 160, title: '异常分支', timeLabel: '未触发', status: 'untriggered', prereqs: ['d2'] },
          { id: 'd4', lane: 'docs', x: 960, y: 160, title: '放行审核', timeLabel: '处理中 12-18', status: 'in_progress', prereqs: ['d2'] },
          { id: 'd5', lane: 'docs', x: 1300, y: 160, title: '回传EIR', timeLabel: '待前置', status: 'pending', prereqs: ['d4'] }
        ]
      }
    ],
    timeMarkers: [
      { id: 'tm1', kind: 'schedule', x: 340, title: 'ATD 启运', timeLabel: '实 12-12 22:00', status: 'done' },
      { id: 'tm2', kind: 'deadline', x: 360, title: 'ETA 到港', timeLabel: '实 12-12 23:00', status: 'done' },
      { id: 'tm3', kind: 'redline', x: 1800, title: '滞报红线', timeLabel: '红线 12-30', status: 'waiting' },
      { id: 'tm_unused', kind: 'reminder', x: 800, title: '可选提醒', timeLabel: '未触发', status: 'untriggered' }
    ],
    edges: []
  }

  const dayFolded = buildFlowTimelineBoard(ganttGraph, { scale: 'day', hideUntriggered: true, foldCompleted: true })
  const weekFolded = buildFlowTimelineBoard(ganttGraph, { scale: 'week', hideUntriggered: true, foldCompleted: true })
  const monthFolded = buildFlowTimelineBoard(ganttGraph, { scale: 'month', hideUntriggered: true, foldCompleted: true })
  assert.ok(dayFolded.totalWidth > weekFolded.totalWidth && weekFolded.totalWidth > monthFolded.totalWidth)
  assert.equal(dayFolded.untriggeredCount, 2)
  assert.ok(dayFolded.todayX !== null && dayFolded.todayX > 0 && dayFolded.todayX < dayFolded.totalWidth)
  assert.equal(dayFolded.lanes[0].bars.some(b => b.isFoldedGroup && b.foldedCount === 3), true)
  const foldedBar = dayFolded.lanes[0].bars.find(b => b.isFoldedGroup)
  assert.ok(foldedBar && foldedBar.widthPx >= 170)
  assert.equal(dayFolded.milestoneRowCount, 1)
  assert.equal(dayFolded.milestones[0].groupedMarkers.length, 2)

  const dayExpanded = buildFlowTimelineBoard(ganttGraph, {
    scale: 'day',
    hideUntriggered: true,
    foldCompleted: true,
    expandedLanes: ['docs']
  })
  assert.equal(dayExpanded.lanes[0].bars.some(b => b.isFoldedGroup), false)
  assert.equal(dayExpanded.lanes[0].bars.length, 5)

  // Verify 0 horizontal bar/milestone overlaps within same sub-row across day, week, and month
  for (const b of [dayExpanded, weekFolded, monthFolded]) {
    for (const lane of b.lanes) {
      const byRow = new Map()
      for (const bar of lane.bars) {
        if (!byRow.has(bar.subRow)) byRow.set(bar.subRow, [])
        byRow.get(bar.subRow).push(bar)
      }
      for (const list of byRow.values()) {
        list.sort((x, y) => x.leftPx - y.leftPx)
        for (let i = 1; i < list.length; i++) {
          assert.ok(list[i].leftPx >= list[i - 1].leftPx + list[i - 1].widthPx, 'bars must not overlap in sub-row')
        }
      }
    }
    const msByRow = new Map()
    for (const ms of b.milestones) {
      if (!msByRow.has(ms.subRow)) msByRow.set(ms.subRow, [])
      msByRow.get(ms.subRow).push(ms)
    }
    for (const list of msByRow.values()) {
      list.sort((x, y) => x.leftPx - y.leftPx)
      for (let i = 1; i < list.length; i++) {
        assert.ok(list[i].leftPx >= list[i - 1].leftPx + list[i - 1].widthPx, 'milestones must not overlap in sub-row')
      }
    }
  }
})
