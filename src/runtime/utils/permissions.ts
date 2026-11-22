import type { ResourcePermission, ColumnCapability } from '../infra/contracts'

export type PolicyAction = string

export function canAccess(permission: ResourcePermission | null | undefined, action: PolicyAction): boolean {
  return permission?.actions[action] === true
}
export function canAccessColumn(permission: ResourcePermission | null | undefined, key: string, action: keyof ColumnCapability): boolean {
  const resourceAction = action === 'filter' || action === 'sort' ? 'view' : action
  if (!canAccess(permission, resourceAction)) return false
  if (action === 'export' && !canAccess(permission, 'view')) return false
  if (key === 'id' && ['view', 'filter', 'sort'].includes(action)) return true
  if (permission?.controlled === false && ['view', 'create', 'edit'].includes(action)) return permission.columns[key]?.[action] ?? true
  return permission?.columns[key]?.[action] === true
}

// A preference namespace, not a security token. Enforcement remains server-side.
export function permissionSettingsKey(name: string, userID: number, permission: ResourcePermission | null): string {
  const source = JSON.stringify(permission)
  let hash = 2166136261
  for (let index = 0; index < source.length; index++) hash = Math.imul(hash ^ source.charCodeAt(index), 16777619)
  return `${name}:${userID}:${(hash >>> 0).toString(16)}`
}
