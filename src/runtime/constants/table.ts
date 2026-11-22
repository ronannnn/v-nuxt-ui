import type { FieldMetadata } from '#v/infra/contracts'

export function queryFieldIcon(field: Pick<FieldMetadata, 'type' | 'enum'>) {
  if (field.enum?.length) return 'i-lucide-list-filter'
  if (['integer', 'unsigned', 'number', 'decimal'].includes(field.type)) return 'i-lucide-hash'
  if (field.type === 'boolean') return 'i-lucide-square-check'
  if (['date', 'datetime', 'time'].includes(field.type)) return 'i-lucide-calendar'
  return 'i-lucide-text'
}
