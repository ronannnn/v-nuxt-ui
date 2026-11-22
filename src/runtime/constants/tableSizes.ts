export type TableDensity = 'compact' | 'standard' | 'comfortable' | 'spacious'

export const tableControlHeight = 28

export const tableSpacingOptions = {
  rowHeight: [32, 40, 48, 64],
  headerHeight: [32, 36, 42, 48]
} as const

const defaultSizeIndex = 2
export const defaultTableSizes: Record<keyof typeof tableSpacingOptions, number> = {
  rowHeight: tableSpacingOptions.rowHeight[defaultSizeIndex],
  headerHeight: tableSpacingOptions.headerHeight[defaultSizeIndex]
}
