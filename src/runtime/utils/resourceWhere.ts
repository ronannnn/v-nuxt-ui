import type { Filter, ValueOperator } from '../infra/contracts'

export interface LegacyWhereQueryItem<T = any> {
  field: keyof T | string
  opr?: string
  value?: any
}

export interface LegacyWhereQuery<T = any> {
  items?: LegacyWhereQueryItem<T>[]
}

/** Adapt the original field filters without treating false or zero as empty. */
export function resourceWhereFilters<T>(query?: LegacyWhereQuery<T>): Filter[] {
  return (query?.items ?? []).flatMap((item: LegacyWhereQueryItem<T>): Filter[] => {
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

function hasFilterValue(value: unknown): boolean {
  return value != null && value !== '' && (!Array.isArray(value) || value.length > 0)
    && (typeof value !== 'number' || Number.isFinite(value))
}

/** Omit incomplete rules, while retaining explicit empty/null predicates, zero, and false. */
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
    if ('field' in filter && !filter.op.startsWith('is_')) {
      if (filter.op !== 'between') return hasFilterValue(filter.value) ? [filter] : []
      const { start, end, includeStart, includeEnd } = filter.value
      if (!hasFilterValue(start) && !hasFilterValue(end)) return []
      return [{ field: filter.field, op: 'between', value: {
        ...(hasFilterValue(start) ? { start, includeStart } : {}),
        ...(hasFilterValue(end) ? { end, includeEnd } : {})
      } }]
    }
    return [filter]
  })
}

/** Remove the same applied condition from the draft without dropping incomplete or edited rules. */
export function removeMatchingDraftRule(draft: Filter[], applied: Filter[], index: number): Filter[] {
  const selected = applied[index]
  if (!selected) return draft
  let draftIndex = draft.indexOf(selected)
  if (draftIndex < 0) {
    const key = JSON.stringify(selected)
    let occurrence = applied.slice(0, index).filter(rule => JSON.stringify(rule) === key).length
    draftIndex = draft.findIndex((rule) => {
      if (JSON.stringify(compactResourceFilters([rule])[0]) !== key) return false
      return occurrence-- === 0
    })
  }
  return draftIndex < 0 ? draft : draft.toSpliced(draftIndex, 1)
}

/** Field filters and advanced groups are independent constraints, applied together. */
export function combineResourceFilters<T>(query: LegacyWhereQuery<T> | undefined, advanced: Filter[], logic: 'and' | 'or' = 'and'): Filter | undefined {
  const conditions = resourceWhereFilters(query)
  const groups = compactResourceFilters(advanced)
  if (groups.length) conditions.push(logic === 'or' ? { or: groups } : { and: groups })
  return conditions.length ? { and: conditions } : undefined
}

/** Restore saved views from the previous split editor without changing their logic. */
export function restoreResourceFilterDraft<T>(view: {
  rules: Filter[]
  logic?: 'and' | 'or'
  mode?: 'simple' | 'advanced'
  combined?: boolean
  simpleQuery?: LegacyWhereQuery<T>
}): { rules: Filter[], logic: 'and' | 'or' } {
  const fields = view.combined || view.mode === 'simple' ? resourceWhereFilters(view.simpleQuery) : []
  const rules = view.combined || view.mode !== 'simple' ? compactResourceFilters(view.rules) : []
  const logic = view.logic ?? 'and'
  if (!fields.length) return { rules, logic }
  return { rules: logic === 'or' && rules.length > 1 ? [...fields, { or: rules }] : [...fields, ...rules], logic: 'and' }
}
