<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import { createTable, functionalUpdate, getCoreRowModel } from '@tanstack/table-core'
import type { DropdownMenuItem, TableColumn, TableRow } from '@nuxt/ui'
import type { ResourceCardField, ResourceCardSettings, ResourceCardValue, ResourceCardView } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { computeRangeSelectionIndices } from '#v/utils/tableFilterMeta'
import type { FilterChoice } from '../query/filter/filterConditions'
import ExpansionField from '../expansion/Field.vue'
import CardFieldValue from './CardFieldValue.vue'

const props = defineProps<{
  items: T[]
  columns: TableColumn<T>[]
  fields: ResourceCardField[]
  settings: ResourceCardSettings
  title: string
  loading?: boolean
  preview?: boolean
  selectable?: boolean
  clickToSelect?: boolean
  expandable?: boolean
  hideActions?: boolean
  clickable?: boolean
  rowIdOf: (row: T) => string | number
  rowActions: (row: T) => DropdownMenuItem[][]
  pendingDeleteIds?: ReadonlySet<number>
  filterChoices?: Record<string, FilterChoice[]>
  statusColor?: ResourceCardView['statusColor']
}>()
const selection = defineModel<Record<string, boolean>>('selection', { default: () => ({}) })
const expanded = defineModel<true | Record<string, boolean>>('expanded', { default: () => ({}) })
const emit = defineEmits<{
  select: [event: Event, row: TableRow<T>]
  activate: [event: MouseEvent, row: TableRow<T>]
  contextmenu: [event: MouseEvent, row: TableRow<T>]
}>()
const { text, number } = useLibraryLocale()
const detailsId = useId()
const pointerType = ref('')
const propertyArea = 'grid content-start gap-x-4 gap-y-(--card-field-gap) border-t border-default/70 bg-muted/30 px-(--card-inset) py-(--card-body-y)'
const propertyColumns = 'grid-cols-2 @max-[16rem]:grid-cols-1 @min-[42rem]:grid-cols-3'
const fullWidthFields = computed(() => new Set(props.settings.fullWidthFields))

// Match the table's Row<T> slot contract while the visual table is unmounted.
const model = createTable<T>({
  data: [],
  columns: [],
  state: {},
  onStateChange: () => {},
  renderFallbackValue: null,
  getCoreRowModel: getCoreRowModel(),
  getRowId: row => String(props.rowIdOf(row)),
  getRowCanExpand: () => !!props.expandable,
  enableRowSelection: () => !!props.selectable,
  onRowSelectionChange: (updater) => {
    selection.value = functionalUpdate(updater, selection.value)
  },
  onExpandedChange: (updater) => {
    expanded.value = functionalUpdate(updater, expanded.value)
  },
  autoResetAll: false
})
model.setOptions(options => ({
  ...options,
  state: {
    ...model.initialState,
    get rowSelection() {
      return selection.value
    },
    get expanded() {
      return expanded.value
    }
  }
}))
const rows = shallowRef<TableRow<T>[]>([])
let lastSelectedCardIndex: number | null = null
let pendingShiftSelect = false
watch(() => props.items, () => {
  lastSelectedCardIndex = null
  pendingShiftSelect = false
})
watch([() => props.items, () => props.columns], ([data, columns]) => {
  model.setOptions(options => ({ ...options, data, columns }))
  rows.value = model.getCoreRowModel().rows
}, { immediate: true })

function onCardCheckboxMousedown(event: MouseEvent) {
  pendingShiftSelect = event.shiftKey
  if (event.shiftKey) event.preventDefault()
}

function applyRangeSelection(currentIndex: number, checked: boolean, isShift: boolean) {
  const row = rows.value[currentIndex]
  if (!row) return
  const anchorIndex = lastSelectedCardIndex ?? rows.value.findIndex(item => item.getIsSelected())
  if (isShift && anchorIndex >= 0) {
    const indices = computeRangeSelectionIndices(anchorIndex, currentIndex)
    model.setRowSelection((old) => {
      const next = { ...old }
      for (const idx of indices) {
        const targetRow = rows.value[idx]
        if (!targetRow || !targetRow.getCanSelect()) continue
        next[targetRow.id] = checked
      }
      return checked ? next : Object.fromEntries(Object.entries(next).filter(([, val]) => val))
    })
  } else {
    row.toggleSelected(checked)
  }
  lastSelectedCardIndex = currentIndex
}

function toggleCardSelection(row: TableRow<T>, index: number, value: unknown) {
  const checked = value === true
  applyRangeSelection(index, checked, pendingShiftSelect)
  pendingShiftSelect = false
}

function onCardMousedown(event: MouseEvent) {
  if (!props.preview && props.selectable && props.clickToSelect && event.shiftKey) {
    event.preventDefault()
  }
}

function onCardClick(event: MouseEvent, row: TableRow<T>, index: number) {
  if (props.preview) return
  if (props.selectable && props.clickToSelect && event.shiftKey) {
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('button, a, input, textarea, select, [role="checkbox"], [role="menuitem"], [data-no-row-click]')) return
    applyRangeSelection(index, !row.getIsSelected(), true)
    return
  }
  if (props.selectable && props.clickToSelect) {
    const target = event.target instanceof Element ? event.target : null
    if (!target?.closest('button, a, input, textarea, select, [role="checkbox"], [role="menuitem"], [data-no-row-click]') && !window.getSelection()?.toString()) {
      lastSelectedCardIndex = index
    }
  }
  emit('select', event, row)
}

const fieldsByKey = computed(() => new Map(props.fields.map(field => [field.key, field])))
function fieldValue(row: T, key: string | null): ResourceCardValue | undefined {
  const field = key ? fieldsByKey.value.get(key) : undefined
  if (!field) return
  const value = Object.hasOwn(row, field.key)
    ? row[field.key]
    : field.key.split('.').reduce<unknown>((parent, part) =>
        parent && typeof parent === 'object' && Object.hasOwn(parent, part)
          ? (parent as Record<string, unknown>)[part]
          : undefined, row)
  return { ...field, value }
}

function formatValue(field?: ResourceCardValue): string {
  const value = field?.value
  if (value == null || value === '') return '—'
  const choice = field && props.filterChoices?.[field.key]?.find(choice => choice.value === value)
  if (choice) return choice.label
  if (typeof value === 'number') return number(value)
  if (typeof value === 'boolean') return value ? text('是', 'Yes') : text('否', 'No')
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string' || typeof item === 'number').join(', ') || '—'
  return '—'
}

const cards = computed(() => rows.value.map((row) => {
  const title = formatValue(fieldValue(row.original, props.settings.titleField))
  const status = fieldValue(row.original, props.settings.statusField)
  const statusLabel = formatValue(status)
  return {
    row,
    title: title === '—' ? text('未命名记录', 'Untitled record') : title,
    status,
    badge: status && statusLabel !== '—' ? { label: statusLabel, color: props.statusColor?.(status) ?? 'neutral' } : undefined,
    fields: props.settings.fields.flatMap(key => fieldValue(row.original, key) ?? [])
  }
}))
</script>

<template>
  <ul
    class="resource-card-grid grid"
    :data-preview="preview || undefined"
    :inert="preview && (!!$slots.card || !!$slots['card-field'])"
    :data-density="settings.density"
    :style="{ '--card-columns': preview ? 1 : settings.columns, '--card-gap': `${settings.gap ?? 12}px` }"
    :aria-label="title"
    :aria-busy="loading || undefined"
    role="list"
  >
    <template v-if="loading && !cards.length">
      <li
        v-for="index in 6"
        :key="index"
        class="@container min-w-0 overflow-hidden rounded-lg border border-default bg-default"
        aria-hidden="true"
      >
        <div class="flex items-center gap-2 px-(--card-inset) py-(--card-header-y)">
          <USkeleton v-if="selectable" class="size-4 shrink-0" />
          <div class="flex min-h-7 flex-1 items-center pointer-coarse:min-h-11">
            <USkeleton class="h-4 w-1/3" />
          </div>
        </div>
        <div v-if="settings.fields.length" :class="[propertyArea, settings.fields.length === 1 ? 'grid-cols-1' : propertyColumns]">
          <div
            v-for="field in settings.fields.slice(0, 6)"
            :key="field"
            class="space-y-1.5"
            :class="fullWidthFields.has(field) && 'col-span-full'"
          >
            <USkeleton class="h-3 w-10" />
            <USkeleton class="h-4 w-3/4" />
          </div>
        </div>
      </li>
    </template>
    <li
      v-for="(card, index) in cards"
      :key="card.row.id"
      data-resource-card
      class="@container flex min-w-0 flex-col rounded-lg border transition-[background-color,border-color,box-shadow] duration-200 ease-out"
      :class="pendingDeleteIds?.has(Number(card.row.id))
        ? 'border-error/45 bg-error/6'
        : card.row.getIsSelected()
          ? 'border-primary/50 bg-primary/5'
          : 'border-default bg-default has-[[data-card-row]:focus-visible]:border-primary has-[[data-card-row]:focus-visible]:ring-2 has-[[data-card-row]:focus-visible]:ring-primary/25'"
    >
      <div
        data-card-row
        class="flex flex-1 flex-col rounded-[inherit] focus:outline-none focus-visible:outline-none"
        :class="clickable && 'cursor-pointer'"
        :tabindex="clickable ? 0 : undefined"
        @pointerdown="pointerType = $event.pointerType"
        @mousedown="onCardMousedown"
        @click="onCardClick($event, card.row, index)"
        @keydown.enter.self.prevent="!preview && emit('select', $event, card.row)"
        @keydown.space.self.prevent="!preview && emit('select', $event, card.row)"
        @dblclick="!preview && pointerType !== 'touch' && emit('activate', $event, card.row)"
        @contextmenu="!preview && emit('contextmenu', $event, card.row)"
      >
        <div class="flex min-w-0 items-start gap-2 px-(--card-inset) py-(--card-header-y)">
          <UCheckbox
            v-if="selectable"
            class="shrink-0"
            :ui="{ container: 'h-7 pointer-coarse:h-11' }"
            :model-value="card.row.getIsSelected()"
            :aria-label="text(`选择 ${card.title}`, `Select ${card.title}`)"
            @mousedown="onCardCheckboxMousedown"
            @update:model-value="toggleCardSelection(card.row, index, $event)"
          />
          <div v-if="$slots.card" class="min-w-0 flex-1">
            <slot
              name="card"
              :row="card.row"
              :title="card.title"
              :status="card.status"
              :fields="card.fields"
            />
          </div>
          <div v-else class="flex min-h-7 min-w-0 flex-1 items-center gap-2 pointer-coarse:min-h-11">
            <p class="min-w-0 truncate text-sm leading-7 font-semibold text-highlighted pointer-coarse:leading-11" :title="card.title">
              {{ card.title }}
            </p>
            <UBadge
              v-if="card.badge"
              :color="card.badge.color"
              variant="subtle"
              size="sm"
              class="max-w-[45%]"
            >
              <span v-if="card.badge.color !== 'neutral'" aria-hidden="true" class="size-1.5 shrink-0 rounded-full bg-current" />
              <span class="truncate text-default">{{ card.badge.label }}</span>
            </UBadge>
          </div>
          <div v-if="!preview" class="-me-1 flex shrink-0 items-center gap-0.5">
            <UButton
              v-if="expandable"
              :label="text('详情', 'Details')"
              :trailing-icon="card.row.getIsExpanded() ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              :aria-expanded="card.row.getIsExpanded()"
              :aria-controls="card.row.getIsExpanded() ? `${detailsId}-${index}` : undefined"
              :aria-label="card.row.getIsExpanded() ? text('收起详情', 'Collapse details') : text('展开详情', 'Expand details')"
              :color="card.row.getIsExpanded() ? 'primary' : 'neutral'"
              :variant="card.row.getIsExpanded() ? 'soft' : 'ghost'"
              size="xs"
              class="min-h-7 min-w-7 justify-center gap-0 @min-[20rem]:gap-1 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              :ui="{ label: 'sr-only @min-[20rem]:not-sr-only' }"
              @click.stop="card.row.toggleExpanded()"
            />
            <UDropdownMenu
              v-if="!hideActions && rowActions(card.row.original).length"
              :items="rowActions(card.row.original)"
              size="sm"
              :content="{ align: 'end' }"
            >
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                class="min-h-7 min-w-7 justify-center pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                :aria-label="text('行操作', 'Row actions')"
              />
            </UDropdownMenu>
          </div>
        </div>
        <dl
          v-if="!$slots.card && card.fields.length"
          class="flex-1"
          :class="[
            propertyArea,
            card.fields.length === 1 ? 'grid-cols-1' : propertyColumns,
            !(expandable && card.row.getIsExpanded()) && 'rounded-b-[inherit]'
          ]"
        >
          <ExpansionField
            v-for="field in card.fields"
            :key="field.key"
            :label="field.label"
            :class="fullWidthFields.has(field.key) && 'col-span-full'"
            definition
          >
            <template #value>
              <CardFieldValue :field="field" :formatted="formatValue(field)" :copyable="!preview">
                <template v-if="$slots['card-field']" #default>
                  <slot
                    name="card-field"
                    :row="card.row"
                    :field="field"
                    :value="field.value"
                  />
                </template>
              </CardFieldValue>
            </template>
          </ExpansionField>
        </dl>
      </div>
      <div
        v-if="expandable && card.row.getIsExpanded()"
        :id="`${detailsId}-${index}`"
        data-expand-row
        class="min-w-0 rounded-b-[inherit] border-t border-default bg-muted/30 px-(--card-inset) py-(--card-body-y)"
      >
        <slot name="expanded" :row="card.row" />
      </div>
    </li>
  </ul>
</template>

<style scoped>
.resource-card-grid {
  --card-inset: calc(var(--spacing) * 4);
  --card-header-y: calc(var(--spacing) * 2.5);
  --card-body-y: calc(var(--spacing) * 3);
  --card-field-gap: calc(var(--spacing) * 2.5);
  --card-track-width: calc((100% + var(--card-gap)) / var(--card-columns) - var(--card-gap));
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(17.5rem, var(--card-track-width))), 1fr));
  gap: var(--card-gap);
  padding: var(--card-gap);
}
.resource-card-grid[data-density="compact"] {
  --card-inset: calc(var(--spacing) * 3);
  --card-header-y: calc(var(--spacing) * 1.5);
  --card-body-y: calc(var(--spacing) * 2);
  --card-field-gap: calc(var(--spacing) * 1.5);
}
.resource-card-grid[data-density="comfortable"] {
  --card-inset: calc(var(--spacing) * 5);
  --card-header-y: calc(var(--spacing) * 3.5);
  --card-body-y: calc(var(--spacing) * 4);
  --card-field-gap: calc(var(--spacing) * 3.5);
}
.resource-card-grid:has(> li > [data-expand-row]) {
  align-items: start;
}
.resource-card-grid[data-preview] {
  padding: 0;
}
</style>
