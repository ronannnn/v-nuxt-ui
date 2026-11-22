<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Filter, QueryMetadata } from '#v/infra/contracts'
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { focusElement } from '#v/utils/focus'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import FilterValue from './FilterValue.vue'
import QueryAdd from '../QueryAdd.vue'
import { filterFieldItems, filterOperators, initialFilterCondition, newFilterCondition, type FilterChoice } from './filterConditions'

const props = withDefaults(defineProps<{
  metadata: QueryMetadata
  fieldLabels?: Record<string, string>
  fieldChoices?: Record<string, FilterChoice[]>
  depth?: number
  autoOpenAdd?: boolean
  addTarget?: HTMLElement | null
}>(), { depth: 0 })
const model = defineModel<Filter[]>({ required: true })
const logic = defineModel<'and' | 'or'>('logic', { default: 'and' })
const { text } = useLibraryLocale()
const root = useTemplateRef<HTMLElement>('root')
const [DefineRemove, ReuseRemove] = createReusableTemplate<{ index: number, group?: boolean }>()
const addOpen = ref(false)
const newGroupKey = ref<number>()
let pendingGroupKey: number | undefined
watch(() => props.autoOpenAdd, (value) => {
  if (value) addOpen.value = true
}, { immediate: true, flush: 'post' })
const groupId = useId()
const keys = new WeakMap<Filter, number>()
let nextKey = 0
function keyFor(filter: Filter) {
  if (!keys.has(filter)) keys.set(filter, nextKey++)
  return keys.get(filter)!
}
const fieldMap = computed(() => new Map(props.metadata.fields.filter(field => field.filterable).map(field => [field.key, field])))
const fieldItems = computed(() => filterFieldItems(props.metadata.fields, props.fieldLabels, props.fieldChoices))
const logicLabel = computed(() => logic.value === 'and' ? text('且', 'And') : text('或', 'Or'))
const nextLogic = computed(() => logic.value === 'and' ? 'or' : 'and')
function choices(field: string) {
  const meta = fieldMap.value.get(field)
  return props.fieldChoices?.[field] ?? (meta?.type === 'boolean' ? [{ label: text('是', 'Yes'), value: true }, { label: text('否', 'No'), value: false }] : meta?.enum?.map(value => ({ label: value, value })))
}
const labels: Record<string, [string, string]> = {
  eq: ['等于', 'Equals'],
  ne: ['不等于', 'Not equal'],
  contains: ['包含', 'Contains'],
  not_contains: ['不包含', 'Does not contain'],
  starts_with: ['开头为', 'Starts with'],
  ends_with: ['结尾为', 'Ends with'],
  gt: ['大于', 'Greater than'],
  gte: ['大于等于', 'At least'],
  lt: ['小于', 'Less than'],
  lte: ['小于等于', 'At most'],
  between: ['范围', 'Between'],
  in: ['任一', 'Any of'],
  not_in: ['均非', 'None of'],
  contains_any: ['包含任意', 'Contains any'],
  contains_all: ['包含全部', 'Contains all'],
  is_null: ['为空值', 'Is null'],
  is_not_null: ['非空值', 'Is not null'],
  is_empty: ['为空', 'Is empty'],
  is_not_empty: ['不为空', 'Is not empty']
}
function operators(field: string, current: string) {
  const ops = filterOperators(fieldMap.value.get(field))
  return [...new Set([...ops, current])].map(op => ({ label: labels[op] ? text(...labels[op]) : op, value: op }))
}
function condition(field: string) {
  const meta = fieldMap.value.get(field)
  return meta && initialFilterCondition(meta, !!choices(field)?.length)
}
function replace(index: number, filter: Filter) {
  keys.set(filter, keyFor(model.value[index]!))
  model.value = model.value.toSpliced(index, 1, filter)
}
function selectField(index: number, field: string) {
  const rule = condition(field)
  if (rule) replace(index, rule)
}
function remove(index: number) {
  model.value = model.value.toSpliced(index, 1)
}
function focusRule(rule: Filter) {
  const row = root.value?.querySelector<HTMLElement>(`[data-filter-key="${groupId}-${keyFor(rule)}"]`)
  const input = '[data-filter-fields] :is(input:not([type=hidden]):not([aria-hidden=true]), button[data-filter-value])'
  focusElement(() => row?.querySelector<HTMLElement>(input) ?? row?.querySelector<HTMLElement>('[data-filter-field]'), { waitForStablePosition: true })
}
function focusField(field: string) {
  const rule = model.value.find(item => 'field' in item && item.field === field)
  if (rule) focusRule(rule)
}
defineExpose({ focusField, startGroup })

async function addField(field: string) {
  const rule = condition(field)
  if (!rule) return
  model.value = [...model.value, rule]
  await nextTick()
  focusRule(rule)
}
const addItems = computed<DropdownMenuItem[]>(() =>
  fieldItems.value.map(field => ({ ...field, onSelect: () => void addField(field.value) }))
)
function appendGroup() {
  const group = { and: [] }
  model.value = [...model.value, group]
  return keyFor(group)
}
function startGroup() {
  newGroupKey.value = appendGroup()
}
function addGroup() {
  pendingGroupKey = appendGroup()
}
function onCloseAddAutoFocus(event: Event) {
  if (pendingGroupKey !== undefined) {
    // Wait for the parent menu to close before transferring focus to the new group.
    event.preventDefault()
    newGroupKey.value = pendingGroupKey
    pendingGroupKey = undefined
  }
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <div
    ref="root"
    class="@container min-w-0 space-y-3"
    :class="depth ? 'rounded-lg border border-default bg-muted/60 px-3 pb-3 pt-2' : ''"
    :role="depth ? 'group' : undefined"
    :aria-label="depth ? text('条件组', 'Condition group') : undefined"
  >
    <DefineRemove v-slot="{ index, group }">
      <UButton
        :size="tableAppearance.size"
        color="neutral"
        :variant="group ? 'ghost' : 'outline'"
        icon="i-lucide-trash-2"
        :aria-label="group ? text('移除条件组', 'Remove group') : text('移除条件', 'Remove condition')"
        class="min-h-(--table-query-control-height) w-(--table-query-control-height) shrink-0 self-stretch justify-center p-0 text-muted hover:bg-error/10 hover:text-error focus-visible:text-error"
        @click="remove(index)"
      />
    </DefineRemove>
    <div v-if="depth" class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 text-xs font-medium text-muted">
        <UIcon name="i-lucide-layers" class="size-4 shrink-0" />
        {{ text('条件组', 'Condition group') }}
      </div>
      <slot name="group-actions" />
    </div>
    <div class="space-y-2 empty:hidden" :class="!depth && model.length > 1 && '-ms-1'">
      <div
        v-for="(rule, index) in model"
        :key="keyFor(rule)"
        :data-filter-key="`${groupId}-${keyFor(rule)}`"
        class="flex min-w-0 flex-col gap-1.5 @min-[25rem]:flex-row @min-[25rem]:items-start"
      >
        <div v-if="model.length > 1" class="flex min-h-(--table-query-control-height) w-10 shrink-0 items-center justify-center">
          <UButton
            v-if="index === 1"
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            :label="logicLabel"
            :aria-label="logic === 'and' ? text('且，切换为或', 'And, switch to Or') : text('或，切换为且', 'Or, switch to And')"
            class="w-full justify-center px-0"
            @click="logic = nextLogic"
          />
          <span v-else class="w-full text-center text-xs font-medium text-muted">
            {{ index === 0 ? text('满足', 'Where') : logicLabel }}
          </span>
        </div>
        <UFieldGroup
          v-if="'field' in rule"
          data-filter-fields
          :size="tableAppearance.size"
          class="flex min-w-0 flex-1"
        >
          <USelectMenu
            data-filter-field
            :size="tableAppearance.size"
            color="neutral"
            value-key="value"
            class="w-[min(34%,8.5rem)] min-w-0"
            :icon="fieldItems.find(field => field.value === rule.field)?.icon"
            :model-value="rule.field"
            :items="fieldItems"
            :aria-label="text('查询字段', 'Filter field')"
            @update:model-value="selectField(index, $event)"
          />
          <USelect
            :size="tableAppearance.size"
            color="neutral"
            class="w-[min(29%,7.5rem)] min-w-0"
            :model-value="rule.op"
            :items="operators(rule.field, rule.op)"
            :aria-label="text('查询条件', 'Filter operator')"
            @update:model-value="replace(index, newFilterCondition(rule.field, $event))"
          />
          <FilterValue
            v-if="!rule.op.startsWith('is_')"
            :key="`${rule.field}:${rule.op}`"
            :model-value="rule"
            :type="fieldMap.get(rule.field)?.type"
            :choices="choices(rule.field)"
            @update:model-value="replace(index, $event)"
          />
          <ReuseRemove :index="index" />
        </UFieldGroup>
        <FilterGroup
          v-else-if="'or' in rule || 'and' in rule"
          :model-value="'or' in rule ? rule.or : rule.and"
          :logic="'or' in rule ? 'or' : 'and'"
          :metadata="metadata"
          :field-labels="fieldLabels"
          :field-choices="fieldChoices"
          :depth="depth + 1"
          :auto-open-add="newGroupKey === keyFor(rule)"
          class="flex-1"
          @update:model-value="replace(index, 'or' in rule ? { or: $event } : { and: $event })"
          @update:logic="replace(index, $event === 'or' ? { or: 'or' in rule ? rule.or : rule.and } : { and: 'or' in rule ? rule.or : rule.and })"
        >
          <template #group-actions>
            <ReuseRemove :index="index" :group="true" />
          </template>
        </FilterGroup>
        <div v-else class="flex min-w-0 flex-1 items-start gap-1.5">
          <div class="flex min-h-(--table-query-control-height) min-w-0 flex-1 items-center rounded-md border border-default px-2">
            <span class="text-xs text-muted">{{ text('已保存的规则', 'Saved rule') }}</span>
          </div>
          <ReuseRemove :index="index" />
        </div>
      </div>
    </div>
    <Teleport v-if="fieldItems.length" :to="addTarget ?? 'body'" :disabled="!addTarget">
      <QueryAdd
        v-model:open="addOpen"
        :items="addItems"
        :footer-actions="depth < 3 ? [{ label: text('添加条件组', 'Add condition group'), icon: 'i-lucide-copy-plus', onSelect: addGroup }] : undefined"
        :modal="false"
        :content="{ onCloseAutoFocus: onCloseAddAutoFocus }"
      />
    </Teleport>
  </div>
</template>
