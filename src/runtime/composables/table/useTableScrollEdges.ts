import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter
} from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import {
  PINNED_SHADOW_CLASSES,
  TABLE_HIDE_LAST_ROW_BORDER_CLASS,
  findTableScrollContainer
} from '#v/utils/tableStyle'

export interface UseTableScrollEdgesOptions {
  container: MaybeRefOrGetter<HTMLElement | null | undefined>
  tableEl?: MaybeRefOrGetter<HTMLElement | null | undefined>
  stickyExpanded?: MaybeRefOrGetter<boolean>
  hideLastRowBorder?: MaybeRefOrGetter<boolean>
  hideLastRowBorderOnOverflow?: boolean
  watchSources?: MaybeRefOrGetter<unknown>[]
}

export function useTableScrollEdges(options: UseTableScrollEdgesOptions) {
  const scrollElement = ref<HTMLElement>()
  const viewportWidth = ref(0)
  const tableHeight = ref(0)
  const hiddenLeft = ref(false)
  const hiddenRight = ref(false)
  const verticalOverflow = ref(false)
  let edgesRafId: number | undefined

  function syncScrollElement() {
    const root = toValue(options.container)
    const next = root ? findTableScrollContainer(root) ?? undefined : undefined
    if (next !== scrollElement.value) {
      scrollElement.value = next
    }
    return scrollElement.value
  }

  function updateEdges() {
    const el = scrollElement.value?.isConnected ? scrollElement.value : syncScrollElement()
    viewportWidth.value = el?.clientWidth ?? 0
    tableHeight.value = toValue(options.tableEl)?.offsetHeight ?? 0
    verticalOverflow.value = !!el && el.scrollHeight > el.clientHeight + 1
    hiddenLeft.value = !!el && el.scrollLeft > 1
    hiddenRight.value = !!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 1

    const updates: { parent: HTMLElement, value: string, borderWidth: string }[] = []
    if (el && toValue(options.stickyExpanded)) {
      const headerHeight = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
      const viewportTop = el.getBoundingClientRect().top
      for (const detail of el.querySelectorAll<HTMLElement>('.resource-table-expansion')) {
        const parent = detail.closest('tr')?.previousElementSibling as HTMLElement | null
        if (!parent) continue
        const detailBottom = detail.getBoundingClientRect().bottom
        const rowHeight = parent.getBoundingClientRect().height
        const top = headerHeight + Math.min(0, detailBottom - viewportTop - headerHeight - rowHeight)
        updates.push({
          parent,
          value: `${top}px`,
          borderWidth: top < headerHeight ? '0px' : '1px'
        })
      }
    }
    for (const { parent, value, borderWidth } of updates) {
      if (parent.style.getPropertyValue('--expanded-row-top') !== value) {
        parent.style.setProperty('--expanded-row-top', value)
      }
      if (parent.style.getPropertyValue('--expanded-row-border-width') !== borderWidth) {
        parent.style.setProperty('--expanded-row-border-width', borderWidth)
      }
    }
  }

  function scheduleEdgesUpdate() {
    if (import.meta.server) return
    if (edgesRafId !== undefined) return
    edgesRafId = window.requestAnimationFrame(() => {
      edgesRafId = undefined
      updateEdges()
    })
  }

  onBeforeUnmount(() => {
    if (edgesRafId !== undefined) {
      window.cancelAnimationFrame(edgesRafId)
      edgesRafId = undefined
    }
  })

  watch(
    () => toValue(options.container),
    async () => {
      await nextTick()
      syncScrollElement()
      scheduleEdgesUpdate()
    },
    { immediate: true }
  )

  useEventListener(scrollElement, 'scroll', scheduleEdgesUpdate, { passive: true })
  useResizeObserver(scrollElement, scheduleEdgesUpdate)
  useResizeObserver(() => toValue(options.container) ?? null, () => {
    if (!scrollElement.value?.isConnected) syncScrollElement()
    scheduleEdgesUpdate()
  })
  if (options.tableEl) {
    watch(
      () => toValue(options.tableEl),
      async () => {
        await nextTick()
        syncScrollElement()
        scheduleEdgesUpdate()
      }
    )
    useResizeObserver(() => toValue(options.tableEl) ?? null, () => {
      if (!scrollElement.value?.isConnected) syncScrollElement()
      scheduleEdgesUpdate()
    })
  }

  onActivated(async () => {
    await nextTick()
    syncScrollElement()
    scheduleEdgesUpdate()
  })

  if (options.watchSources?.length) {
    watch(
      options.watchSources.map(source => () => toValue(source)),
      async () => {
        await nextTick()
        scheduleEdgesUpdate()
      }
    )
  }

  const pinnedShadowClasses = computed(() => [
    PINNED_SHADOW_CLASSES.left.base,
    PINNED_SHADOW_CLASSES.right.base,
    hiddenLeft.value ? PINNED_SHADOW_CLASSES.left.show : PINNED_SHADOW_CLASSES.left.hide,
    hiddenRight.value ? PINNED_SHADOW_CLASSES.right.show : PINNED_SHADOW_CLASSES.right.hide,
    Boolean(toValue(options.hideLastRowBorder)) || (options.hideLastRowBorderOnOverflow !== false && verticalOverflow.value)
      ? TABLE_HIDE_LAST_ROW_BORDER_CLASS
      : '',
    toValue(options.stickyExpanded) ? 'resource-sticky-expanded' : ''
  ])

  return {
    scrollElement,
    viewportWidth,
    tableHeight,
    hiddenLeft,
    hiddenRight,
    verticalOverflow,
    pinnedShadowClasses,
    scheduleEdgesUpdate
  }
}
