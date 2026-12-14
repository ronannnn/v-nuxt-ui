<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { FlowLaneGraphData, FlowLaneNode, FlowLaneStatus, FlowTimeMarker, FlowTimeMarkerKind } from '#v/types/flowLane'
import {
  analyzeFlowActionPlan,
  buildFlowLaneIndex,
  buildFlowMatrixGraph,
  isFlowStatusDone,
  resolveFlowFocusState,
  type FlowIndexedItem,
  type FlowMatrixEdge,
  type FlowMatrixNode,
  type FlowNextActionItem
} from '#v/utils/flowLaneGraph'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = withDefaults(defineProps<{
  data: FlowLaneGraphData
  title?: string
  subtitle?: string
  compact?: boolean
  activeLane?: string
}>(), { title: undefined, subtitle: undefined, compact: false, activeLane: undefined })

const emit = defineEmits<{
  'select-node': [item: FlowLaneNode | FlowTimeMarker | null]
  'select-lane': [laneId: string]
  'gate-click': []
}>()

const { locale, text } = useLibraryLocale()
const scrollAreaRef = ref<InstanceType<typeof ScrollArea> | null>(null)
const canvasWidth = ref(860)
const selectedId = ref('')
const activeParty = ref('all')
const activeLaneFilter = ref(props.activeLane || 'all')
const hideUntriggered = ref(true)
const showMilestones = ref(true)
const customCollapsedStages = ref<string[] | undefined>(undefined)
const actionsOpen = ref(false)

let resizeObserver: ResizeObserver | null = null

const isZh = computed(() => !locale.value.toLowerCase().startsWith('en'))
const graphIndex = computed(() => buildFlowLaneIndex(props.data))
const actionPlan = computed(() => analyzeFlowActionPlan(props.data, graphIndex.value, isZh.value))
const matrix = computed(() => buildFlowMatrixGraph(props.data, {
  canvasWidth: canvasWidth.value,
  hideUntriggered: hideUntriggered.value,
  showMilestones: showMilestones.value,
  collapsedStages: customCollapsedStages.value,
  autoFoldCompletedStages: true,
  isZh: isZh.value
}))

const focusState = computed(() => resolveFlowFocusState(graphIndex.value, selectedId.value, activeParty.value))
const focusItem = computed(() => focusState.value.focusItem)
const preSet = computed(() => focusState.value.preSet)
const nxtSet = computed(() => focusState.value.nxtSet)
const isFilterSpotlight = computed(() => activeLaneFilter.value !== 'all' || (Boolean(activeParty.value) && activeParty.value !== 'all'))

function getViewportEl(): HTMLElement | null {
  return (scrollAreaRef.value?.$el as HTMLElement | undefined)?.querySelector('[data-reka-scroll-area-viewport]') ?? null
}

function measureCanvasWidth() {
  if (!import.meta.client) return
  const el = getViewportEl()
  if (el && el.clientWidth > 200) canvasWidth.value = el.clientWidth
}

async function scrollToY(targetY: number, targetX?: number, behavior: ScrollBehavior = 'smooth') {
  await nextTick()
  if (!import.meta.client) return
  const el = getViewportEl()
  if (!el) return
  const top = Math.min(
    Math.max(0, el.scrollHeight - el.clientHeight),
    Math.max(0, Math.round(targetY - el.clientHeight * 0.36))
  )
  const nextPos: ScrollToOptions = { top, behavior }
  if (targetX !== undefined && el.scrollWidth > el.clientWidth) {
    nextPos.left = Math.min(
      Math.max(0, el.scrollWidth - el.clientWidth),
      Math.max(0, Math.round(targetX - el.clientWidth * 0.4))
    )
  }
  el.scrollTo(nextPos)
}

async function scrollToNode(targetId: string, behavior: ScrollBehavior = 'smooth') {
  await nextTick()
  const node = matrix.value.nodes.find(n => n.id === targetId)
  if (node) {
    await scrollToY(node.cardY + node.cardH / 2, node.isTrunkSpan ? 0 : node.cardX + node.cardW / 2, behavior)
    return
  }
  const ownerStage = matrix.value.stages.find(s => s.itemIds.includes(targetId))
  if (ownerStage) await scrollToY(ownerStage.y + ownerStage.headerHeight / 2, 0, behavior)
}

const syncDefaultSelection = (behavior: ScrollBehavior) => {
  const nextId = matrix.value.defaultFocusId
  selectedId.value = nextId
  if (import.meta.client && nextId) {
    requestAnimationFrame(() => void scrollToNode(nextId, behavior))
  }
}

watch(() => props.activeLane, (next) => {
  activeLaneFilter.value = next || 'all'
})

watch(() => props.data, () => {
  customCollapsedStages.value = undefined
  activeLaneFilter.value = props.activeLane || 'all'
  actionsOpen.value = false
  syncDefaultSelection('auto')
}, { immediate: true })

onMounted(() => {
  if (!import.meta.client) return
  measureCanvasWidth()
  const el = getViewportEl()
  if (el && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measureCanvasWidth())
    resizeObserver.observe(el)
  }
  if (selectedId.value) requestAnimationFrame(() => void scrollToNode(selectedId.value, 'auto'))
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
})

const activePartyOption = computed(() => props.data.parties?.find(p => p.id === activeParty.value) ?? props.data.parties?.[0])
const partyDropdownItems = computed<DropdownMenuItem[][]>(() => {
  const parties = props.data.parties ?? []
  return parties.length
    ? [parties.map(p => ({ label: `${p.label} (${graphIndex.value.partyCounts[p.id] ?? 0})`, active: activeParty.value === p.id, onSelect: () => onSelectParty(p.id) }))]
    : []
})

type StatusMeta = { zh: string, en: string, textClass: string, shortZh?: string, shortEn?: string }
const STATUS_META: Record<FlowLaneStatus, StatusMeta> = {
  done: { zh: '已完成', en: 'Completed', textClass: 'text-success' },
  in_progress: { zh: '进行中', en: 'In progress', textClass: 'text-primary', shortZh: '进行中', shortEn: 'Active' },
  waiting: { zh: '待外部反馈', en: 'Awaiting external', textClass: 'text-warning', shortZh: '待反馈', shortEn: 'Waiting' },
  blocked: { zh: '异常阻断', en: 'Blocked', textClass: 'text-error', shortZh: '阻断', shortEn: 'Blocked' },
  untriggered: { zh: '未触发', en: 'Not triggered', textClass: 'text-dimmed', shortZh: '未触发', shortEn: 'Unused' },
  pending: { zh: '未就绪', en: 'Pending', textClass: 'text-dimmed' }
}

const MILESTONE_COLOR: Record<FlowTimeMarkerKind, string> = {
  schedule: 'var(--fl-ms-schedule)',
  deadline: 'var(--fl-ms-deadline)',
  reminder: 'var(--fl-ms-reminder)',
  redline: 'var(--fl-ms-redline)'
}

const HEALTH_UI = computed(() => {
  const h = actionPlan.value.health
  if (h === 'blocked') return { label: text('卡点阻断', 'Blocked'), dot: 'bg-error', text: 'text-error' }
  if (h === 'at_risk') return { label: text('时效预警', 'At risk'), dot: 'bg-warning', text: 'text-warning' }
  if (h === 'done') return { label: text('全部办结', 'Completed'), dot: 'bg-success', text: 'text-success' }
  return { label: text('推进中', 'In progress'), dot: 'bg-primary', text: 'text-primary' }
})

const timeKindLabels = computed<Record<FlowTimeMarkerKind, string>>(() => ({
  schedule: text('船期', 'Schedule'),
  deadline: text('截点', 'Cutoff'),
  reminder: text('提醒', 'Reminder'),
  redline: text('红线', 'Redline')
}))

const statusLabelOf = (item: FlowIndexedItem) => item.statusLabel || text(STATUS_META[item.status].zh, STATUS_META[item.status].en)

const allStagesExpanded = computed(() => matrix.value.stages.every(s => !s.isCollapsed))

function toggleAllStageCollapse() {
  customCollapsedStages.value = allStagesExpanded.value ? [...matrix.value.collapsibleStageIds] : []
}

function toggleStageCollapse(stageId: string) {
  const currentlyCollapsed = new Set(matrix.value.stages.filter(s => s.isCollapsed).map(s => s.id))
  if (currentlyCollapsed.has(stageId)) currentlyCollapsed.delete(stageId)
  else currentlyCollapsed.add(stageId)
  customCollapsedStages.value = Array.from(currentlyCollapsed)
}

function nodeMatchesFilter(node: FlowMatrixNode): boolean {
  if (activeParty.value !== 'all' && !node.parties.includes(activeParty.value)) return false
  if (activeLaneFilter.value !== 'all' && node.kind === 'node' && !node.isTrunkSpan && node.laneId !== activeLaneFilter.value) return false
  return true
}

const isNodeCausal = (id: string) => id === selectedId.value || preSet.value.has(id) || nxtSet.value.has(id)

function nodeCardClass(node: FlowMatrixNode): string {
  const isSelected = node.id === selectedId.value
  const dimmed = isFilterSpotlight.value && !nodeMatchesFilter(node) && !isSelected
  const opacityClass = dimmed ? 'opacity-30' : (selectedId.value && !isNodeCausal(node.id) && node.status === 'untriggered' ? 'opacity-60' : 'opacity-100')

  if (node.kind === 'milestone') {
    const isRedline = node.markerKind === 'redline' && node.status !== 'done'
    const base = isRedline
      ? 'bg-error/10 ring-1 ring-error/30 px-2 text-right text-error hover:bg-error/15'
      : 'px-1.5 text-right text-muted hover:bg-muted/25'
    const sel = isSelected ? 'ring-1 ring-primary bg-primary/5' : ''
    return `${base} ${sel} ${opacityClass}`
  }

  let base = 'border border-default/80 bg-default px-2.5 py-1.5 text-highlighted hover:border-accented'
  if (node.status === 'blocked') {
    base = 'border border-error/55 bg-error/10 px-2.5 py-1.5 text-error hover:border-error'
  } else if (node.isGate) {
    base = 'border border-default bg-muted/25 px-2.5 py-1.5 text-highlighted hover:border-accented'
  } else if (node.status === 'pending' || node.status === 'untriggered') {
    base = 'border border-dashed border-default/75 bg-default/80 px-2.5 py-1.5 text-muted hover:border-default'
  }

  const selectedRing = isSelected
    ? (node.status === 'blocked' ? 'ring-1 ring-error border-error' : 'ring-1 ring-primary border-primary')
    : ''
  return `${base} ${selectedRing} ${opacityClass}`
}

function nodeStatusIcon(node: FlowMatrixNode): { icon: string, cls: string } {
  if (node.status === 'blocked') return { icon: 'i-lucide-alert-circle', cls: 'text-error' }
  if (node.isGate) return { icon: 'i-lucide-git-merge', cls: 'text-primary' }
  if (node.status === 'done') return { icon: 'i-lucide-check-circle-2', cls: 'text-success/80' }
  if (node.status === 'in_progress') return { icon: 'i-lucide-circle-dot', cls: 'text-primary' }
  if (node.status === 'waiting') return { icon: 'i-lucide-clock', cls: 'text-warning' }
  return { icon: 'i-lucide-circle-dashed', cls: 'text-dimmed' }
}

const isEdgeHighlighted = (edge: FlowMatrixEdge): boolean =>
  Boolean(selectedId.value) && (edge.fromId === selectedId.value || edge.toId === selectedId.value)

function resolveEdgeOpacity(edge: FlowMatrixEdge, highlighted: boolean): number {
  if (edge.isMilestoneTrigger) return highlighted ? 0.85 : 0.25
  if (highlighted) return 1
  if (selectedId.value) return isFilterSpotlight.value ? 0.2 : 0.5
  return 0.8
}

function nodeInlineCue(node: FlowMatrixNode): { label: string, cls: string } | null {
  if (selectedId.value && node.id !== selectedId.value) {
    if (preSet.value.has(node.id)) {
      return { label: text('↑前置', '↑Pre'), cls: isFlowStatusDone(node.status) ? 'text-success' : 'text-error' }
    }
    if (nxtSet.value.has(node.id)) return { label: text('↓下游', '↓Next'), cls: 'text-info' }
  }
  if (node.status === 'blocked') return { label: text('阻断', 'Blocked'), cls: 'text-error' }
  return null
}

function actionDotClass(severity: FlowNextActionItem['severity']): string {
  if (severity === 'blocked' || severity === 'redline') return 'bg-error'
  if (severity === 'waiting') return 'bg-warning'
  if (severity === 'ready') return 'bg-success'
  return 'bg-primary'
}

function onSelectParty(partyId: string) {
  activeParty.value = activeParty.value === partyId && partyId !== 'all' ? 'all' : partyId
}

function onSelectLaneCol(laneId: string) {
  const next = activeLaneFilter.value === laneId ? 'all' : laneId
  activeLaneFilter.value = next
  emit('select-lane', next)
}

function onCardClick(node: FlowMatrixNode) {
  const target = node.node ?? node.marker
  if (!target) return
  selectedId.value = target.id
  emit('select-node', target)
}

function jumpToNodeId(id: string) {
  const target = graphIndex.value.map[id]
  if (!target) return
  actionsOpen.value = false
  if (target.status === 'untriggered' && hideUntriggered.value) hideUntriggered.value = false
  if (target.isTimeMarker && !showMilestones.value) showMilestones.value = true
  const collapsedOwner = matrix.value.stages.find(s => s.isCollapsed && s.itemIds.includes(id))
  if (collapsedOwner) toggleStageCollapse(collapsedOwner.id)
  selectedId.value = target.id
  emit('select-node', target)
  void scrollToNode(target.id, 'smooth')
}

function locatePrimary() {
  const targetId = actionPlan.value.primaryTargetId || matrix.value.defaultFocusId
  if (targetId) jumpToNodeId(targetId)
}

const focusStageInfo = computed(() => {
  const id = focusItem.value?.id
  if (!id) return null
  return matrix.value.stages.find(s => s.itemIds.includes(id)) ?? null
})

const focusLaneInfo = computed(() => {
  const item = focusItem.value
  if (!item) return null
  if (item.isTimeMarker) {
    return { label: timeKindLabels.value[item.kind], color: MILESTONE_COLOR[item.kind], isDiamond: true }
  }
  const color = graphIndex.value.laneColorMap[item.lane] ?? 'var(--fl-trunk-color)'
  const label = item.laneName || props.data.lanes.find(l => l.id === item.lane)?.name || text('合流与交付', 'Gate & delivery')
  return { label, color, isDiamond: false }
})

const focusGuidance = computed(() => {
  const item = focusItem.value
  if (!item || item.status === 'done' || item.status === 'untriggered') return null
  const isUrgent = item.status === 'blocked' || Boolean(item.isTimeMarker && item.kind === 'redline')
  const impacts = (graphIndex.value.nexts[item.id] ?? [])
    .map(nid => graphIndex.value.map[nid])
    .filter((n): n is FlowIndexedItem => Boolean(n && n.status !== 'done' && n.status !== 'untriggered'))
    .map(n => n.title)
  const role = !item.isTimeMarker ? (item.role || text('经办岗', 'Owner')) : text('风控预警', 'Risk alert')
  const action = item.output || item.risk || (isZh.value ? '请按环节要求推进并回传结果' : 'Proceed and update step result')
  return { isUrgent, role, impacts, action }
})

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
        kind: meta?.kind === 'conditional' ? text('条件', 'Cond.') : text('硬前置', 'Hard'),
        reason: meta?.reason,
        ok: target.status === 'done',
        partial: target.status === 'in_progress'
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
})

const focusDownstream = computed(() => !focusItem.value
  ? []
  : (graphIndex.value.nexts[focusItem.value.id] ?? []).map(nid => graphIndex.value.map[nid]).filter((e): e is FlowIndexedItem => Boolean(e)))

const partyLabelMap = computed(() => Object.fromEntries((props.data.parties ?? []).map(p => [p.id, p.label])))
const focusPartyLabels = computed(() => {
  const item = focusItem.value
  if (!item || !props.data.parties?.length) return text('内部作业', 'Internal ops')
  const names = (item.parties ?? []).map(pid => partyLabelMap.value[pid]).filter(Boolean)
  return names.length ? names.join('、') : text('内部协同', 'Internal ops')
})
const focusPrereqReasons = computed(() => focusRelatedPrereqs.value.filter(p => p.reason))

const focusDetailRows = computed(() => {
  const item = focusItem.value
  if (!item) return []
  const inputVal = !item.isTimeMarker && item.inputFrom ? `${item.inputFrom}：${item.input || '—'}` : (item.input || '—')
  return [
    ...(!item.isTimeMarker ? [{ label: text('岗位', 'Role'), value: item.role || '—', bold: true }] : []),
    { label: text('协作方', 'Party'), value: focusPartyLabels.value },
    { label: text('输入', 'Input'), value: inputVal },
    { label: text('输出', 'Output'), value: item.output || '—' },
    { label: text('系统', 'System'), value: item.system || '—', muted: true }
  ]
})

const backgroundEdges = computed(() => matrix.value.edges.filter(edge => !edge.isMilestoneTrigger && !isEdgeHighlighted(edge)))
const highlightedEdges = computed(() => matrix.value.edges.filter(edge => isEdgeHighlighted(edge)))

const toggleControls = computed(() => [
  {
    key: 'milestones',
    active: showMilestones.value,
    icon: 'i-lucide-clock',
    label: text('时间线', 'Timeline'),
    fn: () => {
      showMilestones.value = !showMilestones.value
    }
  },
  ...(matrix.value.untriggeredCount > 0
    ? [{
        key: 'branch',
        active: !hideUntriggered.value,
        icon: hideUntriggered.value ? 'i-lucide-eye-off' : 'i-lucide-eye',
        label: hideUntriggered.value ? text(`未触发 ${matrix.value.untriggeredCount}`, `Unused ${matrix.value.untriggeredCount}`) : text('全部支线', 'All branches'),
        fn: () => {
          hideUntriggered.value = !hideUntriggered.value
        }
      }]
    : []),
  ...(matrix.value.collapsibleStageIds.length > 0
    ? [{
        key: 'stages',
        active: !allStagesExpanded.value,
        icon: allStagesExpanded.value ? 'i-lucide-fold-vertical' : 'i-lucide-unfold-vertical',
        label: allStagesExpanded.value ? text('折叠已完', 'Fold done') : text('展开阶段', 'Expand all'),
        fn: toggleAllStageCollapse
      }]
    : [])
])
</script>

<template>
  <div data-flow-graph class="@container min-w-0 overflow-hidden whitespace-normal rounded-(--ui-radius) border border-default bg-default">
    <!-- 1. Slim Single-Row Executive Verdict Bar -->
    <div data-flow-command-bar class="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-default bg-default px-4 py-1.5">
      <div class="flex min-w-0 flex-1 items-center gap-2.5">
        <span class="size-2 shrink-0 rounded-full" :class="HEALTH_UI.dot" />
        <button
          type="button"
          class="min-w-0 cursor-pointer truncate text-left transition-opacity hover:opacity-80"
          @click="locatePrimary"
        >
          <span class="text-xs font-semibold" :class="HEALTH_UI.text">{{ HEALTH_UI.label }}</span>
          <span class="mx-1.5 text-dimmed">·</span>
          <span class="text-xs font-medium text-highlighted">{{ actionPlan.headline }}</span>
          <span class="ml-2 hidden text-[11px] text-dimmed tabular-nums @xl:inline">{{ actionPlan.subheadline }}</span>
        </button>

        <UPopover v-if="actionPlan.nextActions.length" v-model:open="actionsOpen" :content="{ align: 'start' }">
          <UButton
            size="xs"
            color="neutral"
            variant="subtle"
            trailing-icon="i-lucide-chevron-down"
            data-flow-actions-trigger
            :label="text(`下一步措施 (${actionPlan.nextActions.length})`, `Actions (${actionPlan.nextActions.length})`)"
          />
          <template #content>
            <div class="w-[380px] max-w-[calc(100vw-32px)] divide-y divide-default/60 p-1.5">
              <button
                v-for="act in actionPlan.nextActions"
                :key="`pop-${act.id}`"
                type="button"
                data-flow-action-chip
                class="flex w-full cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/40"
                :class="selectedId === act.id ? 'bg-primary/5' : ''"
                @click="jumpToNodeId(act.id)"
              >
                <span class="mt-1.5 size-1.5 shrink-0 rounded-full" :class="actionDotClass(act.severity)" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span class="font-medium">{{ act.role }}</span>
                    <span>{{ act.laneName }}</span>
                  </div>
                  <div class="mt-0.5 leading-4.5 text-highlighted">
                    {{ act.summary }}
                  </div>
                </div>
              </button>
            </div>
          </template>
        </UPopover>
      </div>

      <div class="flex shrink-0 flex-wrap items-center gap-1">
        <UDropdownMenu v-if="partyDropdownItems.length" :items="partyDropdownItems" :content="{ align: 'end' }">
          <UButton
            size="xs"
            :color="activeParty !== 'all' ? 'primary' : 'neutral'"
            :variant="activeParty !== 'all' ? 'soft' : 'ghost'"
            trailing-icon="i-lucide-chevron-down"
          >
            <span v-if="activePartyOption?.color && activeParty !== 'all'" class="size-1.5 rounded-full" :style="{ backgroundColor: activePartyOption.color }" />
            <span>{{ activePartyOption?.label || text('全部视图', 'All') }}</span>
            <span class="text-[10.5px] opacity-65 tabular-nums">{{ graphIndex.partyCounts[activeParty] ?? 0 }}</span>
          </UButton>
        </UDropdownMenu>

        <UButton
          v-for="ctl in toggleControls"
          :key="ctl.key"
          size="xs"
          :color="ctl.active ? 'primary' : 'neutral'"
          :variant="ctl.active ? 'soft' : 'ghost'"
          :icon="ctl.icon"
          :label="ctl.label"
          @click="ctl.fn"
        />

        <UButton
          size="xs"
          color="neutral"
          variant="subtle"
          icon="i-lucide-crosshair"
          :label="actionPlan.health === 'blocked' ? text('定位卡点', 'Blocker') : text('定位当前', 'Focus')"
          @click="locatePrimary"
        />
      </div>
    </div>

    <!-- 2. Main 2-Column Centered Symmetrical Matrix + Editorial Decision Inspector -->
    <div
      data-flow-split
      class="divide-y divide-default bg-default @3xl:divide-x @3xl:divide-y-0"
      :style="{ '--fl-matrix-max': `${matrix.maxWidth}px` }"
    >
      <!-- Left: Multi-Mainline Centered Canvas + Quiet Left Time Track -->
      <ScrollArea
        ref="scrollAreaRef"
        :class="compact ? 'h-[500px]' : 'h-[580px]'"
        enable-horizontal
        enable-vertical
        viewport-class="[&>div]:!block"
      >
        <div class="relative select-none" :style="{ width: `${matrix.totalWidth}px` }">
          <!-- Sticky Column Headers -->
          <div class="sticky top-0 z-30 flex h-9 border-b border-default bg-default/95 backdrop-blur-xs">
            <template v-for="col in matrix.columns" :key="`hdr-${col.id}`">
              <div
                v-if="col.kind === 'time'"
                data-flow-col-header
                class="flex shrink-0 items-center justify-end gap-1.5 border-e border-default/45 pr-3 pl-2"
                :style="{ width: `${col.width}px` }"
              >
                <UIcon name="i-lucide-clock" class="size-3 shrink-0 text-dimmed" />
                <span class="truncate text-[11px] font-medium text-dimmed">{{ col.name }}</span>
              </div>

              <button
                v-else
                type="button"
                data-flow-col-header
                class="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 border-e border-default/35 px-2 text-center transition-colors last:border-e-0"
                :class="activeLaneFilter === col.id ? 'bg-primary/5' : 'hover:bg-muted/25'"
                :style="{ width: `${col.width}px` }"
                @click="onSelectLaneCol(col.id)"
              >
                <span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: col.color }" />
                <span class="truncate text-xs font-semibold text-highlighted">{{ col.name }}</span>
                <span class="shrink-0 text-[11px] text-dimmed tabular-nums">{{ col.doneCount }}/{{ col.totalCount }}</span>
                <span v-if="col.blockedCount > 0" class="size-1.5 shrink-0 rounded-full bg-error" />
              </button>
            </template>
          </div>

          <!-- Matrix Body Canvas -->
          <div class="relative bg-default" :style="{ height: `${matrix.totalHeight}px` }">
            <!-- Subtle Vertical Column Separators -->
            <div
              v-for="col in matrix.columns"
              :key="`bgcol-${col.id}`"
              class="pointer-events-none absolute top-0 bottom-0 border-e border-default/30 last:border-e-0"
              :style="{ left: `${col.x1}px`, width: `${col.width}px` }"
            />

            <!-- Layer 0: Subtle Guide Spines & Primary Colored Mainlines -->
            <svg
              class="pointer-events-none absolute inset-0 z-0"
              :width="matrix.totalWidth"
              :height="matrix.totalHeight"
              aria-hidden="true"
            >
              <line
                v-for="spine in matrix.spines"
                :key="spine.id"
                :x1="spine.x"
                :y1="spine.y1"
                :x2="spine.x"
                :y2="spine.y2"
                :stroke="spine.color"
                :stroke-width="spine.kind === 'time' ? 1 : 1.5"
                :stroke-dasharray="spine.kind === 'time' ? undefined : '4 4'"
                :opacity="spine.kind === 'time' ? 0.45 : 0.14"
              />
              <path
                v-for="edge in backgroundEdges"
                :key="`bg-${edge.key}`"
                :d="edge.path"
                fill="none"
                :stroke="edge.color"
                :stroke-width="edge.isMilestoneTrigger ? 1.1 : 2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                :stroke-dasharray="edge.dashed ? '3 3' : undefined"
                :opacity="resolveEdgeOpacity(edge, false)"
              />
            </svg>

            <!-- Inline Linear Stage Dividers -->
            <button
              v-for="(stage, idx) in matrix.stages"
              :key="`sh-${stage.id}`"
              type="button"
              data-flow-stage-header
              class="group/stage absolute inset-x-0 z-10 flex cursor-pointer items-center justify-between gap-2 bg-transparent px-2.5 text-left transition-colors"
              :class="idx > 0 ? 'border-t border-default/65' : ''"
              :style="{ top: `${stage.y}px`, height: `${stage.headerHeight}px` }"
              @click="toggleStageCollapse(stage.id)"
            >
              <div class="sticky left-2.5 flex min-w-0 items-center gap-1.5 rounded bg-default px-1.5 py-0.5 transition-colors group-hover/stage:bg-elevated">
                <UIcon :name="stage.isCollapsed ? 'i-lucide-chevron-right' : 'i-lucide-chevron-down'" class="size-3.5 shrink-0 text-dimmed" />
                <span class="truncate text-[11px] font-semibold" :class="stage.status === 'blocked' ? 'text-error' : 'text-muted'">
                  {{ stage.name }}
                </span>
                <span class="shrink-0 text-[10.5px] text-dimmed tabular-nums">{{ stage.doneCount }}/{{ stage.totalCount }}</span>
                <span v-if="stage.isCollapsed" class="shrink-0 text-[10.5px] text-dimmed">
                  · {{ text(`已折叠 ${stage.itemIds.length} 项，点击展开`, `${stage.itemIds.length} folded`) }}
                </span>
              </div>
              <span class="shrink-0 rounded bg-default px-1.5 py-0.5 text-[10.5px] text-dimmed tabular-nums">{{ stage.timeRangeLabel }}</span>
            </button>

            <!-- Layer 1: Quiet Right-Aligned Time Items & Centered Linear Node Cards -->
            <button
              v-for="node in matrix.nodes"
              :key="node.id"
              type="button"
              data-flow-node
              :data-node-id="node.id"
              class="absolute z-10 flex cursor-pointer flex-col justify-center rounded-lg text-left transition-colors"
              :class="nodeCardClass(node)"
              :style="{ left: `${node.cardX}px`, top: `${node.cardY}px`, width: `${node.cardW}px`, height: `${node.cardH}px` }"
              @click="onCardClick(node)"
            >
              <template v-if="node.kind === 'milestone'">
                <div class="truncate text-[11px] font-medium leading-tight" :class="node.markerKind === 'redline' && node.status !== 'done' ? 'text-error' : 'text-muted'">
                  {{ node.title }}
                </div>
                <div class="mt-0.5 truncate text-[10px] text-dimmed tabular-nums">
                  {{ node.shortTime }}<span v-if="node.markerKind === 'redline'" class="text-error"> · {{ timeKindLabels.redline }}</span>
                </div>
              </template>

              <template v-else>
                <div class="flex items-center gap-1.5">
                  <UIcon :name="nodeStatusIcon(node).icon" class="size-3.5 shrink-0" :class="nodeStatusIcon(node).cls" />
                  <span class="min-w-0 flex-1 truncate text-[12px] font-medium leading-tight">{{ node.title }}</span>
                  <span v-if="nodeInlineCue(node)" class="shrink-0 text-[10.5px] font-medium" :class="nodeInlineCue(node)!.cls">
                    {{ nodeInlineCue(node)!.label }}
                  </span>
                </div>
                <div class="mt-0.5 flex items-center justify-between gap-2 pl-[18px] text-[10.5px] text-muted">
                  <span class="min-w-0 flex-1 truncate">{{ node.subtitle || node.role || '—' }}</span>
                  <span class="shrink-0 text-[10px] text-dimmed tabular-nums">{{ node.shortTime }}</span>
                </div>
              </template>
            </button>

            <!-- Layer 2: Highlighted Causal Edges & Quiet Clock Dots -->
            <svg
              class="pointer-events-none absolute inset-0 z-20"
              :width="matrix.totalWidth"
              :height="matrix.totalHeight"
              aria-hidden="true"
            >
              <path
                v-for="edge in highlightedEdges"
                :key="`hi-${edge.key}`"
                :d="edge.path"
                fill="none"
                :stroke="edge.color"
                :stroke-width="edge.isMilestoneTrigger ? 1.6 : 2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                :stroke-dasharray="edge.dashed ? '4 3' : undefined"
                opacity="1"
              />

              <!-- Quiet dots on left clock axis (time milestones only; business cards connect directly top/bottom) -->
              <template v-for="node in matrix.nodes" :key="`tdot-${node.id}`">
                <circle
                  v-if="node.kind === 'milestone'"
                  :cx="node.dotX"
                  :cy="node.dotY"
                  :r="node.markerKind === 'redline' ? 3.5 : 2.5"
                  :fill="node.markerKind === 'redline' && node.status !== 'done' ? 'var(--fl-error-color)' : 'var(--fl-dimmed-color)'"
                />
              </template>
            </svg>
          </div>
        </div>
      </ScrollArea>

      <!-- Right: Calm Editorial Decision Inspector -->
      <aside data-flow-inspector class="@container flex min-w-0 flex-col overflow-hidden bg-default">
        <ScrollArea :class="compact ? 'max-h-[480px]' : 'max-h-[560px]'" :enable-horizontal="false" viewport-class="[&>div]:!block">
          <div v-if="focusItem" class="max-w-[820px] p-4 text-xs @xl:grid @xl:grid-cols-[minmax(0,1fr)_minmax(240px,0.9fr)] @xl:gap-6">
            <!-- Inspector Left Column: Identity, Decision, Metadata & Risk -->
            <div class="min-w-0 space-y-4">
              <!-- Section 1: Node Identity -->
              <div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div v-if="focusLaneInfo" class="flex min-w-0 items-center gap-1.5 text-muted">
                    <span
                      class="size-2 shrink-0"
                      :class="focusLaneInfo.isDiamond ? 'rotate-45 rounded-[1px]' : 'rounded-full'"
                      :style="{ backgroundColor: focusLaneInfo.color }"
                    />
                    <span class="truncate font-medium">{{ focusLaneInfo.label }}</span>
                    <span v-if="focusStageInfo" class="truncate text-dimmed">· {{ focusStageInfo.name }}</span>
                  </div>
                  <span class="shrink-0 font-medium" :class="STATUS_META[focusItem.status].textClass">
                    {{ statusLabelOf(focusItem) }}
                  </span>
                </div>

                <h3 class="mt-1.5 text-[15px] font-semibold leading-5 text-highlighted">
                  {{ focusItem.title }}
                </h3>
                <p class="mt-1 text-xs leading-4.5 text-muted tabular-nums">
                  {{ focusItem.timeLabel || '—' }}
                  <span v-if="!focusItem.isTimeMarker && focusItem.subtitle"> · {{ focusItem.subtitle }}</span>
                </p>
              </div>

              <!-- Section 2: Editorial Decision & Next Action -->
              <div
                v-if="focusGuidance"
                class="border-s-2 pl-3"
                :class="focusGuidance.isUrgent ? 'border-error' : 'border-primary'"
              >
                <div class="text-[11px] font-semibold" :class="focusGuidance.isUrgent ? 'text-error' : 'text-primary'">
                  {{ focusGuidance.isUrgent ? text('下一步处置', 'Required action') : text('执行建议', 'Next step') }} · {{ focusGuidance.role }}
                </div>
                <p class="mt-1 text-xs leading-5 text-highlighted">
                  {{ focusGuidance.action }}
                </p>
                <p v-if="focusGuidance.impacts.length" class="mt-1 text-[11px] text-muted">
                  {{ text('影响后续：', 'Impacts: ') }}{{ focusGuidance.impacts.join('、') }}
                </p>
              </div>

              <!-- Section 4: Structured Metadata -->
              <dl class="grid grid-cols-[48px_minmax(0,1fr)] gap-x-2.5 gap-y-2 border-t border-default/60 pt-3 text-xs">
                <template v-for="row in focusDetailRows" :key="row.label">
                  <dt class="text-[11px] text-dimmed">
                    {{ row.label }}
                  </dt>
                  <dd class="min-w-0 break-words leading-4.5" :class="row.muted ? 'text-muted' : (row.bold ? 'font-medium text-highlighted' : 'text-highlighted')">
                    {{ row.value }}
                  </dd>
                </template>
              </dl>

              <!-- Section 5: Risk Callout -->
              <p v-if="focusItem.risk" class="border-s-2 border-error/60 pl-3 text-[11.5px] leading-5 text-error">
                {{ focusItem.risk }}
              </p>
            </div>

            <!-- Inspector Right Column: Causal Links & Order Action Queue -->
            <div class="mt-4 min-w-0 space-y-4 border-t border-default/60 pt-3 @xl:mt-0 @xl:border-t-0 @xl:border-s @xl:pl-5 @xl:pt-0">
              <!-- Section 3: Causal Links -->
              <div class="space-y-2.5">
                <div v-if="!focusItem.isTimeMarker" class="space-y-1.5">
                  <div class="text-[11px] font-medium text-dimmed">
                    {{ text('上游前置', 'Prerequisites') }}
                  </div>
                  <div v-if="focusRelatedPrereqs.length" class="flex flex-wrap items-center gap-1">
                    <UButton
                      v-for="pre in focusRelatedPrereqs"
                      :key="pre.item.id"
                      size="xs"
                      :color="pre.ok ? 'success' : (pre.partial ? 'warning' : 'error')"
                      variant="subtle"
                      @click="jumpToNodeId(pre.item.id)"
                    >
                      {{ pre.ok ? '✓' : (pre.partial ? '◐' : '✕') }} {{ pre.item.title }}
                    </UButton>
                  </div>
                  <div v-else class="text-[11.5px] text-muted">
                    {{ text('无前置（流程起点）', 'Entry point (no prerequisites)') }}
                  </div>
                  <p
                    v-for="pre in focusPrereqReasons"
                    :key="`reason-${pre.item.id}`"
                    class="border-s-2 border-info/50 pl-2.5 text-[11px] leading-4 text-muted"
                  >
                    {{ pre.kind }}：{{ pre.reason }}
                  </p>
                </div>

                <div v-if="focusDownstream.length" class="space-y-1.5">
                  <div class="text-[11px] font-medium text-dimmed">
                    {{ focusItem.isTimeMarker ? text('关联环节', 'Linked steps') : text('下游解锁', 'Unlocks') }}
                  </div>
                  <div class="flex flex-wrap items-center gap-1">
                    <UButton
                      v-for="nxt in focusDownstream"
                      :key="nxt.id"
                      size="xs"
                      color="neutral"
                      variant="subtle"
                      @click="jumpToNodeId(nxt.id)"
                    >
                      → {{ nxt.title }}
                    </UButton>
                  </div>
                </div>
              </div>

              <!-- Section 6: Order Action Queue -->
              <div v-if="actionPlan.nextActions.length > 1" class="space-y-1 border-t border-default/60 pt-3">
                <div class="mb-1.5 text-[11px] font-medium text-dimmed">
                  {{ text('本单待办推进清单', 'Order action queue') }}
                </div>
                <button
                  v-for="act in actionPlan.nextActions"
                  :key="`q-${act.id}`"
                  type="button"
                  class="flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors hover:bg-muted/35"
                  :class="selectedId === act.id ? 'bg-muted/40' : ''"
                  @click="jumpToNodeId(act.id)"
                >
                  <span class="mt-1.5 size-1.5 shrink-0 rounded-full" :class="actionDotClass(act.severity)" />
                  <div class="min-w-0 flex-1">
                    <span class="font-medium text-muted">{{ act.role }} · </span>
                    <span class="text-highlighted">{{ act.summary }}</span>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <UEmpty
            v-else
            icon="i-lucide-git-branch"
            :title="text('选择左侧流程节点', 'Select a workflow step')"
            :description="text('点击任意主线节点查看处置建议与上下游关联', 'Click any step to view action guidance')"
          />
        </ScrollArea>
      </aside>
    </div>

    <!-- 4. Quiet Single-Line Gate Readiness Bar -->
    <div
      v-if="data.gateChecklist?.length"
      data-flow-interactive
      class="flex cursor-pointer flex-wrap items-center justify-between gap-2 border-t border-default bg-default px-4 py-2 text-xs transition-colors hover:bg-muted/20"
      @click="emit('gate-click')"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <span class="font-medium text-highlighted">{{ data.gateCardTitle || text('合流前逐箱 5 条件直览', 'Per-container 5-gate readiness') }}</span>
        <span v-for="chip in data.gateChecklist" :key="chip.label" class="inline-flex items-center gap-1.5 text-[11px] tabular-nums">
          <span class="size-1.5 rounded-full" :class="chip.status === 'ok' ? 'bg-success' : (chip.status === 'partial' ? 'bg-warning' : 'bg-error')" />
          <span class="text-muted">{{ chip.label }}</span>
          <span class="font-medium text-highlighted">{{ chip.value }}</span>
        </span>
      </div>
      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
        {{ text('查看财务四线', 'Finance') }}
        <UIcon name="i-lucide-arrow-right" class="size-3" />
      </span>
    </div>

    <slot name="footer" />
  </div>
</template>

<style>
[data-flow-graph] {
  --fl-trunk-color: #475569;
  --fl-time-rail: var(--ui-border-accented, #cbd5e1);
  --fl-surface-bg: var(--ui-bg, #ffffff);
  --fl-primary-color: var(--ui-primary, #2563eb);
  --fl-error-color: var(--ui-error, #dc2626);
  --fl-warning-color: var(--ui-warning, #d97706);
  --fl-dimmed-color: var(--ui-text-dimmed, #94a3b8);
  --fl-ms-schedule: var(--ui-primary, #2563eb);
  --fl-ms-deadline: var(--ui-info, #0284c7);
  --fl-ms-reminder: var(--ui-warning, #d97706);
  --fl-ms-redline: var(--ui-error, #dc2626);
}
.dark [data-flow-graph] {
  --fl-trunk-color: #94a3b8;
  --fl-time-rail: var(--ui-border-accented, #334155);
  --fl-surface-bg: var(--ui-bg, #0f172a);
}
[data-flow-split] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
@container (min-width: 48rem) {
  [data-flow-split] {
    grid-template-columns: minmax(0, min(var(--fl-matrix-max, 768px), calc(100% - 304px))) minmax(304px, 1fr);
  }
}
</style>
