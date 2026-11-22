import type { Component } from 'vue'
import type { InputMenuProps } from '@nuxt/ui'
import type { QueryRequest, QueryResult } from '#v/infra/contracts'

export interface AsyncOptionsSource<T> {
  query: (query: QueryRequest, signal?: AbortSignal) => Promise<QueryResult<T>>
}

export type VAsyncSelectProps<T> = {
  // meta
  label?: string
  floatingPlaceholder?: boolean
  disabled?: InputMenuProps['disabled']
  placeholder?: InputMenuProps['placeholder']
  size?: InputMenuProps['size']
  icon?: InputMenuProps['icon']

  // query (infra resource client or generic async fetcher)
  source?: AsyncOptionsSource<T>
  fetcher?: (keyword: string, signal: AbortSignal) => Promise<T[]>
  searchFields?: string[]
  extraQuery?: Partial<QueryRequest>
  pageSize?: number
  fetchAll?: boolean

  // options related
  labelField: keyof T
  valueField: keyof T
  parentField?: keyof T
  labelRenderFn?(model: T): string | undefined
  enableEmptyOption?: boolean

  multiple?: boolean
  afterSelect?(selected: T | T[] | undefined): void

  // can create
  canCreate?: boolean
  createModalComponent?: Component
  createModalOpenProps?: Record<string, any>

  roundedNone?: boolean
}

export type AsyncSelectValue = string[] | number[] | string | number | undefined
export type AsyncSelectCombinedValue = {
  values: AsyncSelectValue
  extraModels?: any[]
}
