import type { WhereQuery, WhereQueryItem } from '../types/query'
import type { Filter, ValueOperator } from '../infra/contracts'

/** Adapt the original field filters without treating false or zero as empty. */
export function resourceWhereFilters<T>(query?: WhereQuery<T>): Filter[] {
  return (query?.items ?? []).flatMap((item: WhereQueryItem<T>): Filter[] => {
    const field = String(item.field)
    const opr = item.opr
    if (!opr) return []
    if (['is_null', 'is_not_null', 'is_empty', 'is_not_empty'].includes(opr))
      return [{ field, op: opr as 'is_null' }]
    const value = item.value
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) return []
    if (opr.startsWith('range_')) {
      const bounds: Filter[] = []
      if (value.start != null && value.start !== '') bounds.push({ field, op: opr.startsWith('range_gte_') ? 'gte' : 'gt', value: value.start })
      if (value.end != null && value.end !== '') bounds.push({ field, op: opr.endsWith('_lte') ? 'lte' : 'lt', value: value.end })
      return bounds
    }
    const aliases: Record<string, string> = { like: 'contains', not_like: 'not_contains', start_like: 'starts_with', end_like: 'ends_with' }
    const op = (aliases[opr] ?? opr) as ValueOperator
    return [{ field, op, value }]
  })
}

/** Empty editor groups are placeholders, not always-true/always-false API predicates. */
export function compactResourceFilters(filters: Filter[]): Filter[] {
  return filters.flatMap((filter): Filter[] => {
    if ('and' in filter || 'or' in filter) {
      const children = compactResourceFilters('and' in filter ? filter.and : filter.or)
      return children.length ? ['and' in filter ? { and: children } : { or: children }] : []
    }
    if ('not' in filter) {
      const children = compactResourceFilters([filter.not])
      return children.length ? [{ not: children[0]! }] : []
    }
    return [filter]
  })
}

/** Field filters and advanced groups are independent constraints, applied together. */
export function combineResourceFilters<T>(query: WhereQuery<T> | undefined, advanced: Filter[], logic: 'and' | 'or' = 'and'): Filter | undefined {
  const conditions = resourceWhereFilters(query)
  const groups = compactResourceFilters(advanced)
  if (groups.length) conditions.push(logic === 'or' ? { or: groups } : { and: groups })
  return conditions.length ? { and: conditions } : undefined
}
