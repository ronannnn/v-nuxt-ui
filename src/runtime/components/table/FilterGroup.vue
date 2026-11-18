<script setup lang="ts">
import type {
  Filter,
  QueryMetadata,
  JsonValue,
  ValueOperator
} from '#v/infra/contracts'
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ metadata: QueryMetadata, fieldLabels?: Record<string, string>, depth?: number, fieldChoices?: Record<string, { label: string, value: string | number | boolean }[]> }>()
const emit = defineEmits<{ remove: [] }>()
const model = defineModel<Filter[]>({ default: () => [] })
const logic = defineModel<'and' | 'or'>('logic', { default: 'and' })
const { text } = useLibraryLocale()
const fields = computed(() => {
  const commonLabels: Record<string, string> = { version: text('版本', 'Version'), description: text('描述', 'Description'), createdAt: text('创建日期', 'Created at'), updatedAt: text('更新时间', 'Updated at') }
  return props.metadata.fields.filter(field => field.filterable).map(field => ({ label: props.fieldLabels?.[field.key] ?? commonLabels[field.key] ?? field.key, value: field.key, icon: ['integer', 'unsigned', 'number', 'decimal'].includes(field.type) ? 'i-lucide-hash' : field.type === 'boolean' ? 'i-lucide-check-square' : field.type === 'time' ? 'i-lucide-calendar' : field.enum ? 'i-lucide-list-filter' : 'i-lucide-text' }))
})
function choices(field: string) {
  const meta = props.metadata.fields.find(f => f.key === field)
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
  in: ['属于', 'In'],
  not_in: ['不属于', 'Not in'],
  contains_any: ['包含任意', 'Contains any'],
  contains_all: ['包含全部', 'Contains all'],
  is_null: ['为空值', 'Is null'],
  is_not_null: ['非空值', 'Is not null'],
  is_empty: ['为空', 'Is empty'],
  is_not_empty: ['不为空', 'Is not empty']
}
function operators(field: string) {
  return (
    props.metadata.fields.find(f => f.key === field)?.operators ?? []
  ).map(op => ({ label: labels[op] ? text(...labels[op]) : op, value: op }))
}
function replace(index: number, filter: Filter) {
  model.value = model.value.map((current, i) =>
    i === index ? filter : current
  )
}
function condition(field: string): Filter {
  const meta = props.metadata.fields.find(f => f.key === field)!
  const op = meta.operators?.includes('eq') ? 'eq' : meta.operators?.[0] ?? 'eq'
  if (op.startsWith('is_')) return { field, op: op as 'is_null' }
  return { field, op: op as ValueOperator, value: ['in', 'not_in', 'contains_any', 'contains_all'].includes(op) ? [] : ['integer', 'unsigned', 'number', 'decimal'].includes(meta.type) ? 0 : meta.type === 'boolean' ? false : '' }
}
function fieldChanged(index: number, field: string) {
  replace(index, condition(field))
}
function opChanged(index: number, op: string) {
  const filter = model.value[index]
  if (!filter || !('field' in filter)) return
  if (op.startsWith('is_'))
    replace(index, { field: filter.field, op: op as 'is_null' })
  else if (op === 'between')
    replace(index, {
      field: filter.field,
      op: 'between',
      value: { start: 0, end: 100 }
    })
  else
    replace(index, { field: filter.field, op: op as ValueOperator, value: ['in', 'not_in', 'contains_any', 'contains_all'].includes(op) ? [] : props.metadata.fields.find(field => field.key === filter.field)?.type === 'boolean' ? false : '' })
}
function valueChanged(index: number, value: string) {
  const filter = model.value[index]
  if (!filter || !('field' in filter) || !('value' in filter)) return
  const type = props.metadata.fields.find(f => f.key === filter.field)?.type
  const parse = (v: string): JsonValue =>
    ['integer', 'unsigned', 'number', 'decimal'].includes(type ?? '')
      ? Number(v)
      : type === 'boolean'
        ? v === 'true'
        : v
  if (filter.op === 'between') {
    const [start, end] = value.split(',')
    filter.value = {
      start: parse(start?.trim() ?? '') as number | string,
      end: parse(end?.trim() ?? '') as number | string
    }
  } else if (['in', 'not_in', 'contains_any', 'contains_all'].includes(filter.op))
    filter.value = value.split(',').map(v => parse(v.trim()))
  else filter.value = parse(value)
  replace(index, { ...filter })
}
function rangeChanged(index: number, bound: 'start' | 'end', value: string) {
  const filter = model.value[index]
  if (!filter || !('field' in filter) || filter.op !== 'between') return
  const type = props.metadata.fields.find(field => field.key === filter.field)?.type
  const parsed = value !== '' && ['integer', 'unsigned', 'number', 'decimal'].includes(type ?? '') ? Number(value) : value
  replace(index, { ...filter, value: { ...filter.value, [bound]: parsed } })
}
function display(filter: Filter) {
  if (!('value' in filter)) return ''
  if (filter.op === 'between')
    return `${filter.value.start ?? ''},${filter.value.end ?? ''}`
  return Array.isArray(filter.value)
    ? filter.value.join(',')
    : String(filter.value ?? '')
}
function addRule() {
  if (fields.value[0]) model.value = [...model.value, condition(fields.value[0].value)]
}
function addGroup() {
  if (fields.value[0]) model.value = [...model.value, { and: [condition(fields.value[0].value)] }]
}
function actions(index: number, filter: Filter) {
  return [
    { label: text('移除', 'Remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => {
      model.value = model.value.filter((_, i) => i !== index)
    } },
    { label: text('复制', 'Duplicate'), icon: 'i-lucide-copy', onSelect: () => {
      model.value = model.value.toSpliced(index + 1, 0, JSON.parse(JSON.stringify(filter)))
    } },
    ...('field' in filter && (props.depth ?? 0) < 3 ? [{ label: text('转换为条件组', 'Turn into group'), icon: 'i-lucide-group', onSelect: () => replace(index, { and: [filter] }) }] : [])
  ]
}
</script>

<template>
  <div class="filter-rule-group @container space-y-2.5" :class="depth ? 'rounded-lg bg-muted/50 p-3 ring ring-inset ring-default' : ''">
    <div v-for="(filter, i) in model" :key="i" class="group/rule flex items-start gap-2">
      <div class="w-18 shrink-0 pt-0.5">
        <span v-if="i === 0" class="flex h-8 items-center px-2 text-sm text-muted">{{ text('满足', 'Where') }}</span>
        <USelect
          v-else-if="i === 1"
          v-model="logic"
          size="sm"
          variant="ghost"
          :items="[{ label: text('且', 'And'), value: 'and' }, { label: text('或', 'Or'), value: 'or' }]"
          :aria-label="text('条件关系', 'Condition logic')"
          class="w-full"
        />
        <span v-else class="flex h-8 items-center px-2 text-sm text-muted">{{ logic === 'and' ? text('且', 'And') : text('或', 'Or') }}</span>
      </div>
      <template v-if="'field' in filter">
        <div class="grid min-w-0 flex-1 grid-cols-2 items-start gap-1.5 @sm:grid-cols-[minmax(120px,0.9fr)_minmax(100px,0.65fr)_minmax(140px,1.5fr)]">
          <USelectMenu
            size="sm"
            variant="outline"
            value-key="value"
            :icon="fields.find(field => field.value === filter.field)?.icon"
            :model-value="filter.field"
            :items="fields"
            :aria-label="text('筛选字段', 'Filter field')"
            @update:model-value="fieldChanged(i, String($event))"
          />
          <USelect
            size="sm"
            variant="outline"
            :model-value="filter.op"
            :items="operators(filter.field)"
            :aria-label="text('筛选运算符', 'Filter operator')"
            @update:model-value="opChanged(i, String($event))"
          />
          <div v-if="filter.op === 'between'" class="col-span-2 flex min-w-0 items-center gap-1 @sm:col-span-1">
            <UInput
              size="sm"
              variant="soft"
              class="min-w-0 flex-1"
              :model-value="filter.value.start"
              :aria-label="text('范围起点', 'Range start')"
              :placeholder="text('起点', 'From')"
              @update:model-value="rangeChanged(i, 'start', String($event))"
            />
            <span class="text-dimmed">–</span>
            <UInput
              size="sm"
              variant="soft"
              class="min-w-0 flex-1"
              :model-value="filter.value.end"
              :aria-label="text('范围终点', 'Range end')"
              :placeholder="text('终点', 'To')"
              @update:model-value="rangeChanged(i, 'end', String($event))"
            />
          </div>
          <USelectMenu
            v-else-if="!filter.op.startsWith('is_') && choices(filter.field) && ['eq', 'ne', 'in', 'not_in'].includes(filter.op)"
            size="sm"
            variant="soft"
            class="col-span-2 @sm:col-span-1"
            value-key="value"
            :items="choices(filter.field)"
            :multiple="['in', 'not_in'].includes(filter.op)"
            :model-value="'value' in filter ? filter.value as any : undefined"
            :placeholder="text('选择值', 'Select value')"
            :aria-label="text('筛选值', 'Filter value')"
            @update:model-value="replace(i, { ...filter, value: $event } as Filter)"
          />
          <UInput
            v-else-if="!filter.op.startsWith('is_')"
            size="sm"
            variant="soft"
            class="col-span-2 @sm:col-span-1"
            :model-value="display(filter)"
            :placeholder="text('输入值', 'Enter value')"
            :aria-label="text('筛选值', 'Filter value')"
            @update:model-value="valueChanged(i, String($event))"
          />
        </div>
      </template>
      <div v-else-if="'or' in filter || 'and' in filter" class="min-w-0 flex-1 py-0.5">
        <FilterGroup
          :model-value="'or' in filter ? filter.or : filter.and"
          :logic="'or' in filter ? 'or' : 'and'"
          :metadata="metadata"
          :field-labels="fieldLabels"
          :depth="(depth ?? 0) + 1"
          :field-choices="fieldChoices"
          @update:model-value="replace(i, 'or' in filter ? { or: $event } : { and: $event })"
          @update:logic="replace(i, $event === 'or' ? { or: 'or' in filter ? filter.or : filter.and } : { and: 'or' in filter ? filter.or : filter.and })"
        />
      </div>
      <UDropdownMenu
        size="sm"
        :items="actions(i, filter)"
      >
        <UButton
          icon="i-lucide-ellipsis"
          size="sm"
          color="neutral"
          variant="ghost"
          :aria-label="text('条件操作', 'Rule actions')"
        />
      </UDropdownMenu>
    </div>
    <UDropdownMenu
      size="sm"
      :content="{ align: 'start' }"
      :items="[
        { label: text('添加筛选规则', 'Add filter rule'), icon: 'i-lucide-plus', onSelect: addRule },
        ...((depth ?? 0) < 3 ? [{ label: text('添加条件组', 'Add filter group'), description: text('嵌套组合更多条件', 'A group to nest more filters'), icon: 'i-lucide-copy-plus', onSelect: addGroup }] : [])
      ]"
      :ui="{ content: 'w-60' }"
    >
      <UButton
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-plus"
        trailing-icon="i-lucide-chevron-down"
        :label="text('添加筛选规则', 'Add filter rule')"
        class="text-muted"
      />
    </UDropdownMenu>
    <div v-if="!depth" class="border-t border-default pt-2">
      <UButton
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-trash-2"
        :label="text('删除高级条件', 'Delete filter')"
        @click="emit('remove')"
      />
    </div>
  </div>
</template>
