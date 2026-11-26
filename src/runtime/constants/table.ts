import type { FieldMetadata } from '#v/infra/contracts'

export const resourceTableMenuUi = { content: 'min-w-36 w-44', item: 'gap-1.5', itemTrailing: 'gap-1' }
export const resourceCardColumnCounts = [1, 2, 3, 4] as const
export const resourceCardLayouts = {
  table: { label: ['表格', 'Table'], icon: 'i-lucide-table-2' },
  cards: { label: ['卡片', 'Cards'], icon: 'i-lucide-layout-list' },
  auto: { label: ['跟随宽度', 'Follow width'], icon: 'i-lucide-monitor-smartphone' }
} as const

export function queryFieldIcon(field: Pick<FieldMetadata, 'type' | 'enum'>) {
  if (field.enum?.length) return 'i-lucide-list-filter'
  if (['integer', 'unsigned', 'number', 'decimal'].includes(field.type)) return 'i-lucide-hash'
  if (field.type === 'boolean') return 'i-lucide-square-check'
  if (['date', 'datetime', 'time'].includes(field.type)) return 'i-lucide-calendar'
  return 'i-lucide-text'
}
