import type { Filter, QueryMetadata, QueryRequest } from './contracts'

/** Explicit field masks preserve false, zero, null and intentional empty strings. */
export function createDirtyPatch<T extends Record<string, unknown>>(
  original: T,
  draft: T,
  editableFields: readonly string[]
) {
  const patch: Record<string, unknown> = {}
  for (const field of editableFields) {
    if (
      Object.hasOwn(draft, field)
      && JSON.stringify(original[field]) !== JSON.stringify(draft[field])
    )
      patch[field] = draft[field]
  }
  return patch
}

export function validateQuery(
  query: QueryRequest,
  metadata: QueryMetadata
): void {
  const find = (key: string) => {
    const field = metadata.fields.find(f => f.key === key)
    if (!field) throw new Error(`Unknown field: ${key}`)
    return field
  }
  if (query.fields?.length === 0) throw new Error('Fields must not be empty')
  query.fields?.forEach((key) => {
    if (!find(key).readable) throw new Error(`Unreadable field: ${key}`)
  })
  query.sort?.forEach((sort) => {
    if (!find(sort.field).sortable)
      throw new Error(`Unsortable field: ${sort.field}`)
  })
  if (
    query.page
    && !metadata.paginationModes.includes(query.page.mode ?? 'offset')
  )
    throw new Error('Unsupported pagination mode')
  if (
    query.page?.size
    && (query.page.size < 0 || query.page.size > metadata.maxPageSize)
  )
    throw new Error('Page size exceeds metadata limit')
  function visit(filter: Filter, depth: number) {
    if (depth > 8) throw new Error('Filter is too deep')
    if ('and' in filter || 'or' in filter) {
      const children = 'and' in filter ? filter.and : filter.or
      if (!children.length) throw new Error('Filter group must not be empty')
      children.forEach(child => visit(child, depth + 1))
    } else if ('not' in filter) visit(filter.not, depth + 1)
    else if ('field' in filter) {
      const field = find(filter.field)
      if (!field.filterable || !field.operators?.includes(filter.op))
        throw new Error(`Unsupported filter: ${filter.field}/${filter.op}`)
      if (
        ['is_null', 'is_not_null', 'is_empty', 'is_not_empty'].includes(
          filter.op
        )
        && Object.hasOwn(filter, 'value')
      )
        throw new Error('Unary filters must omit value')
    } else {
      const relation = metadata.relations.find(
        r => r.name === filter.relation
      )
      if (!relation?.filterable)
        throw new Error(`Unsupported relation: ${filter.relation}`)
    }
  }
  if (query.filter) visit(query.filter, 1)
}

export function rowsToCSV(
  rows: Record<string, unknown>[],
  fields: readonly string[]
) {
  const escape = (value: unknown) => {
    let text
      = value == null
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
    // Prevent spreadsheet formula execution when opening a CSV export.
    if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`
    return `"${text.replaceAll('"', '""')}"`
  }
  return (
    '\uFEFF'
    + [
      fields.map(escape).join(','),
      ...rows.map(row => fields.map(field => escape(row[field])).join(','))
    ].join('\r\n')
  )
}
