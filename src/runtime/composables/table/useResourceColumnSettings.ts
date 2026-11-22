import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { TableColumn } from '@nuxt/ui'
import type { Column } from '#v/types'
import { getColumnKey } from '#v/utils/columns'

interface ColumnPreferences {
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
  fixedLeft: () => string[]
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
      right: [...(preferences.value.pinning?.right ?? []).filter(key => !fixedColumns.has(key)), 'actions']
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
      order: [...fixedLeft(), ...byRegion.flat(), 'resource-spacer', 'actions'],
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
  function toggleColumn({ accessorKey }: Column) {
    visibility.value = { ...visibility.value, [accessorKey]: visibility.value[accessorKey] === false }
  }
  function resetColumnSettings() {
    preferences.value = defaultPreferences()
  }

  return { visibility, pinning, sizing, order, fieldLabels, configurable, settingsColumns, updateColumnGroup, fixColumn, toggleColumn, resetColumnSettings }
}
