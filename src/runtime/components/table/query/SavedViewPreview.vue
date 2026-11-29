<script setup lang="ts">
import { computed } from 'vue'
import type { ResourceCardSettings } from '#v/types'
import { resourceCardDensities } from '#v/constants/table'
import { tableSpacingOptions } from '#v/constants/tableSizes'
import type { Filter, Sort } from '#v/infra/contracts'
import type { ColumnPreferences } from '#v/composables/table/useResourceColumnSettings'
import type { TableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import type { ResourceFilterSnapshot } from '#v/composables/table/useResourceTableFilters'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { formatFilterChipValue } from '#v/utils/tableFilterMeta'
import { filterOperatorLabels, type FilterChoice } from './filter/filterConditions'

const props = defineProps<{
  filters: ResourceFilterSnapshot
  sort: Sort[]
  displayLayout?: string
  cardSettings?: ResourceCardSettings
  displaySettings?: TableDisplaySettings
  columns?: ColumnPreferences
  columnLabels: { key: string, label: string }[]
  widths: Record<string, number>
  fieldLabels: Record<string, string>
  filterChoices?: Record<string, FilterChoice[]>
}>()
const { text } = useLibraryLocale()
const andLabel = computed(() => text('且', 'AND'))
const orLabel = computed(() => text('或', 'OR'))

function describeRule(rule: Filter): string {
  if ('and' in rule) return `(${rule.and.map(describeRule).join(` ${andLabel.value} `)})`
  if ('or' in rule) return `(${rule.or.map(describeRule).join(` ${orLabel.value} `)})`
  if ('not' in rule) return `${text('不满足', 'NOT')} (${describeRule(rule.not)})`
  if ('relation' in rule) {
    const name = props.fieldLabels[rule.relation] ?? rule.relation
    if ('some' in rule) return `${name} ${text('有匹配项', 'has matches')} (${describeRule(rule.some)})`
    if ('none' in rule) return `${name} ${text('无匹配项', 'has no matches')} (${describeRule(rule.none)})`
    return `${name} ${rule.exists ? text('存在', 'exists') : text('不存在', 'does not exist')}`
  }
  const choices = props.filterChoices?.[rule.field]?.map(choice => [JSON.stringify(choice.value), choice.label] as const)
  const label = props.fieldLabels[rule.field] ?? rule.field
  const operator = filterOperatorLabels[rule.op]
  const value = formatFilterChipValue(rule.op, rule.value, {
    yes: text('是', 'Yes'),
    no: text('否', 'No')
  }, choices && new Map(choices), Infinity)
  return [label, operator ? text(...operator) : rule.op, value].filter(Boolean).join(' ')
}

const filterTags = computed(() => {
  const { search, quickRules, rules, logic } = props.filters
  const connector = logic === 'or' ? orLabel.value : andLabel.value
  const advanced = rules.map(describeRule).join(` ${connector} `)
  return [
    ...(search ? [{ kind: text('关键词', 'Keyword'), text: search }] : []),
    ...quickRules.map(rule => ({ kind: text('快捷', 'Quick'), text: describeRule(rule) })),
    ...(advanced ? [{ kind: text('条件', 'Rules'), text: advanced }] : [])
  ]
})

const layout = computed(() => {
  if (!props.columns) return []
  const { order, visibility, pinning, sizing } = props.columns
  const byKey = new Map(props.columnLabels.map(column => [column.key, column.label]))
  const keys = [...new Set([...order, ...byKey.keys()])].filter(key => byKey.has(key))
  const pinned = new Set([...pinning.left, ...pinning.right])
  return [...pinning.left, ...keys.filter(key => !pinned.has(key)), ...pinning.right].map(key => ({
    key,
    label: byKey.get(key) ?? key,
    hidden: visibility[key] === false,
    pin: pinning.left.includes(key) ? text('左固定', 'Pinned left') : pinning.right.includes(key) ? text('右固定', 'Pinned right') : '',
    width: sizing[key] ?? props.widths[key],
    defaultWidth: !Object.hasOwn(sizing, key)
  }))
})
const visibleCount = computed(() => layout.value.filter(column => !column.hidden).length)
const fullWidthCardLabels = computed(() => props.cardSettings?.fields
  .filter(key => props.cardSettings?.fullWidthFields?.includes(key))
  .map(key => props.fieldLabels[key] ?? key) ?? [])
const cardDensityLabel = computed(() => {
  const label = resourceCardDensities.find(({ value }) => value === props.cardSettings?.density)?.label
  return label && text(label[0], label[1])
})
const cardSummary = computed(() => {
  if (!props.cardSettings) return ''
  return [
    props.cardSettings.columns ? text(`每行 ${props.cardSettings.columns} 栏`, `${props.cardSettings.columns} cols`) : undefined,
    props.cardSettings.gap ? text(`间距 ${props.cardSettings.gap}px`, `${props.cardSettings.gap}px gap`) : undefined,
    cardDensityLabel.value ? text(`${cardDensityLabel.value}密度`, cardDensityLabel.value) : undefined,
    props.cardSettings.titleField ? text(`标题「${props.fieldLabels[props.cardSettings.titleField] ?? props.cardSettings.titleField}」`, `Title: ${props.fieldLabels[props.cardSettings.titleField] ?? props.cardSettings.titleField}`) : undefined,
    props.cardSettings.statusField ? text(`状态「${props.fieldLabels[props.cardSettings.statusField] ?? props.cardSettings.statusField}」`, `Status: ${props.fieldLabels[props.cardSettings.statusField] ?? props.cardSettings.statusField}`) : undefined
  ].filter(Boolean).join(' · ')
})
const sizeTagLabels = [
  ['特小', 'XS'],
  ['小', 'SM'],
  ['中', 'MD'],
  ['大', 'LG']
] as const
const tableAppearanceTags = computed(() => {
  const ds = props.displaySettings
  if (!ds) return []
  const rowIdx = tableSpacingOptions.rowHeight.indexOf(ds.rowHeight as typeof tableSpacingOptions.rowHeight[number])
  const headerIdx = tableSpacingOptions.headerHeight.indexOf(ds.headerHeight as typeof tableSpacingOptions.headerHeight[number])
  return [
    rowIdx >= 0 ? text(`行高 ${sizeTagLabels[rowIdx]![0]}`, `Row ${sizeTagLabels[rowIdx]![1]}`) : `${ds.rowHeight}px`,
    headerIdx >= 0 ? text(`表头 ${sizeTagLabels[headerIdx]![0]}`, `Header ${sizeTagLabels[headerIdx]![1]}`) : `${ds.headerHeight}px`,
    ...(ds.striped ? [text('斑马纹', 'Striped')] : []),
    ...(ds.verticalLines ? [text('列分隔线', 'Column lines')] : []),
    ...(ds.wrap ? [text('自动换行', 'Wrap text')] : []),
    ...(!ds.rowLines ? [text('隐藏行线', 'No row lines')] : []),
    ...(!ds.sticky ? [text('表头不固定', 'Unsticky header')] : [])
  ]
})
</script>

<template>
  <div
    class="divide-y divide-default/80 text-xs"
    role="region"
    :aria-label="text('视图内容', 'View preview')"
  >
    <section class="pb-3.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 font-medium text-highlighted">
          <UIcon name="i-lucide-list-filter" class="size-3.5 text-muted" />
          <h4>{{ text('筛选', 'Filters') }}</h4>
        </div>
        <span class="text-[11px] tabular-nums text-dimmed">
          {{ filterTags.length ? text(`${filterTags.length} 项`, `${filterTags.length} active`) : text('无', 'None') }}
        </span>
      </div>
      <div v-if="filterTags.length" class="mt-2 flex flex-wrap gap-1.5">
        <span
          v-for="(item, index) in filterTags"
          :key="index"
          class="inline-flex max-w-full items-baseline gap-1.5 rounded-md bg-elevated px-2 py-1 text-xs"
        >
          <span class="shrink-0 text-[11px] font-medium text-dimmed">{{ item.kind }}</span>
          <span class="min-w-0 wrap-anywhere text-default">{{ item.text }}</span>
        </span>
      </div>
      <p v-else class="mt-1.5 text-xs text-muted">
        {{ text('无筛选条件', 'No filters') }}
      </p>
    </section>

    <section class="py-3.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 font-medium text-highlighted">
          <UIcon name="i-lucide-arrow-up-down" class="size-3.5 text-muted" />
          <h4>{{ text('排序', 'Sorting') }}</h4>
        </div>
        <span class="text-[11px] tabular-nums text-dimmed">
          {{ sort.length ? text(`${sort.length} 项`, `${sort.length} rules`) : text('无', 'None') }}
        </span>
      </div>
      <div v-if="sort.length" class="mt-2 flex flex-wrap gap-1.5">
        <span
          v-for="(rule, index) in sort"
          :key="rule.field"
          class="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-1 text-xs text-default"
        >
          <span v-if="sort.length > 1" class="tabular-nums text-[11px] text-dimmed">{{ index + 1 }}.</span>
          <span>{{ fieldLabels[rule.field] ?? rule.field }}</span>
          <UIcon
            :name="rule.direction === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-wide-narrow'"
            class="size-3 text-primary"
          />
          <span class="text-[11px] text-muted">{{ rule.direction === 'asc' ? text('升序', 'Asc') : text('降序', 'Desc') }}</span>
        </span>
      </div>
      <p v-else class="mt-1.5 text-xs text-muted">
        {{ text('无排序条件', 'No sorting') }}
      </p>
    </section>

    <section v-if="columns || tableAppearanceTags.length" class="py-3.5 last:pb-0">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 font-medium text-highlighted">
          <UIcon name="i-lucide-table-2" class="size-3.5 text-muted" />
          <h4>{{ text('表格设置', 'Table settings') }}</h4>
        </div>
        <span v-if="cardSettings || displayLayout" class="text-[11px] text-dimmed">
          {{ cardSettings ? text('宽屏生效', 'Wide screens') : displayLayout }}
        </span>
      </div>

      <dl class="mt-2.5 grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5">
        <template v-if="tableAppearanceTags.length">
          <dt class="text-[11px] text-dimmed">
            {{ text('外观', 'Appearance') }}
          </dt>
          <dd class="text-xs text-default">
            {{ tableAppearanceTags.join(' · ') }}
          </dd>
        </template>

        <template v-if="columns && layout.length">
          <dt class="text-[11px] text-dimmed">
            {{ text('列配置', 'Columns') }}
          </dt>
          <dd class="flex flex-wrap items-center gap-1.5">
            <span
              v-for="column in layout"
              :key="column.key"
              :title="column.hidden ? text('已隐藏', 'Hidden') : (column.width != null ? `${column.width}px` : undefined)"
              class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs"
              :class="column.hidden
                ? 'border border-dashed border-default bg-default text-dimmed'
                : 'bg-elevated text-default'"
            >
              <UIcon v-if="column.hidden" name="i-lucide-eye-off" class="size-3 shrink-0 text-dimmed" />
              <span>{{ column.label }}</span>
              <span v-if="column.pin" class="text-[10px] text-dimmed">{{ column.pin }}</span>
            </span>
            <span class="ms-0.5 text-[11px] tabular-nums text-dimmed">
              {{ `${visibleCount}/${layout.length}` }}
            </span>
          </dd>
        </template>
      </dl>
    </section>

    <section v-if="cardSettings" class="py-3.5 last:pb-0">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 font-medium text-highlighted">
          <UIcon name="i-lucide-layout-grid" class="size-3.5 text-muted" />
          <h4>{{ text('卡片设置', 'Card settings') }}</h4>
        </div>
        <span v-if="columns || tableAppearanceTags.length || displayLayout" class="text-[11px] text-dimmed">
          {{ columns || tableAppearanceTags.length ? text('窄屏生效', 'Narrow screens') : displayLayout }}
        </span>
      </div>

      <dl class="mt-2.5 grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5">
        <template v-if="cardSummary">
          <dt class="text-[11px] text-dimmed">
            {{ text('样式', 'Style') }}
          </dt>
          <dd class="text-xs leading-relaxed text-default">
            {{ cardSummary }}
          </dd>
        </template>

        <template v-if="cardSettings.fields.length">
          <dt class="text-[11px] text-dimmed">
            {{ text('属性', 'Fields') }}
          </dt>
          <dd class="flex flex-wrap gap-1.5">
            <span
              v-for="key in cardSettings.fields"
              :key="key"
              class="inline-flex items-center rounded-md bg-elevated px-2 py-0.5 text-xs text-default"
            >
              {{ fieldLabels[key] ?? key }}
            </span>
          </dd>
        </template>

        <template v-if="fullWidthCardLabels.length">
          <dt class="text-[11px] text-dimmed">
            {{ text('整行', 'Full-width') }}
          </dt>
          <dd class="flex flex-wrap gap-1.5">
            <span
              v-for="label in fullWidthCardLabels"
              :key="label"
              class="inline-flex items-center rounded-md bg-elevated px-2 py-0.5 text-xs text-default"
            >
              {{ label }}
            </span>
          </dd>
        </template>
      </dl>
    </section>
  </div>
</template>
