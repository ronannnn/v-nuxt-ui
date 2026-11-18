import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type {
  Filter,
  QueryMetadata,
  QueryRequest,
  QueryResult,
  ResourcePermission,
  Sort
} from './contracts'
import { validateQuery } from './query'

export interface QuerySource<Row> {
  query: (
    query: QueryRequest,
    signal?: AbortSignal
  ) => Promise<QueryResult<Row>>
  metadata: (signal?: AbortSignal) => Promise<QueryMetadata>
  permissions: (signal?: AbortSignal) => Promise<ResourcePermission>
}

/** Each instance owns cancellation and capabilities. Dispose/recreate on identity changes. */
export function useResourceQuery<Row>(
  source: QuerySource<Row>,
  initial: QueryRequest = {}
) {
  const items = shallowRef<Row[]>([])
  const total = ref<number>()
  const loading = ref(false)
  const error = shallowRef<Error>()
  const metadata = shallowRef<QueryMetadata>()
  const permission = shallowRef<ResourcePermission>()
  const page = ref(1)
  const size = ref(initial.page?.size ?? 10)
  const filter = shallowRef<Filter | undefined>(initial.filter)
  const sort = ref<Sort[]>(initial.sort ?? [])
  let controller: AbortController | undefined
  let generation = 0
  const can = (action: string) => permission.value?.actions[action] === true
  const canColumn = (
    field: string,
    action: 'view' | 'edit' | 'create' | 'export' | 'filter' | 'sort'
  ) => permission.value?.columns[field]?.[action] === true
  const request = computed<QueryRequest>(() => ({
    ...initial,
    filter: filter.value,
    sort: sort.value,
    page: { mode: 'offset', number: page.value, size: size.value },
    includeTotal: true
  }))

  async function refresh(reloadCapabilities = false) {
    controller?.abort()
    const current = ++generation
    controller = new AbortController()
    const signal = controller.signal
    loading.value = true
    error.value = undefined
    try {
      if (reloadCapabilities || !metadata.value || !permission.value) {
        // Keep the current layout while refreshing capabilities; publish the new
        // snapshot together after both requests complete. Identity changes use invalidate().
        const [meta, grants] = await Promise.all([
          source.metadata(signal),
          source.permissions(signal)
        ])
        if (current !== generation) return
        metadata.value = meta
        permission.value = grants
      }
      if (!can('view')) throw new Error('permission.denied')
      validateQuery(request.value, metadata.value!)
      const result = await source.query(request.value, signal)
      if (current !== generation) return
      items.value = result.items
      total.value = result.total
    } catch (cause) {
      if (current !== generation || signal.aborted) return
      items.value = []
      total.value = undefined
      const status = (cause as { status?: number })?.status
      if (status === 401 || status === 403 || !metadata.value || !permission.value) {
        permission.value = undefined
        metadata.value = undefined
      }
      error.value = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      if (current === generation) loading.value = false
    }
  }

  function invalidate() {
    ++generation
    controller?.abort()
    items.value = []
    total.value = undefined
    metadata.value = undefined
    permission.value = undefined
    page.value = 1
    loading.value = false
  }
  onScopeDispose(invalidate)
  return {
    items,
    total,
    loading,
    error,
    metadata,
    permission,
    page,
    size,
    filter,
    sort,
    request,
    can,
    canColumn,
    refresh,
    invalidate
  }
}
