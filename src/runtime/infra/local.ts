import { toValue, type MaybeRefOrGetter } from 'vue'
import type { FieldMetadata, Filter, QueryMetadata, QueryRequest, RangeBounds, ResourcePermission } from './contracts'
import type { QuerySource } from './useResourceQuery'

export interface MatchesFilterOptions {
  normalizeValue?: (field: string, value: unknown) => unknown
  onUnsupportedRelation?: () => boolean
  onUnsupportedOperator?: (op: string) => boolean
}

export interface LocalQuerySourceOptions<Row extends Record<string, any>> {
  rows: MaybeRefOrGetter<Row[]>
  fields: MaybeRefOrGetter<FieldMetadata[]>
  resource: string
  permissions?: MaybeRefOrGetter<Partial<ResourcePermission>>
}

/** Evaluates a standard infra Query AST filter node against an in-memory row record. */
export function matchesFilter(
  row: Record<string, unknown>,
  filter?: Filter,
  options?: MatchesFilterOptions
): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(item => matchesFilter(row, item, options))
  if ('or' in filter) return filter.or.some(item => matchesFilter(row, item, options))
  if ('not' in filter) return !matchesFilter(row, filter.not, options)
  if (!('field' in filter)) {
    return options?.onUnsupportedRelation ? options.onUnsupportedRelation() : true
  }

  const normalize = (val: unknown) =>
    options?.normalizeValue ? options.normalizeValue(filter.field, val) : val
  const actual = normalize(row[filter.field])
  const value = 'value' in filter ? normalize(filter.value) : undefined

  switch (filter.op) {
    case 'eq':
      return actual === value
    case 'ne':
      return actual !== value
    case 'contains':
      return String(actual ?? '').toLowerCase().includes(String(value ?? '').toLowerCase())
    case 'not_contains':
      return !String(actual ?? '').toLowerCase().includes(String(value ?? '').toLowerCase())
    case 'starts_with':
      return String(actual ?? '').startsWith(String(value ?? ''))
    case 'ends_with':
      return String(actual ?? '').endsWith(String(value ?? ''))
    case 'in':
      return Array.isArray(value) && value.some(item => normalize(item) === actual)
    case 'not_in':
      return Array.isArray(value) && !value.some(item => normalize(item) === actual)
    case 'contains_any':
      return Array.isArray(actual) && Array.isArray(value) && value.some(item => actual.includes(normalize(item)))
    case 'contains_all':
      return Array.isArray(actual) && Array.isArray(value) && value.every(item => actual.includes(normalize(item)))
    case 'gt':
      return actual != null && value != null && (actual as any) > (value as any)
    case 'gte':
      return actual != null && value != null && (actual as any) >= (value as any)
    case 'lt':
      return actual != null && value != null && (actual as any) < (value as any)
    case 'lte':
      return actual != null && value != null && (actual as any) <= (value as any)
    case 'is_null':
      return actual == null
    case 'is_not_null':
      return actual != null
    case 'is_empty':
      return actual === '' || (Array.isArray(actual) && actual.length === 0)
    case 'is_not_empty':
      return actual !== '' && actual != null && (!Array.isArray(actual) || actual.length > 0)
    case 'between': {
      const bounds = ('value' in filter ? filter.value : {}) as RangeBounds
      const start = bounds.start === undefined ? undefined : normalize(bounds.start)
      const end = bounds.end === undefined ? undefined : normalize(bounds.end)
      const startOk = start === undefined
        || (actual != null && (bounds.includeStart === false ? (actual as any) > (start as any) : (actual as any) >= (start as any)))
      const endOk = end === undefined
        || (actual != null && (bounds.includeEnd === false ? (actual as any) < (end as any) : (actual as any) <= (end as any)))
      return startOk && endOk
    }
    default:
      return options?.onUnsupportedOperator
        ? options.onUnsupportedOperator(String((filter as { op?: unknown }).op ?? ''))
        : true
  }
}

function filterAndSortRows<Row extends Record<string, any>>(rows: Row[], req: QueryRequest): Row[] {
  const filtered = [...rows].filter(row => matchesFilter(row, req.filter))
  if (req.sort?.length) {
    filtered.sort((a, b) => {
      for (const item of req.sort!) {
        const left = a[item.field]
        const right = b[item.field]
        if (left === right) continue
        if (left == null) return item.direction === 'desc' ? 1 : -1
        if (right == null) return item.direction === 'desc' ? -1 : 1
        return (left < right ? -1 : 1) * (item.direction === 'desc' ? -1 : 1)
      }
      return 0
    })
  }
  return filtered
}

/** Wraps reactive in-memory rows as a QuerySource with export support for VResourceTable and VResourceList. */
export function createLocalQuerySource<Row extends Record<string, any>>(
  options: LocalQuerySourceOptions<Row>
): QuerySource<Row> & {
  exportAll: (req: QueryRequest, onItem: (item: Row) => void, signal?: AbortSignal) => Promise<number>
} {
  return {
    async query(req: QueryRequest) {
      const filtered = filterAndSortRows(toValue(options.rows), req)
      const number = req.page?.mode === 'cursor' ? 1 : Math.max(1, req.page?.number ?? 1)
      const size = Math.max(1, req.page?.size ?? 20)
      const start = (number - 1) * size
      const items = filtered.slice(start, start + size)
      return {
        items,
        total: filtered.length,
        pageInfo: {
          hasMore: start + items.length < filtered.length,
          size,
          number
        }
      }
    },
    async exportAll(req: QueryRequest, onItem: (item: Row) => void, signal?: AbortSignal): Promise<number> {
      const list = filterAndSortRows(toValue(options.rows), req)
      for (const row of list) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        onItem(row)
      }
      return list.length
    },
    async metadata(): Promise<QueryMetadata> {
      return {
        fields: toValue(options.fields),
        relations: [],
        paginationModes: ['offset'],
        maxPageSize: 500
      }
    },
    async permissions(): Promise<ResourcePermission> {
      const custom = toValue(options.permissions)
      const defaultColumns = Object.fromEntries(
        toValue(options.fields).map(field => [field.key, {
          view: field.readable,
          create: false,
          edit: false,
          export: false,
          filter: field.filterable,
          sort: field.sortable
        }])
      )
      return {
        resource: custom?.resource ?? options.resource,
        controlled: custom?.controlled ?? true,
        rowControlled: custom?.rowControlled ?? false,
        actions: custom?.actions ?? { view: true, create: false, edit: false, delete: false, export: false },
        columns: custom?.columns ?? defaultColumns
      }
    }
  }
}
