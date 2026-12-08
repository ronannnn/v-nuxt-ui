<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useFullscreen } from '@vueuse/core'
import type { ContextMenuItem, DropdownMenuItem } from '@nuxt/ui'
import type { CSSProperties } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useApp } from '#v/composables/useApp'
import { useTheme } from '#v/composables/useTheme'
import { useLayoutTabs, type LayoutTabItem } from '#v/composables/useLayoutTabs'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import LayoutButtonCollapse from '#v/components/layout/button/Collapse.vue'
import { buildConcaveWingGeometry, computeTabSeamRadius, cubicBezierEase } from '#v/utils/tabSeam'

interface TabRectSnapshot {
  key: string
  left: number
  width: number
  center: number
}

interface DragState {
  key: string
  startIndex: number
  targetIndex: number
  startX: number
  startStripLeft: number
  startScrollLeft: number
  deltaX: number
  draggedWidth: number
  gap: number
  zoneStart: number
  zoneEnd: number
  minDeltaX: number
  maxDeltaX: number
  rects: TabRectSnapshot[]
}

const props = withDefaults(defineProps<{
  pinnedPaths?: string[]
  resolveTabKey?: (route: RouteLocationNormalizedLoaded) => string
  shouldTrack?: (route: RouteLocationNormalizedLoaded) => boolean
  showCollapseButton?: boolean
  allowFlushStart?: boolean
}>(), {
  pinnedPaths: () => ['/'],
  resolveTabKey: undefined,
  shouldTrack: undefined,
  showCollapseButton: false,
  allowFlushStart: true
})

const emit = defineEmits<{
  'update:flushStart': [value: boolean]
  'update:startCornerRadius': [value: number]
}>()

const app = useApp()
const theme = useTheme()
const { text } = useLibraryLocale()
const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()

const {
  displayTabs,
  activeTabKey,
  activateTab,
  refreshTab,
  closeTab,
  closeOtherTabs,
  closeLeftTabs,
  closeRightTabs,
  closeAllTabs,
  togglePinTab,
  reorderTab
} = useLayoutTabs({
  pinnedPaths: props.pinnedPaths,
  resolveTabKey: props.resolveTabKey,
  shouldTrack: props.shouldTrack
})

const chromeIconButtonClass = 'hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15'
const tabStyle = computed(() => app.appConfig.value.tabStyle ?? 'chrome')
const tabRadiusPx = computed(() => Math.min(14, Math.max(0, Math.round(theme.radius.value * 32))))
const rightWingGeometry = computed(() => buildConcaveWingGeometry(tabRadiusPx.value))

const stripRef = useTemplateRef<HTMLElement>('stripRef')
const chromeSurfaceRef = useTemplateRef<HTMLElement>('chromeSurfaceRef')
const leftWingSvgRef = useTemplateRef<SVGSVGElement>('leftWingSvgRef')
const leftWingFillRef = useTemplateRef<SVGPathElement>('leftWingFillRef')
const leftWingStrokeRef = useTemplateRef<SVGPathElement>('leftWingStrokeRef')
const hoveredKey = ref<string | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const hasOverflow = computed(() => canScrollLeft.value || canScrollRight.value)
const refreshing = ref(false)
let refreshSpinTimer: ReturnType<typeof setTimeout> | undefined
let resizeObserver: ResizeObserver | undefined

const tabEls = new Map<string, HTMLElement>()
const tabRoleEls = new Map<string, HTMLElement>()
const activeIndicator = ref<{ left: number, width: number, visible: boolean }>({
  left: 0,
  width: 0,
  visible: false
})
const indicatorReady = ref(false)

const dragState = ref<DragState | null>(null)
const dirtyConfirm = ref<{ label: string, targets: LayoutTabItem[], run: () => Promise<void> } | null>(null)
const dirtyModalOpen = computed({
  get: () => Boolean(dirtyConfirm.value),
  set: (val: boolean) => {
    if (!val) dirtyConfirm.value = null
  }
})

function requestClose(targets: LayoutTabItem[], label: string, run: () => Promise<void>) {
  const dirtyTargets = targets.filter(t => t.dirty)
  if (!dirtyTargets.length) {
    void run()
    return
  }
  dirtyConfirm.value = { label, targets: dirtyTargets, run }
}

async function confirmDirtyClose() {
  const pending = dirtyConfirm.value
  dirtyConfirm.value = null
  if (pending) await pending.run()
}

function tryCloseTab(key: string) {
  const target = displayTabs.value.find(item => item.key === key)
  if (!target || target.pinned || displayTabs.value.length <= 1) return
  requestClose([target], target.label, () => closeTab(key))
}

function tryCloseLeftTabs(key: string) {
  const idx = displayTabs.value.findIndex(item => item.key === key)
  if (idx === -1) return
  const targets = displayTabs.value.filter((item, itemIdx) => itemIdx < idx && !item.pinned)
  requestClose(targets, text('关闭左侧标签', 'Close left tabs'), () => closeLeftTabs(key))
}

function tryCloseRightTabs(key: string) {
  const idx = displayTabs.value.findIndex(item => item.key === key)
  if (idx === -1) return
  const targets = displayTabs.value.filter((item, itemIdx) => itemIdx > idx && !item.pinned)
  requestClose(targets, text('关闭右侧标签', 'Close right tabs'), () => closeRightTabs(key))
}

function tryCloseOtherTabs(key: string = activeTabKey.value) {
  const targets = displayTabs.value.filter(item => item.key !== key && !item.pinned)
  requestClose(targets, text('关闭其他标签', 'Close other tabs'), () => closeOtherTabs(key))
}

function tryCloseAllTabs() {
  const pinned = displayTabs.value.filter(item => item.pinned)
  const keepSet = new Set((pinned.length ? pinned : displayTabs.value.slice(0, 1)).map(item => item.key))
  const targets = displayTabs.value.filter(item => !keepSet.has(item.key))
  requestClose(targets, text('关闭全部可关标签', 'Close all closable tabs'), () => closeAllTabs())
}
let pendingDrag: { key: string, pointerId: number, startX: number } | null = null
let suppressClickUntil = 0
let savedUserSelect = ''
let lastPointerX = 0
let autoScrollRaf: number | null = null

function setTabEl(key: string, el: unknown) {
  if (el instanceof HTMLElement) {
    tabEls.set(key, el)
  } else {
    tabEls.delete(key)
  }
}

function setTabRoleEl(key: string, el: unknown) {
  if (el instanceof HTMLElement) {
    tabRoleEls.set(key, el)
  } else {
    tabRoleEls.delete(key)
  }
}

function updateScrollState() {
  const strip = stripRef.value
  if (!strip) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = strip.scrollLeft > 2
  canScrollRight.value = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2
}

const chromeFrame = { x: 0, width: 0, initialized: false }
let chromeAnimRaf: number | null = null
let skipNextChromeAnim = false
let lastEmittedSeamR: number | null = null

function emitSeamRadius(radius: number) {
  if (lastEmittedSeamR === radius) return
  lastEmittedSeamR = radius
  emit('update:startCornerRadius', radius)
}

function stopChromeAnimation() {
  if (chromeAnimRaf !== null) {
    cancelAnimationFrame(chromeAnimRaf)
    chromeAnimRaf = null
  }
}

function syncActiveIndicator(skipAnim = false) {
  if (dragState.value) return
  const strip = stripRef.value
  const activeEl = tabRoleEls.get(activeTabKey.value)
  if (!strip || !activeEl) {
    activeIndicator.value = { left: 0, width: 0, visible: false }
    return
  }
  const stripRect = strip.getBoundingClientRect()
  const tabRect = activeEl.getBoundingClientRect()
  const next = {
    left: Math.round(tabRect.left - stripRect.left + strip.scrollLeft),
    width: Math.round(tabRect.width),
    visible: true
  }
  const prev = activeIndicator.value
  if (prev.left === next.left && prev.width === next.width && prev.visible === next.visible) return
  if (skipAnim) {
    skipNextChromeAnim = true
  }
  activeIndicator.value = next
}

const chromeSurfaceTarget = computed<{
  left: number
  width: number
  zIndex: string
  duration: number
  curve: 'slide' | 'drag'
} | null>(() => {
  if (!activeIndicator.value.visible || tabStyle.value !== 'chrome') return null

  const state = dragState.value
  const baseLeft = activeIndicator.value.left
  const width = activeIndicator.value.width

  if (state) {
    if (state.key === activeTabKey.value) {
      return {
        left: baseLeft + state.deltaX,
        width,
        zIndex: '25',
        duration: 0,
        curve: 'slide'
      }
    }

    const activeIdx = displayTabs.value.findIndex(item => item.key === activeTabKey.value)
    const step = state.draggedWidth + state.gap
    let shiftX = 0
    if (activeIdx !== -1) {
      if (state.startIndex < state.targetIndex && activeIdx > state.startIndex && activeIdx <= state.targetIndex) {
        shiftX = -step
      } else if (state.startIndex > state.targetIndex && activeIdx >= state.targetIndex && activeIdx < state.startIndex) {
        shiftX = step
      }
    }

    return {
      left: baseLeft + shiftX,
      width,
      zIndex: '2',
      duration: 200,
      curve: 'drag'
    }
  }

  return {
    left: baseLeft,
    width,
    zIndex: '2',
    duration: indicatorReady.value ? 220 : 0,
    curve: 'slide'
  }
})

const chromeSurfaceZIndex = computed(() => chromeSurfaceTarget.value?.zIndex ?? '2')

function applyChromeFrame(x: number, width: number) {
  chromeFrame.x = x
  chromeFrame.width = width
  chromeFrame.initialized = true

  const surface = chromeSurfaceRef.value
  if (surface) {
    surface.style.transform = `translate3d(${x}px, 0, 0)`
    surface.style.width = `${width}px`
  }

  const visibleStartX = x - (stripRef.value?.scrollLeft ?? 0)
  const seamR = computeTabSeamRadius(visibleStartX, tabRadiusPx.value, canFlushStart.value)
  emitSeamRadius(seamR)

  const leftSvg = leftWingSvgRef.value
  const leftFill = leftWingFillRef.value
  const leftStroke = leftWingStrokeRef.value
  if (leftSvg && leftFill && leftStroke) {
    const geo = buildConcaveWingGeometry(seamR)
    if (!geo) {
      leftSvg.style.opacity = '0'
      leftSvg.style.visibility = 'hidden'
    } else {
      leftSvg.style.visibility = 'visible'
      leftSvg.style.opacity = '1'
      leftSvg.style.width = `${geo.width}px`
      leftSvg.style.height = `${geo.height}px`
      leftSvg.style.insetInlineStart = `${geo.insetInlineStart}px`
      leftSvg.setAttribute('viewBox', geo.viewBox)
      leftFill.setAttribute('d', geo.fillPath)
      leftStroke.setAttribute('d', geo.strokePath)
    }
  }
}

function animateChromeSurface(targetX: number, targetWidth: number, duration: number, curve: 'slide' | 'drag') {
  stopChromeAnimation()
  const prefersReducedMotion = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (
    !chromeFrame.initialized
    || duration <= 0
    || prefersReducedMotion
    || (Math.abs(targetX - chromeFrame.x) < 0.25 && Math.abs(targetWidth - chromeFrame.width) < 0.25)
  ) {
    applyChromeFrame(targetX, targetWidth)
    return
  }

  const startX = chromeFrame.x
  const startWidth = chromeFrame.width
  const startTime = performance.now()
  const [p1x, p1y, p2x, p2y] = curve === 'drag' ? [0.2, 0, 0, 1] : [0.22, 1, 0.36, 1]

  const tick = (now: number) => {
    const progress = Math.min(1, Math.max(0, (now - startTime) / duration))
    const eased = cubicBezierEase(p1x, p1y, p2x, p2y, progress)
    const nextX = startX + (targetX - startX) * eased
    const nextWidth = startWidth + (targetWidth - startWidth) * eased
    applyChromeFrame(nextX, nextWidth)

    if (progress < 1) {
      chromeAnimRaf = requestAnimationFrame(tick)
    } else {
      chromeAnimRaf = null
    }
  }

  chromeAnimRaf = requestAnimationFrame(tick)
}

const activeSurfaceStyle = computed<CSSProperties>(() => {
  if (!activeIndicator.value.visible) return { opacity: '0' }

  const state = dragState.value
  const baseLeft = activeIndicator.value.left
  const width = activeIndicator.value.width

  if (state) {
    if (state.key === activeTabKey.value) {
      return {
        transform: `translate3d(${baseLeft + state.deltaX}px, 0, 0)`,
        width: `${width}px`,
        zIndex: '25',
        transition: 'none'
      }
    }

    const activeIdx = displayTabs.value.findIndex(item => item.key === activeTabKey.value)
    const step = state.draggedWidth + state.gap
    let shiftX = 0
    if (activeIdx !== -1) {
      if (state.startIndex < state.targetIndex && activeIdx > state.startIndex && activeIdx <= state.targetIndex) {
        shiftX = -step
      } else if (state.startIndex > state.targetIndex && activeIdx >= state.targetIndex && activeIdx < state.startIndex) {
        shiftX = step
      }
    }

    return {
      transform: `translate3d(${baseLeft + shiftX}px, 0, 0)`,
      width: `${width}px`,
      zIndex: '2',
      transition: 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'
    }
  }

  return {
    transform: `translate3d(${baseLeft}px, 0, 0)`,
    width: `${width}px`,
    zIndex: '2',
    transition: indicatorReady.value
      ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none'
  }
})

const canFlushStart = computed(() =>
  props.allowFlushStart && !props.showCollapseButton && !hasOverflow.value && tabStyle.value === 'chrome'
)
const activeTabIndex = computed(() =>
  displayTabs.value.findIndex(tab => tab.key === activeTabKey.value)
)
const isActiveDisplacedFromStart = computed(() => {
  const state = dragState.value
  if (!state) return false
  if (state.key === activeTabKey.value) return Math.abs(state.deltaX) > 2
  return activeTabIndex.value === 0 && state.targetIndex === 0
})
const isFlushStart = computed(() =>
  canFlushStart.value
  && activeTabIndex.value === 0
  && !canScrollLeft.value
  && !isActiveDisplacedFromStart.value
)

watch(
  [chromeSurfaceTarget, chromeSurfaceRef, leftWingSvgRef],
  ([target]) => {
    const skipAnim = skipNextChromeAnim
    skipNextChromeAnim = false
    if (!target) {
      stopChromeAnimation()
      chromeFrame.initialized = false
      emitSeamRadius(tabRadiusPx.value)
      return
    }
    animateChromeSurface(target.left, target.width, skipAnim ? 0 : target.duration, target.curve)
  },
  { flush: 'post', immediate: true }
)

watch(
  [tabRadiusPx, canFlushStart],
  () => {
    if (!chromeSurfaceTarget.value) {
      emitSeamRadius(tabRadiusPx.value)
      return
    }
    if (chromeFrame.initialized) {
      applyChromeFrame(chromeFrame.x, chromeFrame.width)
    }
  },
  { flush: 'post' }
)

watch(isFlushStart, (value) => {
  emit('update:flushStart', value)
}, { immediate: true })

const stripMaskStyle = computed<CSSProperties>(() => {
  const endPad = `${Math.max(8, tabRadiusPx.value)}px`
  const startPad = `${Math.max(12, tabRadiusPx.value + 4)}px`
  const fade = 12
  let horizontalMask: string | undefined
  if (canScrollLeft.value && canScrollRight.value) {
    horizontalMask = `linear-gradient(to right, transparent 0px, black ${fade}px, black calc(100% - ${fade}px), transparent 100%)`
  } else if (canScrollLeft.value) {
    horizontalMask = `linear-gradient(to right, transparent 0px, black ${fade}px, black 100%)`
  } else if (canScrollRight.value) {
    horizontalMask = `linear-gradient(to right, black 0px, black calc(100% - ${fade}px), transparent 100%)`
  }
  const bottomSeamMask = tabStyle.value === 'chrome' && horizontalMask
    ? `${horizontalMask}, linear-gradient(black, black)`
    : horizontalMask
  return {
    paddingInlineStart: canFlushStart.value ? '0px' : startPad,
    paddingInlineEnd: endPad,
    ...(bottomSeamMask
      ? {
          maskImage: bottomSeamMask,
          WebkitMaskImage: bottomSeamMask,
          ...(tabStyle.value === 'chrome' && horizontalMask
            ? {
                maskSize: '100% calc(100% - 1px), 100% 1px',
                WebkitMaskSize: '100% calc(100% - 1px), 100% 1px',
                maskPosition: 'top left, bottom left',
                WebkitMaskPosition: 'top left, bottom left',
                maskRepeat: 'no-repeat',
                WebkitMaskRepeat: 'no-repeat'
              }
            : {})
        }
      : {})
  }
})

function scrollStripBy(direction: -1 | 1) {
  const strip = stripRef.value
  if (!strip) return
  const step = Math.max(180, Math.round(strip.clientWidth * 0.65))
  strip.scrollBy({ left: direction * step, behavior: 'smooth' })
}

function handleRefresh(key?: string) {
  refreshTab(key)
  refreshing.value = true
  if (refreshSpinTimer) clearTimeout(refreshSpinTimer)
  refreshSpinTimer = setTimeout(() => {
    refreshing.value = false
  }, 450)
}

function scrollActiveIntoView(smooth = true) {
  void nextTick(() => {
    const strip = stripRef.value
    if (!strip) return
    const activeEl = tabRoleEls.get(activeTabKey.value)
    if (!activeEl) {
      updateScrollState()
      return
    }
    const stripRect = strip.getBoundingClientRect()
    const tabRect = activeEl.getBoundingClientRect()
    const currentOffset = tabRect.left - stripRect.left + strip.scrollLeft
    const targetScrollLeft = currentOffset - (strip.clientWidth - tabRect.width) / 2
    const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth)
    const clamped = Math.min(maxScroll, Math.max(0, targetScrollLeft))
    strip.scrollTo({ left: clamped, behavior: smooth ? 'smooth' : 'auto' })
    updateScrollState()
  })
}

watch(activeTabKey, () => {
  scrollActiveIntoView(true)
}, { immediate: true })

watch(
  [
    activeTabKey,
    () => displayTabs.value.map(t => `${t.key}:${t.label}:${t.pinned}`).join('|'),
    tabStyle,
    tabRadiusPx,
    canFlushStart
  ],
  () => {
    void nextTick(() => {
      updateScrollState()
      syncActiveIndicator()
    })
  }
)

function onWheel(event: WheelEvent) {
  const strip = stripRef.value
  if (!strip || strip.scrollWidth <= strip.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault()
    strip.scrollLeft += event.deltaY
    updateScrollState()
  }
}

function detachPointerListeners() {
  if (!import.meta.client) return
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
}

function stopAutoScroll() {
  if (autoScrollRaf !== null) {
    cancelAnimationFrame(autoScrollRaf)
    autoScrollRaf = null
  }
}

function finishPointerDrag(commit: boolean) {
  detachPointerListeners()
  stopAutoScroll()
  if (import.meta.client && dragState.value) {
    document.body.style.userSelect = savedUserSelect
    suppressClickUntil = Date.now() + 250
    const { key, startIndex, targetIndex } = dragState.value
    if (commit && targetIndex !== startIndex) {
      const targetTab = displayTabs.value[targetIndex]
      if (targetTab) {
        indicatorReady.value = false
        reorderTab(key, targetTab.key)
        void nextTick(() => {
          syncActiveIndicator()
          requestAnimationFrame(() => {
            indicatorReady.value = true
          })
        })
      }
    }
  }
  pendingDrag = null
  dragState.value = null
}

function updateDragPosition(clientX: number) {
  const state = dragState.value
  if (!state) return
  const strip = stripRef.value
  const currentStripLeft = strip?.getBoundingClientRect().left ?? state.startStripLeft
  const scrollOffset = (strip?.scrollLeft ?? 0) - state.startScrollLeft
  const rawDeltaX = (clientX - currentStripLeft) - (state.startX - state.startStripLeft) + scrollOffset
  const deltaX = Math.min(state.maxDeltaX, Math.max(state.minDeltaX, rawDeltaX))
  state.deltaX = deltaX

  const startRect = state.rects[state.startIndex]!
  const draggedLeft = startRect.left + deltaX
  const draggedRight = startRect.left + startRect.width + deltaX
  let nextTarget = state.startIndex

  if (deltaX > 0) {
    for (let i = state.startIndex + 1; i <= state.zoneEnd; i += 1) {
      if (draggedRight > state.rects[i]!.center) {
        nextTarget = i
      }
    }
  } else if (deltaX < 0) {
    for (let i = state.startIndex - 1; i >= state.zoneStart; i -= 1) {
      if (draggedLeft < state.rects[i]!.center) {
        nextTarget = i
      }
    }
  }

  state.targetIndex = nextTarget
}

function runAutoScrollFrame() {
  const state = dragState.value
  const strip = stripRef.value
  if (!state || !strip) {
    autoScrollRaf = null
    return
  }

  const stripRect = strip.getBoundingClientRect()
  const edgeZone = 40
  let speed = 0

  if (lastPointerX < stripRect.left + edgeZone && strip.scrollLeft > 0) {
    const ratio = Math.min(1, (stripRect.left + edgeZone - lastPointerX) / edgeZone)
    speed = -Math.max(2, Math.round(ratio * 10))
  } else if (lastPointerX > stripRect.right - edgeZone && strip.scrollLeft + strip.clientWidth < strip.scrollWidth) {
    const ratio = Math.min(1, (lastPointerX - (stripRect.right - edgeZone)) / edgeZone)
    speed = Math.max(2, Math.round(ratio * 10))
  }

  if (speed !== 0) {
    strip.scrollLeft += speed
    updateScrollState()
    updateDragPosition(lastPointerX)
    autoScrollRaf = requestAnimationFrame(runAutoScrollFrame)
  } else {
    autoScrollRaf = null
  }
}

function ensureAutoScrollLoop() {
  if (autoScrollRaf === null) {
    autoScrollRaf = requestAnimationFrame(runAutoScrollFrame)
  }
}

function onWindowPointerMove(event: PointerEvent) {
  if (pendingDrag && event.pointerId !== pendingDrag.pointerId) return

  if (pendingDrag && !dragState.value) {
    if (Math.abs(event.clientX - pendingDrag.startX) < 5) return

    syncActiveIndicator()
    const list = displayTabs.value
    const strip = stripRef.value
    const stripRect = strip?.getBoundingClientRect()
    const startStripLeft = stripRect?.left ?? 0
    const startScrollLeft = strip?.scrollLeft ?? 0
    const rects: TabRectSnapshot[] = []
    for (const item of list) {
      const el = tabEls.get(item.key)
      if (!el) {
        finishPointerDrag(false)
        return
      }
      const rect = el.getBoundingClientRect()
      const left = rect.left - startStripLeft + startScrollLeft
      rects.push({
        key: item.key,
        left,
        width: rect.width,
        center: left + rect.width / 2
      })
    }

    const startIndex = list.findIndex(item => item.key === pendingDrag?.key)
    if (startIndex === -1) {
      finishPointerDrag(false)
      return
    }

    const isPinned = Boolean(list[startIndex]!.pinned)
    let zoneStart = startIndex
    let zoneEnd = startIndex
    while (zoneStart > 0 && Boolean(list[zoneStart - 1]!.pinned) === isPinned) {
      zoneStart -= 1
    }
    while (zoneEnd < list.length - 1 && Boolean(list[zoneEnd + 1]!.pinned) === isPinned) {
      zoneEnd += 1
    }

    if (zoneStart >= zoneEnd) {
      finishPointerDrag(false)
      return
    }

    const first = rects[0]
    const second = rects[1]
    const gap = first && second
      ? Math.max(0, Math.round(second.left - (first.left + first.width)))
      : 6

    const startRect = rects[startIndex]!
    const zoneStartRect = rects[zoneStart]!
    const zoneEndRect = rects[zoneEnd]!
    const minDeltaX = zoneStartRect.left - startRect.left
    const maxDeltaX = (zoneEndRect.left + zoneEndRect.width) - (startRect.left + startRect.width)

    savedUserSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'

    dragState.value = {
      key: pendingDrag.key,
      startIndex,
      targetIndex: startIndex,
      startX: pendingDrag.startX,
      startStripLeft,
      startScrollLeft,
      deltaX: 0,
      draggedWidth: startRect.width,
      gap,
      zoneStart,
      zoneEnd,
      minDeltaX,
      maxDeltaX,
      rects
    }
  }

  if (!dragState.value) return

  event.preventDefault()
  lastPointerX = event.clientX
  updateDragPosition(event.clientX)
  ensureAutoScrollLoop()
}

function onWindowPointerUp(event: PointerEvent) {
  if (pendingDrag && event.pointerId !== pendingDrag.pointerId) return
  finishPointerDrag(true)
}

function onWindowPointerCancel(event: PointerEvent) {
  if (pendingDrag && event.pointerId !== pendingDrag.pointerId) return
  finishPointerDrag(false)
}

function onTabPointerDown(event: PointerEvent, tab: LayoutTabItem) {
  if (event.button !== 0) return
  if ((event.target as HTMLElement | null)?.closest('button')) return
  finishPointerDrag(false)
  pendingDrag = {
    key: tab.key,
    pointerId: event.pointerId,
    startX: event.clientX
  }
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerCancel)
}

function getTabDragStyle(tabKey: string, index: number): CSSProperties | undefined {
  const state = dragState.value
  if (!state) return undefined

  if (tabKey === state.key) {
    return {
      transform: `translate3d(${state.deltaX}px, 0, 0)`,
      zIndex: '30',
      transition: 'none'
    }
  }

  const step = state.draggedWidth + state.gap
  let shiftX = 0
  if (state.startIndex < state.targetIndex && index > state.startIndex && index <= state.targetIndex) {
    shiftX = -step
  } else if (state.startIndex > state.targetIndex && index >= state.targetIndex && index < state.startIndex) {
    shiftX = step
  }

  return {
    transform: `translate3d(${shiftX}px, 0, 0)`,
    zIndex: '10',
    transition: 'transform 200ms cubic-bezier(0.2, 0, 0, 1)'
  }
}

function isDividerVisible(index: number): boolean {
  const current = displayTabs.value[index]
  const next = displayTabs.value[index + 1]
  if (!current || !next) return false
  if (current.key === activeTabKey.value || next.key === activeTabKey.value) return false
  if (current.key === hoveredKey.value || next.key === hoveredKey.value) return false
  return true
}

function onTabClick(key: string) {
  if (Date.now() < suppressClickUntil) return
  void activateTab(key)
}

function tabContextMenu(tab: LayoutTabItem): ContextMenuItem[][] {
  const index = displayTabs.value.findIndex(item => item.key === tab.key)
  const hasClosableLeft = displayTabs.value.some((item, i) => i < index && !item.pinned)
  const hasClosableRight = displayTabs.value.some((item, i) => i > index && !item.pinned)
  const hasClosableOthers = displayTabs.value.some(item => item.key !== tab.key && !item.pinned)
  const canClose = !tab.pinned && displayTabs.value.length > 1

  return [
    [
      {
        label: text('刷新当前页', 'Refresh page'),
        icon: 'i-lucide-rotate-cw',
        onSelect: () => handleRefresh(tab.key)
      },
      {
        label: tab.pinned ? text('取消固定', 'Unpin tab') : text('固定标签页', 'Pin tab'),
        icon: tab.pinned ? 'i-lucide-pin-off' : 'i-lucide-pin',
        onSelect: () => togglePinTab(tab.key)
      }
    ],
    [
      {
        label: text('关闭', 'Close'),
        icon: 'i-lucide-x',
        disabled: !canClose,
        onSelect: () => tryCloseTab(tab.key)
      },
      {
        label: text('关闭左侧标签', 'Close tabs to the left'),
        icon: 'i-lucide-arrow-left-to-line',
        disabled: !hasClosableLeft,
        onSelect: () => tryCloseLeftTabs(tab.key)
      },
      {
        label: text('关闭右侧标签', 'Close tabs to the right'),
        icon: 'i-lucide-arrow-right-to-line',
        disabled: !hasClosableRight,
        onSelect: () => tryCloseRightTabs(tab.key)
      },
      {
        label: text('关闭其他标签', 'Close other tabs'),
        icon: 'i-lucide-minimize',
        disabled: !hasClosableOthers,
        onSelect: () => tryCloseOtherTabs(tab.key)
      },
      {
        label: text('关闭全部可关标签', 'Close all closable tabs'),
        icon: 'i-lucide-trash-2',
        disabled: !displayTabs.value.some(item => !item.pinned) || displayTabs.value.length <= 1,
        onSelect: () => tryCloseAllTabs()
      }
    ]
  ]
}

const overflowMenuItems = computed<DropdownMenuItem[][]>(() => {
  const openItems: DropdownMenuItem[] = displayTabs.value.map(tab => ({
    label: tab.label,
    icon: tab.pinned ? 'i-lucide-pin' : (tab.icon ?? 'i-lucide-file'),
    type: 'checkbox',
    checked: tab.key === activeTabKey.value,
    onSelect: () => void activateTab(tab.key)
  }))
  const hasClosableOthers = displayTabs.value.some(item => item.key !== activeTabKey.value && !item.pinned)
  const hasClosableAny = displayTabs.value.some(item => !item.pinned) && displayTabs.value.length > 1

  return [
    openItems,
    [
      {
        label: text('刷新当前页', 'Refresh page'),
        icon: 'i-lucide-rotate-cw',
        onSelect: () => handleRefresh()
      },
      {
        label: app.contentMaximized.value ? text('还原内容区 (Esc)', 'Restore workspace (Esc)') : text('最大化内容区', 'Maximize workspace'),
        icon: app.contentMaximized.value ? 'i-lucide-minimize-2' : 'i-lucide-maximize-2',
        onSelect: () => app.toggleContentMaximized()
      },
      {
        label: text('关闭其他标签', 'Close other tabs'),
        icon: 'i-lucide-minimize',
        disabled: !hasClosableOthers,
        onSelect: () => tryCloseOtherTabs()
      },
      {
        label: text('关闭全部可关标签', 'Close all closable tabs'),
        icon: 'i-lucide-x-circle',
        disabled: !hasClosableAny,
        onSelect: () => tryCloseAllTabs()
      }
    ]
  ]
})

function onWindowKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && app.contentMaximized.value) {
    app.contentMaximized.value = false
    return
  }
  const target = event.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
    return
  }
  if (event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    if (event.code === 'KeyW' && activeTabKey.value) {
      event.preventDefault()
      tryCloseTab(activeTabKey.value)
    } else if (event.code === 'KeyR' && activeTabKey.value) {
      event.preventDefault()
      handleRefresh()
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown)
  const strip = stripRef.value
  if (strip) {
    strip.addEventListener('scroll', updateScrollState, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateScrollState()
        syncActiveIndicator(true)
      })
      resizeObserver.observe(strip)
    }
    updateScrollState()
    scrollActiveIntoView(false)
    void nextTick(() => {
      syncActiveIndicator()
      requestAnimationFrame(() => {
        indicatorReady.value = true
      })
    })
  }
})

onBeforeUnmount(() => {
  stopChromeAnimation()
  if (refreshSpinTimer) clearTimeout(refreshSpinTimer)
  finishPointerDrag(false)
  resizeObserver?.disconnect()
  stripRef.value?.removeEventListener('scroll', updateScrollState)
  window.removeEventListener('keydown', onWindowKeydown)
})
</script>

<template>
  <div class="flex h-full min-w-0 flex-1 items-center">
    <div
      v-if="showCollapseButton || hasOverflow"
      class="flex shrink-0 items-center gap-1 ps-2.5 pe-0.5 pt-[4px]"
    >
      <LayoutButtonCollapse
        v-if="showCollapseButton"
        size="sm"
        :class="chromeIconButtonClass"
      />
      <UTooltip
        v-if="hasOverflow"
        :text="text('向左滚动标签', 'Scroll tabs left')"
      >
        <UButton
          icon="i-lucide-chevron-left"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          :disabled="!canScrollLeft"
          :class="[chromeIconButtonClass, 'disabled:opacity-30']"
          :aria-label="text('向左滚动标签', 'Scroll tabs left')"
          @click="scrollStripBy(-1)"
        />
      </UTooltip>
    </div>

    <div
      ref="stripRef"
      role="tablist"
      :aria-label="text('页面标签栏', 'Open page tabs')"
      class="relative flex min-w-0 flex-1 self-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      :class="tabStyle === 'minimal' ? 'items-center gap-1' : 'items-end pt-[6px]'"
      :style="stripMaskStyle"
      @wheel="onWheel"
    >
      <div
        v-if="activeIndicator.visible && tabStyle === 'chrome'"
        ref="chromeSurfaceRef"
        aria-hidden="true"
        data-tab-active-surface="chrome"
        class="pointer-events-none absolute start-0 bottom-0 h-[39px] border border-b-0 border-default bg-default"
        :style="{
          zIndex: chromeSurfaceZIndex,
          borderTopLeftRadius: `${tabRadiusPx}px`,
          borderTopRightRadius: `${tabRadiusPx}px`
        }"
      >
        <template v-if="tabRadiusPx > 0">
          <svg
            ref="leftWingSvgRef"
            aria-hidden="true"
            class="pointer-events-none absolute bottom-0"
          >
            <path
              ref="leftWingFillRef"
              fill="var(--ui-bg)"
            />
            <path
              ref="leftWingStrokeRef"
              fill="none"
              stroke="var(--ui-border)"
              stroke-width="1"
            />
          </svg>
          <svg
            v-if="rightWingGeometry"
            aria-hidden="true"
            :viewBox="rightWingGeometry.viewBox"
            class="pointer-events-none absolute bottom-0 -scale-x-100"
            :style="{
              width: `${rightWingGeometry.width}px`,
              height: `${rightWingGeometry.height}px`,
              insetInlineEnd: `-${rightWingGeometry.height}px`
            }"
          >
            <path
              :d="rightWingGeometry.fillPath"
              fill="var(--ui-bg)"
            />
            <path
              :d="rightWingGeometry.strokePath"
              fill="none"
              stroke="var(--ui-border)"
              stroke-width="1"
            />
          </svg>
        </template>
      </div>

      <div
        v-else-if="activeIndicator.visible && tabStyle === 'minimal'"
        aria-hidden="true"
        data-tab-active-surface="minimal"
        class="pointer-events-none absolute start-0 top-1/2 -mt-3.5 h-7 rounded-md bg-default shadow-xs ring-1 ring-default/70"
        :style="activeSurfaceStyle"
      />

      <div
        v-for="(tab, index) in displayTabs"
        :key="tab.key"
        :ref="(el) => setTabEl(tab.key, el)"
        class="group/tab relative flex shrink-0"
        :class="tabStyle === 'minimal' ? 'items-center' : 'items-end'"
        :style="getTabDragStyle(tab.key, index)"
        @pointerdown="onTabPointerDown($event, tab)"
        @mouseenter="hoveredKey = tab.key"
        @mouseleave="hoveredKey = hoveredKey === tab.key ? null : hoveredKey"
      >
        <UContextMenu
          :items="tabContextMenu(tab)"
          size="sm"
        >
          <div
            :ref="(el) => setTabRoleEl(tab.key, el)"
            role="tab"
            :tabindex="tab.key === activeTabKey ? 0 : -1"
            :aria-selected="tab.key === activeTabKey"
            :data-tab-active="tab.key === activeTabKey ? 'true' : undefined"
            class="relative z-10 flex max-w-48 min-w-0 items-center gap-1.5 text-[13px] font-medium select-none transition-colors duration-150"
            :class="[
              tab.pinned ? 'ps-3 pe-2.5' : 'ps-3 pe-2',
              dragState?.key === tab.key ? 'cursor-grabbing' : 'cursor-pointer',
              tabStyle === 'minimal'
                ? (tab.key === activeTabKey
                  ? 'h-7 rounded-md text-primary'
                  : [
                    'h-7 rounded-md text-muted hover:text-highlighted',
                    dragState?.key === tab.key ? 'bg-default/90 shadow-xs' : 'hover:bg-default/75 dark:hover:bg-white/8'
                  ])
                : [
                  'h-[39px] border border-b-0 border-transparent pb-px',
                  tab.key === activeTabKey
                    ? 'text-highlighted'
                    : [
                      'text-muted hover:text-highlighted before:pointer-events-none before:absolute before:inset-x-0.5 before:top-[4px] before:bottom-[5px] before:rounded-md before:transition-colors before:duration-150',
                      dragState?.key === tab.key
                        ? 'before:bg-default/95 before:shadow-xs'
                        : 'hover:before:bg-accented/60 dark:hover:before:bg-white/8'
                    ]
                ]
            ]"
            @click="onTabClick(tab.key)"
            @keydown.enter.prevent="activateTab(tab.key)"
            @auxclick.middle.prevent="tryCloseTab(tab.key)"
          >
            <UIcon
              v-if="tab.icon"
              :name="tab.icon"
              class="relative z-[1] size-3.5 shrink-0"
              :class="tab.key === activeTabKey
                ? 'text-primary'
                : (tab.pinned ? 'text-toned' : 'text-muted group-hover/tab:text-default')"
            />
            <span class="relative z-[1] truncate leading-none">
              {{ tab.label }}
            </span>

            <span
              v-if="tab.dirty"
              class="relative z-[1] size-1.5 shrink-0 rounded-full bg-warning"
              :title="text('有未保存更改', 'Unsaved changes')"
            />

            <span
              v-if="tab.pinned"
              class="relative z-[1] ms-0.5 flex size-4 shrink-0 items-center justify-center"
              :title="text('已固定标签（右键可取消固定）', 'Pinned tab (right-click to unpin)')"
            >
              <UIcon
                name="i-lucide-pin"
                class="size-3 rotate-45"
                :class="tab.key === activeTabKey ? 'text-primary/75' : 'text-dimmed'"
              />
            </span>
            <button
              v-else-if="displayTabs.length > 1"
              type="button"
              class="relative z-[1] ms-0.5 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150"
              :class="tab.key === activeTabKey
                ? 'text-muted hover:bg-accented/75 hover:text-highlighted'
                : 'text-dimmed/80 group-hover/tab:text-muted hover:bg-accented/75 hover:text-highlighted'"
              :aria-label="text(`关闭 ${tab.label}`, `Close ${tab.label}`)"
              @click.stop="tryCloseTab(tab.key)"
              @pointerdown.stop
              @mousedown.stop
            >
              <UIcon name="i-lucide-x" class="size-3" />
            </button>
          </div>
        </UContextMenu>

        <span
          v-if="tabStyle === 'chrome'"
          aria-hidden="true"
          class="mx-0.5 mb-[11px] h-3.5 w-px shrink-0 transition-opacity duration-150"
          :class="[
            displayTabs[index + 1] && tab.pinned && !displayTabs[index + 1]!.pinned
              ? 'bg-(--ui-border-accented)'
              : 'bg-(--ui-border-accented)/65',
            isDividerVisible(index) ? 'opacity-100' : 'opacity-0'
          ]"
        />
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-0.5 ps-1 pe-2.5 pt-[4px]">
      <UTooltip
        v-if="hasOverflow"
        :text="text('向右滚动标签', 'Scroll tabs right')"
      >
        <UButton
          icon="i-lucide-chevron-right"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          :disabled="!canScrollRight"
          :class="[chromeIconButtonClass, 'disabled:opacity-30']"
          :aria-label="text('向右滚动标签', 'Scroll tabs right')"
          @click="scrollStripBy(1)"
        />
      </UTooltip>

      <div
        v-if="$slots.actions"
        class="mx-1 flex items-center gap-1"
      >
        <slot name="actions" />
      </div>

      <div
        v-if="$slots.tools"
        class="mx-0.5 flex items-center gap-0.5"
      >
        <slot name="tools" />
      </div>

      <UButton
        v-if="app.contentMaximized.value"
        icon="i-lucide-minimize-2"
        size="xs"
        color="primary"
        variant="soft"
        :label="text('还原侧栏', 'Restore')"
        @click="app.toggleContentMaximized()"
      />

      <UDropdownMenu
        :items="overflowMenuItems"
        size="sm"
        :content="{ align: 'end' }"
      >
        <UButton
          icon="i-lucide-layout-grid"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          :class="chromeIconButtonClass"
          :title="text('已开标签与操作', 'Open tabs & actions')"
          :aria-label="text('已开标签与操作', 'Open tabs & actions')"
        />
      </UDropdownMenu>

      <UTooltip :text="text('刷新当前页', 'Refresh page')">
        <UButton
          icon="i-lucide-rotate-cw"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          :class="[chromeIconButtonClass, refreshing && '[&_svg]:animate-spin']"
          :aria-label="text('刷新当前页', 'Refresh page')"
          @click="handleRefresh()"
        />
      </UTooltip>

      <UTooltip :text="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')">
        <UButton
          :icon="isFullscreen ? 'i-lucide-minimize' : 'i-lucide-fullscreen'"
          size="sm"
          color="neutral"
          variant="ghost"
          square
          :class="chromeIconButtonClass"
          :aria-label="isFullscreen ? text('退出全屏', 'Exit fullscreen') : text('全屏', 'Fullscreen')"
          @click="toggleFullscreen"
        />
      </UTooltip>
    </div>

    <UModal
      v-model:open="dirtyModalOpen"
      :title="text('确认关闭未保存标签页', 'Unsaved changes')"
      :description="text('以下标签页存在尚未保存的修改，关闭后更改将丢失：', 'The following tabs have unsaved edits that will be lost if closed:')"
      :ui="{ content: 'sm:max-w-md' }"
    >
      <template #body>
        <div
          v-if="dirtyConfirm"
          class="space-y-2"
        >
          <div
            v-for="item in dirtyConfirm.targets"
            :key="item.key"
            class="flex items-center gap-2 rounded-md border border-warning/35 bg-warning/8 px-3 py-2 text-xs text-highlighted"
          >
            <span class="size-1.5 shrink-0 rounded-full bg-warning" />
            <span class="truncate font-medium">{{ item.label }}</span>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :label="text('继续编辑', 'Keep editing')"
            @click="dirtyModalOpen = false"
          />
          <UButton
            size="sm"
            color="error"
            :label="text('放弃修改并关闭', 'Discard & close')"
            @click="confirmDirtyClose"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
