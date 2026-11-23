import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  type MaybeRefOrGetter
} from 'vue'
import type {
  AggregateRequest,
  Filter,
  Metric,
  OffsetPage,
  QueryResult,
  Sort,
  TimeBucket
} from './contracts'

export interface AggregateSource<Row = Record<string, unknown>> {
  aggregate: (
    query: AggregateRequest,
    signal?: AbortSignal
  ) => Promise<QueryResult<Row>>
}

export function useResourceAggregate<Row = Record<string, unknown>>(
  sourceInput: MaybeRefOrGetter<AggregateSource<Row>>,
  initial: AggregateRequest = { metrics: [{ name: 'count', op: 'count' }] }
) {
  const items = shallowRef<Row[]>([])
  const total = ref<number>()
  const loading = ref(false)
  const error = shallowRef<Error>()
  const viewId = ref<number | undefined>(initial.viewId)
  const filter = shallowRef<Filter | undefined>(initial.filter)
  const groupBy = ref<string[] | undefined>(initial.groupBy)
  const buckets = shallowRef<TimeBucket[] | undefined>(initial.buckets)
  const metrics = shallowRef<Metric[]>(initial.metrics)
  const having = shallowRef<Filter | undefined>(initial.having)
  const sort = ref<Sort[] | undefined>(initial.sort)
  const page = ref<OffsetPage | undefined>(initial.page)
  let controller: AbortController | undefined
  let generation = 0

  const request = computed<AggregateRequest>(() => ({
    ...(viewId.value !== undefined ? { viewId: viewId.value } : {}),
    ...(filter.value ? { filter: filter.value } : {}),
    ...(groupBy.value?.length ? { groupBy: groupBy.value } : {}),
    ...(buckets.value?.length ? { buckets: buckets.value } : {}),
    metrics: metrics.value,
    ...(having.value ? { having: having.value } : {}),
    ...(sort.value?.length ? { sort: sort.value } : {}),
    ...(page.value ? { page: page.value } : {})
  }))

  async function refresh() {
    const source = toValue(sourceInput)
    controller?.abort()
    const current = ++generation
    controller = new AbortController()
    const signal = controller.signal
    loading.value = true
    error.value = undefined
    try {
      const result = await source.aggregate(request.value, signal)
      if (current !== generation) return
      items.value = result.items
      total.value = result.total
    } catch (cause) {
      if (current !== generation || signal.aborted) return
      items.value = []
      total.value = undefined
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
    loading.value = false
  }

  onScopeDispose(invalidate)

  return {
    items,
    total,
    loading,
    error,
    viewId,
    filter,
    groupBy,
    buckets,
    metrics,
    having,
    sort,
    page,
    request,
    refresh,
    invalidate
  }
}
