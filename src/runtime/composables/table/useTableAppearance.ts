import { computed, inject, type ComputedRef, type InjectionKey } from 'vue'
import type { BadgeProps } from '@nuxt/ui'

export const resourceTableAppearanceKey: InjectionKey<ComputedRef<{ badgeSize: BadgeProps['size'] }>> = Symbol('resource-table-appearance')
export function useTableAppearance() {
  return inject(resourceTableAppearanceKey, computed(() => ({ badgeSize: 'sm' as const })))
}
