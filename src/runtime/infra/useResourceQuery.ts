import { computed, onScopeDispose, ref, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type {
  Expansion,
  Filter,
  PageInfo,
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
  sourceInput: MaybeRefOrGetter<QuerySource<Row>>,
  initial: QueryRequest = {}
) {
  const items = shallowRef<Row[]>([])
  const total = ref<number>()
  const pageInfo = shallowRef<PageInfo>()
  const loading = ref(false)
  const error = shallowRef<Error>()
  const metadata = shallowRef<QueryMetadata>()
  const permission = shallowRef<ResourcePermission>()
  const paginationMode = ref<'offset' | 'cursor'>(initial.page?.mode ?? 'offset')
  const page = ref(initial.page?.mode === 'cursor' ? 1 : (initial.page?.number ?? 1))
  const size = ref(initial.page?.size ?? 10)
  const cursor = ref<string | undefined>(initial.page?.mode === 'cursor' ? initial.page.after : undefined)
  const cursorStack = ref<(string | undefined)[]>([])
  const includeTotal = ref(initial.includeTotal ?? true)
  const fields = shallowRef<string[] | undefined>(initial.fields)
  const expand = shallowRef<Record<string, Expansion> | undefined>(initial.expand)
  const viewId = ref<number | undefined>(initial.viewId)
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
    ...(fields.value?.length ? { fields: fields.value } : { fields: undefined }),
    filter: filter.value,
    sort: sort.value,
    ...(expand.value ? { expand: expand.value } : {}),
    ...(viewId.value !== undefined ? { viewId: viewId.value } : {}),
    page: paginationMode.value === 'cursor'
      ? { mode: 'cursor', size: size.value, ...(cursor.value ? { after: cursor.value } : {}) }
      : { mode: 'offset', number: page.value, size: size.value },
    includeTotal: paginationMode.value === 'cursor' ? false : includeTotal.value
  }))

  function resetCursor() {
    cursor.value = undefined
    cursorStack.value = []
  }

  function nextCursorPage() {
    if (!pageInfo.value?.hasMore || !pageInfo.value.nextCursor) return false
    cursorStack.value = [...cursorStack.value, cursor.value]
    cursor.value = pageInfo.value.nextCursor
    return true
  }

  function prevCursorPage() {
    if (!cursorStack.value.length) return false
    const stack = [...cursorStack.value]
    cursor.value = stack.pop()
    cursorStack.value = stack
    return true
  }

  async function refresh(reloadCapabilities = false) {
    const source = toValue(sourceInput)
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
        if (meta.maxPageSize && size.value > meta.maxPageSize) {
          size.value = meta.maxPageSize
        }
      }
      if (!can('view')) throw new Error('permission.denied')
      validateQuery(request.value, metadata.value!)
      const result = await source.query(request.value, signal)
      if (current !== generation) return
      items.value = result.items
      pageInfo.value = result.pageInfo
      total.value = result.total
    } catch (cause) {
      if (current !== generation || signal.aborted) return
      items.value = []
      pageInfo.value = undefined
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
    pageInfo.value = undefined
    total.value = undefined
    metadata.value = undefined
    permission.value = undefined
    page.value = 1
    resetCursor()
    loading.value = false
  }
  onScopeDispose(invalidate)
  return {
    items,
    total,
    pageInfo,
    loading,
    error,
    metadata,
    permission,
    paginationMode,
    page,
    size,
    cursor,
    cursorStack,
    includeTotal,
    fields,
    expand,
    viewId,
    filter,
    sort,
    request,
    can,
    canColumn,
    resetCursor,
    nextCursorPage,
    prevCursorPage,
    refresh,
    invalidate
  }
}
