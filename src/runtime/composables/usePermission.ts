import { computed } from 'vue'
import { useState } from 'nuxt/app'

function normalizePermissions(perms: Iterable<string>): string[] {
  const result = new Set<string>()
  for (const perm of perms) {
    if (typeof perm === 'string') {
      const trimmed = perm.trim()
      if (trimmed) result.add(trimmed)
    }
  }
  return [...result]
}

export function usePermission() {
  const granted = useState<string[]>('v-nuxt-ui:permissions', () => [])
  const permissions = computed<ReadonlySet<string>>(() => new Set(granted.value))

  const setPermissions = (perms: Iterable<string>) => {
    granted.value = normalizePermissions(perms)
  }

  const clearPermissions = () => {
    granted.value = []
  }

  const hasPermissions = (perms: string[] | string): boolean => {
    if (!perms) return false

    if (typeof perms === 'string') {
      const trimmed = perms.trim()
      return !!trimmed && permissions.value.has(trimmed)
    }

    if (!Array.isArray(perms) || perms.length === 0) return false

    return perms.every(perm =>
      typeof perm === 'string'
      && !!perm.trim()
      && permissions.value.has(perm.trim())
    )
  }

  const hasAnyPermission = (perms: string[]): boolean => {
    if (!Array.isArray(perms) || perms.length === 0) return false

    return perms.some(perm =>
      typeof perm === 'string'
      && !!perm.trim()
      && permissions.value.has(perm.trim())
    )
  }

  return {
    permissions,
    setPermissions,
    clearPermissions,
    hasPermissions,
    hasAnyPermission
  }
}
