import type { BadgeProps, UserProps } from '@nuxt/ui'

export type ChangelogChangeType = 'added' | 'improved' | 'fixed' | 'breaking'

export interface ChangelogChangeItem {
  type: ChangelogChangeType
  text: string
}

export interface ChangelogRelease {
  version: string
  date: string | Date
  title: string
  description?: string
  badge?: string | BadgeProps
  authors?: UserProps[]
  changes?: ChangelogChangeItem[]
}
