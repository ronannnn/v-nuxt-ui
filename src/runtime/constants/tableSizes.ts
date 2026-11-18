import type { Size } from '#v/types'

export type TableDensity = 'compact' | 'standard' | 'comfortable' | 'spacious'
export const tableSizePresets: Record<TableDensity, { rowHeight: number, headerHeight: number, button: Size, pagination: Size, icon: number, cell: string }> = {
  compact: { rowHeight: 32, headerHeight: 36, button: 'xs', pagination: 'xs', icon: 12, cell: 'py-0 text-xs' },
  standard: { rowHeight: 40, headerHeight: 36, button: 'sm', pagination: 'xs', icon: 14, cell: 'py-1 text-sm' },
  comfortable: { rowHeight: 48, headerHeight: 36, button: 'md', pagination: 'xs', icon: 16, cell: 'py-1.5 text-sm' },
  spacious: { rowHeight: 64, headerHeight: 36, button: 'md', pagination: 'xs', icon: 16, cell: 'py-2 text-sm' }
}
