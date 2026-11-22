import { computed } from 'vue'
import { tableControlHeight } from '#v/constants/tableSizes'
import { useTableDisplaySettings } from './useTableDisplaySettings'

export interface TableAppearance {
  size: 'sm'
  badgeSize: 'sm'
  text: string
  icon: number
  controlHeight: number
  headerHeight: number
  cellInset: number
}

export function useTableAppearance() {
  const settings = useTableDisplaySettings()
  return computed<TableAppearance>(() => ({
    size: 'sm',
    badgeSize: 'sm',
    text: 'text-sm',
    icon: 16,
    controlHeight: tableControlHeight,
    headerHeight: settings.value.headerHeight,
    cellInset: 16
  }))
}
