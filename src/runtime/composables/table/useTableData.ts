import { ref, computed, watch, onMounted, onScopeDispose, type Ref, type ComputedRef } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import type { StatsItem, Pagination, WhereQuery, OrderQuery } from '#v/types'
import { fetchAllPages } from '../api/useApi'
import { useFetching } from '../useBoolean'
import { treeifyModels } from '#v/utils/tree'

const defaultPageSize: number = 10

export function useTableData<T>(props: {
  name: string
  rowKey: keyof T
  apiListFn?: (...args: any[]) => any
  useApiGroup?: (...args: any[]) => any
  fetchAll?: boolean
  treeifyColName?: keyof T
  disableFetchOnMounted?: boolean
  pagination: Ref<Pagination>
  pruneWhereQuery: (query: WhereQuery<T> | undefined) => WhereQuery<T> | undefined
  whereQuery: ComputedRef<WhereQuery<T> | undefined>
  orderQuery: ComputedRef<OrderQuery<T>>
  clearRowSelection: () => void
}) {
  const {
    name,
    rowKey,
    apiListFn,
    useApiGroup,
    fetchAll,
    treeifyColName,
    disableFetchOnMounted,
    pagination,
    pruneWhereQuery,
    whereQuery,
    orderQuery,
    clearRowSelection
  } = props

  const apiGroup = useApiGroup?.()
  const data = ref<T[]>([]) as Ref<T[]>
  const stats = ref<StatsItem[][]>([]) as Ref<StatsItem[][]>

  const treeifyData = computed(() => {
    if (!treeifyColName) return []
    return treeifyModels(data.value, rowKey, treeifyColName, 0)
  })

  const createRow = (model: T) => data.value.unshift(model)

  const updateRow = (model: T) => {
    const index = data.value.findIndex(item => item[rowKey] === model[rowKey])
    if (index !== -1) {
      data.value[index] = model
    }
  }

  const deleteRow = (model: T) => {
    const index = data.value.findIndex(item => item[rowKey] === model[rowKey])
    if (index !== -1) {
      data.value.splice(index, 1)
    }
  }

  // CRUD operations
  const { fetching, startFetching, endFetching } = useFetching()
  const total = ref<number>(0)

  let generation = 0
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    generation++
  })
  async function fetchList(fromStart: boolean = false) {
    const current = ++generation
    if (!apiListFn && !apiGroup?.countAndList) {
      console.warn('No apiListFn or apiGroup.countAndList provided for table:', name)
      return
    }
    try {
      startFetching()
      const list = (apiListFn ?? apiGroup?.countAndList)!
      const query = { whereQuery: pruneWhereQuery(whereQuery.value), orderQuery: orderQuery.value }
      const { data: fetchedData } = fetchAll
        ? await fetchAllPages<T>(list, query)
        : await list({ ...query, pagination: { pageNum: fromStart ? 1 : (pagination.value.pageNum ?? 1), pageSize: pagination.value.pageSize ?? defaultPageSize } })
      if (disposed || current !== generation) return
      if (fetchedData.value.error) {
        data.value = []
        total.value = 0
        stats.value = []
        throw fetchedData.value.error
      }
      if (fetchedData.value?.data) {
        data.value = fetchedData.value.data.list
        total.value = fetchedData.value.data.total
        stats.value = fetchedData.value.data.stats || []
        clearRowSelection()
      }
    } finally {
      if (current === generation && !disposed) endFetching()
    }
  }

  const debouncedFetchList = useDebounceFn(fetchList, 512)

  // watch pagination changes
  watch(
    () => [pagination.value.pageNum, pagination.value.pageSize],
    async () => await fetchList()
  )

  // fetch on mounted
  onMounted(async () => {
    if (!disableFetchOnMounted) {
      await fetchList()
    }
  })

  return {
    data,
    treeifyData,
    stats,
    total,
    createRow,
    updateRow,
    deleteRow,
    fetching,
    fetchList,
    debouncedFetchList
  }
}
