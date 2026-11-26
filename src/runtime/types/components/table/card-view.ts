import type { BadgeProps, TableRow } from '@nuxt/ui'
import type { resourceCardColumnCounts, resourceCardDensities, resourceCardGaps, resourceCardLayouts } from '#v/constants/table'

export type ResourceTableLayout = keyof typeof resourceCardLayouts
export type ResourceCardColumns = typeof resourceCardColumnCounts[number]
export type ResourceCardGap = typeof resourceCardGaps[number]
export type ResourceCardDensity = typeof resourceCardDensities[number]['value']

export interface ResourceCardView {
  defaultLayout?: ResourceTableLayout
  /** Maximum cards per row. Fewer fit in narrow containers. Defaults to 1. */
  columns?: ResourceCardColumns
  /** Gap and outer inset in pixels. Defaults to 12. */
  gap?: ResourceCardGap
  /** Internal card spacing. Defaults to standard. */
  density?: ResourceCardDensity
  titleField?: string
  statusField?: string | null
  statusColor?: (status: ResourceCardValue) => BadgeProps['color']
  fields?: string[]
  fullWidthFields?: string[]
}

export interface ResourceCardField {
  key: string
  label: string
}

export interface ResourceCardValue extends ResourceCardField {
  value: unknown
}

export interface ResourceCardSettings {
  columns: ResourceCardColumns
  gap?: ResourceCardGap
  density?: ResourceCardDensity
  titleField: string
  statusField: string | null
  fields: string[]
  fullWidthFields?: string[]
}

export type ResourceCardSlots<T> = {
  'card'?: (props: { row: TableRow<T>, title: string, status?: ResourceCardValue, fields: ResourceCardValue[] }) => any
  'card-field'?: (props: { row: TableRow<T>, field: ResourceCardValue, value: unknown }) => any
  'expanded'?: (props: { row: TableRow<T> }) => any
} & Record<string, ((props: any) => any) | undefined>
