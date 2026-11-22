import type { BadgeProps, TableColumn } from '@nuxt/ui'
import type { SelectOption } from '../../index'

export type FixType = 'left' | 'right' | 'unfixed'

export type OrderQueryOpr = 'asc' | 'desc' | null

export type OrderQueryColumnOption = {
  defaultOpr?: OrderQueryOpr
  custom?: boolean
}

export type VColumn<T> = {
  /** Read capabilities required by a computed column. */
  permissionFields?: string[]
  filterOption?: {
    type?: string
    variant?: BadgeProps['variant']
    items?: SelectOption[]
    [key: string]: any
  }
  sortOption?: OrderQueryColumnOption | true
  /** 列是否默认隐藏（控制表格列可见性） */
  initHide?: boolean
  checked?: boolean
  // 使用方法签名以保持 T 的双变，允许 VColumn<Sub> 赋值给 VColumn<Record<string, any>>
  exportCell?(row: T): string | string[]
} & TableColumn<T>
