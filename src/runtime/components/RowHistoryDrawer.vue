<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import type { TimelineItem } from '@nuxt/ui'
import type { JsonValue, RowHistoryEntry } from '#v/infra/contracts'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { TIME_ZONE } from '#v/constants/time'
import ScrollArea from './ScrollArea.vue'
import JsonViewer from './JsonViewer.vue'

interface DiffChangeItem {
  field: string
  label: string
  beforeRaw: JsonValue
  afterRaw: JsonValue
  before: string
  after: string
}

interface TimelineHistoryItem extends TimelineItem {
  entry: RowHistoryEntry
  opKey: 'create' | 'update' | 'delete'
  actorDisplay: string
  versionLabel?: string
  actionQualifier?: string
  actionQualifierClass?: string
  compactTime: string
  fullTime: string
  changes: DiffChangeItem[]
  beforeSnapshot: Record<string, unknown>
  afterSnapshot: Record<string, unknown>
}

export interface RowHistoryQueryPayload {
  operation?: 'create' | 'update' | 'delete'
  search?: string
}

const props = withDefaults(defineProps<{
  title?: string
  description?: string
  recordLabel?: string
  entries: RowHistoryEntry[]
  loading?: boolean
  loadingMore?: boolean
  hasMore?: boolean
  total?: number
  error?: string
  fieldLabels?: Record<string, string>
  formatValue?: (field: string, value: unknown) => string
  serverSide?: boolean
  pageSize?: number
  operationCounts?: Partial<Record<'all' | 'create' | 'update' | 'delete', number>>
}>(), {
  serverSide: false,
  pageSize: 5
})

const emit = defineEmits<{
  'load-more': []
  'refresh': []
  'query-change': [payload: RowHistoryQueryPayload]
}>()

const open = defineModel<boolean>('open', { required: true })

const { text } = useLibraryLocale()
const scrollAreaRef = useTemplateRef('scrollAreaRef')

const opFilter = ref<'all' | 'create' | 'update' | 'delete'>('all')
const query = ref('')
const visibleCount = ref(props.pageSize)
const expandedJsonIds = ref<Record<number, boolean>>({})

watch(() => props.recordLabel, () => {
  opFilter.value = 'all'
  query.value = ''
  visibleCount.value = props.pageSize
  expandedJsonIds.value = {}
})

watch(() => props.pageSize, (nextSize) => {
  if (!props.serverSide && visibleCount.value < nextSize) {
    visibleCount.value = nextSize
  }
})

function operationMeta(op?: string) {
  if (op === 'create') {
    return {
      key: 'create' as const,
      icon: 'i-lucide-plus',
      indicatorClass: 'bg-success/10 text-success',
      qualifier: text('新建', 'Created'),
      qualifierClass: 'text-success'
    }
  }
  if (op === 'delete') {
    return {
      key: 'delete' as const,
      icon: 'i-lucide-trash-2',
      indicatorClass: 'bg-error/10 text-error',
      qualifier: text('删除', 'Deleted'),
      qualifierClass: 'text-error'
    }
  }
  return {
    key: 'update' as const,
    icon: 'i-lucide-pencil',
    indicatorClass: 'bg-primary/10 text-primary',
    qualifier: undefined,
    qualifierClass: undefined
  }
}

function formatFieldVal(field: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return '—'
  if (props.formatValue) {
    const formatted = props.formatValue(field, value)
    if (formatted !== undefined && formatted !== null && formatted !== '') return formatted
  }
  if (typeof value === 'boolean') return value ? text('是', 'Yes') : text('否', 'No')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function entryChanges(entry: RowHistoryEntry): DiffChangeItem[] {
  if (entry.changes && Object.keys(entry.changes).length) {
    return Object.entries(entry.changes).map(([field, diff]) => ({
      field,
      label: props.fieldLabels?.[field] ?? field,
      beforeRaw: diff.before ?? null,
      afterRaw: diff.after ?? null,
      before: formatFieldVal(field, diff.before),
      after: formatFieldVal(field, diff.after)
    }))
  }
  if (entry.key) {
    return [{
      field: entry.key,
      label: props.fieldLabels?.[entry.key] ?? entry.key,
      beforeRaw: (entry.oldValue ?? null) as JsonValue,
      afterRaw: (entry.newValue ?? null) as JsonValue,
      before: formatFieldVal(entry.key, entry.oldValue),
      after: formatFieldVal(entry.key, entry.newValue)
    }]
  }
  return []
}

const fullDateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
})

function formatTimestamps(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return { compact: iso, full: iso }
  }
  const full = fullDateFormatter.format(date)
  return { compact: full.slice(0, 16), full }
}

function isLongDiff(change: DiffChangeItem) {
  return change.before.length > 26 || change.after.length > 26
}

const localOpCounts = computed(() => {
  const counts = { all: props.entries.length, create: 0, update: 0, delete: 0 }
  for (const entry of props.entries) {
    counts[operationMeta(entry.operation).key] += 1
  }
  return counts
})

const filterTabs = computed(() => {
  const getCount = (key: 'all' | 'create' | 'update' | 'delete') => {
    if (props.operationCounts && props.operationCounts[key] !== undefined) {
      return props.operationCounts[key]
    }
    if (props.serverSide) {
      return key === 'all' && opFilter.value === 'all' && !query.value.trim()
        ? (props.total ?? props.entries.length)
        : undefined
    }
    return key === 'all' ? localOpCounts.value.all : undefined
  }

  return [
    { value: 'all' as const, label: text('全部', 'All'), count: getCount('all') },
    { value: 'update' as const, label: text('修改', 'Updated'), count: getCount('update') },
    { value: 'create' as const, label: text('新增', 'Created'), count: getCount('create') },
    { value: 'delete' as const, label: text('删除', 'Deleted'), count: getCount('delete') }
  ]
})

const filteredLocalEntries = computed(() => {
  if (props.serverSide) return props.entries
  const kw = query.value.trim().toLowerCase()
  return props.entries.filter((entry) => {
    const meta = operationMeta(entry.operation)
    if (opFilter.value !== 'all' && meta.key !== opFilter.value) return false
    if (!kw) return true
    const actor = (entry.actorName ?? '').toLowerCase()
    const versionStr = `v${entry.rowVersion ?? entry.version ?? ''}`.toLowerCase()
    const changeMatch = entryChanges(entry).some(
      c => c.label.toLowerCase().includes(kw)
        || c.field.toLowerCase().includes(kw)
        || c.before.toLowerCase().includes(kw)
        || c.after.toLowerCase().includes(kw)
    )
    return actor.includes(kw) || versionStr.includes(kw) || changeMatch
  })
})

const resolvedTotal = computed(() => {
  if (props.serverSide) {
    return props.total ?? props.entries.length
  }
  if (props.total !== undefined && opFilter.value === 'all' && !query.value.trim()) {
    return Math.max(props.total, filteredLocalEntries.value.length)
  }
  return filteredLocalEntries.value.length
})

const displayedEntries = computed(() => {
  if (props.serverSide) return props.entries
  return filteredLocalEntries.value.slice(0, visibleCount.value)
})

const hasMoreToLoad = computed(() => {
  if (props.serverSide) return Boolean(props.hasMore)
  return visibleCount.value < filteredLocalEntries.value.length || Boolean(props.hasMore)
})

const remainingCount = computed(() => {
  const diff = resolvedTotal.value - displayedEntries.value.length
  return diff > 0 ? diff : undefined
})

const timelineItems = computed<TimelineHistoryItem[]>(() =>
  displayedEntries.value.map((entry, idx) => {
    const meta = operationMeta(entry.operation)
    const changes = entryChanges(entry)
    const beforeSnapshot: Record<string, unknown> = {}
    const afterSnapshot: Record<string, unknown> = {}
    for (const c of changes) {
      beforeSnapshot[c.field] = c.beforeRaw
      afterSnapshot[c.field] = c.afterRaw
    }
    const ver = entry.rowVersion ?? entry.version
    const actorFallback = entry.actorId ?? entry.updatedBy ?? entry.createdBy
    const times = formatTimestamps(entry.createdAt)
    const isLast = idx === displayedEntries.value.length - 1
    return {
      value: entry.id,
      date: times.compact,
      icon: meta.icon,
      ui: {
        indicator: meta.indicatorClass,
        wrapper: isLast ? 'mt-0.5 pb-1' : undefined
      },
      entry,
      opKey: meta.key,
      actorDisplay: entry.actorName || (actorFallback ? `#${actorFallback}` : text('系统', 'System')),
      versionLabel: ver ? `v${ver}` : undefined,
      actionQualifier: meta.qualifier,
      actionQualifierClass: meta.qualifierClass,
      compactTime: times.compact,
      fullTime: times.full,
      changes,
      beforeSnapshot,
      afterSnapshot
    }
  })
)

function emitQueryChange() {
  emit('query-change', {
    operation: opFilter.value === 'all' ? undefined : opFilter.value,
    search: query.value.trim() || undefined
  })
}

const debouncedSearchEmit = useDebounceFn(() => {
  if (props.serverSide) {
    emitQueryChange()
  }
}, 240)

function selectOperation(nextOp: 'all' | 'create' | 'update' | 'delete') {
  if (opFilter.value === nextOp) return
  opFilter.value = nextOp
  visibleCount.value = props.pageSize
  scrollAreaRef.value?.scrollToTop('auto')
  if (props.serverSide) emitQueryChange()
}

function onSearchUpdate() {
  visibleCount.value = props.pageSize
  if (props.serverSide) debouncedSearchEmit()
}

function clearSearch() {
  if (!query.value) return
  query.value = ''
  visibleCount.value = props.pageSize
  if (props.serverSide) emitQueryChange()
}

function resetAllFilters() {
  opFilter.value = 'all'
  query.value = ''
  visibleCount.value = props.pageSize
  if (props.serverSide) emitQueryChange()
}

function handleLoadMore() {
  if (props.loadingMore) return
  if (props.serverSide) {
    emit('load-more')
    return
  }
  if (visibleCount.value < filteredLocalEntries.value.length) {
    visibleCount.value += props.pageSize
    return
  }
  if (props.hasMore) {
    emit('load-more')
  }
}

function toggleJsonDiff(id: number) {
  expandedJsonIds.value = { ...expandedJsonIds.value, [id]: !expandedJsonIds.value[id] }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title ?? text('变更历史', 'Change history')"
    :description="description ?? recordLabel ?? text('查看记录的字段级审计轨迹与版本快照。', 'Field-level audit trail and version snapshots.')"
    :ui="{
      content: 'w-full sm:max-w-xl',
      body: 'flex min-h-0 flex-1 flex-col overflow-hidden !p-0'
    }"
  >
    <template #body>
      <!-- Single-Row Segmented Filter & Search Toolbar -->
      <div class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default px-5 py-2.5 sm:flex-nowrap">
        <div
          class="inline-flex shrink-0 items-center rounded-lg bg-muted/60 p-0.5 ring-1 ring-default/60"
          role="tablist"
          :aria-label="text('按操作类型筛选', 'Filter by operation')"
        >
          <button
            v-for="tab in filterTabs"
            :key="tab.value"
            type="button"
            role="tab"
            :aria-selected="opFilter === tab.value"
            class="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            :class="opFilter === tab.value
              ? 'bg-default text-highlighted ring-1 ring-default/75'
              : 'text-muted hover:text-highlighted'"
            @click="selectOperation(tab.value)"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.count !== undefined"
              class="font-mono text-[10px] tabular-nums"
              :class="opFilter === tab.value ? 'text-primary' : 'text-dimmed'"
            >
              {{ tab.count }}
            </span>
          </button>
        </div>

        <div class="flex min-w-0 flex-1 items-center gap-1">
          <UInput
            v-model="query"
            size="xs"
            color="neutral"
            variant="subtle"
            icon="i-lucide-search"
            :placeholder="text('搜索操作人、字段或值...', 'Search actor, field or value...')"
            class="min-w-0 flex-1"
            @update:model-value="onSearchUpdate"
          >
            <template v-if="query" #trailing>
              <UButton
                size="xs"
                color="neutral"
                variant="link"
                icon="i-lucide-x"
                :aria-label="text('清空筛选', 'Clear filter')"
                @click="clearSearch"
              />
            </template>
          </UInput>

          <UTooltip :text="text('刷新变更记录', 'Refresh history')">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-rotate-cw"
              :loading="loading"
              :aria-label="text('刷新变更记录', 'Refresh history')"
              @click="emit('refresh')"
            />
          </UTooltip>
        </div>
      </div>

      <!-- Unified Flat UTimeline Body -->
      <ScrollArea
        ref="scrollAreaRef"
        class="min-h-0 flex-1"
        viewport-class="px-5 py-5"
        :enable-horizontal="false"
      >
        <div v-if="loading && !entries.length" class="space-y-4">
          <div v-for="i in 4" :key="i" class="flex gap-3">
            <USkeleton class="size-6 shrink-0 rounded-full" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-5 w-44 rounded" />
              <USkeleton class="h-20 w-full rounded-md" />
            </div>
          </div>
        </div>

        <UAlert
          v-else-if="error"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="error"
        />

        <UEmpty
          v-else-if="!timelineItems.length"
          icon="i-lucide-history"
          :title="(opFilter !== 'all' || query.trim()) ? text('没有匹配的变更记录', 'No matching history entries') : text('暂无变更历史', 'No history entries')"
          :description="(opFilter !== 'all' || query.trim()) ? text('尝试清空筛选关键字或切换操作类型。', 'Try clearing your filter or switching operation type.') : text('对该记录执行新建、编辑或删除后将自动沉淀字段级轨迹。', 'Edits, creations and deletions on this record appear here automatically.')"
          class="py-12"
        >
          <template v-if="opFilter !== 'all' || query.trim()" #actions>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :label="text('重置筛选', 'Reset filters')"
              @click="resetAllFilters"
            />
          </template>
        </UEmpty>

        <div
          v-else
          class="transition-opacity duration-150"
          :class="loading ? 'pointer-events-none opacity-55' : 'opacity-100'"
        >
          <UTimeline
            :items="timelineItems"
            size="xs"
            :ui="{
              wrapper: 'min-w-0 flex-1',
              date: 'float-end ms-2 flex h-5 items-center gap-1.5 font-mono text-[11px] leading-5 text-dimmed tabular-nums',
              title: 'flex min-h-5 items-center gap-2 text-xs leading-5 font-normal',
              description: 'clear-both mt-2 text-xs'
            }"
          >
            <template #date="{ item }">
              <UTooltip :text="(item as TimelineHistoryItem).fullTime">
                <time>{{ (item as TimelineHistoryItem).compactTime }}</time>
              </UTooltip>
              <UTooltip
                v-if="(item as TimelineHistoryItem).changes.length"
                :text="expandedJsonIds[(item as TimelineHistoryItem).entry.id] ? text('收起 JSON 差异', 'Hide JSON diff') : text('查看 JSON 差异', 'Inspect JSON diff')"
              >
                <button
                  type="button"
                  class="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  :class="expandedJsonIds[(item as TimelineHistoryItem).entry.id]
                    ? 'bg-primary/10 text-primary'
                    : 'text-dimmed hover:bg-muted/70 hover:text-highlighted'"
                  :aria-label="text('切换 JSON 差异', 'Toggle JSON diff')"
                  @click.stop="toggleJsonDiff((item as TimelineHistoryItem).entry.id)"
                >
                  <UIcon name="i-lucide-braces" class="size-3.5" />
                </button>
              </UTooltip>
            </template>

            <template #title="{ item }">
              <span
                v-if="(item as TimelineHistoryItem).versionLabel"
                class="shrink-0 rounded bg-muted/75 px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-highlighted tabular-nums"
              >
                {{ (item as TimelineHistoryItem).versionLabel }}
              </span>
              <span class="truncate font-medium text-highlighted">
                {{ (item as TimelineHistoryItem).actorDisplay }}
              </span>
              <span
                v-if="(item as TimelineHistoryItem).actionQualifier"
                class="shrink-0 text-[11px] font-medium"
                :class="(item as TimelineHistoryItem).actionQualifierClass"
              >
                {{ (item as TimelineHistoryItem).actionQualifier }}
              </span>
            </template>

            <template #description="{ item }">
              <div
                v-if="(item as TimelineHistoryItem).changes.length"
                class="space-y-2"
              >
                <div class="divide-y divide-default/60 overflow-hidden rounded-md bg-default ring ring-default dark:bg-elevated/25">
                  <div
                    v-for="change in (item as TimelineHistoryItem).changes"
                    :key="change.field"
                    class="grid grid-cols-1 gap-1 px-3.5 py-2 text-xs sm:grid-cols-[84px_minmax(0,1fr)] sm:items-start sm:gap-3"
                  >
                    <span class="truncate pt-0.5 text-muted">{{ change.label }}</span>

                    <template v-if="(item as TimelineHistoryItem).opKey === 'update'">
                      <div v-if="isLongDiff(change)" class="min-w-0 space-y-1">
                        <div class="border-s-2 border-error/40 ps-2 text-muted line-through decoration-error/40 break-words">
                          {{ change.before }}
                        </div>
                        <div class="border-s-2 border-success/60 ps-2 font-medium text-highlighted break-words">
                          {{ change.after }}
                        </div>
                      </div>

                      <div v-else class="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span class="inline-block rounded bg-error/8 px-1.5 py-0.5 text-muted line-through decoration-error/45 break-words">
                          {{ change.before }}
                        </span>
                        <UIcon name="i-lucide-arrow-right" class="size-3 shrink-0 text-dimmed/80" />
                        <span class="inline-block rounded bg-success/10 px-1.5 py-0.5 font-medium text-highlighted break-words">
                          {{ change.after }}
                        </span>
                      </div>
                    </template>

                    <span
                      v-else
                      class="break-words"
                      :class="(item as TimelineHistoryItem).opKey === 'delete' ? 'text-muted line-through decoration-error/40' : 'font-medium text-highlighted'"
                    >
                      {{ (item as TimelineHistoryItem).opKey === 'delete' ? change.before : change.after }}
                    </span>
                  </div>
                </div>

                <JsonViewer
                  v-if="expandedJsonIds[(item as TimelineHistoryItem).entry.id]"
                  :old-value="(item as TimelineHistoryItem).beforeSnapshot"
                  :new-value="(item as TimelineHistoryItem).afterSnapshot"
                />
              </div>
            </template>
          </UTimeline>

          <!-- Inline Load More / End Indicator -->
          <div v-if="hasMoreToLoad" class="mt-4">
            <UButton
              block
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-chevrons-down"
              :loading="loadingMore"
              :label="remainingCount !== undefined
                ? text(`加载更多（剩余 ${remainingCount} 条）`, `Load more (${remainingCount} remaining)`)
                : text('加载更多记录', 'Load more entries')"
              @click="handleLoadMore"
            />
          </div>

          <div
            v-else-if="displayedEntries.length > pageSize"
            class="mt-4 flex items-center gap-3 text-[11px] text-dimmed"
          >
            <div class="h-px flex-1 bg-border/60" />
            <span class="tabular-nums">{{ text(`已加载全部 ${resolvedTotal} 条`, `All ${resolvedTotal} loaded`) }}</span>
            <div class="h-px flex-1 bg-border/60" />
          </div>
        </div>
      </ScrollArea>
    </template>
  </USlideover>
</template>
