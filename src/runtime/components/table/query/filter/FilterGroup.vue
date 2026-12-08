<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Filter, QueryMetadata } from '#v/infra/contracts'
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { focusElement } from '#v/utils/focus'
import { queryRuleHighlightActive, queryRuleHighlightBase, queryRuleHighlightIdle } from '#v/constants/table'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import FilterValue from './FilterValue.vue'
import QueryAdd from '../QueryAdd.vue'
import { filterFieldItems, filterOperatorLabels, filterOperators, initialFilterCondition, newFilterCondition, type FilterChoice } from './filterConditions'

const props = withDefaults(defineProps<{
  metadata: QueryMetadata
  fieldLabels?: Record<string, string>
  fieldChoices?: Record<string, FilterChoice[]>
  depth?: number
  autoOpenAdd?: boolean
  addTarget?: HTMLElement | null
  allowGroups?: boolean
  disabled?: boolean
}>(), { depth: 0, allowGroups: true, disabled: false })
const model = defineModel<Filter[]>({ required: true })
const logic = defineModel<'and' | 'or'>('logic', { default: 'and' })
defineSlots<{
  value?: (props: {
    rule: Filter
    type?: string
    choices?: FilterChoice[]
    update: (next: Filter) => void
  }) => unknown
}>()
const { text } = useLibraryLocale()
const root = useTemplateRef<HTMLElement>('root')
const [DefineRemove, ReuseRemove] = createReusableTemplate<{ index: number, group?: boolean }>()
const addOpen = ref(false)
const newGroupKey = ref<number>()
let pendingGroupKey: number | undefined
let pendingAddFocusRule: Filter | undefined
let pendingFieldFocusRule: Filter | undefined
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
function operators(field: string, current: string) {
  const ops = filterOperators(fieldMap.value.get(field))
  return [...new Set([...ops, current])].map(op => ({ label: filterOperatorLabels[op] ? text(...filterOperatorLabels[op]) : op, value: op }))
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
  if (rule) {
    replace(index, rule)
    pendingFieldFocusRule = rule
  }
}
function remove(index: number) {
  model.value = model.value.toSpliced(index, 1)
}
const nestedGroups = useTemplateRef<Array<{ focusField: (field: string) => boolean, highlightField: (field: string) => boolean }>>('nestedGroups')
const highlightedKeys = ref<Set<number>>(new Set())
let highlightTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  if (highlightTimer) clearTimeout(highlightTimer)
})
function focusRule(rule: Filter, { openSelect = true }: { openSelect?: boolean } = {}) {
  const rowKey = `${groupId}-${keyFor(rule)}`
  const findRow = () => root.value?.querySelector<HTMLElement>(`[data-filter-key="${rowKey}"]`)
  const selector = '[data-filter-fields] :is(input:not([type=hidden]):not([aria-hidden=true]), [data-filter-value])'
  const findTarget = () => {
    const row = findRow()
    return row?.querySelector<HTMLElement>(selector) ?? row?.querySelector<HTMLElement>('[data-filter-field]')
  }
  focusElement(findTarget, {
    waitForStablePosition: true,
    afterFocus: () => {
      const row = findRow()
      row?.scrollIntoView({ block: 'nearest' })
      const target = findTarget()
      if (target instanceof HTMLInputElement) {
        target.select()
      } else if (openSelect && target instanceof HTMLButtonElement && target.hasAttribute('data-filter-select') && target.getAttribute('aria-expanded') !== 'true') {
        target.click()
      }
    }
  })
}
function focusField(field: string): boolean {
  const rule = model.value.find(item => 'field' in item && item.field === field)
  if (rule) {
    focusRule(rule)
    return true
  }
  for (const child of nestedGroups.value ?? []) {
    if (child?.focusField(field)) return true
  }
  return false
}
function highlightField(field: string): boolean {
  const matched = model.value.filter(item => 'field' in item && item.field === field)
  let foundChild = false
  for (const child of nestedGroups.value ?? []) {
    if (child?.highlightField(field)) foundChild = true
  }
  if (!matched.length && !foundChild) return false
  if (matched.length) {
    highlightedKeys.value = new Set(matched.map(keyFor))
    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => {
      highlightedKeys.value = new Set()
      highlightTimer = undefined
    }, 1800)
    if (!foundChild && matched[0]) {
      void nextTick(() => {
        const row = root.value?.querySelector<HTMLElement>(`[data-filter-key="${groupId}-${keyFor(matched[0]!)}"]`)
        if (!row) return
        row.scrollIntoView({ block: 'nearest' })
        row.focus({ preventScroll: true })
      })
    }
  }
  return true
}
defineExpose({ focusField, highlightField, startGroup })

async function addField(field: string) {
  const rule = condition(field)
  if (!rule) return
  model.value = [...model.value, rule]
  pendingAddFocusRule = rule
  await nextTick()
  if (!addOpen.value && pendingAddFocusRule === rule) {
    pendingAddFocusRule = undefined
    focusRule(rule)
  }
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
  } else if (pendingAddFocusRule) {
    event.preventDefault()
    const rule = pendingAddFocusRule
    pendingAddFocusRule = undefined
    focusRule(rule)
  }
}
function onFieldMenuOpenChange(open: boolean) {
  if (open || !pendingFieldFocusRule) return
  const rule = pendingFieldFocusRule
  pendingFieldFocusRule = undefined
  requestAnimationFrame(() => focusRule(rule))
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <div
    ref="root"
    class="@container min-w-0 space-y-2"
    :class="depth ? ['rounded-lg border border-accented p-2.5', depth % 2 === 1 ? 'bg-muted/35' : 'bg-default'] : ''"
    :style="depth === 0 ? { '--table-query-control-height': `${tableAppearance.controlHeight}px` } : undefined"
    :role="depth ? 'group' : undefined"
    :aria-label="depth ? text('条件组', 'Condition group') : undefined"
  >
    <DefineRemove v-slot="{ index, group }">
      <UButton
        :size="tableAppearance.size"
        color="neutral"
        variant="outline"
        icon="i-lucide-trash-2"
        :disabled="disabled"
        :aria-label="group ? text('移除条件组', 'Remove group') : text('移除条件', 'Remove condition')"
        class="size-(--table-query-control-height) shrink-0 justify-center p-0 text-muted hover:bg-error/10 hover:text-error focus-visible:text-error"
        :class="group && 'self-start'"
        @click="remove(index)"
      />
    </DefineRemove>
    <div class="space-y-2 empty:hidden">
      <div
        v-for="(rule, index) in model"
        :key="keyFor(rule)"
        :data-filter-key="`${groupId}-${keyFor(rule)}`"
        tabindex="-1"
        class="flex min-w-0 flex-col gap-1.5 outline-none @min-[25rem]:flex-row @min-[25rem]:items-start"
      >
        <div v-if="model.length > 1" class="flex min-h-(--table-query-control-height) w-9 shrink-0 items-center justify-center">
          <UButton
            v-if="index >= 1"
            :size="tableAppearance.size"
            color="neutral"
            :variant="index === 1 ? 'outline' : 'ghost'"
            :disabled="disabled"
            :label="logicLabel"
            :aria-label="logic === 'and' ? text('且，切换为或', 'And, switch to Or') : text('或，切换为且', 'Or, switch to And')"
            :title="text('点击切换逻辑关系', 'Click to toggle logic')"
            class="w-full justify-center px-0"
            :class="index > 1 ? 'text-muted hover:text-highlighted' : ''"
            @click="logic = nextLogic"
          />
          <span v-else class="w-full text-center text-xs font-medium text-muted">
            {{ text('满足', 'Where') }}
          </span>
        </div>
        <UFieldGroup
          v-if="'field' in rule"
          data-filter-fields
          :size="tableAppearance.size"
          class="flex min-w-0 flex-1"
          :class="[queryRuleHighlightBase, highlightedKeys.has(keyFor(rule)) ? queryRuleHighlightActive : queryRuleHighlightIdle]"
        >
          <USelectMenu
            data-filter-field
            :size="tableAppearance.size"
            color="neutral"
            value-key="value"
            :disabled="disabled"
            class="w-[min(34%,8.5rem)] min-w-0 hover:bg-default"
            :icon="fieldItems.find(field => field.value === rule.field)?.icon"
            :model-value="rule.field"
            :items="fieldItems"
            :aria-label="text('查询字段', 'Filter field')"
            @update:model-value="selectField(index, $event)"
            @update:open="onFieldMenuOpenChange"
          />
          <USelectMenu
            :size="tableAppearance.size"
            color="neutral"
            value-key="value"
            :search-input="false"
            :disabled="disabled"
            class="w-[min(29%,7.5rem)] min-w-0 hover:bg-default"
            :model-value="rule.op"
            :items="operators(rule.field, rule.op)"
            :aria-label="text('查询条件', 'Filter operator')"
            @update:model-value="replace(index, newFilterCondition(rule.field, $event))"
          />
          <template v-if="!rule.op.startsWith('is_')">
            <slot
              name="value"
              :rule="rule"
              :type="fieldMap.get(rule.field)?.type"
              :choices="choices(rule.field)"
              :update="(next: Filter) => replace(index, next)"
            >
              <FilterValue
                :key="`${rule.field}:${rule.op}`"
                :model-value="rule"
                :type="fieldMap.get(rule.field)?.type"
                :choices="choices(rule.field)"
                @update:model-value="replace(index, $event)"
              />
            </slot>
          </template>
          <ReuseRemove :index="index" />
        </UFieldGroup>
        <div v-else-if="'or' in rule || 'and' in rule" class="flex min-w-0 flex-1 items-start gap-1.5">
          <FilterGroup
            ref="nestedGroups"
            :model-value="'or' in rule ? rule.or : rule.and"
            :logic="'or' in rule ? 'or' : 'and'"
            :metadata="metadata"
            :field-labels="fieldLabels"
            :field-choices="fieldChoices"
            :depth="depth + 1"
            :auto-open-add="newGroupKey === keyFor(rule)"
            :allow-groups="allowGroups"
            :disabled="disabled"
            class="min-w-0 flex-1"
            @update:model-value="replace(index, 'or' in rule ? { or: $event } : { and: $event })"
            @update:logic="replace(index, $event === 'or' ? { or: 'or' in rule ? rule.or : rule.and } : { and: 'or' in rule ? rule.or : rule.and })"
          >
            <template
              v-if="$slots.value"
              #value="slotProps"
            >
              <slot
                name="value"
                v-bind="slotProps"
              />
            </template>
          </FilterGroup>
          <ReuseRemove :index="index" :group="true" />
        </div>
        <div v-else class="flex min-w-0 flex-1 items-start gap-1.5">
          <div class="flex min-h-(--table-query-control-height) min-w-0 flex-1 items-center rounded-md border border-accented px-2">
            <span class="text-xs text-muted">{{ text('已保存的规则', 'Saved rule') }}</span>
          </div>
          <ReuseRemove :index="index" />
        </div>
      </div>
    </div>
    <Teleport v-if="fieldItems.length && !disabled" :to="addTarget ?? 'body'" :disabled="!addTarget">
      <QueryAdd
        v-model:open="addOpen"
        :items="addItems"
        :footer-actions="allowGroups && depth < 3 ? [{ label: text('添加条件组', 'Add condition group'), icon: 'i-lucide-copy-plus', onSelect: addGroup }] : undefined"
        :modal="false"
        :content="{ onCloseAutoFocus: onCloseAddAutoFocus }"
      />
    </Teleport>
  </div>
</template>
