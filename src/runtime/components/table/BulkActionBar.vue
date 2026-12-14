<script setup lang="ts">
import { computed } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { resourceTableMenuUi } from '#v/constants/table'

const props = defineProps<{
  selected: number
  pageSelected?: number
  total: number
  tableHeight: number
  inFlow: boolean
  loading: boolean
  busy: boolean
  copied: boolean
  exporting: boolean
  canCopy: boolean
  canExport: boolean
  canDelete: boolean
  selectionItems: DropdownMenuItem[][]
  exportItems: DropdownMenuItem[][]
  moreItems: DropdownMenuItem[][]
}>()
const emit = defineEmits<{ copy: [], delete: [], clear: [] }>()
const { text, number } = useLibraryLocale()
const appearance = useTableAppearance()
const menuContent = { align: 'center', side: 'top', sideOffset: 8, collisionPadding: 12 } as const

const currentPageSelected = computed(() => props.pageSelected ?? props.selected)
const hasOtherPageSelections = computed(() => props.selected > currentPageSelected.value)
const selectionLabel = computed(() => {
  if (hasOtherPageSelections.value) {
    return text(
      `已选 ${number(props.selected)} 项（本页 ${number(currentPageSelected.value)}）`,
      `${number(props.selected)} selected (${number(currentPageSelected.value)} on page)`
    )
  }
  if (props.total > 0) {
    return text(`已选 ${number(props.selected)} / ${number(props.total)}`, `${number(props.selected)} / ${number(props.total)} selected`)
  }
  return text(`已选 ${number(props.selected)} 项`, `${number(props.selected)} selected`)
})
</script>

<template>
  <Transition name="bulk-bar">
    <div
      v-if="selected"
      class="pointer-events-none z-30 flex flex-col items-center"
      :class="inFlow ? 'relative px-3 pt-3 pb-3.5' : 'absolute inset-x-3 top-0 bottom-3.5'"
    >
      <!-- The spacer shrinks when the rows and toolbar cannot both fit in the viewport. -->
      <div
        v-if="!inFlow"
        class="min-h-0 shrink"
        :style="{ height: `calc(${tableHeight}px + 0.75rem)` }"
        aria-hidden="true"
      />
      <div
        class="bulk-bar-surface pointer-events-auto grid max-w-full shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1.5 gap-y-1 rounded-xl border border-default bg-default/95 p-1.5 backdrop-blur-md @min-[38rem]:flex"
        role="region"
        :aria-label="text('批量操作栏', 'Bulk action bar')"
      >
        <UDropdownMenu
          :items="selectionItems"
          :size="appearance.size"
          :content="menuContent"
          :ui="{ ...resourceTableMenuUi, item: 'items-center' }"
        >
          <UButton
            :size="appearance.size"
            color="primary"
            variant="soft"
            icon="i-lucide-list-checks"
            trailing-icon="i-lucide-chevron-down"
            class="justify-self-start tabular-nums"
            :disabled="loading"
            :aria-label="`${selectionLabel}，${text('选择操作', 'selection actions')}`"
          >
            <span role="status">{{ selectionLabel }}</span>
          </UButton>
          <template #clear-other-trailing>
            <UBadge
              v-if="hasOtherPageSelections"
              :label="currentPageSelected > 0
                ? text(`移除其余 ${selected - currentPageSelected} 项`, `Drop ${selected - currentPageSelected}`)
                : text(`${selected - currentPageSelected} 项`, `${selected - currentPageSelected}`)"
              color="neutral"
              variant="subtle"
              size="xs"
              class="self-center tabular-nums"
            />
          </template>
          <template #clear-all-trailing>
            <UBadge
              :label="text(`共 ${selected} 项`, `${selected} total`)"
              color="error"
              variant="subtle"
              size="xs"
              class="self-center tabular-nums"
            />
          </template>
        </UDropdownMenu>

        <USeparator orientation="vertical" class="mx-0.5 hidden h-4 @min-[38rem]:block" />

        <div class="col-span-2 row-start-2 flex flex-wrap items-center justify-center gap-0.5 border-t border-default pt-1 @max-[22rem]:[&>button]:px-2 @min-[38rem]:flex-nowrap @min-[38rem]:border-0 @min-[38rem]:pt-0">
          <UButton
            :size="appearance.size"
            color="neutral"
            variant="ghost"
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :label="text('复制', 'Copy')"
            :aria-label="text('复制所选', 'Copy selected')"
            :disabled="loading || !canCopy"
            @click="emit('copy')"
          />
          <UDropdownMenu
            v-if="canExport"
            :items="exportItems"
            :size="appearance.size"
            :content="menuContent"
            :ui="resourceTableMenuUi"
          >
            <UButton
              :size="appearance.size"
              color="neutral"
              variant="ghost"
              icon="i-lucide-download"
              :label="text('导出所选', 'Export selected')"
              :loading="exporting"
              :disabled="loading || busy"
            />
          </UDropdownMenu>
          <UButton
            v-if="canDelete"
            :size="appearance.size"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            :label="text('删除', 'Delete')"
            :aria-label="text('删除所选', 'Delete selected')"
            :disabled="loading || busy"
            @click="emit('delete')"
          />
          <UDropdownMenu
            :items="moreItems"
            :size="appearance.size"
            :content="menuContent"
            :ui="resourceTableMenuUi"
          >
            <UButton
              :size="appearance.size"
              color="neutral"
              variant="ghost"
              icon="i-lucide-ellipsis"
              square
              :aria-label="text('更多批量操作', 'More bulk actions')"
              :disabled="loading"
            />
          </UDropdownMenu>
        </div>

        <USeparator orientation="vertical" class="mx-0.5 hidden h-4 @min-[38rem]:block" />

        <UButton
          :size="appearance.size"
          color="neutral"
          variant="ghost"
          class="col-start-2 row-start-1 justify-self-end"
          :label="text('取消', 'Cancel')"
          :aria-label="text('取消选择', 'Clear selection')"
          :title="text('取消选择 (Esc)', 'Clear selection (Esc)')"
          @click="emit('clear')"
        >
          <template #trailing>
            <UKbd size="sm" variant="subtle">
              Esc
            </UKbd>
          </template>
        </UButton>
        <span class="sr-only" role="status">{{ copied ? text('已复制', 'Copied') : '' }}</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.bulk-bar-surface {
  box-shadow: 0 2px 5px -2px rgb(15 23 42 / 12%), 0 12px 28px -11px rgb(15 23 42 / 25%);
}

:global(.dark .bulk-bar-surface) {
  box-shadow: 0 2px 6px -2px rgb(0 0 0 / 36%), 0 12px 28px -10px rgb(0 0 0 / 65%);
}

.bulk-bar-enter-active {
  transition: opacity 160ms ease-out, transform 180ms cubic-bezier(.2, .75, .25, 1);
}

.bulk-bar-leave-active {
  transition: opacity 120ms ease-in, transform 140ms ease-in;
}

.bulk-bar-enter-from,
.bulk-bar-leave-to {
  transform: translateY(6px);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .bulk-bar-enter-active,
  .bulk-bar-leave-active {
    transition: none;
  }
}
</style>
