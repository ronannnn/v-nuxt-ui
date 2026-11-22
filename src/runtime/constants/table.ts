import type { WhereQueryColumnOption } from '#v/types'
import type { FieldMetadata } from '#v/infra/contracts'

export function queryFieldIcon(field: Pick<FieldMetadata, 'type' | 'enum'>) {
  if (field.enum?.length) return 'i-lucide-list-filter'
  if (['integer', 'unsigned', 'number', 'decimal'].includes(field.type)) return 'i-lucide-hash'
  if (field.type === 'boolean') return 'i-lucide-square-check'
  if (['date', 'datetime', 'time'].includes(field.type)) return 'i-lucide-calendar'
  return 'i-lucide-text'
}

export const tableWhereQueryItemIconMap: Map<WhereQueryColumnOption<any>['type'], string> = new Map([
  ['async-select', 'i-lucide-list-check'],
  ['date-picker', 'i-lucide-calendar-cog'],
  ['input', 'i-lucide-text-cursor-input'],
  ['input-number', 'i-lucide-hash'],
  ['select', 'i-lucide-list-check'],
  ['custom', 'i-lucide-sliders-horizontal'],
  ['unknown', 'i-lucide-circle-question-mark']
])
