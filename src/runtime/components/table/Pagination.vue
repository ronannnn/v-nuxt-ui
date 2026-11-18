<script setup lang="ts" generic="T">
import type { TablePaginationProps } from '#v/types'
import { computed, ref, watch, useId } from 'vue'
import { useApp } from '#v/composables/useApp'
import PaginationEllipsis from './PaginationEllipsis.vue'

const props = withDefaults(defineProps<TablePaginationProps<T>>(), { size: 'xs' })
const jumpId = `pagination-jump-${useId()}`
const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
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
    <div v-if="!isMobile" class="pagination-summary flex min-w-0 items-center gap-2 whitespace-nowrap">
      <UIcon name="i-lucide-rows-3" class="size-3.5 shrink-0 text-dimmed" />
      <span class="text-muted">共 <span class="font-medium tabular-nums text-default">{{ total.toLocaleString() }}</span> 条</span>
    </div>

    <div v-if="!hidePagination" class="pagination-controls flex items-center gap-2 ml-auto">
      <UPagination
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
            :label="`${pageSize} / 页`"
            aria-label="每页条数"
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-chevron-down"
            :size="size"
          />
        </UDropdownMenu>
        <form
          v-if="!isMobile"
          class="pagination-jump flex items-center gap-1.5 text-muted"
          title="输入页码后按 Enter 跳转"
          @submit.prevent="jump"
        >
          <label :for="jumpId" class="whitespace-nowrap">跳至</label>
          <UInput
            :id="jumpId"
            v-model="jumpPage"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            aria-label="跳转页码"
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
