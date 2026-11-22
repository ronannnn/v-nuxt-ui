import { shallowRef, ref, onScopeDispose } from 'vue'
import type { Filter, QueryRequest } from '../infra/contracts'
import type { VAsyncSelectProps } from '../types/components/async-select'
import { createRequestGate } from '../utils/requestGate'

const MAX_BOUNDED_OPTION_ROWS = 10000

function combineFilters(base?: Filter, search?: Filter): Filter | undefined {
  if (base && search) return { and: [base, search] }
  return base ?? search
}

export function useAsyncOptions<T>(props: VAsyncSelectProps<T>) {
  const models = shallowRef<T[]>([])
  const loading = ref(false)
  const error = shallowRef<Error>()
  const gate = createRequestGate()
  let controller: AbortController | undefined

  function invalidate() {
    gate.invalidate()
    controller?.abort()
    loading.value = false
  }

  async function fetchFromSource(keyword: string, signal: AbortSignal): Promise<T[]> {
    const source = props.source!
    const trimmed = keyword.trim()
    const searchFilter: Filter | undefined = trimmed && props.searchFields?.length
      ? {
          or: props.searchFields.map(field => ({
            field,
            op: 'contains' as const,
            value: trimmed
          }))
        }
      : undefined
    const filter = combineFilters(props.extraQuery?.filter, searchFilter)
    const size = Math.min(500, Math.max(1, props.pageSize ?? (props.fetchAll ? 100 : 20)))

    if (!props.fetchAll) {
      const request: QueryRequest = {
        ...props.extraQuery,
        ...(filter ? { filter } : {}),
        page: { mode: 'offset', number: 1, size }
      }
      const result = await source.query(request, signal)
      return result.items
    }

    const collected: T[] = []
    let page = 1
    while (collected.length < MAX_BOUNDED_OPTION_ROWS) {
      const request: QueryRequest = {
        ...props.extraQuery,
        ...(filter ? { filter } : {}),
        page: { mode: 'offset', number: page, size }
      }
      const result = await source.query(request, signal)
      collected.push(...result.items)
      if (!result.pageInfo?.hasMore || result.items.length < size) break
      page += 1
    }
    return collected.slice(0, MAX_BOUNDED_OPTION_ROWS)
  }

  async function load(keyword = '') {
    controller?.abort()
    controller = new AbortController()
    const token = gate.next()
    loading.value = true
    error.value = undefined
    try {
      const items = props.fetcher
        ? await props.fetcher(keyword.trim(), controller.signal)
        : props.source
          ? await fetchFromSource(keyword, controller.signal)
          : []
      if (!gate.isCurrent(token)) return
      models.value = items
    } catch (cause) {
      if (gate.isCurrent(token) && !controller.signal.aborted) {
        error.value = cause instanceof Error ? cause : new Error(String(cause))
      }
    } finally {
      if (gate.isCurrent(token)) loading.value = false
    }
  }

  onScopeDispose(invalidate)
  return { models, loading, error, load, invalidate }
}
