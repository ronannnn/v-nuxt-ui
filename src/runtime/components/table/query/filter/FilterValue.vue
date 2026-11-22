<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { computed, ref } from 'vue'
import type { DateRange, DateValue } from 'reka-ui'
import InlineDatePicker from '#v/components/date-picker/Inline.vue'
import { parseDate } from '@internationalized/date'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { useDate } from '#v/composables/useDate'
import { parseDateStrict } from '#v/utils/date'
import type { JsonValue, ValueOperator } from '#v/infra/contracts'
import { filterListOperators, filterNumberTypes, type FilterChoice, type FilterCondition } from './filterConditions'

const props = defineProps<{
  type?: string
  choices?: FilterChoice[]
}>()
const model = defineModel<FilterCondition>({ required: true })
const { text } = useLibraryLocale()
const { dateValueToDayjs, isoUtcStringToDateValue } = useDate()
const numeric = computed(() => filterNumberTypes.includes(props.type ?? ''))
const date = computed(() => props.type === 'date' || props.type === 'datetime')
const unary = computed(() => model.value.op.startsWith('is_'))
const list = computed(() => filterListOperators.includes(model.value.op))
const inputType = computed(() => list.value ? 'text' : numeric.value ? 'number' : 'text')
// Retain the typed separators while the user is editing a list.
const listDraft = ref<string>()
const choiceItems = computed(() => props.choices?.map(({ label, value }) => ({ label, value: JSON.stringify(value) })) ?? [])
const choiceInput = computed(() => !!choiceItems.value.length && (list.value || ['eq', 'ne'].includes(model.value.op)))
const choiceValue = computed<string | string[] | undefined>({
  get() {
    const value = model.value.value
    if (list.value) return Array.isArray(value) ? value.map(item => JSON.stringify(item)) : []
    return value == null ? undefined : JSON.stringify(value)
  },
  set(value) {
    if (Array.isArray(value)) update(value.map(item => JSON.parse(item)))
    else update(value === undefined ? null : JSON.parse(value))
  }
})
const selectedChoices = computed(() => Array.isArray(choiceValue.value)
  ? choiceValue.value.map(value => choiceItems.value.find(item => item.value === value)?.label ?? String(JSON.parse(value)))
  : [])

function readDate(value: unknown) {
  if (typeof value !== 'string' || !value) return undefined
  if (parseDateStrict(value).isValid()) return parseDate(value)
  return props.type === 'datetime' ? isoUtcStringToDateValue(value) : undefined
}
function writeDate(value?: DateValue, endOfDay = false) {
  const day = dateValueToDayjs(value)
  if (props.type === 'date') return day?.format('YYYY-MM-DD')
  return (endOfDay ? day?.endOf('day') : day?.startOf('day'))?.toISOString()
}
const calendarValue = computed<DateValue | DateValue[] | DateRange | null | undefined>({
  get() {
    const rule = model.value
    if (list.value) {
      return Array.isArray(rule.value) ? rule.value.map(readDate).filter(day => day !== undefined) : []
    }
    return rule.op === 'between' ? { start: readDate(rule.value.start), end: readDate(rule.value.end) } : readDate(rule.value)
  },
  set(value) {
    const rule = model.value
    if (list.value) {
      update(Array.isArray(value)
        ? value.flatMap(day => dateValueToDayjs(day)?.format('YYYY-MM-DD') ?? [])
        : [])
    } else if (rule.op === 'between') {
      const range = value as DateRange | undefined
      model.value = { ...rule, value: {
        ...rule.value,
        start: writeDate(range?.start, rule.value.includeStart === false),
        end: writeDate(range?.end, rule.value.includeEnd !== false)
      } }
    } else {
      update(writeDate(value as DateValue | undefined, rule.op === 'gt' || rule.op === 'lte') ?? null)
    }
  }
})

function display(value: JsonValue | undefined): string {
  if (value == null) return ''
  if (Array.isArray(value)) return value.join(', ')
  return String(value)
}
function parse(value: string): string | number {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (props.type === 'decimal') return trimmed
  if (numeric.value || ['integer_array', 'unsigned_array'].includes(props.type ?? '')) {
    const num = Number(trimmed)
    return Number.isFinite(num) ? num : ''
  }
  return value
}
function update(value: JsonValue) {
  model.value = { field: model.value.field, op: model.value.op as ValueOperator, value }
}
function updateInput(value: string | number) {
  const input = String(value ?? '')
  if (list.value) {
    listDraft.value = input
    update(input.split(',').map(part => part.trim()).filter(Boolean).map(part => parse(part)).filter(part => part !== '' && (typeof part !== 'number' || Number.isFinite(part))))
  } else {
    update(parse(input))
  }
}
function updateBound(bound: 'start' | 'end', value: string | number) {
  if (model.value.op !== 'between') return
  const parsed = parse(String(value ?? ''))
  model.value = { ...model.value, value: { ...model.value.value, [bound]: parsed === '' ? undefined : parsed } }
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <InlineDatePicker
    v-if="date && !unary"
    v-model="calendarValue"
    :range="model.op === 'between'"
    :multiple="list"
    :clear="!list"
    join-on-start
  />
  <template v-else-if="model.op === 'between'">
    <UInput
      data-filter-value
      class="min-w-0 flex-1"
      color="neutral"
      :size="tableAppearance.size"
      :type="inputType"
      :step="numeric ? 'any' : undefined"
      :model-value="display(model.value.start)"
      :aria-label="text('范围起点', 'Range start')"
      :placeholder="text('起点', 'From')"
      @update:model-value="updateBound('start', $event)"
    />
    <UInput
      class="min-w-0 flex-1"
      color="neutral"
      :size="tableAppearance.size"
      :type="inputType"
      :step="numeric ? 'any' : undefined"
      data-filter-value
      :model-value="display(model.value.end)"
      :aria-label="text('范围终点', 'Range end')"
      :placeholder="text('终点', 'To')"
      @update:model-value="updateBound('end', $event)"
    />
  </template>
  <USelectMenu
    v-else-if="choiceInput"
    v-model="choiceValue"
    data-filter-value
    :size="tableAppearance.size"
    color="neutral"
    value-key="value"
    class="min-w-0 flex-1"
    :multiple="list"
    :items="choiceItems"
    :aria-label="text('查询值', 'Filter value')"
    :placeholder="text('选择值', 'Select value')"
  >
    <template v-if="list && selectedChoices.length" #default>
      <span
        class="flex min-w-0 items-center gap-1.5"
        :title="selectedChoices.join('、')"
        :aria-label="text(`已选 ${selectedChoices.length} 项`, `${selectedChoices.length} selected`)"
      >
        <span class="truncate">{{ selectedChoices[0] }}</span>
        <span v-if="selectedChoices.length > 1" class="shrink-0 rounded-sm bg-elevated px-1 text-xs tabular-nums text-muted">
          +{{ selectedChoices.length - 1 }}
        </span>
      </span>
    </template>
    <template v-if="list && selectedChoices.length" #content-bottom>
      <div class="border-t border-default p-1">
        <UButton
          :size="tableAppearance.size"
          color="neutral"
          variant="ghost"
          class="w-full justify-start"
          :label="text('清空所选', 'Clear selection')"
          @click="choiceValue = []"
        />
      </div>
    </template>
  </USelectMenu>
  <UInput
    v-else-if="!unary"
    data-filter-value
    color="neutral"
    :size="tableAppearance.size"
    class="min-w-0 flex-1"
    :type="inputType"
    :step="numeric ? 'any' : undefined"
    :model-value="list ? listDraft ?? display(model.value) : display(model.value)"
    :aria-label="text('查询值', 'Filter value')"
    :placeholder="list ? text('输入值，以逗号分隔', 'Enter comma-separated values') : text('输入值', 'Enter value')"
    @update:model-value="updateInput"
    @blur="listDraft = undefined"
  />
</template>
