<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import type {
  FlowLaneGraphData,
  FlowLaneNode,
  FlowLaneStatus,
  FlowTimeMarker,
  FlowTimeMarkerKind,
  FlowTimeScale
} from '../types/flowLane'
import {
  buildFlowLaneIndex,
  buildFlowTimelineBoard,
  isFlowStatusDone,
  resolveFlowFocusState,
  type FlowIndexedItem,
  type FlowTimelineBar,
  type FlowTimelineLaneRow,
  type FlowTimelineMilestone
} from '../utils/flowLaneGraph'
import { useLibraryLocale } from '../composables/useLibraryLocale'
import ScrollArea from './ScrollArea.vue'

const SIDEBAR_W = 176

const props = withDefaults(defineProps<{
  data: FlowLaneGraphData
  title?: string
  subtitle?: string
  compact?: boolean
  activeLane?: string
}>(), {
  title: undefined,
  subtitle: undefined,
  compact: false,
  activeLane: undefined
})

const emit = defineEmits<{
  'select-node': [item: FlowLaneNode | FlowTimeMarker | null]
  'select-lane': [laneId: string]
  'gate-click': []
}>()

const { locale, text } = useLibraryLocale()

const scrollAreaRef = ref<InstanceType<typeof ScrollArea> | null>(null)
const pinnedId = ref('')
const pinnedCluster = ref<FlowTimeMarker[]>([])
const activeParty = ref('all')
const hideUntriggered = ref(true)
const foldCompleted = ref(true)
const expandedLanes = ref<string[]>([])
const timeScale = ref<FlowTimeScale>(props.data.timeline?.defaultScale ?? 'day')
const popoverRef = ref<HTMLElement | null>(null)
const popoverPos = ref({ x: 24, y: 24 })

const isZh = computed(() => !locale.value.toLowerCase().startsWith('en'))

const graphIndex = computed(() => buildFlowLaneIndex(props.data))

const board = computed(() =>
  buildFlowTimelineBoard(props.data, {
    scale: timeScale.value,
    hideUntriggered: hideUntriggered.value,
    foldCompleted: foldCompleted.value,
    expandedLanes: expandedLanes.value,
    isZh: isZh.value
  })
)

const focusState = computed(() =>
  resolveFlowFocusState(graphIndex.value, pinnedId.value, activeParty.value)
)

const focusItem = computed(() => focusState.value.focusItem)
const preSet = computed(() => focusState.value.preSet)
const nxtSet = computed(() => focusState.value.nxtSet)
const isPartySpotlight = computed(() => focusState.value.isPartySpotlight)

const hasAnyFoldableLanes = computed(() =>
  board.value.lanes.some(lane => lane.hasFoldableDone)
)

const allFoldableExpanded = computed(() =>
  !foldCompleted.value
  || (hasAnyFoldableLanes.value
    && board.value.lanes.filter(l => l.hasFoldableDone).every(l => l.isExpanded))
)

function getViewportEl(): HTMLElement | null {
  const root = scrollAreaRef.value?.$el as HTMLElement | undefined
  return root?.querySelector('[data-reka-scroll-area-viewport]') ?? null
}

async function scrollToX(targetPx: number, behavior: ScrollBehavior = 'smooth') {
  await nextTick()
  const el = getViewportEl()
  if (!el) return
  const visibleTrackW = Math.max(240, el.clientWidth - SIDEBAR_W)
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
  const desired = Math.round(targetPx - visibleTrackW * 0.55)
  const left = Math.min(maxScroll, Math.max(0, desired))
  el.scrollTo({ left, behavior })
}

function scrollToLatest(behavior: ScrollBehavior = 'smooth') {
  return scrollToX(board.value.focusX, behavior)
}

function panTimeline(direction: -1 | 1) {
  const el = getViewportEl()
  if (!el) return
  const delta = direction * Math.max(240, Math.round((el.clientWidth - SIDEBAR_W) * 0.55))
  el.scrollBy({ left: delta, behavior: 'smooth' })
}

function toggleGlobalFold() {
  if (allFoldableExpanded.value) {
    foldCompleted.value = true
    expandedLanes.value = []
  } else {
    foldCompleted.value = false
    expandedLanes.value = []
  }
}

function toggleLaneFold(laneId: string) {
  if (!foldCompleted.value) {
    foldCompleted.value = true
    expandedLanes.value = board.value.lanes
      .filter(l => l.hasFoldableDone && l.id !== laneId)
      .map(l => l.id)
    return
  }
  const set = new Set(expandedLanes.value)
  if (set.has(laneId)) {
    set.delete(laneId)
  } else {
    set.add(laneId)
  }
  expandedLanes.value = Array.from(set)
}

function onLaneHeaderClick(lane: FlowTimelineLaneRow) {
  if (lane.hasFoldableDone) {
    toggleLaneFold(lane.id)
  }
  if (lane.id !== '__delivery__') {
    emit('select-lane', lane.id)
  }
}

watch(
  () => props.data,
  (next) => {
    if (pinnedId.value && !buildFlowLaneIndex(next).map[pinnedId.value]) {
      pinnedId.value = ''
    }
    foldCompleted.value = true
    expandedLanes.value = []
    timeScale.value = next.timeline?.defaultScale ?? 'day'
    if (import.meta.client) {
      requestAnimationFrame(() => scrollToLatest('auto'))
    }
  }
)

watch(timeScale, () => {
  if (import.meta.client) {
    requestAnimationFrame(() => scrollToLatest('smooth'))
  }
})

const activePartyOption = computed(() =>
  props.data.parties?.find(p => p.id === activeParty.value) ?? props.data.parties?.[0]
)

const partyDropdownItems = computed<DropdownMenuItem[][]>(() => {
  const parties = props.data.parties ?? []
  if (!parties.length) return []
  return [
    parties.map(party => ({
      label: `${party.label} (${graphIndex.value.partyCounts[party.id] ?? 0})`,
      active: activeParty.value === party.id,
      onSelect: () => onSelectParty(party.id)
    }))
  ]
})

const timeKindLabels = computed<Record<FlowTimeMarkerKind, string>>(() => ({
  schedule: text('船期参数', 'Schedule'),
  deadline: text('口岸截点', 'Port cutoff'),
  reminder: text('待办提醒', 'Reminder'),
  redline: text('超期红线', 'Redline')
}))

function statusLabelOf(item: FlowIndexedItem): string {
  if (item.statusLabel) return item.statusLabel
  const map: Record<FlowLaneStatus, string> = {
    done: text('已完成', 'Completed'),
    in_progress: text('处理中', 'In progress'),
    waiting: text('待外部反馈', 'Awaiting external'),
    blocked: text('异常阻断', 'Blocked'),
    untriggered: text('未触发', 'Not triggered'),
    pending: text('未就绪', 'Pending')
  }
  return map[item.status]
}

function badgeColorOf(status: FlowLaneStatus): 'success' | 'info' | 'warning' | 'error' | 'neutral' {
  if (status === 'done') return 'success'
  if (status === 'in_progress') return 'info'
  if (status === 'waiting') return 'warning'
  if (status === 'blocked') return 'error'
  return 'neutral'
}

function barStatusIcon(status: FlowLaneStatus): string {
  if (status === 'done') return 'i-lucide-check-circle-2'
  if (status === 'in_progress') return 'i-lucide-circle-dot'
  if (status === 'blocked') return 'i-lucide-alert-circle'
  if (status === 'waiting') return 'i-lucide-clock'
  return 'i-lucide-circle-dashed'
}

function barIconColor(status: FlowLaneStatus): string {
  if (status === 'done') return 'text-success'
  if (status === 'in_progress') return 'text-primary'
  if (status === 'blocked') return 'text-error'
  if (status === 'waiting') return 'text-warning'
  return 'text-dimmed'
}

function barSurfaceClass(bar: FlowTimelineBar): string {
  if (bar.isFoldedGroup) {
    return 'border-default bg-muted/25 hover:bg-muted/45 text-highlighted'
  }
  if (bar.status === 'blocked') {
    return 'border-error/45 bg-error/10 hover:border-error text-error'
  }
  if (bar.status === 'in_progress') {
    return 'border-primary/45 bg-primary/5 hover:border-primary text-highlighted'
  }
  if (bar.status === 'waiting') {
    return 'border-warning/40 bg-warning/5 hover:border-warning text-highlighted'
  }
  if (bar.status === 'pending' || bar.status === 'untriggered') {
    return 'border-dashed border-default bg-default/60 text-muted hover:border-accented'
  }
  return 'border-default bg-default hover:border-accented text-highlighted'
}

function barHighlightState(bar: FlowTimelineBar): { ringClass: string, dimmed: boolean } {
  const focus = focusItem.value
  if (focus) {
    const idMatch = bar.id === focus.id || bar.foldedNodes.some(n => n.id === focus.id)
    if (idMatch) {
      return { ringClass: 'ring-2 ring-primary shadow-xs', dimmed: false }
    }
    const isPre = preSet.value.has(bar.id) || bar.foldedNodes.some(n => preSet.value.has(n.id))
    if (isPre) {
      const ok = isFlowStatusDone(bar.status)
      return { ringClass: ok ? 'ring-2 ring-success' : 'ring-2 ring-error', dimmed: false }
    }
    const isNxt = nxtSet.value.has(bar.id) || bar.foldedNodes.some(n => nxtSet.value.has(n.id))
    if (isNxt) {
      return { ringClass: 'ring-2 ring-info', dimmed: false }
    }
    return { ringClass: '', dimmed: true }
  }

  if (isPartySpotlight.value) {
    const matched = bar.parties.includes(activeParty.value)
    return { ringClass: matched ? 'ring-1 ring-primary/60' : '', dimmed: !matched }
  }

  return { ringClass: '', dimmed: false }
}

function milestoneDiamondClass(kind: FlowTimeMarkerKind): string {
  if (kind === 'redline') return 'bg-error'
  if (kind === 'reminder') return 'bg-warning'
  if (kind === 'deadline') return 'bg-info'
  return 'bg-primary'
}

function milestoneHighlightState(ms: FlowTimelineMilestone): { cardClass: string, dimmed: boolean } {
  const focus = focusItem.value
  const marker = ms.marker
  const isRed = marker.kind === 'redline'
  const base = isRed
    ? 'border-error/40 bg-error/5 hover:border-error text-error'
    : 'border-default bg-default hover:border-accented text-highlighted'

  if (focus) {
    const clusterIds = ms.groupedMarkers.map(m => m.id)
    if (clusterIds.includes(focus.id)) {
      return { cardClass: `${base} ring-2 ring-primary`, dimmed: false }
    }
    if (clusterIds.some(id => preSet.value.has(id))) {
      return { cardClass: `${base} ring-2 ring-success`, dimmed: false }
    }
    if (clusterIds.some(id => nxtSet.value.has(id))) {
      return { cardClass: `${base} ring-2 ring-info`, dimmed: false }
    }
    return { cardClass: base, dimmed: true }
  }

  if (isPartySpotlight.value) {
    const matched = ms.groupedMarkers.some(m => (m.parties ?? []).includes(activeParty.value))
    return { cardClass: matched ? `${base} ring-1 ring-primary/60` : base, dimmed: !matched }
  }

  return { cardClass: base, dimmed: false }
}

function onSelectParty(partyId: string) {
  pinnedId.value = ''
  activeParty.value = activeParty.value === partyId && partyId !== 'all' ? 'all' : partyId
  emit('select-node', null)
}

function positionPopoverNear(clientX: number, clientY: number) {
  if (!import.meta.client) return
  const width = 368
  const estHeight = 290
  const x = Math.min(window.innerWidth - width - 12, Math.max(12, clientX + 14))
  const y = Math.min(window.innerHeight - estHeight - 12, Math.max(12, clientY + 14))
  popoverPos.value = { x, y }
}

function onBarClick(bar: FlowTimelineBar, event: MouseEvent) {
  if (bar.isFoldedGroup) {
    toggleLaneFold(bar.laneId)
    return
  }
  if (!bar.node) return
  pinnedCluster.value = []
  onSelectItem(bar.node, event)
}

function onMilestoneClick(ms: { marker: FlowTimeMarker, groupedMarkers: FlowTimeMarker[] }, event: MouseEvent) {
  pinnedCluster.value = ms.groupedMarkers.length > 1 ? ms.groupedMarkers : []
  onSelectItem(ms.marker, event)
}

function onSelectItem(item: FlowLaneNode | FlowTimeMarker, event?: MouseEvent) {
  const nextId = pinnedId.value === item.id ? '' : item.id
  pinnedId.value = nextId
  if (!nextId) pinnedCluster.value = []
  if (nextId && event) {
    positionPopoverNear(event.clientX, event.clientY)
  }
  emit('select-node', nextId ? item : null)
}

function jumpToNodeId(id: string) {
  const target = graphIndex.value.map[id]
  if (!target) return
  if (target.status === 'untriggered' && hideUntriggered.value) {
    hideUntriggered.value = false
  }
  if (!target.isTimeMarker) {
    const ownerLane = board.value.lanes.find(l => l.bars.some(b => b.foldedNodes.some(n => n.id === id)))
    if (ownerLane) {
      toggleLaneFold(ownerLane.id)
    }
  }
  pinnedId.value = target.id
  emit('select-node', target)

  const targetBar = board.value.lanes.flatMap(l => l.bars).find(b => b.id === id)
  const targetMs = board.value.milestones.find(m => m.marker.id === id)
  if (targetBar) {
    void scrollToX(targetBar.leftPx + targetBar.widthPx / 2, 'smooth')
  } else if (targetMs) {
    void scrollToX(targetMs.leftPx + targetMs.widthPx / 2, 'smooth')
  }
}

function clearPin() {
  if (!pinnedId.value) return
  pinnedId.value = ''
  pinnedCluster.value = []
  emit('select-node', null)
}

const focusRelatedPrereqs = computed(() => {
  const item = focusItem.value
  if (!item || item.isTimeMarker) return []
  return (item.prereqs ?? [])
    .map((pid) => {
      const target = graphIndex.value.map[pid]
      if (!target) return null
      const meta = item.prereqMeta?.[pid]
      return {
        item: target,
        kind: meta?.kind === 'conditional' ? text('条件前置', 'Conditional') : text('硬前置', 'Hard'),
        reason: meta?.reason,
        ok: target.status === 'done',
        partial: target.status === 'in_progress'
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
})

const focusDownstream = computed(() => {
  const item = focusItem.value
  if (!item) return []
  return (graphIndex.value.nexts[item.id] ?? [])
    .map(nid => graphIndex.value.map[nid])
    .filter((entry): entry is FlowIndexedItem => Boolean(entry))
})

const focusPartyLabels = computed(() => {
  const item = focusItem.value
  if (!item || !props.data.parties?.length) return text('内部作业', 'Internal ops')
  const names = (item.parties ?? [])
    .map(pid => props.data.parties?.find(p => p.id === pid)?.label)
    .filter(Boolean)
  return names.length ? names.join('、') : text('内部协同', 'Internal ops')
})

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && pinnedId.value) {
    clearPin()
  }
}

function onGlobalPointerDown(e: MouseEvent) {
  if (!pinnedId.value) return
  const target = e.target as HTMLElement | null
  if (!target) return
  if (popoverRef.value?.contains(target)) return
  if (target.closest('[data-flow-interactive]')) return
  clearPin()
}

onMounted(() => {
  if (!import.meta.client) return
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('mousedown', onGlobalPointerDown)
  requestAnimationFrame(() => scrollToLatest('auto'))
})

onBeforeUnmount(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('mousedown', onGlobalPointerDown)
})
</script>

<template>
  <div
    data-flow-graph
    class="min-w-0 overflow-hidden rounded-(--ui-radius) border border-default bg-default"
  >
    <!-- 1. 单行极简控制栏 -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-default px-3 py-1.5">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <UDropdownMenu
          v-if="partyDropdownItems.length"
          :items="partyDropdownItems"
          :content="{ align: 'start' }"
        >
          <UButton
            size="xs"
            :color="activeParty !== 'all' ? 'primary' : 'neutral'"
            :variant="activeParty !== 'all' ? 'soft' : 'outline'"
            trailing-icon="i-lucide-chevron-down"
          >
            <span
              v-if="activePartyOption?.color && activeParty !== 'all'"
              class="size-1.5 rounded-full"
              :style="{ backgroundColor: activePartyOption.color }"
            />
            <span>{{ activePartyOption?.label || text('全部视图', 'All') }}</span>
            <span class="text-[10.5px] opacity-65 tabular-nums">
              {{ graphIndex.partyCounts[activeParty] ?? 0 }}
            </span>
          </UButton>
        </UDropdownMenu>

        <span class="text-[11px] font-medium text-muted tabular-nums">
          {{ text(`已完成 ${board.doneNodesCount}/${board.totalNodesCount}`, `${board.doneNodesCount}/${board.totalNodesCount} done`) }}
        </span>

        <UBadge
          v-if="board.blockedNodesCount > 0"
          :label="text(`${board.blockedNodesCount} 异常阻断`, `${board.blockedNodesCount} blocked`)"
          color="error"
          variant="soft"
          size="xs"
        />

        <template v-if="focusItem">
          <UBadge
            :label="focusItem.title"
            color="primary"
            variant="soft"
            size="xs"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            :aria-label="text('取消聚焦', 'Clear focus')"
            @click="clearPin"
          />
        </template>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <UFieldGroup size="xs">
          <UButton
            v-for="opt in [
              { id: 'day' as const, label: text('日', 'Day') },
              { id: 'week' as const, label: text('周', 'Week') },
              { id: 'month' as const, label: text('月', 'Month') }
            ]"
            :key="opt.id"
            :label="opt.label"
            :color="timeScale === opt.id ? 'primary' : 'neutral'"
            :variant="timeScale === opt.id ? 'soft' : 'outline'"
            @click="timeScale = opt.id"
          />
        </UFieldGroup>

        <UFieldGroup size="xs">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-chevron-left"
            :aria-label="text('向左滚动', 'Scroll left')"
            @click="panTimeline(-1)"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-crosshair"
            :label="text('定位最新', 'Latest')"
            @click="scrollToLatest('smooth')"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-chevron-right"
            :aria-label="text('向右滚动', 'Scroll right')"
            @click="panTimeline(1)"
          />
        </UFieldGroup>

        <UButton
          v-if="board.untriggeredCount > 0"
          size="xs"
          :color="hideUntriggered ? 'primary' : 'neutral'"
          :variant="hideUntriggered ? 'soft' : 'outline'"
          :icon="hideUntriggered ? 'i-lucide-eye-off' : 'i-lucide-eye'"
          :label="hideUntriggered
            ? text(`隐藏未触发 (${board.untriggeredCount})`, `Hidden (${board.untriggeredCount})`)
            : text('显示全部分支', 'All branches')"
          @click="hideUntriggered = !hideUntriggered"
        />

        <UButton
          v-if="hasAnyFoldableLanes"
          size="xs"
          :color="allFoldableExpanded ? 'neutral' : 'primary'"
          :variant="allFoldableExpanded ? 'outline' : 'soft'"
          :icon="allFoldableExpanded ? 'i-lucide-fold-horizontal' : 'i-lucide-unfold-horizontal'"
          :label="allFoldableExpanded
            ? text('折叠已完成', 'Fold done')
            : text('展开全部已完成', 'Expand done')"
          @click="toggleGlobalFold"
        />
      </div>
    </div>

    <!-- 2. Notion + Linear 风格日历时间轴画板（横向滚动 + 纵向滚轮透传） -->
    <div class="relative bg-default">
      <ScrollArea
        ref="scrollAreaRef"
        class="w-full"
        enable-horizontal
        :enable-vertical="false"
        viewport-class="[&>div]:!block"
      >
        <div
          class="relative select-none"
          :style="{ width: `${SIDEBAR_W + board.totalWidth}px` }"
          @click="clearPin"
        >
          <!-- Row 1: Sticky 左侧泳道Corner + Sticky Left 年月分组条 -->
          <div
            data-flow-sticky-months
            class="flex h-7 border-b border-default/70 bg-default"
          >
            <div
              data-flow-sticky-corner
              class="sticky left-0 z-30 flex w-[176px] shrink-0 items-center border-e border-default bg-default px-3 text-[11px] font-medium text-muted"
            >
              {{ text('业务泳道', 'Swimlanes') }}
            </div>
            <div class="flex flex-1">
              <div
                v-for="group in board.groups"
                :key="`grp-${group.key}`"
                class="relative shrink-0 border-e border-default/50 last:border-e-0"
                :style="{ width: `${group.x2 - group.x1}px` }"
              >
                <span
                  data-flow-month-label
                  class="sticky left-[176px] z-20 inline-flex h-full items-center whitespace-nowrap bg-default px-2.5 text-[11px] font-semibold text-highlighted"
                >
                  {{ group.label }}
                </span>
              </div>
            </div>
          </div>

          <!-- Row 2: 日/周/月刻度条 + Today 珊瑚红徽标 -->
          <div class="flex h-7 border-b border-default bg-default">
            <div class="sticky left-0 z-30 flex w-[176px] shrink-0 items-center border-e border-default bg-default px-3 text-[11px] text-dimmed tabular-nums">
              {{ board.rangeLabel }}
            </div>
            <div class="relative flex-1">
              <div
                v-for="tick in board.ticks"
                :key="`tk-${tick.key}`"
                class="absolute inset-y-0 flex items-center justify-center border-e border-default/40 last:border-e-0"
                :style="{ left: `${tick.x1}px`, width: `${tick.x2 - tick.x1}px` }"
              >
                <span
                  v-if="tick.isToday"
                  class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-(--fl-today-accent) px-1.5 text-[10.5px] font-bold text-white"
                >
                  {{ tick.label }}
                </span>
                <span
                  v-else-if="tick.subLabel"
                  class="flex items-baseline gap-1 text-[10.5px] font-medium text-muted"
                >
                  <span>{{ tick.label }}</span>
                  <span class="text-[9.5px] text-dimmed tabular-nums">{{ tick.subLabel }}</span>
                </span>
                <span
                  v-else
                  class="text-[10.5px] font-medium tabular-nums"
                  :class="tick.isWeekend ? 'text-dimmed' : 'text-muted'"
                >
                  {{ tick.label }}
                </span>
              </div>
            </div>
          </div>

          <!-- Row 3: 关键时间标尺菱形锚点轨 -->
          <div
            v-if="board.milestones.length > 0"
            class="flex border-b border-default bg-muted/10"
          >
            <div class="sticky left-0 z-20 flex w-[176px] shrink-0 items-center gap-1.5 border-e border-default bg-default px-3 text-[11px] font-medium text-muted">
              <UIcon name="i-lucide-flag" class="size-3.5 text-primary" />
              <span>{{ text('关键节点', 'Milestones') }}</span>
            </div>
            <div
              class="relative flex-1"
              :style="{ height: `${board.milestoneRowCount * 28 + 10}px` }"
            >
              <button
                v-for="ms in board.milestones"
                :key="ms.marker.id"
                type="button"
                data-flow-interactive
                class="absolute flex h-[24px] cursor-pointer items-center gap-1.5 rounded-md border px-2 text-left text-[11px] transition-all"
                :class="[
                  milestoneHighlightState(ms).cardClass,
                  milestoneHighlightState(ms).dimmed ? 'opacity-25' : 'opacity-100'
                ]"
                :style="{
                  left: `${ms.leftPx}px`,
                  top: `${ms.subRow * 28 + 5}px`,
                  width: `${ms.widthPx}px`
                }"
                :title="ms.groupedMarkers.map(m => `${m.title} · ${m.timeLabel}`).join('\n')"
                @click.stop="onMilestoneClick(ms, $event)"
              >
                <span
                  class="size-2 shrink-0 rotate-45 rounded-[1px]"
                  :class="milestoneDiamondClass(ms.marker.kind)"
                />
                <span class="min-w-0 flex-1 truncate font-medium">
                  {{ ms.displayTitle }}
                </span>
                <span class="shrink-0 text-[10px] text-dimmed tabular-nums">
                  {{ ms.shortDate }}
                </span>
              </button>
            </div>
          </div>

          <!-- Rows 4..N: 泳道甘特任务轨 -->
          <div class="divide-y divide-default/70">
            <div
              v-for="lane in board.lanes"
              :key="lane.id"
              class="flex min-h-[54px]"
            >
              <button
                type="button"
                data-flow-lane-header
                data-flow-interactive
                class="sticky left-0 z-20 flex w-[176px] shrink-0 cursor-pointer flex-col justify-center gap-0.5 border-e border-default bg-default px-3 py-2 text-left transition-colors hover:bg-muted/20"
                @click.stop="onLaneHeaderClick(lane)"
              >
                <div class="flex items-center gap-1.5">
                  <span
                    class="size-2 shrink-0 rounded-full"
                    :style="{ backgroundColor: lane.color }"
                  />
                  <span class="min-w-0 flex-1 truncate text-xs font-semibold text-highlighted">
                    {{ lane.name }}
                  </span>
                  <UIcon
                    v-if="lane.hasFoldableDone"
                    :name="lane.isExpanded || !foldCompleted ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                    class="size-3.5 shrink-0 text-dimmed"
                  />
                </div>
                <div class="flex items-center gap-1.5 pl-3.5 text-[10.5px] text-dimmed tabular-nums">
                  <span>{{ lane.doneCount }}/{{ lane.totalCount }} {{ text('已完', 'done') }}</span>
                  <span v-if="lane.blockedCount > 0" class="font-medium text-error">
                    · {{ lane.blockedCount }} {{ text('阻断', 'blocked') }}
                  </span>
                </div>
              </button>

              <div
                class="relative flex-1 bg-default"
                :style="{ height: `${lane.subRowCount * 38 + 16}px` }"
              >
                <div
                  v-for="line in board.gridLines"
                  :key="`${lane.id}-${line.key}`"
                  class="pointer-events-none absolute inset-y-0 border-s border-default/40"
                  :style="{ left: `${line.x}px` }"
                />

                <button
                  v-for="bar in lane.bars"
                  :key="bar.id"
                  type="button"
                  data-flow-bar
                  data-flow-interactive
                  class="absolute flex h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs transition-all"
                  :class="[
                    barSurfaceClass(bar),
                    barHighlightState(bar).ringClass,
                    barHighlightState(bar).dimmed ? 'opacity-25' : 'opacity-100'
                  ]"
                  :style="{
                    left: `${bar.leftPx}px`,
                    top: `${bar.subRow * 38 + 8}px`,
                    width: `${bar.widthPx}px`
                  }"
                  :title="bar.node ? `${bar.node.title}${bar.node.subtitle ? ` · ${bar.node.subtitle}` : ''}` : bar.title"
                  @click.stop="onBarClick(bar, $event)"
                >
                  <UIcon
                    :name="barStatusIcon(bar.status)"
                    class="size-3.5 shrink-0"
                    :class="barIconColor(bar.status)"
                  />
                  <span class="min-w-0 flex-1 truncate font-medium">
                    {{ bar.title }}
                  </span>
                  <span
                    v-if="bar.widthPx >= 112"
                    class="shrink-0 text-[10px] text-dimmed tabular-nums"
                  >
                    {{ bar.dateLabel }}
                  </span>
                  <UIcon
                    v-if="bar.isFoldedGroup"
                    name="i-lucide-chevrons-right"
                    class="size-3 shrink-0 text-dimmed"
                  />
                </button>
              </div>
            </div>
          </div>

          <!-- 今日珊瑚红贯通指示线（紧贴日历刻度底部贯通全部泳道，滚动越过左侧栏时自然沉于 sticky 列下方） -->
          <div
            v-if="board.todayX !== null"
            class="pointer-events-none absolute bottom-0 z-10 w-px bg-(--fl-today-line)"
            :style="{ left: `${SIDEBAR_W + board.todayX}px`, top: '56px' }"
          >
            <span class="block size-2 -translate-x-[3.5px] -translate-y-1 rounded-full bg-(--fl-today-accent)" />
          </div>
        </div>
      </ScrollArea>
    </div>

    <!-- 3. 门禁条件简洁底部信息带（可直跳财务四线） -->
    <div
      v-if="data.gateChecklist?.length"
      data-flow-interactive
      class="flex cursor-pointer flex-wrap items-center justify-between gap-2 border-t border-default bg-muted/10 px-3.5 py-2 text-xs transition-colors hover:bg-muted/20"
      @click="emit('gate-click')"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <span class="font-medium text-highlighted">
          {{ data.gateCardTitle || text('合流前逐箱 5 条件直览', 'Per-container 5-gate readiness') }}
        </span>
        <span
          v-for="chip in data.gateChecklist"
          :key="chip.label"
          class="inline-flex items-center gap-1.5 text-[11px] tabular-nums"
        >
          <span
            class="size-1.5 rounded-full"
            :class="chip.status === 'ok' ? 'bg-success' : (chip.status === 'partial' ? 'bg-warning' : 'bg-error')"
          />
          <span class="text-muted">{{ chip.label }}</span>
          <span class="font-semibold text-highlighted">{{ chip.value }}</span>
        </span>
      </div>
      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
        {{ text('查看财务四线', 'Finance') }}
        <UIcon name="i-lucide-arrow-right" class="size-3" />
      </span>
    </div>

    <slot name="footer" />

    <!-- 4. 节点详情与前后依赖跳转浮层 -->
    <Teleport to="body">
      <div
        v-if="focusItem"
        ref="popoverRef"
        class="fixed z-90 w-[368px] max-w-[calc(100vw-24px)] rounded-xl bg-default/95 p-3.5 text-xs shadow-xl ring-1 ring-default backdrop-blur-md dark:bg-elevated/95"
        :style="{ left: `${popoverPos.x}px`, top: `${popoverPos.y}px` }"
      >
        <div class="mb-2.5 flex items-start justify-between gap-2 border-b border-default pb-2">
          <div class="min-w-0">
            <div class="truncate text-sm font-semibold text-highlighted">
              {{ focusItem.title }}
            </div>
            <div class="mt-0.5 text-[11px] text-muted">
              {{ focusItem.timeLabel || '—' }}
              <span v-if="focusItem.isTimeMarker"> · {{ timeKindLabels[focusItem.kind] }}</span>
              <span v-else-if="focusItem.subtitle"> · {{ focusItem.subtitle }}</span>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <UBadge
              :label="statusLabelOf(focusItem)"
              :color="badgeColorOf(focusItem.status)"
              variant="soft"
              size="xs"
            />
            <UKbd value="ESC" size="sm" />
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :aria-label="text('关闭', 'Close')"
              @click="clearPin"
            />
          </div>
        </div>

        <div
          v-if="pinnedCluster.length > 1"
          class="mb-2.5 flex flex-wrap items-center gap-1 border-b border-default/70 pb-2"
        >
          <UButton
            v-for="cm in pinnedCluster"
            :key="cm.id"
            size="xs"
            :color="focusItem.id === cm.id ? 'primary' : 'neutral'"
            :variant="focusItem.id === cm.id ? 'soft' : 'ghost'"
            :label="cm.title"
            @click="pinnedId = cm.id"
          />
        </div>

        <div v-if="focusItem.isTimeMarker" class="mb-2.5 flex flex-wrap items-center gap-1">
          <span class="text-[11px] text-muted">{{ text('触发 / 关联:', 'Triggers:') }}</span>
          <template v-if="focusDownstream.length">
            <UButton
              v-for="nxt in focusDownstream"
              :key="nxt.id"
              size="xs"
              color="info"
              variant="soft"
              @click="jumpToNodeId(nxt.id)"
            >
              → {{ nxt.title }}
            </UButton>
          </template>
          <span v-else class="text-[11px] text-dimmed">
            {{ text('无直接下挂业务节点', 'No direct downstream nodes') }}
          </span>
        </div>

        <div v-else class="mb-2.5 space-y-1.5">
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-[11px] text-muted">{{ text('需先完成:', 'Prerequisites:') }}</span>
            <template v-if="focusRelatedPrereqs.length">
              <UButton
                v-for="pre in focusRelatedPrereqs"
                :key="pre.item.id"
                size="xs"
                :color="pre.ok ? 'success' : (pre.partial ? 'warning' : 'error')"
                variant="soft"
                @click="jumpToNodeId(pre.item.id)"
              >
                {{ pre.ok ? '✓' : (pre.partial ? '◐' : '✕') }} [{{ pre.kind }}] {{ pre.item.title }}
              </UButton>
            </template>
            <UBadge
              v-else
              :label="text('无前置（接单起点）', 'Entry point (no prerequisites)')"
              color="success"
              variant="subtle"
              size="xs"
            />
          </div>

          <div
            v-for="pre in focusRelatedPrereqs.filter(p => p.reason)"
            :key="`reason-${pre.item.id}`"
            class="rounded-md bg-info/10 px-2.5 py-1.5 text-[11px] text-info"
          >
            {{ pre.kind }}：{{ pre.reason }}
          </div>
        </div>

        <dl class="grid grid-cols-[54px_1fr] gap-x-2 gap-y-1.5 text-[11.5px]">
          <template v-if="!focusItem.isTimeMarker">
            <dt class="text-muted">
              {{ text('岗位', 'Role') }}
            </dt>
            <dd class="font-medium text-highlighted">
              {{ focusItem.role || '—' }}
            </dd>
          </template>
          <dt class="text-muted">
            {{ text('协作方', 'Party') }}
          </dt>
          <dd class="text-highlighted">
            {{ focusPartyLabels }}
          </dd>
          <dt class="text-muted">
            {{ text('输入', 'Input') }}
          </dt>
          <dd class="text-highlighted">
            <strong v-if="!focusItem.isTimeMarker && focusItem.inputFrom" class="font-medium">{{ focusItem.inputFrom }}：</strong>{{ focusItem.input || '—' }}
          </dd>
          <dt class="text-muted">
            {{ text('输出', 'Output') }}
          </dt>
          <dd class="text-highlighted">
            {{ focusItem.output || '—' }}
          </dd>
          <dt class="text-muted">
            {{ text('系统', 'System') }}
          </dt>
          <dd class="text-muted">
            {{ focusItem.system || '—' }}
          </dd>
        </dl>

        <UAlert
          v-if="focusItem.risk"
          color="error"
          variant="soft"
          icon="i-lucide-triangle-alert"
          :description="focusItem.risk"
          class="mt-2.5"
        />
      </div>
    </Teleport>
  </div>
</template>

<style>
[data-flow-graph] {
  --fl-today-accent: #eb5757;
  --fl-today-line: rgba(235, 87, 87, 0.48);
}

.dark [data-flow-graph] {
  --fl-today-accent: #f87171;
  --fl-today-line: rgba(248, 113, 113, 0.52);
}
</style>
