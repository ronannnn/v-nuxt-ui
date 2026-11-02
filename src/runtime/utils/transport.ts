import type { QueryTemplate, WhereQueryItemGroup } from '../types/query'

export function pruneQueryTemplate<M>(payload: QueryTemplate<M>): QueryTemplate<M> {
  const result = JSON.parse(JSON.stringify(payload)) as QueryTemplate<M>
  const clean = (group: WhereQueryItemGroup<M>) => {
    for (const item of group.items ?? []) {
      delete item.extraData
      delete item.whereQuerySection
    }
    group.groups?.forEach(clean)
  }
  if (result.whereQuery) clean(result.whereQuery as Parameters<typeof clean>[0])
  return result
}

// Transport writes do not send audit fields, relation display snapshots or UI state.
export function pruneWritePayload<T>(value: T): T {
  if (!value || typeof value !== 'object') return value
  const result = { ...value } as Record<string, unknown>
  for (const key of Object.keys(result)) {
    if (key.startsWith('_') || ['createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'creator', 'updater', 'deletedAt'].includes(key)) Reflect.deleteProperty(result, key)
  }
  return result as T
}
