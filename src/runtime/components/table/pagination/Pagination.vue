<script setup lang="ts" generic="T">
import { computed, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import type { TablePaginationProps } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { tableControlTextSize } from '#v/constants/tableSizes'
import PaginationJump from './Jump.vue'

const props = withDefaults(defineProps<Omit<TablePaginationProps<T>, 'pageSizeDropdownMenuItems'> & {
  filtered?: boolean
  compact?: boolean
  pageSizeOptions: number[]
  onUpdatePageSize: (size: number) => void
}>(), { size: 'xs', compact: false })
const { text, number } = useLibraryLocale()
const footer = useTemplateRef<HTMLElement>('footer')
const { width } = useElementSize(footer)
const isCompact = computed(() => props.compact || (width.value > 0 && width.value < 340))
const compactControls = computed(() => props.size === 'xs' || props.size === 'sm')
const siblingCount = computed(() => {
  if (width.value >= (compactControls.value ? 640 : 720)) return 2
  return width.value >= (compactControls.value ? 416 : 496) ? 1 : 0
})
const edgeControl = computed(() => width.value >= (compactControls.value ? 680 : 820) ? undefined : 'hidden')
const controlSize = computed(() => width.value < 360 && !compactControls.value ? 'sm' : props.size)
const pageSizeItems = computed(() => [...new Set([props.pageSize, ...props.pageSizeOptions])]
  .sort((a, b) => a - b)
  .map(value => ({ value, label: text(`${number(value)} 行`, `${number(value)} rows`) })))
const cursorControls = computed(() => [
  { icon: 'i-lucide-chevron-left', label: text('上一页', 'Previous page'), available: props.hasPrevCursor, onClick: props.onPrevCursor },
  { icon: 'i-lucide-chevron-right', label: text('下一页', 'Next page'), available: props.hasNextCursor, onClick: props.onNextCursor }
])

interface LoadedPage {
  start: number
  end: number
  total: number
  count: number
  filtered: boolean
}

const loaded = computed<LoadedPage | undefined>((previous) => {
  if (props.fetching) return previous
  const count = props.data.length
  const start = (props.pageNum - 1) * props.pageSize + 1
  const end = Math.min(props.total, start + count - 1, props.pageNum * props.pageSize)
  return { start, end, total: props.total, count, filtered: !!props.filtered }
})
const paginationTotal = computed(() => loaded.value?.total ?? props.total)
const pageCount = computed(() => Math.max(1, Math.ceil(paginationTotal.value / props.pageSize)))
const summary = computed(() => {
  if (!loaded.value) return { count: text('正在加载…', 'Loading…') }
  const { start, end, total, count, filtered } = loaded.value
  if (props.mode === 'cursor' && !props.hidePagination) {
    return { count: text(`本页 ${number(count)} 条`, `${number(count)} rows on this page`) }
  }
  const displayTotal = number(props.hidePagination ? total || count : total)
  const countLabel = filtered
    ? text(`匹配 ${displayTotal} 条`, `${displayTotal} matches`)
    : text(`共 ${displayTotal} 条`, `${displayTotal} rows`)
  if (props.hidePagination || !count || start > end) return { count: countLabel }

  const rows = start === end ? number(start) : `${number(start)}–${number(end)}`
  return { count: countLabel, rangeLabel: text(`第 ${rows} 条`, `Rows ${rows}`) }
})
const summaryTitle = computed(() => [summary.value.count, summary.value.rangeLabel].filter(Boolean).join(' · '))
</script>

<template>
  <div
    ref="footer"
    class="table-pagination @container h-(--ui-footer-height) bg-default px-3 sm:px-4"
    :class="compactControls ? 'text-xs' : 'text-sm'"
  >
    <div class="flex h-full items-center gap-1.5 @min-[28rem]:gap-4">
      <div class="min-w-0 flex-1">
        <Transition name="table-footer-status" mode="out-in">
          <div v-if="$slots.status" key="status">
            <slot name="status" />
          </div>
          <div v-else-if="$slots.summary" key="custom-summary">
            <slot
              name="summary"
              :rows="data"
              :total="mode === 'cursor' && !hidePagination ? undefined : total"
              :selected-ids="selectedIds ?? []"
              :filtered="!!filtered"
              :loading="!!fetching"
            />
          </div>
          <p
            v-else
            :key="loaded?.filtered ? 'filtered' : 'summary'"
            class="truncate tabular-nums text-muted"
            :title="summaryTitle"
            aria-live="polite"
          >
            <span class="sr-only">{{ summaryTitle }}</span>
            <span class="font-medium text-toned" aria-hidden="true">{{ summary.count }}</span>
            <span v-if="summary.rangeLabel" class="ms-3 hidden @min-[28rem]:inline" aria-hidden="true">
              {{ summary.rangeLabel }}
            </span>
          </p>
        </Transition>
      </div>

      <div v-if="!hidePagination" class="flex shrink-0 items-center gap-1.5 @min-[28rem]:gap-3">
        <template v-if="isCompact">
          <nav
            v-if="mode !== 'cursor'"
            class="flex items-center gap-0.5"
            :aria-label="text('分页导航', 'Pagination')"
          >
            <UButton
              icon="i-lucide-chevron-left"
              color="neutral"
              variant="ghost"
              :size="controlSize"
              square
              :disabled="fetching || pageNum <= 1"
              :aria-label="text('上一页', 'Previous page')"
              :ui="{ leadingIcon: 'rtl:rotate-180' }"
              @click="onUpdatePage(pageNum - 1)"
            />
            <span class="px-1 text-xs tabular-nums text-muted">
              {{ number(pageNum) }} / {{ number(pageCount) }}
            </span>
            <UButton
              icon="i-lucide-chevron-right"
              color="neutral"
              variant="ghost"
              :size="controlSize"
              square
              :disabled="fetching || pageNum >= pageCount"
              :aria-label="text('下一页', 'Next page')"
              :ui="{ leadingIcon: 'rtl:rotate-180' }"
              @click="onUpdatePage(pageNum + 1)"
            />
          </nav>
          <nav v-else class="flex items-center gap-0.5" :aria-label="text('分页导航', 'Pagination')">
            <UButton
              v-for="control in cursorControls"
              :key="control.icon"
              :icon="control.icon"
              color="neutral"
              variant="ghost"
              :size="controlSize"
              square
              :disabled="fetching || !control.available"
              :aria-label="control.label"
              :ui="{ leadingIcon: 'rtl:rotate-180' }"
              @click="control.onClick"
            />
          </nav>
        </template>
        <template v-else>
          <PaginationJump
            v-if="mode !== 'cursor'"
            :page="pageNum"
            :page-count="pageCount"
            :size="controlSize"
            :disabled="fetching"
            @jump="onUpdatePage"
          />
          <UPagination
            v-if="mode !== 'cursor'"
            :page="pageNum"
            :items-per-page="pageSize"
            :total="paginationTotal"
            active-variant="subtle"
            :size="controlSize"
            :sibling-count="siblingCount"
            :disabled="fetching"
            :aria-label="text('分页导航', 'Pagination')"
            :ui="{ first: edgeControl, last: edgeControl }"
            @update:page="onUpdatePage"
          />
          <nav v-else class="flex items-center gap-0.5" :aria-label="text('分页导航', 'Pagination')">
            <UButton
              v-for="control in cursorControls"
              :key="control.icon"
              :icon="control.icon"
              color="neutral"
              variant="ghost"
              :size="controlSize"
              square
              :disabled="fetching || !control.available"
              :aria-label="control.label"
              :ui="{ leadingIcon: 'rtl:rotate-180' }"
              @click="control.onClick"
            />
          </nav>
          <USelect
            :model-value="pageSize"
            :items="pageSizeItems"
            :size="controlSize"
            :disabled="fetching || pageSizeItems.length <= 1"
            :aria-label="text(`每页 ${number(pageSize)} 行，选择每页行数`, `${number(pageSize)} rows per page, change page size`)"
            :content="{ side: 'top', align: 'end', sideOffset: 8, collisionPadding: 12 }"
            class="shrink-0 tabular-nums"
            :ui="{ base: ['pe-5 @min-[28rem]:pe-6', tableControlTextSize[controlSize]], trailing: 'pe-1.5', trailingIcon: 'size-3', content: 'min-w-max' }"
            @update:model-value="onUpdatePageSize"
          >
            <span class="hidden @min-[28rem]:inline">{{ text(`每页 ${number(pageSize)} 行`, `${number(pageSize)} rows per page`) }}</span>
            <span class="@min-[28rem]:hidden">{{ text(`${number(pageSize)} 行`, `${number(pageSize)} rows`) }}</span>
          </USelect>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .table-footer-status-enter-active { transition: opacity 150ms ease-out; }
  .table-footer-status-leave-active { transition: opacity 80ms ease-in; }
  .table-footer-status-enter-from, .table-footer-status-leave-to { opacity: 0; }
}
</style>
