import type { Column } from '../types/storage'

export function getColumnKey(column: { accessorKey?: unknown, id?: unknown, header?: unknown }): string {
  return String(column.accessorKey ?? column.id ?? (typeof column.header === 'string' ? column.header : ''))
}

// Stored settings may outlive field removal or permission changes. Keep only
// current columns, remove duplicate IDs, and append newly available columns.
export function normalizeColumnPreferences(defaults: Column[], stored: Column[] = []): Column[] {
  const available = new Map(defaults.map(column => [column.accessorKey, column]))
  const seen = new Set<string>()
  const result: Column[] = []
  for (const saved of stored) {
    const initial = available.get(saved.accessorKey)
    if (!initial || seen.has(saved.accessorKey)) continue
    seen.add(saved.accessorKey)
    result.push({ ...initial, ...saved })
  }
  for (const column of defaults) {
    if (!seen.has(column.accessorKey)) result.push({ ...column })
  }
  return result
}
