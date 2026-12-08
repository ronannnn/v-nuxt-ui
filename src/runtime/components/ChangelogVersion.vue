<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import type { TimelineItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { TIME_ZONE } from '#v/constants/time'
import type { ChangelogChangeType, ChangelogRelease } from '#v/types/changelog'
import ScrollArea from './ScrollArea.vue'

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
const scrollAreaRef = useTemplateRef('scrollAreaRef')

const activeType = ref<'all' | ChangelogChangeType>('all')
const searchQuery = ref('')
const visibleCount = ref(props.pageSize)
const seenVersion = ref<string>('')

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

watch(() => props.pageSize, (nextSize) => {
  if (!props.serverSide && visibleCount.value < nextSize) {
    visibleCount.value = nextSize
  }
})

const changeTypeMeta = computed<Record<ChangelogChangeType, { label: string, dotClass: string, textClass: string }>>(() => ({
  added: {
    label: text('新增', 'New'),
    dotClass: 'bg-success',
    textClass: 'text-success'
  },
  improved: {
    label: text('优化', 'Improved'),
    dotClass: 'bg-primary',
    textClass: 'text-primary'
  },
  fixed: {
    label: text('修复', 'Fixed'),
    dotClass: 'bg-warning',
    textClass: 'text-warning'
  },
  breaking: {
    label: text('变更', 'Breaking'),
    dotClass: 'bg-error',
    textClass: 'text-error'
  }
}))

const hasBreaking = computed(() =>
  props.versions.some(release => (release.changes ?? []).some(change => change.type === 'breaking'))
)

const filterTabs = computed(() => {
  const totalCount = props.serverSide
    ? (activeType.value === 'all' && !searchQuery.value.trim() ? (props.total ?? props.versions.length) : undefined)
    : props.versions.length

  const tabs: Array<{ value: 'all' | ChangelogChangeType, label: string, count?: number }> = [
    { value: 'all', label: text('全部', 'All'), count: totalCount },
    { value: 'added', label: text('新功能', 'Added') },
    { value: 'improved', label: text('优化', 'Improved') },
    { value: 'fixed', label: text('修复', 'Fixed') }
  ]
  if (hasBreaking.value || activeType.value === 'breaking') {
    tabs.push({ value: 'breaking', label: text('变更', 'Breaking') })
  }
  return tabs
})

const filteredVersions = computed(() => {
  if (props.serverSide) return props.versions
  const kw = searchQuery.value.trim().toLowerCase()
  return props.versions
    .map((release) => {
      const changes = release.changes ?? []
      const matchedChanges = activeType.value === 'all'
        ? changes
        : changes.filter(item => item.type === activeType.value)
      return {
        ...release,
        changes: matchedChanges
      }
    })
    .filter((release) => {
      if (activeType.value !== 'all' && (release.changes?.length ?? 0) === 0) return false
      if (!kw) return true
      const headerMatch = release.version.toLowerCase().includes(kw)
        || release.title.toLowerCase().includes(kw)
        || (release.description ?? '').toLowerCase().includes(kw)
      const changeMatch = (release.changes ?? []).some(item => item.text.toLowerCase().includes(kw))
      return headerMatch || changeMatch
    })
})

const resolvedTotal = computed(() => {
  if (props.serverSide) {
    return props.total ?? props.versions.length
  }
  return filteredVersions.value.length
})

const displayedVersions = computed(() => {
  if (props.serverSide) return props.versions
  return filteredVersions.value.slice(0, visibleCount.value)
})

const hasMoreToLoad = computed(() => {
  if (props.serverSide) return Boolean(props.hasMore)
  return visibleCount.value < filteredVersions.value.length || Boolean(props.hasMore)
})

const remainingCount = computed(() => {
  const diff = resolvedTotal.value - displayedVersions.value.length
  return diff > 0 ? diff : undefined
})

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

function formatReleaseDate(dateInput: string | Date) {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim()
  }
  const date = new Date(dateInput)
  if (Number.isNaN(date.getTime())) return String(dateInput)
  return dateFormatter.format(date)
}

function resolveVersionLabel(release: ChangelogRelease) {
  if (release.badge && typeof release.badge === 'object') {
    return String(release.badge.label ?? release.version)
  }
  if (typeof release.badge === 'string') return release.badge
  return release.version
}

const timelineItems = computed<TimelineChangelogItem[]>(() =>
  displayedVersions.value.map((release, idx) => {
    const isLatest = release.version === latestVersion.value
    const isLast = idx === displayedVersions.value.length - 1
    const authorNames = (release.authors ?? []).map(author => author.name).filter(Boolean)
    return {
      value: release.version,
      date: formatReleaseDate(release.date),
      icon: isLatest ? 'i-lucide-sparkles' : 'i-lucide-tag',
      ui: {
        indicator: isLatest ? 'bg-primary/10 text-primary' : undefined,
        wrapper: isLast ? 'mt-0.5 pb-1' : undefined
      },
      release,
      isLatest,
      formattedDate: formatReleaseDate(release.date),
      versionLabel: resolveVersionLabel(release),
      authorLine: authorNames.length ? authorNames.join(', ') : undefined
    }
  })
)

function emitQueryChange() {
  emit('query-change', {
    type: activeType.value === 'all' ? undefined : activeType.value,
    search: searchQuery.value.trim() || undefined
  })
}

const debouncedSearchEmit = useDebounceFn(() => {
  if (props.serverSide) {
    emitQueryChange()
  }
}, 240)

function selectType(nextType: 'all' | ChangelogChangeType) {
  if (activeType.value === nextType) return
  activeType.value = nextType
  visibleCount.value = props.pageSize
  scrollAreaRef.value?.scrollToTop('auto')
  if (props.serverSide) emitQueryChange()
}

function onSearchUpdate() {
  visibleCount.value = props.pageSize
  if (props.serverSide) debouncedSearchEmit()
}

function clearSearch() {
  if (!searchQuery.value) return
  searchQuery.value = ''
  visibleCount.value = props.pageSize
  if (props.serverSide) emitQueryChange()
}

function resetFilters() {
  activeType.value = 'all'
  searchQuery.value = ''
  visibleCount.value = props.pageSize
  if (props.serverSide) emitQueryChange()
}

function handleLoadMore() {
  if (props.loadingMore) return
  if (props.serverSide) {
    emit('load-more')
    return
  }
  if (visibleCount.value < filteredVersions.value.length) {
    visibleCount.value += props.pageSize
    return
  }
  if (props.hasMore) {
    emit('load-more')
  }
}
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

  <USlideover
    v-model:open="open"
    :title="title ?? text('版本更新日志', 'Release changelog')"
    :description="description ?? text('按发布时间追踪组件库能力演进与体验优化。', 'Track component enhancements and fixes across releases.')"
    :ui="{
      content: 'w-full sm:max-w-xl',
      body: 'flex min-h-0 flex-1 flex-col overflow-hidden !p-0'
    }"
  >
    <template #body>
      <!-- Single-Row Segmented Category Rail & Search -->
      <div class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default px-5 py-2.5 sm:flex-nowrap">
        <div
          class="inline-flex shrink-0 items-center rounded-lg bg-muted/60 p-0.5 ring-1 ring-default/60"
          role="tablist"
          :aria-label="text('按更新分类筛选', 'Filter by release category')"
        >
          <button
            v-for="tab in filterTabs"
            :key="tab.value"
            type="button"
            role="tab"
            :aria-selected="activeType === tab.value"
            class="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            :class="activeType === tab.value
              ? 'bg-default text-highlighted ring-1 ring-default/75'
              : 'text-muted hover:text-highlighted'"
            @click="selectType(tab.value)"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.count !== undefined"
              class="font-mono text-[10px] tabular-nums"
              :class="activeType === tab.value ? 'text-primary' : 'text-dimmed'"
            >
              {{ tab.count }}
            </span>
          </button>
        </div>

        <UInput
          v-if="searchable"
          v-model="searchQuery"
          size="xs"
          color="neutral"
          variant="subtle"
          icon="i-lucide-search"
          :placeholder="text('搜索版本或更新内容...', 'Search releases...')"
          class="min-w-0 flex-1"
          @update:model-value="onSearchUpdate"
        >
          <template v-if="searchQuery" #trailing>
            <UButton
              size="xs"
              color="neutral"
              variant="link"
              icon="i-lucide-x"
              :aria-label="text('清空筛选', 'Clear search')"
              @click="clearSearch"
            />
          </template>
        </UInput>
      </div>

      <!-- Unified Flat UTimeline Body -->
      <ScrollArea
        ref="scrollAreaRef"
        class="min-h-0 flex-1"
        viewport-class="px-5 py-5"
        :enable-horizontal="false"
      >
        <div v-if="loading && !versions.length" class="space-y-4">
          <div v-for="i in 3" :key="i" class="flex gap-3">
            <USkeleton class="size-6 shrink-0 rounded-full" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-5 w-36 rounded" />
              <USkeleton class="h-24 w-full rounded-md" />
            </div>
          </div>
        </div>

        <div
          v-else-if="timelineItems.length"
          class="transition-opacity duration-150"
          :class="loading ? 'pointer-events-none opacity-55' : 'opacity-100'"
        >
          <UTimeline
            :items="timelineItems"
            size="xs"
            :ui="{
              wrapper: 'min-w-0 flex-1',
              date: 'float-end ms-2 flex h-5 items-center font-mono text-[11px] leading-5 text-dimmed tabular-nums',
              title: 'flex min-h-5 items-center gap-2 text-xs leading-5 font-normal',
              description: 'clear-both mt-2 text-xs'
            }"
          >
            <template #date="{ item }">
              <time>{{ (item as TimelineChangelogItem).formattedDate }}</time>
            </template>

            <template #title="{ item }">
              <span
                class="shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium tabular-nums"
                :class="(item as TimelineChangelogItem).isLatest
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted/75 text-highlighted'"
              >
                {{ (item as TimelineChangelogItem).versionLabel }}
              </span>
              <span
                v-if="(item as TimelineChangelogItem).isLatest"
                class="shrink-0 text-[11px] font-medium text-primary"
              >
                {{ text('最新', 'Latest') }}
              </span>
              <span
                v-if="(item as TimelineChangelogItem).authorLine"
                class="truncate text-muted"
              >
                · {{ (item as TimelineChangelogItem).authorLine }}
              </span>
            </template>

            <template #description="{ item }">
              <div class="divide-y divide-default/60 overflow-hidden rounded-md bg-default ring ring-default dark:bg-elevated/25">
                <div class="px-3.5 py-2.5">
                  <h3 class="text-[13px] leading-5 font-semibold tracking-tight text-highlighted">
                    {{ (item as TimelineChangelogItem).release.title }}
                  </h3>
                  <p
                    v-if="(item as TimelineChangelogItem).release.description"
                    class="mt-0.5 text-xs leading-5 text-muted"
                  >
                    {{ (item as TimelineChangelogItem).release.description }}
                  </p>
                </div>

                <ul
                  v-if="(item as TimelineChangelogItem).release.changes?.length"
                  class="divide-y divide-default/60"
                >
                  <li
                    v-for="(change, cIdx) in (item as TimelineChangelogItem).release.changes"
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
                ? text(`加载更多（剩余 ${remainingCount} 个版本）`, `Load more (${remainingCount} remaining)`)
                : text('加载更早版本', 'Load earlier releases')"
              @click="handleLoadMore"
            />
          </div>

          <div
            v-else-if="displayedVersions.length > pageSize"
            class="mt-4 flex items-center gap-3 text-[11px] text-dimmed"
          >
            <div class="h-px flex-1 bg-border/60" />
            <span class="tabular-nums">{{ text(`已展示全部 ${resolvedTotal} 个版本`, `All ${resolvedTotal} releases shown`) }}</span>
            <div class="h-px flex-1 bg-border/60" />
          </div>
        </div>

        <UEmpty
          v-else
          icon="i-lucide-sparkles"
          :title="text('当前筛选暂无版本记录', 'No matching releases')"
          :description="text('切换上方分类或清空搜索关键字，浏览全部发布记录。', 'Try resetting your category filter or search keyword.')"
          class="py-12"
        >
          <template v-if="activeType !== 'all' || searchQuery.trim()" #actions>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :label="text('查看全部版本', 'Show all releases')"
              @click="resetFilters"
            />
          </template>
        </UEmpty>
      </ScrollArea>
    </template>
  </USlideover>
</template>
