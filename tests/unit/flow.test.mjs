import test from 'node:test'
import assert from 'node:assert/strict'

const { FLOW_COLORS } = await import(new URL('../../src/runtime/flow/constants/flow.ts', import.meta.url).href)
const { resolvePaletteColor } = await import(new URL('../../src/runtime/constants/colors.ts', import.meta.url).href)

test('FLOW_COLORS uses primary as the first selectable color', () => {
  assert.deepEqual(FLOW_COLORS[0], { color: 'primary', chip: 'primary' })
})

test('resolvePaletteColor returns primary CSS vars', () => {
  assert.equal(resolvePaletteColor('primary', 'border', false), 'var(--ui-color-primary-500)')
  assert.equal(resolvePaletteColor('primary', 'border', true), 'var(--ui-color-primary-400)')
})
