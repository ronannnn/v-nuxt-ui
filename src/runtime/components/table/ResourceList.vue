<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { createReusableTemplate, useDebounceFn } from '@vueuse/core'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { QueryMetadata, ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { useResourceQuery } from '#v/infra/useResourceQuery'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useResourceTableFilters } from '#v/composables/table/useResourceTableFilters'
import { queryFieldIcon } from '#v/constants/table'
import { hasFilterField } from '#v/utils/tableFilterMeta'
import { filterFieldItems, initialFilterCondition, type FilterChoice } from './query/filter/filterConditions'
import ActiveFilterBar from './query/ActiveFilterBar.vue'
import FilterGroup from './query/filter/FilterGroup.vue'
import QueryAdd from './query/QueryAdd.vue'
import QueryPanel from './query/QueryPanel.vue'
import SortEditor from './query/sort/Editor.vue'
import TablePagination from './pagination/Pagination.vue'
import ScrollArea from '#v/components/common/ScrollArea.vue'

const props = withDefaults(defineProps<{
  source: QuerySource<T>
  settingsKey: string
  rowKey?: string
  title?: string
  icon?: string
  step?: string | number
  searchFields?: string[]
  fieldLabels?: Record<string, string>
  filterChoices?: Record<string, FilterChoice[]>
  columns?: 1 | 2 | 3 | 4
  defaultPageSize?: number
  pageSizeOptions?: number[]
  paginationMode?: 'offset' | 'cursor'
  compactPagination?: boolean
  iconOnlyControls?: boolean
  selectable?: boolean
  autoSelectFirst?: boolean
  fill?: boolean
  hideSearch?: boolean
  hideFilter?: boolean
  hideSort?: boolean
  hidePagination?: boolean
  hidePaginationWhenSinglePage?: boolean
  placeholder?: string
  emptyTitle?: string
  emptyDescription?: string
  surfaceClass?: string
  headerClass?: string
  footerClass?: string
  listClass?: string
  cardClass?: string
}>(), {
  rowKey: 'id',
  columns: 1,
  defaultPageSize: 20,
  pageSizeOptions: () => [10, 20, 50],
  compactPagination: false,
  iconOnlyControls: true,
  selectable: true,
  autoSelectFirst: false,
  fill: true,
  hideSearch: false,
  hideFilter: false,
  hideSort: false,
  hidePagination: false,
  hidePaginationWhenSinglePage: false
})

const modelValue = defineModel<string | number | undefined>('modelValue')

const emit = defineEmits<{
  select: [item: T]
  loaded: [payload: { items: T[], total?: number, permission?: ResourcePermission }]
}>()

defineSlots<{
  'header'?: () => unknown
  'title'?: () => unknown
  'subheader'?: () => unknown
  'toolbar-start'?: () => unknown
  'toolbar-actions'?: () => unknown
  'toolbar-end'?: () => unknown
  'item'?: (props: { item: T, active: boolean, index: number }) => unknown
  'card'?: (props: { item: T, active: boolean, index: number, select: () => void, onKeydown: (event: KeyboardEvent) => void }) => unknown
  'empty'?: () => unknown
}>()

const { text } = useLibraryLocale()

const state = useResourceQuery<T>(
  () => props.source,
  props.paginationMode === 'cursor'
    ? { page: { mode: 'cursor', size: props.defaultPageSize }, includeTotal: false }
    : { page: { mode: 'offset', number: 1, size: props.defaultPageSize } }
)

const {
  items,
  total,
  pageInfo,
  loading,
  error,
  metadata,
  permission,
  paginationMode: activePaginationMode,
  page,
  size: pageSize,
  cursorStack,
  filter,
  sort,
  resetCursor,
  nextCursorPage,
  prevCursorPage,
  refresh
} = state

const showPagination = computed(() => {
  if (props.hidePagination) return false
  if (!props.hidePaginationWhenSinglePage) return true
  if (activePaginationMode.value === 'cursor') {
    return cursorStack.value.length > 0 || Boolean(pageInfo.value?.hasMore)
  }
  return (total.value ?? items.value.length) > pageSize.value
})

const filterLabels = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  for (const f of metadata.value?.fields ?? []) {
    map[f.key] = props.fieldLabels?.[f.key] ?? f.key
  }
  return { ...map, ...props.fieldLabels }
})

const filterMetadata = computed<QueryMetadata | undefined>(() => metadata.value)

const eligibleSearchFields = computed(() => {
  const fields = props.searchFields ?? []
  if (!metadata.value) return fields
  const filterable = new Set(metadata.value.fields.filter(f => f.filterable).map(f => f.key))
  return fields.filter(f => filterable.has(f))
})

const tableFilters = useResourceTableFilters<T>({
  settingsKey: () => props.settingsKey,
  fields: () => filterMetadata.value?.fields,
  searchFields: () => eligibleSearchFields.value,
  fieldLabels: () => filterLabels.value,
  fieldChoices: () => props.filterChoices,
  searchLabel: () => text('关键词', 'Keyword'),
  filter
})

const {
  rules,
  ruleLogic,
  filterWidth,
  activeFilterCount,
  draftFilterCount,
  isDraftDirty,
  activeFilterChips,
  activeRuleLogic,
  resetFilterDraft,
  applyFilterDraft,
  setQuickSearch,
  removeActiveFilterChip
} = tableFilters

const searchInput = ref('')
const filterOpen = ref(false)
const filterPickerOpen = ref(false)
const sortOpen = ref(false)
const [DefineFilterTrigger, ReuseFilterTrigger] = createReusableTemplate()
const pendingFilterFocus = ref<{ field: string, mode?: 'focus' | 'highlight' } | 'group'>()
const filterGroup = useTemplateRef('filterGroup')
const sortBody = ref<{ highlightField?: (field: string) => boolean }>()

function consumePendingFilterFocus() {
  const target = pendingFilterFocus.value
  if (!target || !filterGroup.value) return
  pendingFilterFocus.value = undefined
  if (target === 'group') filterGroup.value.startGroup()
  else if (target.mode === 'highlight') filterGroup.value.highlightField(target.field)
  else filterGroup.value.focusField(target.field)
}

function onFilterAutoFocus() {
  consumePendingFilterFocus()
}

watch([filterOpen, filterGroup], ([open, group]) => {
  if (open && group && pendingFilterFocus.value) consumePendingFilterFocus()
}, { flush: 'post' })

const filterableFields = computed(() =>
  (filterMetadata.value?.fields ?? []).filter(f => f.filterable)
)

const sortableFields = computed(() =>
  (filterMetadata.value?.fields ?? [])
    .filter(f => f.sortable)
    .map(f => ({
      label: filterLabels.value[f.key] ?? f.key,
      value: f.key,
      icon: queryFieldIcon(f)
    }))
)

const hasFilterMetadata = computed(() => filterableFields.value.length > 0)
const hasDraftFilter = computed(() => draftFilterCount.value > 0)
const clearsActiveFilter = computed(() => !rules.value.length && !hasDraftFilter.value && activeFilterCount.value > 0)
const canApplyFilter = computed(() => hasDraftFilter.value || clearsActiveFilter.value)
const showFilterEditor = computed(() => filterOpen.value || rules.value.length > 0 || activeFilterCount.value > 0)

function refreshFirstPage() {
  if (activePaginationMode.value === 'cursor') {
    resetCursor()
    return refresh()
  }
  if (page.value !== 1) {
    page.value = 1
    return Promise.resolve()
  }
  return refresh()
}

const debouncedSearch = useDebounceFn((value: string) => {
  if (setQuickSearch(value)) {
    void refreshFirstPage()
  }
}, 240)

let resetting = false

watch(searchInput, (value) => {
  if (resetting) return
  void debouncedSearch(value)
})

function clearSearch() {
  searchInput.value = ''
  if (setQuickSearch('')) {
    void refreshFirstPage()
  }
}

function applyFiltersOnEnter(event: KeyboardEvent) {
  if (canApplyFilter.value && !event.isComposing && !event.defaultPrevented && event.target instanceof HTMLInputElement && event.target.hasAttribute('data-filter-value')) {
    applyFilters()
  }
}

function applyFilters() {
  applyFilterDraft()
  filterOpen.value = false
  void refreshFirstPage()
}

function clearFilters() {
  searchInput.value = ''
  resetFilterDraft()
  applyFilterDraft()
  filterOpen.value = false
  void refreshFirstPage()
}

function openFilterField(key: string) {
  const existsInDraft = hasFilterField(rules.value, key)
  const field = filterableFields.value.find(item => item.key === key)
  if (!existsInDraft && !field) return
  if (!existsInDraft && field) {
    const hasChoices = !!props.filterChoices?.[key]?.length || field.type === 'boolean'
    rules.value = [...rules.value, initialFilterCondition(field, hasChoices)]
  }
  const mode = existsInDraft ? 'highlight' as const : 'focus' as const
  if (filterOpen.value) {
    void nextTick(() => {
      if (mode === 'highlight') filterGroup.value?.highlightField(key)
      else filterGroup.value?.focusField(key)
    })
  } else {
    pendingFilterFocus.value = { field: key, mode }
    filterOpen.value = true
  }
  filterPickerOpen.value = false
  sortOpen.value = false
}

const initialFilterItems = computed<DropdownMenuItem[]>(() => {
  const fields = filterFieldItems(filterableFields.value, filterLabels.value, props.filterChoices)
  if (!fields.length) return [{ label: text('没有可查询的字段', 'No filterable fields'), disabled: true }]
  return fields.map(field => ({
    ...field,
    onSelect: (event: Event) => {
      event.preventDefault()
      openFilterField(field.value)
    }
  }))
})

function openFilterPanelFromMenu(event: Event) {
  event.preventDefault()
  filterOpen.value = true
  filterPickerOpen.value = false
  sortOpen.value = false
}

function openNewFilterGroup(event: Event) {
  pendingFilterFocus.value = 'group'
  openFilterPanelFromMenu(event)
}

const filterMenuActions = computed(() => [
  ...(filterableFields.value.length
    ? [{
        label: text('添加条件组', 'Add condition group'),
        icon: 'i-lucide-copy-plus',
        onSelect: openNewFilterGroup
      }]
    : [])
])

function editActiveFilter(chip: { field?: string, kind?: string }) {
  if (chip.kind === 'search') return
  if (chip.field) {
    openFilterField(chip.field)
    return
  }
  filterOpen.value = true
}

function openSortField(field: string) {
  sortOpen.value = true
  void sortBody.value?.highlightField?.(field)
}

function updatePageSize(nextSize: number) {
  pageSize.value = nextSize
  if (activePaginationMode.value === 'cursor') {
    resetCursor()
    void refresh()
    return
  }
  if (page.value !== 1) page.value = 1
  else void refresh()
}

function onPrevCursor() {
  if (prevCursorPage()) void refresh()
}

function onNextCursor() {
  if (nextCursorPage()) void refresh()
}

watch([page, sort], () => {
  if (resetting) return
  void refresh()
})

watch([() => props.source, () => props.settingsKey], () => {
  resetting = true
  filterOpen.value = false
  filterPickerOpen.value = false
  sortOpen.value = false
  if (searchInput.value !== '') searchInput.value = ''
  resetFilterDraft()
  applyFilterDraft()
  if (sort.value.length > 0) sort.value = []
  resetCursor()
  if (page.value !== 1) page.value = 1
  void refresh(true)
  void nextTick(() => {
    resetting = false
  })
})

onMounted(() => {
  void refresh(true)
})

function keyOf(item: T): string | number {
  return item[props.rowKey] as string | number
}

function selectItem(item: T) {
  if (!props.selectable) return
  modelValue.value = keyOf(item)
  emit('select', item)
}

watch(items, (list) => {
  emit('loaded', { items: list, total: total.value, permission: permission.value })
  if (!props.selectable || !props.autoSelectFirst || !list.length) return
  const hasMatch = modelValue.value !== undefined && list.some(item => keyOf(item) === modelValue.value)
  if (!hasMatch) {
    selectItem(list[0]!)
  }
})

function onCardKeydown(event: KeyboardEvent, index: number) {
  if (!props.selectable || !items.value.length) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
    event.preventDefault()
    const next = items.value[Math.min(items.value.length - 1, index + 1)]
    if (next) selectItem(next)
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
    event.preventDefault()
    const prev = items.value[Math.max(0, index - 1)]
    if (prev) selectItem(prev)
  }
}

const gridColumnsClass = computed(() => ({
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
}[props.columns]))

defineExpose({
  refresh,
  clearFilters,
  items,
  total,
  loading,
  page,
  pageSize
})
</script>

<template>
  <section
    class="flex min-w-0 flex-col overflow-hidden"
    :class="[surfaceClass || 'bg-default', fill && 'min-h-0 flex-1']"
  >
    <slot name="header" />

    <div
      v-if="title || $slots.title || (!hideSearch && eligibleSearchFields.length) || (!hideFilter && hasFilterMetadata) || (!hideSort && sortableFields.length) || $slots['toolbar-actions'] || $slots['toolbar-end']"
      class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3"
      :class="headerClass"
    >
      <UInput
        v-if="!hideSearch && eligibleSearchFields.length"
        v-model="searchInput"
        variant="soft"
        size="sm"
        icon="i-lucide-search"
        class="min-w-0 flex-1"
        :placeholder="placeholder ?? text('搜索...', 'Search...')"
      >
        <template v-if="searchInput" #trailing>
          <UButton
            color="neutral"
            variant="link"
            size="xs"
            icon="i-lucide-x"
            :aria-label="text('清空搜索', 'Clear search')"
            @click="clearSearch"
          />
        </template>
      </UInput>

      <div
        v-else-if="title || $slots.title"
        class="flex min-w-0 flex-1 items-center gap-2"
      >
        <slot name="title">
          <span
            v-if="step !== undefined"
            class="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-semibold tabular-nums text-primary"
          >
            {{ step }}
          </span>
          <UIcon
            v-if="icon"
            :name="icon"
            class="size-3.5 shrink-0 text-muted"
          />
          <span
            v-if="title"
            class="truncate text-sm font-semibold text-highlighted"
          >
            {{ title }}
          </span>
        </slot>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <slot name="toolbar-actions" />

        <DefineFilterTrigger>
          <UButton
            size="xs"
            :square="iconOnlyControls && !activeFilterCount"
            :color="activeFilterCount ? 'primary' : 'neutral'"
            :variant="activeFilterCount ? 'soft' : 'ghost'"
            icon="i-lucide-list-filter"
            :label="iconOnlyControls ? undefined : text('筛选', 'Filter')"
            :title="text('筛选条件', 'Filters')"
            :aria-label="text('筛选条件', 'Filters')"
          >
            <span
              v-if="activeFilterCount"
              class="text-[11px] font-semibold tabular-nums"
            >
              {{ activeFilterCount }}
            </span>
          </UButton>
        </DefineFilterTrigger>

        <template v-if="!hideFilter && hasFilterMetadata && filterMetadata">
          <QueryAdd
            v-if="!showFilterEditor"
            v-model:open="filterPickerOpen"
            :items="initialFilterItems"
            :footer-actions="filterMenuActions"
            :modal="false"
            :content="{ align: 'end', onCloseAutoFocus: undefined }"
            @update:open="value => { if (value) sortOpen = false }"
          >
            <ReuseFilterTrigger />
          </QueryAdd>

          <QueryPanel
            v-else
            v-model:open="filterOpen"
            :title="text('查询', 'Filters')"
            :close-label="text('关闭查询', 'Close filters')"
            :apply-label="clearsActiveFilter ? text('清除查询', 'Clear filters') : text('查询', 'Apply filters')"
            :apply-icon="clearsActiveFilter ? undefined : 'i-lucide-search'"
            :width="filterWidth"
            :loading="loading"
            :dirty="isDraftDirty"
            show-apply-shortcut
            :clear-disabled="!rules.length && !hasDraftFilter"
            :apply-disabled="!canApplyFilter || !isDraftDirty"
            :empty-state="!rules.length && !hasDraftFilter ? {
              icon: 'i-lucide-list-filter',
              title: text('暂无查询条件', 'No filter rules'),
              description: clearsActiveFilter
                ? text('清除查询后将显示全部记录。', 'Clear the applied filters to see all records.')
                : undefined
            } : undefined"
            @focus="onFilterAutoFocus"
            @apply="applyFilters"
            @clear="resetFilterDraft"
            @update:open="value => { if (value) sortOpen = false }"
          >
            <template #trigger>
              <ReuseFilterTrigger />
            </template>
            <template #default="{ addTarget }">
              <FilterGroup
                ref="filterGroup"
                v-model="rules"
                v-model:logic="ruleLogic"
                :metadata="filterMetadata"
                :field-labels="filterLabels"
                :field-choices="filterChoices"
                :add-target="addTarget"
                :disabled="loading"
                @keydown.enter="applyFiltersOnEnter"
              />
            </template>
          </QueryPanel>
        </template>

        <SortEditor
          v-if="!hideSort && sortableFields.length"
          ref="sortBody"
          v-model="sort"
          v-model:open="sortOpen"
          :fields="sortableFields"
          :loading="loading"
          :icon-only="iconOnlyControls"
          size="xs"
          @update:open="value => { if (value) { filterOpen = false; filterPickerOpen = false } }"
        />

        <slot name="toolbar-end" />
      </div>
    </div>

    <slot name="subheader" />

    <div
      v-if="$slots['toolbar-start']"
      class="shrink-0 border-b border-default bg-muted/10 px-3 py-2"
    >
      <slot name="toolbar-start" />
    </div>

    <ActiveFilterBar
      :rule-logic="activeRuleLogic"
      :chips="activeFilterChips"
      :sort="sort"
      :field-labels="filterLabels"
      :disabled="loading"
      padding-class="px-3"
      @remove-chip="chip => { if (removeActiveFilterChip(chip)) { void refreshFirstPage() } }"
      @edit-filter="editActiveFilter"
      @remove-sort="field => { sort = sort.filter(item => item.field !== field); void refreshFirstPage() }"
      @edit-sort="openSortField"
      @clear-all="() => { sort = []; clearFilters() }"
    />

    <div
      v-if="error"
      class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center"
      :class="showPagination && 'border-b border-default'"
      role="alert"
    >
      <UIcon name="i-lucide-circle-alert" class="size-6 text-error" />
      <p class="text-xs text-muted">
        {{ error.message }}
      </p>
      <UButton
        size="xs"
        color="neutral"
        variant="outline"
        :label="text('重试', 'Retry')"
        @click="refresh(true)"
      />
    </div>

    <ScrollArea
      v-else
      class="min-h-0 flex-1"
      :class="showPagination && 'border-b border-default'"
      :enable-horizontal="false"
    >
      <div
        v-if="loading && !items.length"
        class="grid"
        :class="[gridColumnsClass, listClass || 'gap-2 p-3']"
      >
        <div
          v-for="idx in 4"
          :key="idx"
          class="space-y-2 rounded-lg border border-default p-3"
        >
          <USkeleton class="h-4 w-2/3" />
          <USkeleton class="h-3 w-1/2" />
        </div>
      </div>

      <div
        v-else-if="!items.length"
        class="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center"
      >
        <slot name="empty">
          <UIcon
            :name="activeFilterCount ? 'i-lucide-search-x' : 'i-lucide-inbox'"
            class="size-7 text-dimmed"
          />
          <div class="text-xs font-medium text-highlighted">
            {{ activeFilterCount ? text('没有匹配的记录', 'No matching records') : (emptyTitle ?? text('暂无数据', 'No data yet')) }}
          </div>
          <p
            v-if="emptyDescription && !activeFilterCount"
            class="text-xs text-muted"
          >
            {{ emptyDescription }}
          </p>
          <UButton
            v-if="activeFilterCount"
            size="xs"
            color="neutral"
            variant="outline"
            :label="text('清除查询', 'Clear filters')"
            @click="clearFilters"
          />
        </slot>
      </div>

      <ul
        v-else
        role="list"
        class="grid"
        :class="[gridColumnsClass, listClass || 'gap-2 p-3']"
      >
        <li
          v-for="(item, index) in items"
          :key="String(keyOf(item))"
          class="min-w-0"
        >
          <slot
            v-if="$slots.card"
            name="card"
            :item="item"
            :active="selectable && modelValue === keyOf(item)"
            :index="index"
            :select="() => selectItem(item)"
            :on-keydown="(event: KeyboardEvent) => onCardKeydown(event, index)"
          />
          <div
            v-else
            :tabindex="selectable ? 0 : undefined"
            class="rounded-lg border p-3 transition-colors focus-visible:outline-2 focus-visible:outline-primary"
            :class="[
              selectable && 'cursor-pointer',
              selectable && modelValue === keyOf(item)
                ? 'border-primary/50 bg-primary/5'
                : 'border-default bg-default hover:border-accented hover:bg-muted/20',
              cardClass
            ]"
            @click="selectItem(item)"
            @keydown="onCardKeydown($event, index)"
          >
            <slot
              name="item"
              :item="item"
              :active="selectable && modelValue === keyOf(item)"
              :index="index"
            >
              <div class="truncate text-sm font-medium text-highlighted">
                {{ item.name ?? item.label ?? item.title ?? `#${keyOf(item)}` }}
              </div>
              <div
                v-if="item.description || item.subtitle || item.code"
                class="mt-0.5 truncate text-xs text-muted"
              >
                {{ item.description ?? item.subtitle ?? item.code }}
              </div>
            </slot>
          </div>
        </li>
      </ul>
    </ScrollArea>

    <TablePagination
      v-if="showPagination"
      size="xs"
      :compact="compactPagination"
      :data="items"
      :page-num="page"
      :page-size="pageSize"
      :total="total ?? 0"
      :fetching="loading"
      :filtered="activeFilterCount > 0"
      :mode="activePaginationMode"
      :has-prev-cursor="cursorStack.length > 0"
      :has-next-cursor="Boolean(pageInfo?.hasMore && pageInfo?.nextCursor)"
      :on-prev-cursor="onPrevCursor"
      :on-next-cursor="onNextCursor"
      :on-update-page="value => { page = value }"
      :page-size-options="pageSizeOptions"
      :on-update-page-size="updatePageSize"
      :class="['shrink-0 bg-default', footerClass]"
    />
  </section>
</template>
