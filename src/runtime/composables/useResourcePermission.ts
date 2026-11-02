import { computed, ref, toValue, watch, onScopeDispose, type MaybeRefOrGetter } from 'vue'
import type { ResourcePermission, PolicyAction, ColumnCapability } from '#v/types'
import { getResourcePermission } from './api/usePolicyApi'
import { useAuth } from './useAuth'
import { canAccess, canAccessColumn } from '../utils/permissions'

export function useResourcePermission(resource: MaybeRefOrGetter<string>) {
  const { loginUser } = useAuth()
  const permission = ref<ResourcePermission | null>(null)
  const loading = ref(false)
  const error = ref<Error | null>(null)
  let generation = 0
  let controller: AbortController | undefined
  async function reload() {
    const current = ++generation
    controller?.abort()
    permission.value = null
    error.value = null
    const name = toValue(resource)
    if (!name || !loginUser.value?.id) {
      loading.value = false
      return
    }
    controller = new AbortController()
    loading.value = true
    try {
      const { data } = await getResourcePermission(name, controller.signal)
      if (current !== generation) return
      if (data.value.error) error.value = data.value.error
      else permission.value = data.value.data
    } catch (cause) {
      if (current === generation && !controller.signal.aborted) error.value = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      if (current === generation) loading.value = false
    }
  }
  watch([() => toValue(resource), () => loginUser.value?.id], reload, { immediate: true })
  onScopeDispose(() => {
    generation++
    controller?.abort()
  })
  return {
    permission, loading, error, reload,
    can: (action: PolicyAction) => canAccess(permission.value, action),
    canColumn: (key: string, action: keyof ColumnCapability) => canAccessColumn(permission.value, key, action),
    ready: computed(() => permission.value !== null)
  }
}
