import type { BadgeProps } from '@nuxt/ui'

export * from './models/index'
export * from './components/index'
export * from './app'
export * from './changelog'
export * from './flowLane'
export * from './locale'
export * from './storage'
export * from './time'
export type * from '../access/engine'
export type * from '../access/provenance'
export type {
  AccessBffAdapterOptions,
  AccessManagementAdapter,
  AccessRoleFormPayload,
  InfraAccessAdapterOptions,
  InfraAccessPaths
} from '../access/adapter'
export type {
  AccessManagementState,
  AccessRuleRow,
  PendingAssignTarget,
  UseAccessManagementOptions
} from '../access/useAccessManagement'

export type Size = import('@nuxt/ui').ButtonProps['size']

export type SelectOption = {
  label: string
  value: any
  color?: BadgeProps['color']
  icon?: BadgeProps['icon']
}
