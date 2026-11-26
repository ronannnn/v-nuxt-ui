<script setup lang="ts">
import { computed } from 'vue'
import type { ResourceCardSettings } from '#v/types'
import { resourceCardDensities } from '#v/constants/table'
import type { Filter, Sort } from '#v/infra/contracts'
import type { ColumnPreferences } from '#v/composables/table/useResourceColumnSettings'
import type { ResourceFilterSnapshot } from '#v/composables/table/useResourceTableFilters'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { formatFilterChipValue } from '#v/utils/tableFilterMeta'
import { filterOperatorLabels, type FilterChoice } from './filter/filterConditions'

const props = defineProps<{
  filters: ResourceFilterSnapshot
  sort: Sort[]
  displayLayout?: string
  cardSettings?: ResourceCardSettings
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

const filterSummary = computed(() => {
  const { search, quickRules, rules, logic } = props.filters
  const connector = logic === 'or' ? orLabel.value : andLabel.value
  const advanced = rules.map(describeRule).join(` ${connector} `)
  return [
    ...(search ? [text(`关键词「${search}」`, `Keyword “${search}”`)] : []),
    ...quickRules.map(rule => text(`快捷筛选 · ${describeRule(rule)}`, `Quick filter · ${describeRule(rule)}`)),
    ...(advanced ? [text(`高级条件 · ${advanced}`, `Advanced filters · ${advanced}`)] : [])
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
    label: byKey.get(key),
    hidden: visibility[key] === false,
    pin: pinning.left.includes(key) ? text('左固定', 'Pinned left') : pinning.right.includes(key) ? text('右固定', 'Pinned right') : '',
    width: props.widths[key] ?? sizing[key],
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
</script>

<template>
  <div
    class="max-h-[min(48dvh,28rem)] space-y-3 overflow-y-auto overscroll-contain rounded-md border border-default px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary"
    role="region"
    :aria-label="text('待保存内容', 'View preview')"
    tabindex="0"
  >
    <section>
      <h4 class="font-medium text-highlighted">
        {{ text('筛选', 'Filters') }}
      </h4>
      <ul v-if="filterSummary.length" class="mt-1 list-disc space-y-0.5 ps-5 text-muted">
        <li v-for="(item, index) in filterSummary" :key="index" class="wrap-anywhere">
          {{ item }}
        </li>
      </ul>
      <p v-else class="mt-1 text-muted">
        {{ text('无筛选条件', 'No filters') }}
      </p>
    </section>
    <section class="border-t border-default pt-2.5">
      <h4 class="font-medium text-highlighted">
        {{ text('排序', 'Sorting') }}
      </h4>
      <ol v-if="sort.length" class="mt-1 list-decimal space-y-0.5 ps-5 text-muted">
        <li v-for="rule in sort" :key="rule.field" class="wrap-anywhere">
          {{ fieldLabels[rule.field] ?? rule.field }} · {{ rule.direction === 'asc' ? text('升序', 'Ascending') : text('降序', 'Descending') }}
        </li>
      </ol>
      <p v-else class="mt-1 text-muted">
        {{ text('无排序条件', 'No sorting') }}
      </p>
    </section>
    <section v-if="displayLayout" class="border-t border-default pt-2.5">
      <h4 class="font-medium text-highlighted">
        {{ text('显示布局', 'Display layout') }}
      </h4>
      <p class="mt-1 text-muted">
        {{ displayLayout }}
      </p>
      <dl v-if="cardSettings" class="mt-1 space-y-1 text-xs text-muted">
        <div v-if="cardSettings.columns" class="flex gap-2">
          <dt>{{ text('每行卡片数', 'Cards per row') }}</dt>
          <dd>{{ cardSettings.columns }}</dd>
        </div>
        <div v-if="cardSettings.gap" class="flex gap-2">
          <dt>{{ text('卡片间距', 'Card gap') }}</dt>
          <dd>{{ cardSettings.gap }} px</dd>
        </div>
        <div v-if="cardDensityLabel" class="flex gap-2">
          <dt>{{ text('内容密度', 'Content density') }}</dt>
          <dd>{{ cardDensityLabel }}</dd>
        </div>
        <div v-if="cardSettings.titleField" class="flex gap-2">
          <dt>{{ text('卡片标题', 'Card title') }}</dt>
          <dd>{{ fieldLabels[cardSettings.titleField] ?? cardSettings.titleField }}</dd>
        </div>
        <div v-if="cardSettings.statusField" class="flex gap-2">
          <dt>{{ text('卡片状态', 'Card status') }}</dt>
          <dd>{{ fieldLabels[cardSettings.statusField] ?? cardSettings.statusField }}</dd>
        </div>
        <div v-if="cardSettings.fields.length" class="flex gap-2">
          <dt class="shrink-0">
            {{ text('卡片属性', 'Card properties') }}
          </dt>
          <dd class="min-w-0 wrap-anywhere">
            {{ cardSettings.fields.map(key => fieldLabels[key] ?? key).join(' · ') }}
          </dd>
        </div>
        <div v-if="fullWidthCardLabels.length" class="flex gap-2">
          <dt class="shrink-0">
            {{ text('整行属性', 'Full-width properties') }}
          </dt>
          <dd class="min-w-0 wrap-anywhere">
            {{ fullWidthCardLabels.join(' · ') }}
          </dd>
        </div>
      </dl>
    </section>
    <section v-if="columns" class="border-t border-default pt-2.5">
      <div class="flex flex-wrap items-baseline justify-between gap-x-2">
        <h4 class="font-medium text-highlighted">
          {{ text('列布局', 'Column layout') }}
        </h4>
        <span class="text-xs text-muted">{{ text(`显示 ${visibleCount} / ${layout.length} 列`, `${visibleCount} / ${layout.length} visible`) }}</span>
      </div>
      <ol class="mt-1 list-decimal divide-y divide-default ps-5 text-muted">
        <li v-for="column in layout" :key="column.key">
          <div class="flex items-start justify-between gap-2 py-1">
            <div class="min-w-0 wrap-anywhere">
              <span :class="!column.hidden && 'text-default'">{{ column.label }}</span>
              <span v-if="column.hidden || column.pin" class="ms-1 text-xs">
                {{ [column.hidden ? text('已隐藏', 'Hidden') : '', column.pin].filter(Boolean).join(' · ') }}
              </span>
            </div>
            <span v-if="column.width != null" class="shrink-0 text-xs tabular-nums leading-5">
              <template v-if="column.defaultWidth">{{ text('默认', 'Default') }} · </template>{{ column.width }} px
            </span>
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>
