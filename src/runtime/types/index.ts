import type { BadgeProps } from '@nuxt/ui'

export * from './models/index'
export * from './components/index'
export * from './app'
export * from './changelog'
export * from './flowLane'
export * from './locale'
export * from './storage'
export * from './time'

export type Size = import('@nuxt/ui').ButtonProps['size']

export type SelectOption = {
  label: string
  value: any
  color?: BadgeProps['color']
  icon?: BadgeProps['icon']
}
