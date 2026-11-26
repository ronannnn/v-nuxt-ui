import type { BadgeProps, TableRow } from '@nuxt/ui'
import type { resourceCardColumnCounts, resourceCardLayouts } from '#v/constants/table'

export type ResourceTableLayout = keyof typeof resourceCardLayouts
export type ResourceCardColumns = typeof resourceCardColumnCounts[number]

export interface ResourceCardView {
  defaultLayout?: ResourceTableLayout
  /** Maximum cards per row. Fewer fit in narrow containers. Defaults to 1. */
  columns?: ResourceCardColumns
  titleField?: string
  statusField?: string | null
  statusColor?: (status: ResourceCardValue) => BadgeProps['color']
  fields?: string[]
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
  titleField: string
  statusField: string | null
  fields: string[]
}

export type ResourceCardSlots<T> = {
  'card'?: (props: { row: TableRow<T>, title: string, status?: ResourceCardValue, fields: ResourceCardValue[] }) => any
  'card-field'?: (props: { row: TableRow<T>, field: ResourceCardValue, value: unknown }) => any
  'expanded'?: (props: { row: TableRow<T> }) => any
} & Record<string, ((props: any) => any) | undefined>
