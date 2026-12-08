import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { TableColumn } from '@nuxt/ui'
import type { Column } from '#v/types'
import { getColumnKey } from '#v/utils/columns'

export interface ColumnPreferences {
  visibility: Record<string, boolean>
  pinning: { left: string[], right: string[] }
  order: string[]
  sizing: Record<string, number>
}

function defaultPreferences(): ColumnPreferences {
  return { visibility: {}, pinning: { left: [], right: [] }, order: [], sizing: {} }
}

const fixedColumns = new Set(['select', 'expand', 'actions'])
const regions = ['left', 'unfixed', 'right'] as const

export function describeColumn(column: { accessorKey?: unknown, id?: unknown, header?: unknown }) {
  const key = getColumnKey(column)
  return { key, label: typeof column.header === 'string' ? column.header : key }
}

export function useResourceColumnSettings<T>(
  settingsKey: () => string,
  columns: () => TableColumn<T>[],
  fixedLeft: () => string[],
  fixedRight: () => string[] = () => ['actions']
) {
  const preferences = useLocalStorage(() => `v:resource-table:${settingsKey()}`, defaultPreferences(), { mergeDefaults: true })
  const visibility = computed({
    get: () => preferences.value.visibility,
    set: (value) => {
      preferences.value.visibility = value
    }
  })
  const pinning = computed({
    get: () => ({
      left: [...fixedLeft(), ...(preferences.value.pinning?.left ?? []).filter(key => !fixedColumns.has(key))],
      right: [...(preferences.value.pinning?.right ?? []).filter(key => !fixedColumns.has(key)), ...fixedRight()]
    }),
    set: (value) => {
      preferences.value.pinning = {
        left: value?.left ?? [],
        right: value?.right ?? []
      }
    }
  })
  const sizing = computed({
    get: () => preferences.value.sizing,
    set: (value) => {
      preferences.value.sizing = value
    }
  })
  const order = computed({
    get: () => preferences.value.order,
    set: (value) => {
      preferences.value.order = value
    }
  })

  const columnLabels = computed(() => columns().map(describeColumn))
  const fieldLabels = computed(() => Object.fromEntries(columnLabels.value.map(({ key, label }) => [key, label])))
  const configurable = computed(() => {
    const ranks = new Map(order.value.map((key, index) => [key, index]))
    return columnLabels.value.toSorted((a, b) =>
      (ranks.get(a.key) ?? order.value.length) - (ranks.get(b.key) ?? order.value.length)
    )
  })
  const settingsColumns = computed<Column[]>(() => {
    const left = new Set(pinning.value.left)
    const right = new Set(pinning.value.right)
    return configurable.value.map(({ key }) => ({
      accessorKey: key,
      checked: visibility.value[key] !== false,
      fixed: left.has(key) ? 'left' : right.has(key) ? 'right' : 'unfixed'
    }))
  })

  function saveSettings(columns: Column[]) {
    const byRegion = regions.map(region => columns.filter(column => column.fixed === region).map(column => column.accessorKey))
    const [left = [], , right = []] = byRegion
    preferences.value = {
      ...preferences.value,
      order: [...fixedLeft(), ...byRegion.flat(), 'resource-spacer', ...fixedRight()],
      pinning: { left, right },
      visibility: Object.fromEntries(columns.map(column => [column.accessorKey, column.checked !== false]))
    }
  }
  function updateColumnGroup(columns: Column[], region: Column['fixed']) {
    const keys = new Set(columns.map(column => column.accessorKey))
    saveSettings([
      ...columns.map(column => ({ ...column, fixed: region })),
      ...settingsColumns.value.filter(column => column.fixed !== region && !keys.has(column.accessorKey))
    ])
  }
  function fixColumn(column: Column, region: Column['fixed']) {
    saveSettings(settingsColumns.value.map(item => item.accessorKey === column.accessorKey ? { ...item, fixed: region } : item))
  }
  function reorderColumn(sourceKey: string, targetKey: string, position: 'before' | 'after') {
    if (sourceKey === targetKey) return
    const current = settingsColumns.value
    const sourceCol = current.find(col => col.accessorKey === sourceKey)
    const targetCol = current.find(col => col.accessorKey === targetKey)
    if (!sourceCol || !targetCol || sourceCol.fixed !== targetCol.fixed) return
    const region = sourceCol.fixed
    const regionCols = current.filter(col => col.fixed === region && col.accessorKey !== sourceKey)
    const targetIndex = regionCols.findIndex(col => col.accessorKey === targetKey)
    if (targetIndex < 0) return
    const insertAt = position === 'after' ? targetIndex + 1 : targetIndex
    regionCols.splice(insertAt, 0, sourceCol)
    updateColumnGroup(regionCols, region)
  }
  function toggleColumn({ accessorKey }: Column) {
    visibility.value = { ...visibility.value, [accessorKey]: visibility.value[accessorKey] === false }
  }
  function showAllColumns() {
    visibility.value = {}
  }
  function viewColumnSettings(settings: ColumnPreferences = preferences.value): ColumnPreferences {
    const keys = new Set(columnLabels.value.map(column => column.key))
    const left = [...new Set(settings.pinning.left.filter(key => keys.has(key)))]
    const pinnedLeft = new Set(left)
    const right = [...new Set(settings.pinning.right.filter(key => keys.has(key) && !pinnedLeft.has(key)))]
    const visibility = Object.fromEntries(Object.entries(settings.visibility).filter(([key]) => keys.has(key)))
    if ([...keys].every(key => visibility[key] === false)) {
      const first = keys.values().next().value
      if (first !== undefined) visibility[first] = true
    }
    return {
      visibility,
      pinning: { left, right },
      order: [...new Set(settings.order.filter(key => keys.has(key)))],
      sizing: Object.fromEntries(Object.entries(settings.sizing).filter(([key, width]) => keys.has(key) && Number.isFinite(width) && width > 0))
    }
  }
  function restoreColumnSettings(settings: ColumnPreferences) {
    const current = viewColumnSettings(settings)
    preferences.value = {
      ...current,
      order: current.order.length ? [...fixedLeft(), ...current.order, 'resource-spacer', 'actions'] : []
    }
  }
  function resetColumnSettings() {
    preferences.value = defaultPreferences()
  }
  const hiddenColumnCount = computed(() =>
    columnLabels.value.filter(({ key }) => visibility.value[key] === false).length
  )
  const isDefaultColumnSettings = computed(() => {
    const current = viewColumnSettings()
    return !hiddenColumnCount.value
      && !Object.keys(current.sizing).length
      && !current.pinning.left.length
      && !current.pinning.right.length
      && !current.order.length
  })

  return {
    visibility,
    pinning,
    sizing,
    order,
    fieldLabels,
    configurable,
    settingsColumns,
    hiddenColumnCount,
    isDefaultColumnSettings,
    updateColumnGroup,
    fixColumn,
    reorderColumn,
    toggleColumn,
    showAllColumns,
    resetColumnSettings,
    viewColumnSettings,
    restoreColumnSettings
  }
}
