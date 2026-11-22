<script setup lang="ts" generic="T">
import type { WhereQueryOption, WhereQueryItem } from '#v/types'
import { computed, watch, useTemplateRef } from 'vue'
import TableQueryWhereSimpleItemOprInput from '#v/components/table/query/filter/simple/item/opr/Input.vue'
import TableQueryWhereSimpleItemOprInputNumber from '#v/components/table/query/filter/simple/item/opr/InputNumber.vue'
import TableQueryWhereSimpleItemOprSelect from '#v/components/table/query/filter/simple/item/opr/Select.vue'
import TableQueryWhereSimpleItemOprDatePicker from '#v/components/table/query/filter/simple/item/opr/DatePicker.vue'
import TableQueryWhereSimpleItemOprAsyncSelect from '#v/components/table/query/filter/simple/item/opr/AsyncSelect.vue'

const props = defineProps<{
  options: WhereQueryOption<T>[]
  fetching?: boolean
  triggerFetching?: () => Promise<void>
}>()
const whereQueryItem = defineModel<WhereQueryItem<T>>('whereQueryItem', { required: true })

const option = computed<WhereQueryOption<T>>(() =>
  props.options.find(option => option.field === whereQueryItem.value.field)
  ?? { type: 'unknown', field: 'unknown', label: '未知字段' })

watch(
  () => option.value?.custom,
  (newCustom) => {
    if (whereQueryItem.value.custom === newCustom) return
    whereQueryItem.value = { ...whereQueryItem.value, custom: newCustom }
  },
  { immediate: true }
)

const itemRef = useTemplateRef('item')
defineExpose({
  // ref 可能指向自定义组件（type: 'custom'），未必实现 focus，做一次可选调用
  focus: () => (itemRef.value as { focus?: () => void } | null)?.focus?.()
})
</script>

<template>
  <TableQueryWhereSimpleItemOprInput
    v-if="option!.type === 'input'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :label="option.label || whereQueryItem.field"
    :disabled="fetching"
    :trigger-fetching="triggerFetching"
  />
  <TableQueryWhereSimpleItemOprInputNumber
    v-else-if="option.type === 'input-number'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :label="option.label || whereQueryItem.field"
    :disabled="fetching"
    :trigger-fetching="triggerFetching"
  />
  <TableQueryWhereSimpleItemOprSelect
    v-else-if="option!.type === 'select'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :disabled="fetching"
    v-bind="option"
    rounded-none
  />
  <TableQueryWhereSimpleItemOprDatePicker
    v-else-if="option!.type === 'date-picker'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :disabled="fetching"
    rounded-none
  />
  <TableQueryWhereSimpleItemOprAsyncSelect
    v-else-if="option!.type === 'async-select'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :disabled="fetching"
    v-bind="option"
    rounded-none
  />
  <component
    :is="(option as any).component"
    v-else-if="option!.type === 'custom'"
    ref="item"
    v-model:where-query-item="whereQueryItem"
    class="min-w-0 flex-1"
    :disabled="fetching"
    :trigger-fetching="triggerFetching"
    v-bind="(option as any).componentProps"
  />
</template>
