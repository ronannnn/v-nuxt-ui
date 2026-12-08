import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { computed, effectScope, ref } from 'vue'

const runtimeRoot = new URL('../../src/runtime/', import.meta.url)

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '#v-resource-excel') {
      return nextResolve(new URL('utils/resourceExcelUnavailable.ts', runtimeRoot).href, context)
    }
    if (specifier === '#v/composables/useLibraryLocale') {
      return nextResolve(new URL('data:text/javascript,export function useLibraryLocale(){return {text:(zh)=>zh,number:(n)=>String(n)}}', import.meta.url).href, context)
    }
    if (specifier.startsWith('#v/')) {
      const target = specifier.slice(3)
      const withExt = /\.[a-z]+$/i.test(target) ? target : `${target}.ts`
      return nextResolve(new URL(withExt, runtimeRoot).href, context)
    }
    if (specifier === './tagA' && context.parentURL?.includes('/utils/download/')) {
      return nextResolve('./tagA.ts', context)
    }
    if (specifier === './csv' && context.parentURL?.includes('/infra/')) {
      return nextResolve('../utils/csv.ts', context)
    }
    if (specifier === './contracts' && context.parentURL?.includes('/infra/')) {
      return nextResolve('./contracts.ts', context)
    }
    return nextResolve(specifier, context)
  }
})

const { useResourceTableActions } = await import('../../src/runtime/composables/table/useResourceTableActions.ts')
const { useResourceColumnSettings } = await import('../../src/runtime/composables/table/useResourceColumnSettings.ts')
const { TABLE_HIDE_LAST_ROW_BORDER_CLASS } = await import('../../src/runtime/utils/tableStyle.ts')

function setupActions(overrides = {}) {
  const settingsKey = ref('demo:users')
  const items = ref([
    { id: 1, name: 'Alice' },
    { id: 2, name: 'Bob' }
  ])
  const page = ref(1)
  const total = ref(4)
  const selection = ref({})
  const expanded = ref({})
  const deletedBatches = []
  const deletedSingles = []
  let refreshes = 0

  const scope = effectScope()
  const actions = scope.run(() => useResourceTableActions({
    source: () => ({
      batchDelete: async (ids) => {
        deletedBatches.push(ids)
      },
      delete: async (id) => {
        deletedSingles.push(id)
      },
      ...overrides.source
    }),
    title: () => 'Users',
    settingsKey: () => settingsKey.value,
    rowKey: () => 'id',
    readOnly: () => false,
    items,
    total,
    page,
    loading: ref(false),
    request: computed(() => ({})),
    selection,
    expanded,
    configurable: computed(() => [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Name' }]),
    visibility: ref({}),
    overflowed: ref(new Set()),
    can: () => true,
    canColumn: () => true,
    refresh: async () => {
      refreshes += 1
    },
    requestToolbarOverlay: () => {},
    onCreate: () => {},
    onEdit: () => {},
    onDetail: () => {}
  }))

  return {
    scope,
    settingsKey,
    items,
    page,
    selection,
    actions,
    deletedBatches,
    deletedSingles,
    getRefreshes: () => refreshes
  }
}

test('preserves selected rows and IDs across page navigation and merges page-level actions', () => {
  const { scope, items, page, selection, actions } = setupActions()
  try {
    selection.value = { 1: true }
    assert.deepEqual(actions.selectedIds.value, [1])
    assert.deepEqual(actions.selectedRows.value, [{ id: 1, name: 'Alice' }])
    assert.equal(actions.pageSelectedCount.value, 1)

    // Move to page 2 while preserving page 1 cache.
    page.value = 2
    items.value = [
      { id: 3, name: 'Carol' },
      { id: 4, name: 'Dave' }
    ]
    assert.deepEqual(actions.selectedIds.value, [1])
    assert.deepEqual(actions.selectedRows.value, [{ id: 1, name: 'Alice' }])
    assert.equal(actions.pageSelectedCount.value, 0)

    // Select all on page 2 must merge with page 1's selection.
    actions.selectAllOnPage()
    assert.deepEqual(actions.selectedIds.value, [1, 3, 4])
    assert.equal(actions.pageSelectedCount.value, 2)
    assert.deepEqual(actions.selectedRows.value, [
      { id: 1, name: 'Alice' },
      { id: 3, name: 'Carol' },
      { id: 4, name: 'Dave' }
    ])

    // Selection menu categorizes current-page and cross-page actions cleanly.
    const groups = actions.bulkSelectionMenuItems.value
    assert.equal(groups.length, 2)
    assert.equal(groups[0][0].label, '当前页')
    assert.equal(groups[1][0].label, '跨页与全局')
    const flatItems = groups.flat()
    assert.ok(flatItems.some(item => item.label === '取消本页选择'))
    assert.ok(flatItems.some(item => item.label === '仅保留本页' && item.slot === 'clear-other'))
    assert.ok(flatItems.some(item => item.label === '清除全部已选' && item.slot === 'clear-all'))

    // Keeping only current page drops selections from page 1.
    flatItems.find(item => item.label === '仅保留本页').onSelect()
    assert.deepEqual(actions.selectedIds.value, [3, 4])

    // Moving to an unselected page when cross-page items exist offers clearing other pages.
    selection.value = { 1: true, 3: true }
    actions.bulkSelectionMenuItems.value.flat().find(item => item.label === '反选本页').onSelect()
    assert.deepEqual(actions.selectedIds.value, [1, 4])

    selection.value = { 1: true }
    assert.equal(actions.pageSelectedCount.value, 0)
    assert.ok(actions.bulkSelectionMenuItems.value.flat().some(item => item.label === '取消其他页' && item.slot === 'clear-other'))
  } finally {
    scope.stop()
  }
})

test('deleting records only removes deleted IDs from selection and clears cache on settingsKey change', async () => {
  const { scope, settingsKey, items, page, selection, actions, deletedSingles } = setupActions()
  try {
    selection.value = { 1: true }
    page.value = 2
    items.value = [{ id: 3, name: 'Carol' }, { id: 4, name: 'Dave' }]

    // Delete unselected item 3 on page 2 via single delete; item 1 on page 1 stays selected.
    actions.askDelete([3])
    await actions.remove()
    assert.deepEqual(deletedSingles, [3])
    assert.deepEqual(actions.selectedIds.value, [1])

    // Switching settingsKey clears cached rows when selection resets.
    settingsKey.value = 'demo:roles'
    selection.value = {}
    assert.deepEqual(actions.selectedRows.value, [])
  } finally {
    scope.stop()
  }
})

test('useResourceColumnSettings respects custom fixedRight', () => {
  const scope = effectScope()
  try {
    const cols = scope.run(() => useResourceColumnSettings(
      () => 'test:embedded',
      () => [{ accessorKey: 'name', header: 'Name' }],
      () => [],
      () => []
    ))
    assert.deepEqual(cols.pinning.value.right, [])
    cols.fixColumn({ accessorKey: 'name', checked: true, fixed: 'unfixed' }, 'right')
    assert.deepEqual(cols.order.value, ['name', 'resource-spacer'])
    assert.equal(TABLE_HIDE_LAST_ROW_BORDER_CLASS, '[&_tbody_tr:last-child_td]:border-b-0')
  } finally {
    scope.stop()
  }
})
