<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { computed } from 'vue'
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
const tagValues = computed<string[]>(() => {
  const value = model.value.value
  return Array.isArray(value) ? value.map(item => String(item)) : []
})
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
const selectedChoiceItems = computed(() => Array.isArray(choiceValue.value)
  ? choiceValue.value.map(value => ({
      value,
      label: choiceItems.value.find(item => item.value === value)?.label ?? String(JSON.parse(value))
    }))
  : [])
function removeChoice(value?: string) {
  if (!value || !Array.isArray(choiceValue.value)) return
  choiceValue.value = choiceValue.value.filter(item => item !== value)
}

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
  update(parse(String(value ?? '')))
}
function updateTagValues(tags: unknown[]) {
  const parts = tags
    .flatMap(tag => String(tag).split(/[,，\n]+/))
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => parse(part))
    .filter((part): part is string | number => part !== '' && (typeof part !== 'number' || Number.isFinite(part)))
  update(parts)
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
    :size="tableAppearance.size"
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
    <UBadge size="md" variant="outline" color="neutral">
      ~
    </UBadge>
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
    data-filter-select
    :size="tableAppearance.size"
    color="neutral"
    value-key="value"
    :class="list ? 'h-(--table-query-control-height)' : ''"
    class="min-w-0 flex-1 hover:bg-default focus:ring-2 focus:ring-inset focus:ring-primary"
    :multiple="list"
    :items="choiceItems"
    :aria-label="text('查询值', 'Filter value')"
    :placeholder="text('选择值', 'Select value')"
  >
    <template v-if="list && selectedChoiceItems.length" #default>
      <span
        class="flex h-4 min-w-0 items-center gap-1 overflow-hidden"
        :aria-label="text(`已选 ${selectedChoiceItems.length} 项`, `${selectedChoiceItems.length} selected`)"
      >
        <span class="inline-flex h-4 min-w-0 items-center gap-0.5 rounded-sm bg-elevated ps-1.5 pe-0.5 text-[11px] leading-none text-highlighted">
          <span class="truncate">{{ selectedChoiceItems[0]?.label }}</span>
          <button
            type="button"
            class="inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-accented hover:text-highlighted"
            :aria-label="`${text('移除', 'Remove')} ${selectedChoiceItems[0]?.label ?? ''}`"
            @pointerdown.stop.prevent
            @click.stop.prevent="removeChoice(selectedChoiceItems[0]?.value)"
          >
            <UIcon name="i-lucide-x" class="size-2.5" />
          </button>
        </span>
        <UPopover
          v-if="selectedChoiceItems.length > 1"
          mode="hover"
          :open-delay="100"
          :close-delay="180"
          :content="{ side: 'top', align: 'center', sideOffset: 6 }"
        >
          <span
            class="inline-flex h-4 shrink-0 cursor-pointer items-center rounded-sm bg-elevated px-1 text-[11px] leading-none tabular-nums text-muted hover:text-highlighted"
            @pointerdown.stop.prevent
            @click.stop.prevent
          >
            +{{ selectedChoiceItems.length - 1 }}
          </span>
          <template #content>
            <div
              data-filter-overflow-popover
              class="flex max-w-64 flex-wrap gap-1.5 p-2"
              @pointerdown.stop
              @click.stop.prevent
            >
              <span
                v-for="item in selectedChoiceItems"
                :key="String(item.value)"
                class="inline-flex h-5 max-w-full items-center gap-0.5 rounded-sm bg-elevated ps-1.5 pe-0.5 text-xs leading-none text-highlighted ring ring-inset ring-default"
              >
                <span class="truncate">{{ item.label }}</span>
                <button
                  type="button"
                  class="inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-accented hover:text-highlighted"
                  :aria-label="`${text('移除', 'Remove')} ${item.label}`"
                  @pointerdown.stop.prevent
                  @click.stop.prevent="removeChoice(item.value)"
                >
                  <UIcon name="i-lucide-x" class="size-2.5" />
                </button>
              </span>
            </div>
          </template>
        </UPopover>
      </span>
    </template>
    <template v-if="list && selectedChoiceItems.length" #content-bottom>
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
  <UInputTags
    v-else-if="list && !unary"
    data-filter-value
    color="neutral"
    :size="tableAppearance.size"
    class="min-h-(--table-query-control-height) min-w-0 flex-1"
    :model-value="tagValues"
    :delimiter="/[,，\n]/"
    add-on-paste
    add-on-blur
    :aria-label="text('查询值', 'Filter value')"
    :placeholder="text('输入后回车或逗号分隔', 'Press Enter or comma to add')"
    @update:model-value="updateTagValues"
  />
  <UInput
    v-else-if="!unary"
    data-filter-value
    color="neutral"
    :size="tableAppearance.size"
    class="min-w-0 flex-1"
    :type="inputType"
    :step="numeric ? 'any' : undefined"
    :model-value="display(model.value)"
    :aria-label="text('查询值', 'Filter value')"
    :placeholder="text('输入值', 'Enter value')"
    @update:model-value="updateInput"
  />
</template>
