<script setup lang="ts" generic="T extends TimelineItem">
import { useTemplateRef } from 'vue'
import type { TimelineItem } from '@nuxt/ui'
import type { TimelineFilterOption } from '#v/composables/useTimelineFeed'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

withDefaults(defineProps<{
  title: string
  description?: string
  items: T[]
  filterAriaLabel: string
  filterOptions: TimelineFilterOption[]
  activeFilter: string
  searchable?: boolean
  searchPlaceholder?: string
  showRefresh?: boolean
  refreshLabel?: string
  loading?: boolean
  loadingMore?: boolean
  hasRawItems: boolean
  error?: string
  skeletonCount?: number
  emptyIcon: string
  emptyTitle: string
  emptyDescription: string
  hasActiveFilter?: boolean
  resetLabel: string
  hasMoreToLoad?: boolean
  loadMoreLabel: string
  showEndDivider?: boolean
  endDividerLabel?: string
}>(), {
  searchable: true,
  showRefresh: false,
  skeletonCount: 4,
  hasActiveFilter: false,
  hasMoreToLoad: false,
  showEndDivider: false
})

const emit = defineEmits<{
  'select-filter': [key: string]
  'search-update': []
  'clear-search': []
  'reset-filters': []
  'refresh': []
  'load-more': []
}>()

const open = defineModel<boolean>('open', { required: true })
const search = defineModel<string>('search', { default: '' })

const { text } = useLibraryLocale()
const scrollAreaRef = useTemplateRef('scrollAreaRef')

const timelineUi = {
  wrapper: 'min-w-0 flex-1',
  date: 'float-end ms-2 flex h-5 items-center gap-1.5 font-mono text-[11px] leading-5 text-dimmed tabular-nums',
  title: 'flex min-h-5 items-center gap-2 text-xs leading-5 font-normal',
  description: 'clear-both mt-2 text-xs'
} as const

defineExpose({
  scrollToTop: () => scrollAreaRef.value?.scrollToTop('auto')
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="description"
    :ui="{
      content: 'w-full sm:max-w-xl',
      body: 'flex min-h-0 flex-1 flex-col overflow-hidden !p-0'
    }"
  >
    <template #body>
      <div class="flex shrink-0 flex-wrap items-center gap-2 border-b border-default bg-default px-5 py-2.5 sm:flex-nowrap">
        <div
          class="inline-flex shrink-0 items-center rounded-lg bg-muted/60 p-0.5 ring-1 ring-default/60"
          role="tablist"
          :aria-label="filterAriaLabel"
        >
          <button
            v-for="tab in filterOptions"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeFilter === tab.key"
            class="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            :class="activeFilter === tab.key
              ? 'bg-default text-highlighted ring-1 ring-default/75'
              : 'text-muted hover:text-highlighted'"
            @click="emit('select-filter', tab.key)"
          >
            <span>{{ tab.label }}</span>
            <span
              v-if="tab.count !== undefined"
              class="font-mono text-[10px] tabular-nums"
              :class="activeFilter === tab.key ? 'text-primary' : 'text-dimmed'"
            >
              {{ tab.count }}
            </span>
          </button>
        </div>

        <div v-if="searchable || showRefresh" class="flex min-w-0 flex-1 items-center gap-1">
          <UInput
            v-if="searchable"
            v-model="search"
            size="xs"
            color="neutral"
            variant="subtle"
            icon="i-lucide-search"
            :placeholder="searchPlaceholder"
            class="min-w-0 flex-1"
            @update:model-value="emit('search-update')"
          >
            <template v-if="search" #trailing>
              <UButton
                size="xs"
                color="neutral"
                variant="link"
                icon="i-lucide-x"
                :aria-label="text('清空筛选', 'Clear filter')"
                @click="emit('clear-search')"
              />
            </template>
          </UInput>

          <UTooltip v-if="showRefresh" :text="refreshLabel ?? text('刷新', 'Refresh')">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              square
              icon="i-lucide-rotate-cw"
              :loading="loading"
              :aria-label="refreshLabel ?? text('刷新', 'Refresh')"
              @click="emit('refresh')"
            />
          </UTooltip>
        </div>
      </div>

      <ScrollArea
        ref="scrollAreaRef"
        class="min-h-0 flex-1"
        viewport-class="px-5 py-5"
        :enable-horizontal="false"
      >
        <div v-if="loading && !hasRawItems" class="space-y-4">
          <div v-for="i in skeletonCount" :key="i" class="flex gap-3">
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
          v-else-if="!items.length"
          :icon="emptyIcon"
          :title="emptyTitle"
          :description="emptyDescription"
          class="py-12"
        >
          <template v-if="hasActiveFilter" #actions>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :label="resetLabel"
              @click="emit('reset-filters')"
            />
          </template>
        </UEmpty>

        <div
          v-else
          class="transition-opacity duration-150"
          :class="loading ? 'pointer-events-none opacity-55' : 'opacity-100'"
        >
          <UTimeline
            :items="items"
            size="xs"
            :ui="timelineUi"
          >
            <template #date="{ item }">
              <slot name="date" :item="(item as T)" />
            </template>
            <template #title="{ item }">
              <slot name="title" :item="(item as T)" />
            </template>
            <template #description="{ item }">
              <slot name="description" :item="(item as T)" />
            </template>
          </UTimeline>

          <div v-if="hasMoreToLoad" class="mt-4">
            <UButton
              block
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-chevrons-down"
              :loading="loadingMore"
              :label="loadMoreLabel"
              @click="emit('load-more')"
            />
          </div>

          <div
            v-else-if="showEndDivider && endDividerLabel"
            class="mt-4 flex items-center gap-3 text-[11px] text-dimmed"
          >
            <div class="h-px flex-1 bg-border/60" />
            <span class="tabular-nums">{{ endDividerLabel }}</span>
            <div class="h-px flex-1 bg-border/60" />
          </div>
        </div>
      </ScrollArea>
    </template>
  </USlideover>
</template>
