<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { Panel } from '@vue-flow/core'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ProFlowEditor from '#v/flow/components/FlowEditor.client.vue'
import type { Flow } from '#v/types/index'
import { accessPolicyDotClass } from '../policyColor'
import {
  type ProvenanceGraphEdge,
  type ProvenanceGraphNode,
  type ProvenanceTargetType,
  buildPermissionCatalog,
  buildProvenanceGraph,
  evaluatePermissionTrace
} from '../provenance'
import type {
  AccessContext,
  AccessPolicy,
  AccessPreview,
  AccessSubjectAccessDetail
} from '../engine'

const props = defineProps<{
  targetType: ProvenanceTargetType
  targetId: number
  context: AccessContext
  preview?: AccessPreview
  subjectDetail?: AccessSubjectAccessDetail
  actionLabel: (action: string) => string
  canEditPolicies?: boolean
}>()

const emit = defineEmits<{
  editPolicy: [policy: AccessPolicy]
}>()

const selectedPermissionId = defineModel<string | undefined>('selectedPermissionId')

const { text } = useLibraryLocale()

const flowEditorRef = useTemplateRef<{ fitView: () => void }>('flowEditorRef')
const searchTerm = ref('')
const hoveredNodeId = ref<string | null>(null)
const selectedNodeId = ref<string | null>(null)

const catalog = computed(() =>
  buildPermissionCatalog(props.context, props.actionLabel, text)
)

const catalogById = computed(() =>
  new Map(catalog.value.map(item => [item.id, item]))
)

const selectItems = computed(() => {
  const q = searchTerm.value.trim().toLowerCase()
  const matched = q ? catalog.value.filter(i => i.searchText.includes(q)) : catalog.value
  const slice = matched.slice(0, 80)
  const selected = selectedPermissionId.value ? catalogById.value.get(selectedPermissionId.value) : undefined
  if (selected && !slice.some(i => i.id === selected.id)) {
    slice.unshift(selected)
  }
  return slice.map(item => ({
    label: `${item.layerLabel} · ${item.label}`,
    description: item.subtitle,
    value: item.id
  }))
})

const traceResult = computed(() => {
  const item = selectedPermissionId.value ? catalogById.value.get(selectedPermissionId.value) : undefined
  if (!item || !props.targetId) return null
  return evaluatePermissionTrace({
    context: props.context,
    targetType: props.targetType,
    targetId: props.targetId,
    actor: props.preview?.actor,
    detail: props.subjectDetail,
    item,
    actionLabel: props.actionLabel,
    text
  })
})

const graph = computed(() =>
  buildProvenanceGraph({
    context: props.context,
    targetType: props.targetType,
    targetId: props.targetId,
    detail: props.subjectDetail,
    preview: props.preview,
    traceResult: traceResult.value,
    text
  })
)

watch([() => props.targetType, () => props.targetId], () => {
  hoveredNodeId.value = null
  selectedNodeId.value = null
})

// Compute causal connected subgraph (upstream ancestors + downstream descendants) for hovered/selected node
const highlightedSet = computed(() => {
  const anchor = hoveredNodeId.value ?? selectedNodeId.value
  if (!anchor) return null
  const nodes = new Set<string>([anchor])
  const edges = new Set<string>()

  const downQueue = [anchor]
  while (downQueue.length) {
    const cur = downQueue.shift()!
    for (const edge of graph.value.edges) {
      if (edge.from === cur) {
        edges.add(edge.id)
        if (!nodes.has(edge.to)) {
          nodes.add(edge.to)
          downQueue.push(edge.to)
        }
      }
    }
  }

  const upQueue = [anchor]
  while (upQueue.length) {
    const cur = upQueue.shift()!
    for (const edge of graph.value.edges) {
      if (edge.to === cur) {
        edges.add(edge.id)
        if (!nodes.has(edge.from)) {
          nodes.add(edge.from)
          upQueue.push(edge.from)
        }
      }
    }
  }

  return { nodes, edges }
})

function isNodeDimmed(node: ProvenanceGraphNode): boolean {
  if (highlightedSet.value) return !highlightedSet.value.nodes.has(node.id)
  return Boolean(node.dimmed)
}

function isEdgeDimmed(edge: ProvenanceGraphEdge): boolean {
  if (highlightedSet.value) return !highlightedSet.value.edges.has(edge.id)
  return Boolean(edge.dimmed)
}

function edgeStrokeColor(tone: ProvenanceGraphEdge['tone']): string {
  if (tone === 'primary') return 'var(--ui-primary)'
  if (tone === 'success') return 'var(--ui-success)'
  if (tone === 'error') return 'var(--ui-error)'
  if (tone === 'muted') return 'var(--ui-border-accented)'
  return 'var(--ui-text-dimmed)'
}

// Keep flowModel derived solely from graph geometry so hover/select dimming never resets zoom/viewport
const flowModel = computed<Flow>(() => {
  const g = graph.value
  const nodeIdToInt = new Map<string, number>()
  g.nodes.forEach((n, idx) => nodeIdToInt.set(n.id, idx + 1))

  const headerNodes = g.columns.map(col => ({
    id: 9000 + col.index + 1,
    name: col.label,
    positionX: col.x,
    positionY: 8,
    width: 160,
    height: 22,
    data: {
      isHeader: true,
      label: col.label
    }
  }))

  const entityNodes = g.nodes.map((node, idx) => ({
    id: idx + 1,
    name: node.label,
    positionX: node.x,
    positionY: node.y,
    width: node.width,
    height: node.height,
    data: {
      isHeader: false,
      node
    }
  }))

  const edges = g.edges
    .map((edge, idx) => {
      const sourceNodeId = nodeIdToInt.get(edge.from)
      const targetNodeId = nodeIdToInt.get(edge.to)
      if (!sourceNodeId || !targetNodeId) return null
      return {
        id: idx + 1,
        sourceNodeId,
        targetNodeId,
        sourceNodeHandlePos: 'r2',
        targetNodeHandlePos: 'l2',
        label: edge.label,
        data: {
          customStyle: true,
          customPath: [edge.path, edge.midX, edge.midY],
          strokeColor: edgeStrokeColor(edge.tone),
          strokeWidth: 1.5,
          strokeDasharray: edge.dashed ? '4 3' : '',
          markerStart: 'none',
          markerEnd: 'arrow',
          markerSize: 9,
          getDimmed: () => isEdgeDimmed(edge),
          labelClass: 'rounded border border-default bg-default/95 px-1.5 py-px text-[10px] leading-4 whitespace-nowrap text-muted'
        }
      }
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)

  return {
    id: props.targetId || 1,
    nodes: [...headerNodes, ...entityNodes],
    edges
  }
})

function nodeCardClass(node: ProvenanceGraphNode): string {
  const selected = selectedNodeId.value === node.id
  if (selected) return 'border-primary bg-primary/[0.06] ring-1 ring-primary/40'
  if (node.kind === 'subject') return 'border-primary/45 bg-primary/[0.04]'
  if (node.kind === 'verdict') {
    if (node.status === 'allow') return 'border-success/45 bg-success/[0.05]'
    if (node.status === 'deny') return 'border-error/45 bg-error/[0.05]'
    return 'border-default bg-muted/20'
  }
  if (node.kind === 'policy' && node.status === 'deny') return 'border-error/40 bg-error/[0.04]'
  if (node.kind === 'department') return node.status === 'inherited' ? 'border-dashed border-info/45 bg-default' : 'border-info/45 bg-default'
  if (node.kind === 'role') return node.status === 'inherited' ? 'border-dashed border-primary/40 bg-default' : 'border-primary/35 bg-default'
  return 'border-default bg-default'
}

function nodeIcon(node: ProvenanceGraphNode): string {
  if (node.kind === 'subject') {
    if (props.targetType === 'role') return 'i-lucide-shield'
    return props.targetType === 'department' ? 'i-lucide-building-2' : 'i-lucide-user'
  }
  if (node.kind === 'department') return 'i-lucide-building-2'
  if (node.kind === 'role') return 'i-lucide-shield'
  if (node.kind === 'capability') return 'i-lucide-layers-3'
  if (node.kind === 'verdict') {
    if (node.status === 'allow') return 'i-lucide-check-circle-2'
    if (node.status === 'deny') return 'i-lucide-ban'
    return 'i-lucide-circle-slash-2'
  }
  return 'i-lucide-file-check-2'
}

const selectedNode = computed(() =>
  selectedNodeId.value ? graph.value.nodes.find(n => n.id === selectedNodeId.value) : undefined
)

const canEditSelectedPolicy = computed(() => {
  const n = selectedNode.value
  return Boolean(n?.kind === 'policy' && n.entityId && props.canEditPolicies)
})

function triggerEditSelectedPolicy() {
  const n = selectedNode.value
  if (n?.kind !== 'policy' || !n.entityId) return
  const pol = props.context.policies.find(p => p.id === n.entityId)
  if (pol) emit('editPolicy', pol)
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3">
      <div class="flex min-w-0 flex-1 items-center gap-1.5">
        <USelectMenu
          v-model="selectedPermissionId"
          v-model:search-term="searchTerm"
          :items="selectItems"
          ignore-filter
          value-key="value"
          size="xs"
          icon="i-lucide-git-fork"
          class="min-w-0 max-w-72 flex-1"
          :placeholder="text('聚焦具体权限溯源路径（默认全部概览）...', 'Focus graph on a permission (overview by default)...')"
        />
        <UButton
          v-if="selectedPermissionId"
          size="xs"
          color="neutral"
          variant="ghost"
          square
          icon="i-lucide-x"
          :title="text('返回全部图谱概览', 'Reset to full overview')"
          :aria-label="text('返回全部图谱概览', 'Reset to full overview')"
          @click="selectedPermissionId = undefined"
        />
      </div>

      <div class="flex shrink-0 items-center gap-2 text-[11px] text-muted">
        <UBadge
          v-if="traceResult"
          :label="traceResult.verdict === 'allow' ? text('已允许', 'Allowed') : traceResult.verdict === 'deny' ? text('拒绝覆盖', 'Denied') : text('无权限', 'Not granted')"
          :color="traceResult.verdict === 'allow' ? 'success' : traceResult.verdict === 'deny' ? 'error' : 'neutral'"
          variant="subtle"
          size="xs"
        />
        <span class="hidden items-center gap-2 sm:inline-flex">
          <span class="inline-flex items-center gap-1">
            <span class="h-px w-3 bg-primary" />
            <span>{{ text('直授/生效', 'Direct') }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="w-3 border-t border-dashed border-accented" />
            <span>{{ text('继承/覆盖', 'Inherited') }}</span>
          </span>
        </span>
      </div>
    </div>

    <div
      class="relative min-h-0 flex-1 bg-muted/15"
      @click.self="selectedNodeId = null"
    >
      <ClientOnly>
        <ProFlowEditor
          ref="flowEditorRef"
          :model-value="flowModel"
          :editable="false"
          :show-toolbar="false"
          :show-stats="false"
          :show-background="true"
          :fit-view="true"
          :fit-view-padding="0.06"
          :min-zoom="0.25"
          :max-zoom="1.6"
          :zoomable="true"
          :draggable="true"
          :nodes-draggable="false"
          :node-selectable="false"
          :no-flow-node-border="true"
        >
          <template #node="{ data }">
            <div
              v-if="data.meta?.isHeader"
              class="pointer-events-none flex h-full w-full items-center text-[11px] font-semibold text-muted select-none"
            >
              {{ data.meta.label }}
            </div>

            <button
              v-else-if="data.meta?.node"
              type="button"
              class="flex h-full w-full cursor-pointer flex-col justify-center gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-[opacity,border-color,background-color] duration-150 select-none"
              :class="[nodeCardClass(data.meta.node), isNodeDimmed(data.meta.node) ? 'opacity-25' : 'opacity-100']"
              @mouseenter="hoveredNodeId = data.meta.node.id"
              @mouseleave="hoveredNodeId === data.meta.node.id && (hoveredNodeId = null)"
              @click.stop="selectedNodeId = selectedNodeId === data.meta.node.id ? null : data.meta.node.id"
            >
              <div class="flex items-center justify-between gap-1">
                <div class="flex min-w-0 items-center gap-1.5">
                  <span
                    v-if="data.meta.node.kind === 'policy'"
                    class="size-1.5 shrink-0 rounded-full"
                    :class="data.meta.node.status === 'deny' ? 'bg-error' : accessPolicyDotClass(data.meta.node.policyId)"
                  />
                  <UIcon
                    v-else
                    :name="nodeIcon(data.meta.node)"
                    class="size-3.5 shrink-0"
                    :class="
                      data.meta.node.kind === 'verdict' && data.meta.node.status === 'allow'
                        ? 'text-success'
                        : data.meta.node.kind === 'verdict' && data.meta.node.status === 'deny'
                          ? 'text-error'
                          : data.meta.node.kind === 'role' || data.meta.node.kind === 'subject'
                            ? 'text-primary'
                            : data.meta.node.kind === 'department'
                              ? 'text-info'
                              : 'text-muted'
                    "
                  />
                  <span class="truncate text-xs font-semibold text-highlighted">
                    {{ data.meta.node.label }}
                  </span>
                </div>
                <UBadge
                  v-if="data.meta.node.badge"
                  :label="data.meta.node.badge"
                  :color="data.meta.node.status === 'deny' ? 'error' : data.meta.node.status === 'allow' ? 'success' : 'neutral'"
                  variant="subtle"
                  size="xs"
                  class="shrink-0"
                />
              </div>
              <div class="truncate font-mono text-[10px] text-dimmed">
                {{ data.meta.node.subtitle }}
              </div>
            </button>
          </template>

          <Panel position="bottom-right">
            <UTooltip :text="text('适配画布', 'Fit view')">
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                square
                icon="i-lucide-maximize-2"
                class="bg-default/90"
                :aria-label="text('适配画布', 'Fit view')"
                @click="flowEditorRef?.fitView()"
              />
            </UTooltip>
          </Panel>
        </ProFlowEditor>
      </ClientOnly>
    </div>

    <!-- Selected Node Inspector Footer -->
    <div
      v-if="selectedNode"
      class="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-default bg-default px-3 text-xs"
    >
      <div class="flex min-w-0 items-center gap-2">
        <UIcon :name="nodeIcon(selectedNode)" class="size-3.5 shrink-0 text-primary" />
        <span class="truncate font-semibold text-highlighted">{{ selectedNode.label }}</span>
        <span class="hidden truncate font-mono text-[11px] text-dimmed sm:inline">{{ selectedNode.subtitle }}</span>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <UButton
          v-if="canEditSelectedPolicy"
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-sliders-horizontal"
          :label="text('编辑策略', 'Edit policy')"
          @click="triggerEditSelectedPolicy"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          square
          icon="i-lucide-x"
          :aria-label="text('关闭详情', 'Close inspector')"
          @click="selectedNodeId = null"
        />
      </div>
    </div>
  </div>
</template>
