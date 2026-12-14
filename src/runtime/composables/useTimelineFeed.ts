import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'

export interface TimelineFilterOption {
  key: string
  label: string
  count?: number
}

export interface TimelineFeedQueryPayload {
  filter?: string
  search?: string
}

export interface UseTimelineFeedOptions<TItem> {
  items: () => readonly TItem[]
  filteredItems?: (state: { activeFilter: string, search: string }) => readonly TItem[]
  pageSize: () => number
  serverSide: () => boolean
  total?: () => number | undefined
  hasMore?: () => boolean | undefined
  loadingMore?: () => boolean | undefined
  onQueryChange: (payload: TimelineFeedQueryPayload) => void
  onLoadMore: () => void
  onScrollTop?: () => void
}

export function useTimelineFeed<TItem>(options: UseTimelineFeedOptions<TItem>) {
  const activeFilter = ref('all')
  const search = ref('')
  const visibleCount = ref(options.pageSize())
  let alive = true

  onBeforeUnmount(() => {
    alive = false
  })

  watch(options.pageSize, (nextSize) => {
    if (!options.serverSide() && visibleCount.value < nextSize) {
      visibleCount.value = nextSize
    }
  })

  function emitQueryChange() {
    options.onQueryChange({
      filter: activeFilter.value === 'all' ? undefined : activeFilter.value,
      search: search.value.trim() || undefined
    })
  }

  const debouncedSearchEmit = useDebounceFn(() => {
    if (alive && options.serverSide()) {
      emitQueryChange()
    }
  }, 240)

  const filteredItems = computed<readonly TItem[]>(() => {
    if (options.serverSide()) return options.items()
    return options.filteredItems
      ? options.filteredItems({ activeFilter: activeFilter.value, search: search.value })
      : options.items()
  })

  const displayedItems = computed<readonly TItem[]>(() => {
    if (options.serverSide()) return options.items()
    return filteredItems.value.slice(0, visibleCount.value)
  })

  const resolvedTotal = computed(() => {
    if (options.serverSide()) {
      return options.total?.() ?? options.items().length
    }
    const totalVal = options.total?.()
    if (totalVal !== undefined && activeFilter.value === 'all' && !search.value.trim()) {
      return Math.max(totalVal, filteredItems.value.length)
    }
    return filteredItems.value.length
  })

  const hasMoreToLoad = computed(() => {
    if (options.serverSide()) return Boolean(options.hasMore?.())
    return visibleCount.value < filteredItems.value.length || Boolean(options.hasMore?.())
  })

  const remainingCount = computed(() => {
    const diff = resolvedTotal.value - displayedItems.value.length
    return diff > 0 ? diff : undefined
  })

  const hasActiveFilter = computed(() => activeFilter.value !== 'all' || Boolean(search.value.trim()))

  function selectFilter(nextKey: string) {
    if (activeFilter.value === nextKey) return
    activeFilter.value = nextKey
    visibleCount.value = options.pageSize()
    options.onScrollTop?.()
    if (options.serverSide()) emitQueryChange()
  }

  function onSearchUpdate() {
    visibleCount.value = options.pageSize()
    if (options.serverSide()) debouncedSearchEmit()
  }

  function clearSearch() {
    if (!search.value) return
    search.value = ''
    visibleCount.value = options.pageSize()
    if (options.serverSide()) emitQueryChange()
  }

  function resetFilters(emitOnServer = true) {
    activeFilter.value = 'all'
    search.value = ''
    visibleCount.value = options.pageSize()
    if (emitOnServer && options.serverSide()) emitQueryChange()
  }

  function handleLoadMore() {
    if (options.loadingMore?.()) return
    if (options.serverSide()) {
      options.onLoadMore()
      return
    }
    if (visibleCount.value < filteredItems.value.length) {
      visibleCount.value += options.pageSize()
      return
    }
    if (options.hasMore?.()) {
      options.onLoadMore()
    }
  }

  return {
    activeFilter,
    search,
    visibleCount,
    filteredItems,
    displayedItems,
    resolvedTotal,
    hasMoreToLoad,
    remainingCount,
    hasActiveFilter,
    selectFilter,
    onSearchUpdate,
    clearSearch,
    resetFilters,
    handleLoadMore
  }
}
