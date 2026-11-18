import { shallowRef, ref, onScopeDispose } from 'vue'
import { defu } from 'defu'
import type { QueryTemplate } from '../types/query'
import type { VAsyncSelectProps } from '../types/components/async-select'
import { createRequestGate } from '../utils/requestGate'
import { fetchAllPages } from './api/useApi'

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
  async function load(keyword = '') {
    controller?.abort()
    controller = new AbortController()
    const token = gate.next()
    loading.value = true
    error.value = undefined
    try {
      const items = keyword.trim()
        ? [
            ...(props.likeSearchFields ?? []).map(field => ({ field, opr: 'like' as const, value: keyword, andOr: 'or' as const })),
            ...(props.searchFields?.(keyword) ?? [])
          ]
        : []
      const query = defu({ whereQuery: { items } }, props.extraQuery, { pagination: { pageNum: 1, pageSize: 10 } }) as QueryTemplate<T>
      const options = { signal: controller.signal }
      const response = props.fetchAll
        ? await fetchAllPages(props.listApi, query, 10000, options)
        : await props.listApi(query, options)
      if (!gate.isCurrent(token)) return
      if (response.data.value.error) throw response.data.value.error
      models.value = response.data.value.data.list
    } catch (cause) {
      if (gate.isCurrent(token)) error.value = cause instanceof Error ? cause : new Error(String(cause))
    } finally {
      if (gate.isCurrent(token)) loading.value = false
    }
  }
  onScopeDispose(invalidate)
  return { models, loading, error, load, invalidate }
}
