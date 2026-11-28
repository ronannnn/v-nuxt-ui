import type { FieldMetadata } from '#v/infra/contracts'

export const resourceTableMenuUi = { content: 'min-w-36 w-44', item: 'gap-1.5', itemTrailing: 'gap-1' }
export const resourceCardColumnCounts = [1, 2, 3, 4] as const
export const resourceCardGaps = [8, 12, 16] as const
export const resourceCardDensities = [
  { value: 'compact', label: ['紧凑', 'Compact'] },
  { value: 'standard', label: ['标准', 'Standard'] },
  { value: 'comfortable', label: ['宽松', 'Spacious'] }
] as const
export const resourceCardBreakpoint = 640
export const resourceCardLayouts = {
  auto: {
    label: ['跟随宽度', 'Follow width'],
    description: ['空间宽时显示表格，空间窄时显示卡片', 'Shows a table in wide spaces and cards in narrow spaces'],
    icon: 'i-lucide-monitor-smartphone'
  },
  table: {
    label: ['表格', 'Table'],
    description: ['始终显示为表格', 'Always use table view'],
    icon: 'i-lucide-table-2'
  },
  cards: {
    label: ['卡片', 'Cards'],
    description: ['始终显示为卡片', 'Always use card view'],
    icon: 'i-lucide-layout-list'
  }
} as const

export function queryFieldIcon(field: Pick<FieldMetadata, 'type' | 'enum'>) {
  if (field.enum?.length) return 'i-lucide-list-filter'
  if (['integer', 'unsigned', 'number', 'decimal'].includes(field.type)) return 'i-lucide-hash'
  if (field.type === 'boolean') return 'i-lucide-square-check'
  if (['date', 'datetime', 'time'].includes(field.type)) return 'i-lucide-calendar'
  return 'i-lucide-text'
}
