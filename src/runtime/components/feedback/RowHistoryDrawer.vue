<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { TimelineItem } from '@nuxt/ui'
import type { JsonValue, RowHistoryEntry } from '#v/infra/contracts'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useTimelineFeed } from '#v/composables/useTimelineFeed'
import { TIME_ZONE } from '#v/constants/time'
import { formatDateTimeCached } from '#v/utils/date'
import JsonViewer from '#v/components/data/JsonViewer.vue'
import TimelineDrawer from './TimelineDrawer.vue'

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
const drawerRef = useTemplateRef('drawerRef')
const expandedJsonIds = ref<Record<number, boolean>>({})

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

const fullDateOptions: Intl.DateTimeFormatOptions = {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
}

function formatTimestamps(iso: string) {
  const full = formatDateTimeCached(iso, 'sv-SE', fullDateOptions)
  return { compact: full === iso ? iso : full.slice(0, 16), full }
}

function isLongDiff(change: DiffChangeItem) {
  return change.before.length > 26 || change.after.length > 26
}

const feed = useTimelineFeed<RowHistoryEntry>({
  items: () => props.entries,
  filteredItems: ({ activeFilter, search }) => {
    const kw = search.trim().toLowerCase()
    return props.entries.filter((entry) => {
      const meta = operationMeta(entry.operation)
      if (activeFilter !== 'all' && meta.key !== activeFilter) return false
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
  },
  pageSize: () => props.pageSize,
  serverSide: () => props.serverSide,
  total: () => props.total,
  hasMore: () => props.hasMore,
  loadingMore: () => props.loadingMore,
  onQueryChange: ({ filter, search }) => {
    emit('query-change', {
      operation: filter as RowHistoryQueryPayload['operation'],
      search
    })
  },
  onLoadMore: () => emit('load-more'),
  onScrollTop: () => drawerRef.value?.scrollToTop()
})

watch(() => props.recordLabel, () => {
  feed.resetFilters(false)
  expandedJsonIds.value = {}
})

const filterOptions = computed(() => {
  const getCount = (key: 'all' | 'create' | 'update' | 'delete') => {
    if (props.operationCounts?.[key] !== undefined) return props.operationCounts[key]
    if (key !== 'all') return undefined
    if (props.serverSide) {
      return feed.activeFilter.value === 'all' && !feed.search.value.trim()
        ? (props.total ?? props.entries.length)
        : undefined
    }
    return props.entries.length
  }

  return [
    { key: 'all', label: text('全部', 'All'), count: getCount('all') },
    { key: 'update', label: text('修改', 'Updated'), count: getCount('update') },
    { key: 'create', label: text('新增', 'Created'), count: getCount('create') },
    { key: 'delete', label: text('删除', 'Deleted'), count: getCount('delete') }
  ]
})

const timelineItems = computed<TimelineHistoryItem[]>(() =>
  feed.displayedItems.value.map((entry, idx) => {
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
    const isLast = idx === feed.displayedItems.value.length - 1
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

function toggleJsonDiff(id: number) {
  expandedJsonIds.value = { ...expandedJsonIds.value, [id]: !expandedJsonIds.value[id] }
}
</script>

<template>
  <TimelineDrawer
    ref="drawerRef"
    v-model:open="open"
    v-model:search="feed.search.value"
    :title="title ?? text('变更历史', 'Change history')"
    :description="description ?? recordLabel ?? text('查看记录的字段级审计轨迹与版本快照。', 'Field-level audit trail and version snapshots.')"
    :items="timelineItems"
    :filter-aria-label="text('按操作类型筛选', 'Filter by operation')"
    :filter-options="filterOptions"
    :active-filter="feed.activeFilter.value"
    :search-placeholder="text('搜索操作人、字段或值...', 'Search actor, field or value...')"
    show-refresh
    :refresh-label="text('刷新变更记录', 'Refresh history')"
    :loading="loading"
    :loading-more="loadingMore"
    :has-raw-items="Boolean(entries.length)"
    :error="error"
    :skeleton-count="4"
    empty-icon="i-lucide-history"
    :empty-title="feed.hasActiveFilter.value ? text('没有匹配的变更记录', 'No matching history entries') : text('暂无变更历史', 'No history entries')"
    :empty-description="feed.hasActiveFilter.value ? text('尝试清空筛选关键字或切换操作类型。', 'Try clearing your filter or switching operation type.') : text('对该记录执行新建、编辑或删除后将自动沉淀字段级轨迹。', 'Edits, creations and deletions on this record appear here automatically.')"
    :has-active-filter="feed.hasActiveFilter.value"
    :reset-label="text('重置筛选', 'Reset filters')"
    :has-more-to-load="feed.hasMoreToLoad.value"
    :load-more-label="feed.remainingCount.value !== undefined
      ? text(`加载更多（剩余 ${feed.remainingCount.value} 条）`, `Load more (${feed.remainingCount.value} remaining)`)
      : text('加载更多记录', 'Load more entries')"
    :show-end-divider="feed.displayedItems.value.length > pageSize"
    :end-divider-label="text(`已加载全部 ${feed.resolvedTotal.value} 条`, `All ${feed.resolvedTotal.value} loaded`)"
    @select-filter="feed.selectFilter"
    @search-update="feed.onSearchUpdate"
    @clear-search="feed.clearSearch"
    @reset-filters="() => feed.resetFilters()"
    @refresh="emit('refresh')"
    @load-more="feed.handleLoadMore"
  >
    <template #date="{ item }">
      <UTooltip :text="item.fullTime">
        <time>{{ item.compactTime }}</time>
      </UTooltip>
      <UTooltip
        v-if="item.changes.length"
        :text="expandedJsonIds[item.entry.id] ? text('收起 JSON 差异', 'Hide JSON diff') : text('查看 JSON 差异', 'Inspect JSON diff')"
      >
        <button
          type="button"
          class="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          :class="expandedJsonIds[item.entry.id]
            ? 'bg-primary/10 text-primary'
            : 'text-dimmed hover:bg-muted/70 hover:text-highlighted'"
          :aria-label="text('切换 JSON 差异', 'Toggle JSON diff')"
          @click.stop="toggleJsonDiff(item.entry.id)"
        >
          <UIcon name="i-lucide-braces" class="size-3.5" />
        </button>
      </UTooltip>
    </template>

    <template #title="{ item }">
      <span
        v-if="item.versionLabel"
        class="shrink-0 rounded bg-muted/75 px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-highlighted tabular-nums"
      >
        {{ item.versionLabel }}
      </span>
      <span class="truncate font-medium text-highlighted">
        {{ item.actorDisplay }}
      </span>
      <span
        v-if="item.actionQualifier"
        class="shrink-0 text-[11px] font-medium"
        :class="item.actionQualifierClass"
      >
        {{ item.actionQualifier }}
      </span>
    </template>

    <template #description="{ item }">
      <div
        v-if="item.changes.length"
        class="space-y-2"
      >
        <div class="divide-y divide-default/60 overflow-hidden rounded-md bg-default ring ring-default dark:bg-elevated/25">
          <div
            v-for="change in item.changes"
            :key="change.field"
            class="grid grid-cols-1 gap-1 px-3.5 py-2 text-xs sm:grid-cols-[84px_minmax(0,1fr)] sm:items-start sm:gap-3"
          >
            <span class="truncate pt-0.5 text-muted">{{ change.label }}</span>

            <template v-if="item.opKey === 'update'">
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
              :class="item.opKey === 'delete' ? 'text-muted line-through decoration-error/40' : 'font-medium text-highlighted'"
            >
              {{ item.opKey === 'delete' ? change.before : change.after }}
            </span>
          </div>
        </div>

        <JsonViewer
          v-if="expandedJsonIds[item.entry.id]"
          :old-value="item.beforeSnapshot"
          :new-value="item.afterSnapshot"
        />
      </div>
    </template>
  </TimelineDrawer>
</template>
