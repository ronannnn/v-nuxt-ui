import type { ApiRequestOptions } from '#v/types/request'
import { pruneQueryTemplate, pruneWritePayload } from '../../utils/transport'
import { ref } from 'vue'
import type { Ref } from 'vue'
import type { ApiGroup, BatchOprCommand, BatchSaveCommand, CountApi, ListApi, PageResult, RequestResult, QueryTemplate, MutationReceipt } from '#v/types'
import { cloneJson } from '#v/utils/string'
import { useNuxtApp } from 'nuxt/app'

type FetchResult<T> = Promise<{ data: Ref<RequestResult<T>> }>

// 使用 raw $fetch（而非 Nuxt useFetch）以避免组件挂载后调用的限制
export async function useApiFetch<T>(
  url: string | (() => string),
  options?: ApiRequestOptions<T>
): FetchResult<T> {
  const resolvedUrl = typeof url === 'function' ? url() : url
  const api = useNuxtApp().$api as typeof $fetch
  try {
    const result = await api(resolvedUrl, options as any)
    return { data: ref(result) as Ref<RequestResult<T>> }
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause))
    return { data: ref({ error, data: null }) as Ref<RequestResult<T>> }
  }
}

// 根据useApiFetch封装
export async function usePostFetch<T>(url: string, data?: any, customOptions: ApiRequestOptions<T> = {}): FetchResult<T> {
  // 不clone的话，会导致data被修改，会出发请求，不知道为啥
  return await useApiFetch<T>(url, { method: 'POST', body: cloneJson(data), ...customOptions })
}
export async function usePutFetch<T>(url: string, data?: any, customOptions: ApiRequestOptions<T> = {}): FetchResult<T> {
  // 不clone的话，会导致data被修改，会出发请求，不知道为啥
  return await useApiFetch<T>(url, { method: 'PUT', body: cloneJson(data), ...customOptions })
}
export async function useGetFetch<T>(url: string, customOptions: ApiRequestOptions<T> = {}): FetchResult<T> {
  return await useApiFetch<T>(url, { method: 'GET', ...customOptions })
}
export async function useDeleteFetch<T>(url: string, customOptions: ApiRequestOptions<T> = {}): FetchResult<T> {
  return await useApiFetch<T>(url, { method: 'DELETE', ...customOptions })
}

// 根据上述方法封装API调用函数
export function useApiCreate<M>(basePath: string): (model: M, customOptions?: ApiRequestOptions<MutationReceipt>) => FetchResult<MutationReceipt> {
  return function (model: M, customOptions: ApiRequestOptions<MutationReceipt> = {}) {
    return usePostFetch<MutationReceipt>(basePath, pruneWritePayload(model), customOptions)
  }
}
export function useApiBatchCreate<M>(basePath: string): (cmd: BatchSaveCommand<M>, customOptions?: ApiRequestOptions<MutationReceipt[]>) => FetchResult<MutationReceipt[]> {
  return function (cmd: BatchSaveCommand<M>, customOptions: ApiRequestOptions<MutationReceipt[]> = {}) {
    return usePostFetch<MutationReceipt[]>(`${basePath}/batch`, { items: cmd.items.map(pruneWritePayload) }, customOptions)
  }
}
export function useApiUpdate<M>(basePath: string): (model: M, customOptions?: ApiRequestOptions<MutationReceipt>) => FetchResult<MutationReceipt> {
  return function (model: M, customOptions: ApiRequestOptions<MutationReceipt> = {}) {
    return usePutFetch<MutationReceipt>(basePath, pruneWritePayload(model), customOptions)
  }
}
export function useApiBatchUpdate<M>(basePath: string): (cmd: BatchSaveCommand<M>, customOptions?: ApiRequestOptions<MutationReceipt[]>) => FetchResult<MutationReceipt[]> {
  return function (cmd: BatchSaveCommand<M>, customOptions: ApiRequestOptions<MutationReceipt[]> = {}) {
    return usePutFetch<MutationReceipt[]>(`${basePath}/batch`, { items: cmd.items.map(pruneWritePayload) }, customOptions)
  }
}
export function useApiGetById<M>(basePath: string): (id: number, customOptions?: ApiRequestOptions<M>) => FetchResult<M> {
  return function (id: number, customOptions: ApiRequestOptions<M> = {}) {
    return useGetFetch<M>(`${basePath}/${id}`, customOptions)
  }
}
export function useApiGetByString<M>(basePath: string): (param: string, customOptions?: ApiRequestOptions<M>) => FetchResult<M> {
  return function (param: string, customOptions: ApiRequestOptions<M> = {}) {
    return useGetFetch<M>(`${basePath}/${param}`, customOptions)
  }
}
export function useApiDeleteById(basePath: string): (id: number, customOptions?: ApiRequestOptions<void>) => FetchResult<void> {
  return function (id: number, customOptions: ApiRequestOptions<void> = {}) {
    return useDeleteFetch(`${basePath}/${id}`, customOptions)
  }
}
export function useApiBatchDelete(basePath: string): (delReq: BatchOprCommand, customOptions?: ApiRequestOptions<void>) => FetchResult<void> {
  return function (delReq: BatchOprCommand, customOptions: ApiRequestOptions<void> = {}) {
    return usePostFetch(`${basePath}/batch-delete`, delReq, customOptions)
  }
}
export function useApiCount<M>(basePath: string): CountApi<M> {
  return function (payload: Omit<QueryTemplate<M>, 'selectQuery'>, customOptions: ApiRequestOptions<number> = {}) {
    return usePostFetch<number>(`${basePath}/count`, pruneQueryTemplate(payload), customOptions)
  }
}
export function useApiList<M>(basePath: string): ListApi<M> {
  return function (payload: Omit<QueryTemplate<M>, 'selectQuery'>, customOptions: ApiRequestOptions<PageResult<M>> = {}) {
    return usePostFetch<PageResult<M>>(`${basePath}/list`, pruneQueryTemplate(payload), customOptions)
  }
}
export function useApiCountAndList<M>(basePath: string): ListApi<M> {
  return function (payload: Omit<QueryTemplate<M>, 'selectQuery'>, customOptions: ApiRequestOptions<PageResult<M>> = {}) {
    return usePostFetch<PageResult<M>>(`${basePath}/countlist`, pruneQueryTemplate(payload), customOptions)
  }
}

export function useApiExport<M>(basePath: string): ListApi<M> {
  return (query, options = {}) => usePostFetch<PageResult<M>>(`${basePath}/export`, pruneQueryTemplate(query), options)
}

export async function fetchAllPages<M>(list: ListApi<M>, query: Omit<QueryTemplate<M>, 'pagination'> = {}, maxRows = 10000, options: ApiRequestOptions<PageResult<M>> = {}): FetchResult<PageResult<M>> {
  const items: M[] = []
  let result: PageResult<M> | undefined
  for (let page = 1; page <= Math.ceil(maxRows / 500) + 1; page++) {
    const response = await list({ ...query, pagination: { pageNum: page, pageSize: 500 } }, options)
    if (response.data.value.error) return response
    result = response.data.value.data
    if (result.total > maxRows || items.length + result.list.length > maxRows) {
      return { data: ref({ error: new Error(`结果超过 ${maxRows} 条，请缩小查询范围`), data: null }) }
    }
    items.push(...result.list)
    if (result.list.length < 500 || (result.total > 0 && items.length >= result.total)) {
      return { data: ref({ error: null, data: { ...result, list: items, total: items.length, pageNum: 1, pageSize: items.length } }) as Ref<RequestResult<PageResult<M>>> }
    }
  }
  return { data: ref({ error: new Error('分页查询未在限制内结束'), data: null }) }
}

// 根据上述方法封装API调用函数
export const useApi = <M>(basePath: string): ApiGroup<M> => {
  return {
    resource: basePath.split('/').filter(Boolean).at(-1)!.replaceAll('-', '_'),
    listAll: (query, maxRows) => fetchAllPages(useApiList<M>(basePath), query, maxRows),
    export: useApiExport<M>(basePath),
    create: useApiCreate<M>(basePath),
    batchCreate: useApiBatchCreate<M>(basePath),
    update: useApiUpdate<M>(basePath),
    batchUpdate: useApiBatchUpdate<M>(basePath),
    getById: useApiGetById<M>(basePath),
    deleteById: useApiDeleteById(basePath),
    batchDelete: useApiBatchDelete(basePath),
    count: useApiCount<M>(basePath),
    list: useApiList<M>(basePath),
    countAndList: useApiCountAndList<M>(basePath),
    prune: (model: M) => model,
    copy: (_model: M) => ({ id: 0 } as M)
  }
}
