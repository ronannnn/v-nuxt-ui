import { createSharedComposable, StorageSerializers, useLocalStorage } from '@vueuse/core'
import { defaultTableSizes, tableSpacingOptions } from '#v/constants/tableSizes'
import { defaultTableDisplay } from '#v/constants/tableDisplay'

export const defaultTableDisplaySettings = { ...defaultTableDisplay, ...defaultTableSizes }
export type TableDisplaySettings = typeof defaultTableDisplaySettings
const displayKeys = Object.keys(defaultTableDisplay) as (keyof typeof defaultTableDisplay)[]
const spacingKeys = Object.keys(tableSpacingOptions) as (keyof typeof tableSpacingOptions)[]

function closestSize<N extends number>(value: unknown, options: readonly N[], fallback: N) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return options.reduce((nearest, option) =>
    Math.abs(value - option) < Math.abs(value - nearest) ? option : nearest
  )
}

export const useTableDisplaySettings = createSharedComposable(() =>
  useLocalStorage('v:table:appearance', { ...defaultTableDisplaySettings }, {
    serializer: {
      ...StorageSerializers.object,
      read: (raw) => {
        const saved = StorageSerializers.object.read(raw)
        const display = { ...defaultTableDisplaySettings }
        for (const key of displayKeys) {
          if (typeof saved?.[key] === 'boolean') display[key] = saved[key]
        }
        for (const key of spacingKeys) {
          display[key] = closestSize(saved?.[key], tableSpacingOptions[key], display[key])
        }
        return display
      }
    }
  })
)
