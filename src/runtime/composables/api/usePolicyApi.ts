import { createSharedComposable } from '@vueuse/core'
import { useApi, useGetFetch } from './useApi'
import type { Policy, RowPolicy, ResourcePermission } from '#v/types'

export const usePolicyApi = createSharedComposable(() => useApi<Policy>('/policies'))
export const useRowPolicyApi = createSharedComposable(() => useApi<RowPolicy>('/row-policies'))
export function getResourcePermission(resource: string, signal?: AbortSignal) {
  return useGetFetch<ResourcePermission>(`/permissions/${encodeURIComponent(resource)}`, { signal })
}
