import { onBeforeUnmount, ref, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { RowHistoryEntry } from '#v/infra/contracts'
import type { DemoRow } from '../../shared/resources'

export interface UseWorkspaceRowHistoryOptions {
  resource: MaybeRefOrGetter<string>
  canView?: MaybeRefOrGetter<boolean>
  pageSize?: number
}

/** Manages server-side row change history loading, filtering, search and incremental Load More. */
export function useWorkspaceRowHistory(options: UseWorkspaceRowHistoryOptions) {
  const pageSize = options.pageSize ?? 5
  const workspace = useWorkspace()
  const auditClient = workspace.client.audit()

  const open = ref(false)
  const row = shallowRef<DemoRow | null>(null)
  const entries = ref<RowHistoryEntry[]>([])
  const loading = ref(false)
  const loadingMore = ref(false)
  const hasMore = ref(false)
  const total = ref<number>()
  const error = ref('')

  let page = 1
  let operation: 'create' | 'update' | 'delete' | undefined
  let search: string | undefined
  let generation = 0
  let controller: AbortController | undefined

  async function fetchPage(target: DemoRow, pageNum: number, append: boolean) {
    if (options.canView !== undefined && !toValue(options.canView)) return
    const current = ++generation
    controller?.abort()
    const nextController = new AbortController()
    controller = nextController
    row.value = target
    open.value = true
    error.value = ''
    if (append) {
      loadingMore.value = true
    } else {
      loading.value = true
    }

    try {
      const res = await auditClient.rowHistory({
        tableName: toValue(options.resource),
        rowId: target.id,
        page: { mode: 'offset', number: pageNum, size: pageSize },
        operation,
        search
      }, nextController.signal)
      if (current === generation && open.value) {
        entries.value = append ? [...entries.value, ...res.items] : res.items
        hasMore.value = Boolean(res.pageInfo?.hasMore)
        total.value = res.total
        page = pageNum
      }
    } catch (cause) {
      if (current === generation && !nextController.signal.aborted) {
        error.value = (cause as Error).message
      }
    } finally {
      if (current === generation) {
        loading.value = false
        loadingMore.value = false
      }
    }
  }

  function openHistory(target: DemoRow) {
    page = 1
    hasMore.value = false
    operation = undefined
    search = undefined
    return fetchPage(target, 1, false)
  }

  function loadMoreHistory() {
    if (!row.value || loadingMore.value || !hasMore.value) return
    return fetchPage(row.value, page + 1, true)
  }

  function onQueryChange(payload: { operation?: 'create' | 'update' | 'delete', search?: string }) {
    if (!row.value) return
    operation = payload.operation
    search = payload.search
    return fetchPage(row.value, 1, false)
  }

  function refreshHistory() {
    if (!row.value) return
    return fetchPage(row.value, 1, false)
  }

  onBeforeUnmount(() => {
    controller?.abort()
  })

  return {
    open,
    row,
    entries,
    loading,
    loadingMore,
    hasMore,
    total,
    error,
    pageSize,
    openHistory,
    loadMoreHistory,
    onQueryChange,
    refreshHistory
  }
}
