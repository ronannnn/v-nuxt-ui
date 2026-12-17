import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { parseDateStrict, calendarQuarter, formatDateTimeCached } from '../../src/runtime/utils/date.ts'
import { createRequestGate } from '../../src/runtime/utils/requestGate.ts'
import { buildRowTree, treeifyModels } from '../../src/runtime/utils/tree.ts'
import { componentEntries } from '../../src/registrations/components.ts'
import { importEntries } from '../../src/registrations/imports.ts'
import { isSafeRelativeRedirect } from '../../src/runtime/utils/redirect.ts'
import { filterPermittedMenus } from '../../src/runtime/utils/menu.ts'
import { cronToCn, getNextCronDates } from '../../src/runtime/utils/cron.ts'
import { computeLineDiff, countDiffStats, diffTextTokens, stringifyDiffValue } from '../../src/runtime/utils/lineDiff.ts'
import { detectFileKind, formatFileSize } from '../../src/runtime/utils/download.ts'
import { filterNumberAndDot, uuid } from '../../src/runtime/utils/string.ts'
import { validateQuery } from '../../src/runtime/infra/query.ts'
import { buildConcaveWingGeometry, computeTabSeamRadius, cubicBezierEase } from '../../src/runtime/utils/tabSeam.ts'
import {
  analyzeFlowActionPlan,
  buildFlowLaneIndex,
  buildFlowMatrixGraph,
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

test('getNextCronDates projects upcoming execution timestamps and computeLineDiff classifies edits', () => {
  const base = new Date(2026, 11, 14, 8, 30, 0)
  const runs = getNextCronDates('0 9 * * 1', 3, base)
  assert.equal(runs.length, 3)
  assert.equal(runs[0]?.getHours(), 9)
  assert.equal(runs[0]?.getMinutes(), 0)
  assert.equal(runs[0]?.getDay(), 1)
  assert.equal(getNextCronDates('invalid cron', 3, base).length, 0)

  const diff = computeLineDiff('{\n  "a": 1,\n  "b": 2\n}', '{\n  "a": 1,\n  "b": 3,\n  "c": 4\n}')
  assert.ok(diff.some(line => line.type === 'removed' && line.value.includes('"b": 2')))
  assert.ok(diff.some(line => line.type === 'added' && line.value.includes('"b": 3')))
  assert.ok(diff.some(line => line.type === 'added' && line.value.includes('"c": 4')))
})

test('analyzeFlowActionPlan & buildFlowMatrixGraph expose named mainlines, key time track, stage bands, and blockers', () => {
  const matrixInput = {
    timeline: { startDate: '2026-12-12', endDate: '2026-12-22', currentDate: '2026-12-17' },
    stages: [
      { id: 's1', name: '① 接单与启运' },
      { id: 's2', name: '② 在途单证' },
      { id: 's3', name: '③ 到港查验' },
      { id: 's4', name: '④ 门禁办结' }
    ],
    root: { id: 'r0', lane: 'root', stageId: 's1', title: '进口接单建档', timeLabel: '12-12 09:00', status: 'done', role: '客服' },
    lanes: [
      {
        id: 'exchange',
        name: '单证与换单',
        color: '#2563eb',
        y: 120,
        nodes: [
          { id: 'e1', lane: 'exchange', stageId: 's2', title: '收集单证', timeLabel: '实 12-12 14:00', status: 'done', prereqs: ['r0'], role: '单证员' },
          { id: 'e2', lane: 'exchange', stageId: 's2', title: '单证校验', timeLabel: '实 12-13 09:00', status: 'done', prereqs: ['e1'], role: '单证员' },
          { id: 'e3', lane: 'exchange', stageId: 's3', title: '提换单据', timeLabel: '实 12-15 11:00', status: 'done', prereqs: ['e2', 'tm_an'], role: '换单员', output: '完成换单' }
        ]
      },
      {
        id: 'customs',
        name: '报关报检',
        color: '#0d9488',
        y: 220,
        nodes: [
          { id: 'c1', lane: 'customs', stageId: 's2', title: 'HS归类', timeLabel: '实 12-13 10:00', status: 'done', prereqs: ['r0', 'e2'], role: '报关员' },
          { id: 'c2', lane: 'customs', stageId: 's3', title: '海关审单', timeLabel: '实 12-15 10:00', status: 'done', prereqs: ['c1'], role: '报关员' },
          { id: 'c3', lane: 'customs', stageId: 's3', title: '海关查验', timeLabel: '查验中 12-16', status: 'blocked', prereqs: ['c2'], role: '现场查验员', output: '安排查验放行' },
          { id: 'c4', lane: 'customs', stageId: 's3', title: '海关放行', timeLabel: '待前置', status: 'in_progress', prereqs: ['c2', 'c3'], role: '报关员' }
        ]
      }
    ],
    gateNode: { id: 'g1', lane: 'trunk', stageId: 's4', title: '提箱门禁', timeLabel: '部分可提', status: 'in_progress', prereqs: ['e3', 'c4'], isGate: true, role: '系统门禁' },
    trunkNodes: [
      { id: 't1', lane: 'trunk', stageId: 's4', title: '还空办结', timeLabel: '预 12-20', status: 'pending', prereqs: ['g1'], role: '客服' }
    ],
    timeMarkers: [
      { id: 'tm_an', stageId: 's2', kind: 'deadline', title: 'AN到货通知', timeLabel: '实 12-14 08:00', status: 'done', targets: ['e3'] },
      { id: 'tm_rl', stageId: 's4', kind: 'redline', title: '免堆前24h', timeLabel: '逼近 12-20', status: 'blocked', targets: ['t1'] }
    ]
  }

  const plan = analyzeFlowActionPlan(matrixInput, undefined, true)
  assert.equal(plan.health, 'blocked')
  assert.equal(plan.primaryTargetId, 'c3')
  assert.ok(plan.blockers.some(b => b.id === 'c3' && b.impactTitles.includes('海关放行')))
  assert.ok(plan.nextActions.some(a => a.id === 'c3' && a.severity === 'blocked'))
  assert.ok(plan.nextActions.some(a => a.id === 'tm_rl' && a.severity === 'redline'))

  // Collapsed middle completed stage (s2 has 4 done items strictly before blocked s3)
  const matrix = buildFlowMatrixGraph(matrixInput, { canvasWidth: 2000, showMilestones: true, autoFoldCompletedStages: true })
  assert.equal(matrix.columns.length, 3)
  assert.equal(matrix.columns[0].kind, 'time')
  assert.equal(matrix.columns[1].name, '单证与换单')
  assert.equal(matrix.columns[2].name, '报关报检')
  assert.equal(matrix.totalWidth, matrix.maxWidth)
  assert.ok(matrix.totalWidth <= 708, `expected 2-lane matrix capped <= 708px, got ${matrix.totalWidth}`)
  assert.equal(matrix.stages.length, 4)
  assert.equal(matrix.stages[0].isCollapsed, false)
  assert.equal(matrix.stages[1].isCollapsed, true)
  assert.equal(matrix.stages[2].status, 'blocked')

  // Expanded view: verify centered trunk symmetry, non-overlapping cards, and forward/same-row edges
  const expanded = buildFlowMatrixGraph(matrixInput, { canvasWidth: 900, showMilestones: true, collapsedStages: [] })
  const rootNode = expanded.nodes.find(n => n.id === 'r0')
  const gateNode = expanded.nodes.find(n => n.id === 'g1')
  const t1Node = expanded.nodes.find(n => n.id === 't1')
  assert.ok(rootNode && gateNode && t1Node)
  assert.equal(rootNode.dotX, gateNode.dotX)
  assert.equal(gateNode.dotX, t1Node.dotX)

  for (const col of expanded.columns) {
    const colCards = expanded.nodes
      .filter(n => !n.isTrunkSpan && n.colIndex === col.colIndex)
      .sort((a, b) => a.cardY - b.cardY)
    for (let i = 1; i < colCards.length; i++) {
      assert.ok(colCards[i].cardY >= colCards[i - 1].cardY + colCards[i - 1].cardH, `cards overlapped in col ${col.name}`)
    }
  }
  const c3Node = expanded.nodes.find(n => n.id === 'c3')
  const c4Node = expanded.nodes.find(n => n.id === 'c4')
  assert.ok(c3Node && c4Node && c3Node.isSideBranch && c3Node.dotX > c4Node.dotX)
  for (const edge of expanded.edges) {
    assert.ok(edge.y1 <= edge.y2, `expected forward or same-row edge for ${edge.key}`)
  }
})

test('zero-dep text diff, diff stats, file helpers, and cached date formatting', () => {
  const charDiff = diffTextTokens('ABC', 'AXC')
  assert.deepEqual(charDiff, [
    { value: 'A' },
    { value: 'B', removed: true },
    { value: 'X', added: true },
    { value: 'C' }
  ])
  const wordDiff = diffTextTokens('hello old world', 'hello new world')
  assert.equal(wordDiff.some(p => p.removed && p.value.includes('old')), true)
  assert.equal(wordDiff.some(p => p.added && p.value.includes('new')), true)
  assert.equal(stringifyDiffValue('{"a":1}'), '{\n  "a": 1\n}')
  assert.deepEqual(countDiffStats(computeLineDiff('a\nb', 'a\nc')), { added: 1, removed: 1 })
  assert.equal(formatFileSize(512), '512 B')
  assert.equal(formatFileSize(1536), '1.5 KB')
  assert.equal(detectFileKind({ name: 'invoice.pdf' }), 'pdf')
  assert.equal(detectFileKind({ name: 'packing.xlsx' }), 'spreadsheet')
  assert.equal(formatDateTimeCached('2026-05-01T12:30:00Z', 'sv-SE', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }), '2026-05-01')
  assert.equal(formatDateTimeCached('not-a-date', 'sv-SE', { year: 'numeric' }), 'not-a-date')
})

test('runtime files explicitly import or declare every use* composable and auto-import helper call', () => {
  const runtimeDir = new URL('../../src/runtime/', import.meta.url)
  const autoImportHelpers = [
    'defineShortcuts', 'navigateTo', 'createError', 'showError', 'clearError',
    'abortNavigation', 'reloadNuxtApp', 'refreshNuxtData', 'clearNuxtData',
    'ref', 'reactive', 'computed', 'readonly', 'watch', 'watchEffect', 'nextTick',
    'shallowRef', 'shallowReactive', 'toRef', 'toRefs', 'toValue', 'unref', 'isRef',
    'markRaw', 'provide', 'inject', 'h', 'resolveComponent', 'defineAsyncComponent', 'defineComponent',
    'onMounted', 'onUnmounted', 'onBeforeUnmount', 'onBeforeMount', 'onUpdated',
    'onActivated', 'onDeactivated', 'onClickOutside', 'whenever', 'tryOnScopeDispose',
    'createReusableTemplate', 'refDebounced', 'extractShortcuts'
  ]
  const walk = (dirUrl) => {
    const files = []
    for (const entry of readdirSync(dirUrl, { withFileTypes: true })) {
      const entryUrl = new URL(entry.isDirectory() ? `${entry.name}/` : entry.name, dirUrl)
      if (entry.isDirectory()) {
        files.push(...walk(entryUrl))
      } else if (entry.name.endsWith('.vue') || entry.name.endsWith('.ts')) {
        files.push(entryUrl)
      }
    }
    return files
  }

  const missing = []
  const unimportedTags = []
  const builtinTags = new Set([
    'Transition', 'TransitionGroup', 'Teleport', 'KeepAlive', 'Suspense',
    'ClientOnly', 'NuxtLink', 'Component', 'RouterLink'
  ])
  for (const fileUrl of walk(runtimeDir)) {
    const raw = readFileSync(fileUrl, 'utf8')
    let source = raw
    if (fileUrl.pathname.endsWith('.vue')) {
      source = [...raw.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n')
      const template = raw.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')
      const selfBasename = fileUrl.pathname.split('/').pop()?.replace(/(\.client)?\.vue$/, '') ?? ''
      for (const m of template.matchAll(/<([A-Z][A-Za-z0-9]+)/g)) {
        const tag = m[1]
        if (tag.startsWith('UContent') || tag.startsWith('UColorMode')) {
          if (!new RegExp(`\\b${tag}\\b`).test(source)) unimportedTags.push(`${fileUrl.pathname}: ${tag} (optional @nuxt/ui tag)`)
          continue
        }
        if (tag.startsWith('U') || tag.startsWith('Define') || tag.startsWith('Reuse') || tag === selfBasename || builtinTags.has(tag)) continue
        if (!new RegExp(`\\b${tag}\\b`).test(source)) unimportedTags.push(`${fileUrl.pathname}: ${tag}`)
      }
    }
    const stripped = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const importBlocks = [...stripped.matchAll(/import\s+(?:type\s+)?([\s\S]*?)\s+from\s+["'][^"']+["']/g)].map(m => m[1]).join('\n')
    const useCalls = [...stripped.matchAll(/(?<![.\w$])(use[A-Z][A-Za-z0-9_]*)\s*\(/g)].map(m => m[1])
    const helperCalls = autoImportHelpers.filter(name => new RegExp(`(?<![.\\w$])${name}\\s*\\(`).test(stripped))
    const calls = new Set([...useCalls, ...helperCalls])
    for (const name of calls) {
      const importedRe = new RegExp(`\\b${name}\\b`)
      const declaredRe = new RegExp(`(?:function|const|let|var)\\s+${name}\\b`)
      if (!importedRe.test(importBlocks) && !declaredRe.test(stripped)) {
        missing.push(`${fileUrl.pathname}: ${name}`)
      }
    }
  }
  assert.deepEqual(missing, [])
  assert.deepEqual(unimportedTags, [])
})
