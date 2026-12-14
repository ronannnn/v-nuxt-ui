<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { TimelineItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useTimelineFeed } from '#v/composables/useTimelineFeed'
import { TIME_ZONE } from '#v/constants/time'
import type { ChangelogChangeType, ChangelogRelease } from '#v/types/changelog'
import { formatDateTimeCached } from '#v/utils/date'
import TimelineDrawer from './TimelineDrawer.vue'

interface TimelineChangelogItem extends TimelineItem {
  release: ChangelogRelease
  isLatest: boolean
  formattedDate: string
  versionLabel: string
  authorLine?: string
}

export interface ChangelogQueryPayload {
  type?: ChangelogChangeType
  search?: string
}

const props = withDefaults(defineProps<{
  versions: ChangelogRelease[]
  storageKey?: string
  collapsed?: boolean
  hideTrigger?: boolean
  title?: string
  description?: string
  pageSize?: number
  serverSide?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  total?: number
  loading?: boolean
  searchable?: boolean
}>(), {
  storageKey: 'v:changelog-seen-version',
  collapsed: false,
  hideTrigger: false,
  pageSize: 4,
  serverSide: false,
  searchable: true
})

const emit = defineEmits<{
  'load-more': []
  'query-change': [payload: ChangelogQueryPayload]
}>()

const open = defineModel<boolean>('open', { default: false })

const { text } = useLibraryLocale()
const drawerRef = useTemplateRef('drawerRef')
const seenVersion = ref('')

const latestVersion = computed(() => props.versions[0]?.version ?? '')
const hasUnread = computed(() =>
  Boolean(latestVersion.value && seenVersion.value !== latestVersion.value)
)

function markLatestSeen() {
  if (!latestVersion.value) return
  seenVersion.value = latestVersion.value
  if (import.meta.client) {
    try {
      window.localStorage.setItem(props.storageKey, latestVersion.value)
    } catch {
      // Ignore storage errors
    }
  }
}

onMounted(() => {
  try {
    seenVersion.value = window.localStorage.getItem(props.storageKey) ?? ''
  } catch {
    seenVersion.value = ''
  }
})

watch(open, (isOpen) => {
  if (isOpen) markLatestSeen()
})

const changeTypeMeta = computed<Record<ChangelogChangeType, { label: string, dotClass: string, textClass: string }>>(() => ({
  added: { label: text('新增', 'New'), dotClass: 'bg-success', textClass: 'text-success' },
  improved: { label: text('优化', 'Improved'), dotClass: 'bg-primary', textClass: 'text-primary' },
  fixed: { label: text('修复', 'Fixed'), dotClass: 'bg-warning', textClass: 'text-warning' },
  breaking: { label: text('变更', 'Breaking'), dotClass: 'bg-error', textClass: 'text-error' }
}))

const hasBreaking = computed(() =>
  props.versions.some(release => (release.changes ?? []).some(change => change.type === 'breaking'))
)

const feed = useTimelineFeed<ChangelogRelease>({
  items: () => props.versions,
  filteredItems: ({ activeFilter, search }) => {
    const kw = search.trim().toLowerCase()
    const typeFilter = activeFilter as 'all' | ChangelogChangeType
    return props.versions
      .map((release) => {
        const changes = release.changes ?? []
        return {
          ...release,
          changes: typeFilter === 'all' ? changes : changes.filter(item => item.type === typeFilter)
        }
      })
      .filter((release) => {
        if (typeFilter !== 'all' && (release.changes?.length ?? 0) === 0) return false
        if (!kw) return true
        const headerMatch = release.version.toLowerCase().includes(kw)
          || release.title.toLowerCase().includes(kw)
          || (release.description ?? '').toLowerCase().includes(kw)
        const changeMatch = (release.changes ?? []).some(item => item.text.toLowerCase().includes(kw))
        return headerMatch || changeMatch
      })
  },
  pageSize: () => props.pageSize,
  serverSide: () => props.serverSide,
  total: () => props.total,
  hasMore: () => props.hasMore,
  loadingMore: () => props.loadingMore,
  onQueryChange: ({ filter, search }) => {
    emit('query-change', {
      type: filter as ChangelogQueryPayload['type'],
      search
    })
  },
  onLoadMore: () => emit('load-more'),
  onScrollTop: () => drawerRef.value?.scrollToTop()
})

const filterOptions = computed(() => {
  const totalCount = props.serverSide
    ? (feed.activeFilter.value === 'all' && !feed.search.value.trim() ? (props.total ?? props.versions.length) : undefined)
    : props.versions.length

  const tabs = [
    { key: 'all', label: text('全部', 'All'), count: totalCount },
    { key: 'added', label: text('新功能', 'Added') },
    { key: 'improved', label: text('优化', 'Improved') },
    { key: 'fixed', label: text('修复', 'Fixed') }
  ]
  if (hasBreaking.value || feed.activeFilter.value === 'breaking') {
    tabs.push({ key: 'breaking', label: text('变更', 'Breaking') })
  }
  return tabs
})

const releaseDateOptions: Intl.DateTimeFormatOptions = {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}

function formatReleaseDate(dateInput: string | Date) {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim()
  }
  const formatted = formatDateTimeCached(dateInput, 'sv-SE', releaseDateOptions)
  return formatted || String(dateInput)
}

function resolveVersionLabel(release: ChangelogRelease) {
  if (release.badge && typeof release.badge === 'object') {
    return String(release.badge.label ?? release.version)
  }
  if (typeof release.badge === 'string') return release.badge
  return release.version
}

const timelineItems = computed<TimelineChangelogItem[]>(() =>
  feed.displayedItems.value.map((release, idx) => {
    const isLatest = release.version === latestVersion.value
    const isLast = idx === feed.displayedItems.value.length - 1
    const authorNames = (release.authors ?? []).map(author => author.name).filter(Boolean)
    const formattedDate = formatReleaseDate(release.date)
    return {
      value: release.version,
      date: formattedDate,
      icon: isLatest ? 'i-lucide-sparkles' : 'i-lucide-tag',
      ui: {
        indicator: isLatest ? 'bg-primary/10 text-primary' : undefined,
        wrapper: isLast ? 'mt-0.5 pb-1' : undefined
      },
      release,
      isLatest,
      formattedDate,
      versionLabel: resolveVersionLabel(release),
      authorLine: authorNames.length ? authorNames.join(', ') : undefined
    }
  })
)
</script>

<template>
  <div v-if="!hideTrigger && !collapsed && versions.length" class="w-full">
    <slot
      name="trigger"
      :latest-version="latestVersion"
      :has-unread="hasUnread"
      :open-changelog="() => { open = true }"
    >
      <button
        type="button"
        class="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-default/70 bg-default/75 px-2.5 py-1.5 text-left transition-colors outline-none hover:border-accented hover:bg-default focus-visible:ring-2 focus-visible:ring-primary/50 dark:bg-muted/35"
        :aria-label="text('查看版本更新日志', 'View version changelog')"
        @click="open = true"
      >
        <span class="flex min-w-0 items-center gap-2">
          <span class="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-highlighted tabular-nums">
            {{ latestVersion }}
          </span>
          <span class="truncate text-xs font-medium text-muted transition-colors group-hover:text-highlighted">
            {{ text('更新日志', "What's new") }}
          </span>
          <span
            v-if="hasUnread"
            class="size-1.5 shrink-0 rounded-full bg-primary"
            :aria-label="text('有未读版本更新', 'Unseen update')"
          />
        </span>
        <UIcon
          name="i-lucide-chevron-right"
          class="size-3.5 shrink-0 text-dimmed transition-colors group-hover:text-muted"
        />
      </button>
    </slot>
  </div>

  <TimelineDrawer
    ref="drawerRef"
    v-model:open="open"
    v-model:search="feed.search.value"
    :title="title ?? text('版本更新日志', 'Release changelog')"
    :description="description ?? text('按发布时间追踪组件库能力演进与体验优化。', 'Track component enhancements and fixes across releases.')"
    :items="timelineItems"
    :filter-aria-label="text('按更新分类筛选', 'Filter by release category')"
    :filter-options="filterOptions"
    :active-filter="feed.activeFilter.value"
    :searchable="searchable"
    :search-placeholder="text('搜索版本或更新内容...', 'Search releases...')"
    :loading="loading"
    :loading-more="loadingMore"
    :has-raw-items="Boolean(versions.length)"
    :skeleton-count="3"
    empty-icon="i-lucide-sparkles"
    :empty-title="text('当前筛选暂无版本记录', 'No matching releases')"
    :empty-description="text('切换上方分类或清空搜索关键字，浏览全部发布记录。', 'Try resetting your category filter or search keyword.')"
    :has-active-filter="feed.hasActiveFilter.value"
    :reset-label="text('查看全部版本', 'Show all releases')"
    :has-more-to-load="feed.hasMoreToLoad.value"
    :load-more-label="feed.remainingCount.value !== undefined
      ? text(`加载更多（剩余 ${feed.remainingCount.value} 个版本）`, `Load more (${feed.remainingCount.value} remaining)`)
      : text('加载更早版本', 'Load earlier releases')"
    :show-end-divider="feed.displayedItems.value.length > pageSize"
    :end-divider-label="text(`已展示全部 ${feed.resolvedTotal.value} 个版本`, `All ${feed.resolvedTotal.value} releases shown`)"
    @select-filter="feed.selectFilter"
    @search-update="feed.onSearchUpdate"
    @clear-search="feed.clearSearch"
    @reset-filters="() => feed.resetFilters()"
    @load-more="feed.handleLoadMore"
  >
    <template #date="{ item }">
      <time>{{ item.formattedDate }}</time>
    </template>

    <template #title="{ item }">
      <span
        class="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium tabular-nums"
        :class="item.isLatest
          ? 'bg-primary/10 text-primary'
          : 'bg-muted/75 text-highlighted'"
      >
        {{ item.versionLabel }}
      </span>
      <span
        v-if="item.isLatest"
        class="shrink-0 text-[11px] font-medium text-primary"
      >
        {{ text('最新', 'Latest') }}
      </span>
      <span
        v-if="item.authorLine"
        class="truncate text-muted"
      >
        · {{ item.authorLine }}
      </span>
    </template>

    <template #description="{ item }">
      <div class="divide-y divide-default/60 overflow-hidden rounded-md bg-default ring ring-default dark:bg-elevated/25">
        <div class="px-3.5 py-2.5">
          <h3 class="text-[13px] leading-5 font-semibold tracking-tight text-highlighted">
            {{ item.release.title }}
          </h3>
          <p
            v-if="item.release.description"
            class="mt-0.5 text-xs leading-5 text-muted"
          >
            {{ item.release.description }}
          </p>
        </div>

        <ul
          v-if="item.release.changes?.length"
          class="divide-y divide-default/60"
        >
          <li
            v-for="(change, cIdx) in item.release.changes"
            :key="cIdx"
            class="grid grid-cols-[54px_minmax(0,1fr)] items-baseline gap-2 px-3.5 py-2 text-xs"
          >
            <span
              class="inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap"
              :class="changeTypeMeta[change.type].textClass"
            >
              <span
                class="size-1.5 shrink-0 rounded-full"
                :class="changeTypeMeta[change.type].dotClass"
              />
              <span>{{ changeTypeMeta[change.type].label }}</span>
            </span>
            <span class="min-w-0 leading-5 text-toned break-words">{{ change.text }}</span>
          </li>
        </ul>
      </div>
    </template>
  </TimelineDrawer>
</template>
