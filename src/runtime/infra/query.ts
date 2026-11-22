import type { Expansion, Filter, QueryMetadata, QueryRequest } from './contracts'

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
  if (query.fields) {
    const seen = new Set<string>()
    for (const key of query.fields) {
      if (seen.has(key)) throw new Error(`Duplicate field: ${key}`)
      seen.add(key)
      if (!find(key).readable) throw new Error(`Unreadable field: ${key}`)
    }
  }
  query.sort?.forEach((sort) => {
    if (!find(sort.field).sortable)
      throw new Error(`Unsortable field: ${sort.field}`)
  })
  if (query.page) {
    const mode = query.page.mode ?? 'offset'
    if (!metadata.paginationModes.includes(mode))
      throw new Error('Unsupported pagination mode')
    if (mode === 'cursor' && 'number' in query.page && query.page.number !== undefined)
      throw new Error('Cursor pagination must not specify page number')
    if (mode === 'offset' && 'after' in query.page && query.page.after !== undefined)
      throw new Error('Offset pagination must not specify cursor after')
    if (
      query.page.size !== undefined
      && (query.page.size < 0 || query.page.size > metadata.maxPageSize)
    )
      throw new Error('Page size exceeds metadata limit')
  }

  let nodes = 0
  function visit(filter: Filter, depth: number) {
    if (++nodes > 100) throw new Error('Filter exceeds node limit')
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
      ) {
        if (Object.hasOwn(filter, 'value'))
          throw new Error('Unary filters must omit value')
      } else if (filter.op === 'between') {
        const { start, end } = filter.value ?? {}
        if (start === undefined && end === undefined)
          throw new Error(`Range filter requires start or end: ${filter.field}`)
        if (start !== undefined && end !== undefined && start > end)
          throw new Error(`Range start exceeds end: ${filter.field}`)
      } else if (filter.op === 'in' || filter.op === 'not_in') {
        if (!Array.isArray(filter.value))
          throw new Error(`Set filter requires array value: ${filter.field}`)
        if (filter.value.some(item => item === null))
          throw new Error(`Set filter must not contain null: ${filter.field}`)
        if (field.enum?.length && filter.value.some(item => !field.enum!.includes(String(item))))
          throw new Error(`Invalid enum filter value: ${filter.field}`)
      } else if (field.enum?.length && filter.value != null && !field.enum.includes(String(filter.value))) {
        throw new Error(`Invalid enum filter value: ${filter.field}`)
      }
    } else {
      const relation = metadata.relations.find(
        r => r.name === filter.relation
      )
      if (!relation?.filterable)
        throw new Error(`Unsupported relation: ${filter.relation}`)
      if ('some' in filter) visit(filter.some, depth + 1)
      else if ('none' in filter) visit(filter.none, depth + 1)
    }
  }
  if (query.filter) visit(query.filter, 1)

  function visitExpand(expand: Record<string, Expansion>, depth: number) {
    if (depth > 4) throw new Error('Expand is too deep')
    for (const [name, spec] of Object.entries(expand)) {
      if (depth === 1) {
        const relation = metadata.relations.find(r => r.name === name)
        if (!relation?.expandable)
          throw new Error(`Unsupported expand relation: ${name}`)
      }
      if (spec.expand) visitExpand(spec.expand, depth + 1)
    }
  }
  if (query.expand) visitExpand(query.expand, 1)
}

export function rowsToCSV(
  rows: Record<string, unknown>[],
  fields: readonly string[],
  headers?: readonly string[]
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
  const headerRow = headers && headers.length === fields.length ? headers : fields
  return (
    '\uFEFF'
    + [
      headerRow.map(escape).join(','),
      ...rows.map(row => fields.map(field => escape(row[field])).join(','))
    ].join('\r\n')
  )
}
