import { queryFieldIcon } from '#v/constants/table'
import { parseDate } from '@internationalized/date'
import { TIME_ZONE } from '#v/constants/time'
import { parseDateStrict } from '#v/utils/date'
import type { FieldMetadata, Filter, UnaryOperator, ValueOperator } from '#v/infra/contracts'

export type FilterCondition = Extract<Filter, { field: string }>
export type FilterChoice = { label: string, value: string | number | boolean }

export const filterOperatorLabels: Record<string, [string, string]> = {
  eq: ['等于', 'Equals'],
  ne: ['不等于', 'Not equal'],
  contains: ['包含', 'Contains'],
  not_contains: ['不包含', 'Does not contain'],
  starts_with: ['开头是', 'Starts with'],
  ends_with: ['结尾是', 'Ends with'],
  gt: ['大于', 'Greater than'],
  gte: ['大于等于', 'At least'],
  lt: ['小于', 'Less than'],
  lte: ['小于等于', 'At most'],
  between: ['介于', 'Between'],
  in: ['属于', 'In'],
  not_in: ['不属于', 'Not in'],
  contains_any: ['包含任一', 'Contains any'],
  contains_all: ['包含全部', 'Contains all'],
  is_null: ['为空', 'Is null'],
  is_not_null: ['不为空', 'Is not null'],
  is_empty: ['空文本', 'Is empty'],
  is_not_empty: ['非空文本', 'Is not empty']
}

export function filterFieldItems(
  fields: readonly FieldMetadata[],
  labels?: Record<string, string>,
  choices?: Record<string, FilterChoice[]>
) {
  return fields.filter(field => field.filterable).map(field => ({
    label: labels?.[field.key] ?? field.key,
    value: field.key,
    icon: choices?.[field.key]?.length ? 'i-lucide-list-filter' : queryFieldIcon(field)
  }))
}

export const filterListOperators = ['in', 'not_in', 'contains_any', 'contains_all']
export const filterNumberTypes = ['integer', 'unsigned', 'number', 'decimal']

function supportsDayRange(operators: readonly string[]) {
  return operators.includes('between') || (operators.includes('gte') && operators.includes('lt'))
}

export function filterOperators(field?: FieldMetadata) {
  const operators = field?.operators ?? []
  if (field?.type !== 'string' && (field?.type !== 'datetime' || supportsDayRange(operators))) return operators
  return operators.filter(op => op !== 'in' && op !== 'not_in')
}

function dayRangeFilter(field: string, day: string, operators: readonly string[]): Filter {
  const date = parseDate(day)
  const start = date.toDate(TIME_ZONE).toISOString()
  const end = date.add({ days: 1 }).toDate(TIME_ZONE).toISOString()
  return operators.includes('between')
    ? { field, op: 'between', value: { start, end, includeEnd: false } }
    : { and: [{ field, op: 'gte', value: start }, { field, op: 'lt', value: end }] }
}

/** Datetime values chosen in the calendar represent whole days in the table's time zone. */
export function expandDateListFilters(filter: Filter, fields: ReadonlyMap<string, FieldMetadata>): Filter {
  if ('and' in filter) return { and: filter.and.map(rule => expandDateListFilters(rule, fields)) }
  if ('or' in filter) return { or: filter.or.map(rule => expandDateListFilters(rule, fields)) }
  if ('not' in filter) return { not: expandDateListFilters(filter.not, fields) }
  if (!('field' in filter)) return filter
  const { field, op, value } = filter
  const metadata = fields.get(field)
  const operators = metadata?.operators ?? []
  if (metadata?.type !== 'datetime' || !supportsDayRange(operators)) return filter

  if ((op === 'eq' || op === 'ne') && typeof value === 'string' && parseDateStrict(value).isValid()) {
    const range = dayRangeFilter(field, value, operators)
    return op === 'eq' ? range : { not: range }
  }
  if ((op !== 'in' && op !== 'not_in') || !Array.isArray(value)) return filter

  const days = value.filter((item): item is string => typeof item === 'string' && parseDateStrict(item).isValid())
  if (!days.length) return filter
  const ranges: Filter[] = days.map(day => dayRangeFilter(field, day, operators))
  const exactValues = value.filter(item => typeof item !== 'string' || !days.includes(item))
  if (exactValues.length && op === 'in') ranges.push({ ...filter, value: exactValues })
  const matches = ranges.length === 1 ? ranges[0]! : { or: ranges }
  if (op === 'in') return matches
  return exactValues.length
    ? { and: [{ not: matches }, { ...filter, value: exactValues }] }
    : { not: matches }
}

function filterRuleWidth(rule: Filter, connectorWidth: number): number {
  if ('and' in rule || 'or' in rule) {
    // Leave room for the parent connector and the nested group's inset.
    return filterRowsWidth('and' in rule ? rule.and : rule.or) + 32 + connectorWidth
  }
  if (!('field' in rule) || rule.op.startsWith('is_')) return 448
  if (rule.op === 'between') return 576 + connectorWidth
  if (filterListOperators.includes(rule.op)) return 536
  return 496
}

function filterRowsWidth(rules: readonly Filter[]): number {
  const connectorWidth = rules.length > 1 ? 46 : 0
  return Math.max(0, ...rules.map(rule => filterRuleWidth(rule, connectorWidth)))
}

export function filterPanelWidth(rules: readonly Filter[]) {
  return Math.min(720, Math.max(448, filterRowsWidth(rules)))
}

export function newFilterCondition(field: string, op: string): FilterCondition {
  if (op === 'between') return { field, op, value: {} }
  if (op.startsWith('is_')) return { field, op: op as UnaryOperator }
  return { field, op: op as ValueOperator, value: null }
}

export function initialFilterCondition(field: FieldMetadata, hasChoices: boolean): FilterCondition {
  const operators = filterOperators(field)
  const defaults = field.type === 'date' || field.type === 'datetime'
    ? ['between', 'gte']
    : hasChoices || field.enum?.length ? ['in', 'eq'] : ['contains', 'eq']
  const op = defaults.find(op => operators.includes(op)) ?? operators.find(op => !op.startsWith('is_'))
  return newFilterCondition(field.key, op ?? operators[0] ?? 'eq')
}
