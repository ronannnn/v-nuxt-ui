import { watch } from 'vue'
import { StorageSerializers, useLocalStorage } from '@vueuse/core'
import type { ResourceCardSettings, ResourceTableLayout } from '#v/types'
import type { Sort } from '#v/infra/contracts'
import type { ColumnPreferences } from './useResourceColumnSettings'
import type { TableDisplaySettings } from './useTableDisplaySettings'
import { validateQuery } from '#v/infra/query'
import type { useResourceQuery } from '#v/infra/useResourceQuery'
import { collectFilterFields } from '#v/utils/tableFilterMeta'
import type { ResourceFilterSnapshot, useResourceTableFilters } from './useResourceTableFilters'

export interface AppliedTableQuery {
  filters: ResourceFilterSnapshot
  sort: Sort[]
}

export interface SavedTableView extends AppliedTableQuery {
  name: string
  columns?: ColumnPreferences
  displaySettings?: TableDisplaySettings
  layout?: ResourceTableLayout
  cardSettings?: ResourceCardSettings
}

type ResourceQuery = Pick<ReturnType<typeof useResourceQuery>, 'filter' | 'sort' | 'metadata' | 'permission' | 'can' | 'canColumn'>
type TableFilters = Pick<ReturnType<typeof useResourceTableFilters>, 'appliedSnapshot' | 'filterRequest' | 'restoreAppliedFilters'>

export function useResourceTableQueryPreferences(
  settingsKey: () => string,
  query: ResourceQuery,
  filters: TableFilters,
  canSearch: () => boolean
) {
  const { metadata, permission, can, canColumn, filter, sort } = query
  const { appliedSnapshot, filterRequest, restoreAppliedFilters } = filters
  const storedQuery = useLocalStorage<AppliedTableQuery | null>(
    () => `v:resource-table-query:${settingsKey()}`,
    null,
    { serializer: StorageSerializers.object, writeDefaults: false, listenToStorageChanges: false }
  )
  let restoredKey: string | undefined

  function allowsFilter(snapshot: ResourceFilterSnapshot) {
    if (!metadata.value || (snapshot.search && !canSearch())) return false
    try {
      const { request } = filterRequest(snapshot)
      if ([...collectFilterFields(request)].some(key => !canColumn(key, 'filter'))) return false
      validateQuery({ filter: request }, metadata.value)
      return true
    } catch {
      return false
    }
  }
  function allowsSort(rule: Sort) {
    return (rule?.direction === 'asc' || rule?.direction === 'desc')
      && canColumn(rule.field, 'sort')
      && metadata.value?.fields.some(field => field.key === rule.field && field.sortable)
  }
  function persistQuery() {
    if (restoredKey !== settingsKey() || !can('view')) return
    storedQuery.value = filter.value || sort.value.length
      ? { filters: appliedSnapshot.value, sort: sort.value }
      : null
  }

  watch(settingsKey, () => {
    restoredKey = undefined
  })
  // Restore after capabilities are published, before the first list request reads the query.
  watch(permission, (grants) => {
    const key = settingsKey()
    if (!grants || !can('view') || restoredKey === key) return
    restoredKey = key
    const saved = storedQuery.value
    if (!saved) return
    if (saved.filters && allowsFilter(saved.filters)) restoreAppliedFilters(saved.filters)
    const seen = new Set<string>()
    sort.value = Array.isArray(saved.sort)
      ? saved.sort.filter((rule) => {
          if (!allowsSort(rule) || seen.has(rule.field)) return false
          seen.add(rule.field)
          return true
        })
      : []
    persistQuery()
  }, { flush: 'sync' })
  watch([appliedSnapshot, sort], persistQuery, { deep: true, flush: 'post' })

  return { allowsFilter, allowsSort }
}
