import test from 'node:test'
import assert from 'node:assert/strict'
import { reactive } from 'vue'
import { useColumnActions } from '../../src/runtime/components/table/column/useColumnActions.ts'

function setup(overrides = {}) {
  const events = []
  const props = reactive({
    label: '姓名', accessorKey: 'name', isPinned: false,
    enableOrder: true, enableFilter: true,
    onUpdateOrderOpr: value => events.push(['sort', value]),
    fetchList: async () => events.push(['refresh']),
    onUpdatePinned: value => events.push(['pin', value]),
    onFilterClick: value => events.push(['filter', value]),
    onHideColumn: value => events.push(['hide', value]),
    ...overrides
  })
  const actions = useColumnActions(props)
  const item = label => actions.dropdownItems.value.flat().find(entry => entry.label === label)
  return { props, events, actions, item }
}

test('column actions react to permissions and disable every mutation while loading', () => {
  const { props, actions, item } = setup()
  assert.ok(item('查询此列'))
  assert.equal(item('取消排序'), undefined)
  props.enableOrder = false
  props.enableFilter = false
  assert.equal(item('升序'), undefined)
  assert.equal(item('查询此列'), undefined)
  props.disabled = true
  assert.ok(actions.dropdownItems.value.flat().every(entry => entry.disabled))
})

test('sorting updates before refresh and selecting the active order clears it', async () => {
  const { props, events, item } = setup()
  await item('升序').onSelect()
  assert.deepEqual(events, [['sort', 'asc'], ['refresh']])
  props.isOrdered = true
  props.orderOpr = 'asc'
  await item('升序').onSelect()
  assert.deepEqual(events.slice(-2), [['sort', null], ['refresh']])
  assert.ok(item('取消排序'))
})

test('query focus is preserved once and pin actions toggle the current side', () => {
  const { props, events, actions, item } = setup()
  let prevented = 0
  item('查询此列').onSelect()
  actions.onCloseAutoFocus({ preventDefault: () => prevented++ })
  actions.onCloseAutoFocus({ preventDefault: () => prevented++ })
  assert.equal(prevented, 1)
  assert.deepEqual(events, [['filter', 'name']])
  item('固定在左侧').onSelect()
  props.isPinned = 'left'
  item('固定在左侧').onSelect()
  assert.deepEqual(events.slice(-2), [['pin', 'left'], ['pin', 'unfixed']])
})
