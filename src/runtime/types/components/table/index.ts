import type { ButtonProps, DropdownMenuItem } from '@nuxt/ui'

export * from './pagination'
export * from './column'

export type RowActionProps<T> = {
  label?: string
  icon?: string
  type?: DropdownMenuItem['type']
  color?: ButtonProps['color']
  fn?: (model: T) => void
  refetchAfterFn?: boolean
  fnWithModal?: (model: T) => Promise<boolean>
  asyncFn?: (model: T) => Promise<void>
  children?: RowActionProps<T>[]
}

export * from './card-view'
