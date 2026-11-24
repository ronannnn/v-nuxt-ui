<script setup lang="ts" generic="T">
import type { TablePaginationProps } from '#v/types'
import { computed, ref, watch, useId } from 'vue'
import { useApp } from '#v/composables/useApp'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import PaginationEllipsis from './PaginationEllipsis.vue'

const props = withDefaults(defineProps<TablePaginationProps<T>>(), { size: 'xs' })
const jumpId = `pagination-jump-${useId()}`
const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const { text, number } = useLibraryLocale()
const pageRange = computed(() => {
  if (props.hidePagination || props.fetching || !props.data.length || !props.total) return ''
  const start = (props.pageNum - 1) * props.pageSize + 1
  const end = Math.min(props.total, start + props.data.length - 1, props.pageNum * props.pageSize)
  if (start > end) return ''
  const range = start === end ? number(start) : `${number(start)}–${number(end)}`
  return text(`第 ${range} 条`, `Rows ${range}`)
})
const jumpPage = ref(String(props.pageNum))
watch(() => props.pageNum, page => jumpPage.value = String(page))
function jump() {
  const value = Number(jumpPage.value)
  if (!/^\d+$/.test(jumpPage.value.trim()) || !Number.isSafeInteger(value)) {
    jumpPage.value = String(props.pageNum)
    return
  }
  const page = Math.max(1, Math.min(pageCount.value, value))
  jumpPage.value = String(page)
  if (!props.fetching && props.total > 0 && page !== props.pageNum) props.onUpdatePage(page)
}

const isMobile = useApp().isMobile
</script>

<template>
  <div class="table-pagination flex items-center justify-between gap-4 h-(--ui-footer-height) px-4 bg-default" :class="size === 'xs' || size === 'sm' ? 'text-xs' : 'text-sm'">
    <slot name="status" />
    <div v-if="!$slots.status && !isMobile" class="pagination-summary flex min-w-0 items-center gap-2 whitespace-nowrap">
      <UIcon name="i-lucide-rows-3" class="size-3.5 shrink-0 text-dimmed" />
      <span class="text-muted" aria-live="polite">
        <template v-if="mode === 'cursor'">
          {{ text(`当前页 ${number(data.length)} 条`, `${number(data.length)} rows on page`) }}
        </template>
        <template v-else>
          {{ text(`共 ${number(total)} 条`, `${number(total)} total`) }}<template v-if="pageRange">
            <span aria-hidden="true" class="mx-1 text-dimmed">·</span><span class="tabular-nums">{{ pageRange }}</span>
          </template>
        </template>
      </span>
    </div>

    <div v-if="!$slots.status && !hidePagination" class="pagination-controls flex items-center gap-2 ml-auto">
      <div v-if="mode === 'cursor'" class="flex items-center gap-1">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="outline"
          :size="size"
          :disabled="fetching || !hasPrevCursor"
          :aria-label="text('上一页', 'Previous page')"
          @click="onPrevCursor?.()"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="outline"
          :size="size"
          :disabled="fetching || !hasNextCursor"
          :aria-label="text('下一页', 'Next page')"
          @click="onNextCursor?.()"
        />
      </div>
      <UPagination
        v-else
        :page="pageNum"
        :items-per-page="pageSize"
        :total="total"
        :size="size"
        class="pagination-navigation"
        variant="ghost"
        active-variant="outline"
        show-edges
        :ui="{ ellipsis: 'pointer-events-auto' }"
        :disabled="fetching"
        :sibling-count="isMobile ? 0 : 2"
        @update:page="onUpdatePage"
      >
        <template #ellipsis>
          <PaginationEllipsis
            :page="pageNum"
            :page-count="pageCount"
            :size="size"
            :disabled="fetching"
            :on-update-page="onUpdatePage"
          />
        </template>
      </UPagination>
      <div class="pagination-preferences flex items-center gap-2">
        <UDropdownMenu :disabled="fetching" :items="pageSizeDropdownMenuItems" :content="{ align: 'end' }">
          <UButton
            :label="`${pageSize} / ${text('页', 'page')}`"
            :aria-label="text('每页条数', 'Items per page')"
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-chevron-down"
            :size="size"
          />
        </UDropdownMenu>
        <form
          v-if="!isMobile && mode !== 'cursor'"
          class="pagination-jump flex items-center gap-1.5 text-muted"
          :title="text('输入页码后按 Enter 跳转', 'Enter a page number and press Enter')"
          @submit.prevent="jump"
        >
          <label :for="jumpId" class="whitespace-nowrap">{{ text('跳至', 'Go to') }}</label>
          <UInput
            :id="jumpId"
            v-model="jumpPage"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            :aria-label="text('跳转页码', 'Jump to page')"
            :disabled="fetching || !total"
            :size="size"
            class="w-12"
            :ui="{ base: 'text-center tabular-nums' }"
            @blur="jumpPage = String(pageNum)"
            @keydown.esc.prevent="jumpPage = String(pageNum)"
          />
        </form>
      </div>
    </div>
  </div>
</template>
