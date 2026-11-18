import type { Size } from '#v/types'

export type TableDensity = 'compact' | 'standard' | 'comfortable' | 'spacious'
export const RESOURCE_TABLE_HEADER_HEIGHT = 36

export const tableSizePresets: Record<TableDensity, { rowHeight: number, button: Size, icon: number, cell: string }> = {
  compact: { rowHeight: 32, button: 'xs', icon: 12, cell: 'py-0 text-xs' },
  standard: { rowHeight: 40, button: 'sm', icon: 14, cell: 'py-1 text-sm' },
  comfortable: { rowHeight: 48, button: 'md', icon: 16, cell: 'py-1.5 text-sm' },
  spacious: { rowHeight: 64, button: 'md', icon: 16, cell: 'py-2 text-sm' }
}
