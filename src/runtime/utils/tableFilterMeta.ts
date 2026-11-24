import type { Filter, JsonValue, RangeBounds } from '#v/infra/contracts'

export interface ActiveFilterChip {
  id: string
  kind: 'search' | 'rule' | 'group' | 'quick'
  field?: string
  op?: string
  opLabel?: string
  label: string
  valueText?: string
  ruleIndex?: number
}

/** Collect every leaf field key referenced inside a Filter AST. */
export function collectFilterFields(filter?: Filter, target = new Set<string>()): Set<string> {
  if (!filter) return target
  if ('and' in filter) {
    for (const child of filter.and) collectFilterFields(child, target)
    return target
  }
  if ('or' in filter) {
    for (const child of filter.or) collectFilterFields(child, target)
    return target
  }
  if ('not' in filter) {
    return collectFilterFields(filter.not, target)
  }
  if ('field' in filter && filter.field) {
    target.add(filter.field)
  }
  return target
}

/** Check whether any rule in a filter array references the given field (including nested groups). */
export function hasFilterField(filters: Filter[], field: string): boolean {
  return filters.some(rule => collectFilterFields(rule).has(field))
}

const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/

/** Format an ISO-8601 timestamp into YYYY-MM-DD (for day boundaries) or YYYY-MM-DD HH:mm. */
export function formatIsoTimestamp(raw: string, timeZone = 'Asia/Shanghai'): string | undefined {
  if (!ISO_TIMESTAMP_RE.test(raw)) return undefined
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return undefined
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date).map(part => [part.type, part.value])
  )
  const day = `${parts.year}-${parts.month}-${parts.day}`
  const time = `${parts.hour}:${parts.minute}:${parts.second}`
  if (time === '00:00:00' || time === '23:59:59') return day
  return `${day} ${parts.hour}:${parts.minute}`
}

function lookupValueLabel(item: unknown, valueLabels?: ReadonlyMap<string, string>): string {
  if (valueLabels) {
    const mapped = valueLabels.get(JSON.stringify(item)) ?? valueLabels.get(String(item))
    if (mapped !== undefined) return mapped
  }
  if (typeof item === 'string') {
    const formattedDate = formatIsoTimestamp(item)
    if (formattedDate) return formattedDate
  }
  return String(item)
}

/** Format a filter rule's value into a compact single-line string for active filter chips. */
export function formatFilterChipValue(
  op: string,
  value: JsonValue | RangeBounds | undefined,
  labels?: { yes?: string, no?: string, groupPrefix?: string },
  valueLabels?: ReadonlyMap<string, string>,
  maxItems = 2
): string | undefined {
  if (op.startsWith('is_')) return undefined
  if (value === undefined || value === null) return undefined
  if (op === 'between' && typeof value === 'object' && !Array.isArray(value)) {
    const start = value.start == null ? '…' : lookupValueLabel(value.start, valueLabels)
    const end = value.end == null ? '…' : lookupValueLabel(value.end, valueLabels)
    return `${start} ~ ${end}`
  }
  if (Array.isArray(value)) {
    if (!value.length) return undefined
    const preview = value.slice(0, maxItems).map(item => lookupValueLabel(item, valueLabels)).join(', ')
    return value.length > maxItems ? `${preview} (+${value.length - maxItems})` : preview
  }
  if (typeof value === 'boolean') {
    return value ? (labels?.yes ?? 'Yes') : (labels?.no ?? 'No')
  }
  return lookupValueLabel(value, valueLabels)
}

/** Produce a stable JSON key for comparing filter drafts against the applied snapshot. */
export function serializeFilterSnapshot(rules: Filter[], logic: 'and' | 'or', search: string, quickRules: readonly Filter[] = []): string {
  return JSON.stringify({ rules, logic, search: search.trim(), quickRules })
}

/** Return inclusive row indices in ascending order for Shift-click range selection. */
export function computeRangeSelectionIndices(startIndex: number, endIndex: number): number[] {
  const from = Math.min(startIndex, endIndex)
  const to = Math.max(startIndex, endIndex)
  const indices: number[] = []
  for (let i = from; i <= to; i++) indices.push(i)
  return indices
}
