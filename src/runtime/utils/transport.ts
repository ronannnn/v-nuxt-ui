// Transport writes do not send audit fields, relation display snapshots or UI state.
export function pruneWritePayload<T>(value: T): T {
  if (!value || typeof value !== 'object') return value
  const result = { ...value } as Record<string, unknown>
  for (const key of Object.keys(result)) {
    if (key.startsWith('_') || ['createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'creator', 'updater', 'deletedAt'].includes(key)) Reflect.deleteProperty(result, key)
  }
  return result as T
}
