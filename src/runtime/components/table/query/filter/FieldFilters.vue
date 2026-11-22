<script setup lang="ts" generic="T">
import { computed, useId, nextTick } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import type { WhereQuery, WhereQueryOption, WhereQueryItem } from '#v/types'
import OriginalField from './simple/item/index.vue'
import Dnd from '#v/components/Dnd.client.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { tableWhereQueryItemIconMap } from '#v/constants/table'

const props = defineProps<{ options: WhereQueryOption<T>[], columns?: number, submit: () => Promise<void> }>()
const model = defineModel<WhereQuery<T>>()
const { text } = useLibraryLocale()
const dragGroup = `field-filters-${useId()}`
const rows = computed(() => model.value?.items ?? [])
const fieldRefs = new Map<string, { focus: () => unknown }>()
function setFieldRef(field: string, value: Element | ComponentPublicInstance | null) {
  if (value && 'focus' in value && typeof value.focus === 'function') fieldRefs.set(field, value as { focus: () => unknown })
  else fieldRefs.delete(field)
}
async function focusField(field: string) {
  const option = props.options.find(option => option.field === field)
  if (!option) return false
  if (!rows.value.some(item => item.field === field)) {
    const opr = option.type === 'select' ? 'in' : option.type === 'date-picker' ? 'range_gte_lte' : option.type === 'input-number' ? 'eq' : 'like'
    model.value = { ...model.value, items: [...rows.value, { field: option.field, opr, value: null }] }
  }
  await nextTick()
  const editor = fieldRefs.get(field)
  if (!editor) return false
  await editor.focus()
  return true
}
const available = computed(() => props.options.filter(option => !rows.value.some(row => row.field === option.field)))
const addItems = computed(() => available.value.map(option => ({
  label: option.label,
  icon: tableWhereQueryItemIconMap.get(option.type),
  onSelect: () => {
    void focusField(String(option.field))
  }
})))
defineExpose({ focusField, addItems })
function sectionOf(item: WhereQueryItem<T>) {
  return item.whereQuerySection ?? (props.options.find(option => option.field === item.field)?.preferred === false ? 'other' : 'preferred')
}
const sections = computed(() => [
  { key: 'preferred' as const, label: text('常用查询条件', 'Common filters'), items: rows.value.filter(item => sectionOf(item) === 'preferred') },
  { key: 'other' as const, label: text('其他查询条件', 'Other filters'), items: rows.value.filter(item => sectionOf(item) === 'other') }
])
function update(item: WhereQueryItem<T>) {
  model.value = { ...model.value, items: rows.value.map(row => row.field === item.field ? item : row) }
}
function reorder(section: 'preferred' | 'other', items: WhereQueryItem<T>[]) {
  const rest = rows.value.filter(row => sectionOf(row) !== section && !items.some(item => item.field === row.field))
  const moved = items.map(item => ({ ...item, whereQuerySection: section }))
  model.value = { ...model.value, items: section === 'preferred' ? [...moved, ...rest] : [...rest, ...moved] }
}
function move(field: string, section: 'preferred' | 'other') {
  const item = rows.value.find(row => row.field === field)
  if (item) update({ ...item, whereQuerySection: section })
}
</script>

<template>
  <div v-if="rows.length" class="@container space-y-4">
    <template v-for="section in sections" :key="section.key">
      <div v-if="section.items.length" class="space-y-2">
        <h4 v-if="sections.every(group => group.items.length)" class="text-xs font-medium text-dimmed">
          {{ section.label }}
        </h4>
        <Dnd
          :model-value="section.items"
          :group="dragGroup"
          handle=".where-query-handle"
          class="grid grid-cols-1 gap-2"
          :class="columns ? '@lg:grid-cols-[repeat(var(--filter-columns),minmax(0,1fr))]' : '@2xl:grid-cols-2 @4xl:grid-cols-3 @6xl:grid-cols-4'"
          :style="{ '--filter-columns': columns }"
          @update:model-value="reorder(section.key, $event)"
        >
          <OriginalField
            v-for="item in section.items"
            :key="item.field"
            :ref="value => setFieldRef(String(item.field), value)"
            :where-query-item="item"
            :options="options"
            :section="section.key"
            :trigger-fetching="submit"
            handle-class-name="where-query-handle"
            :class="options.find(option => option.field === item.field)?.type === 'date-picker' && ['col-span-full', !columns && '@6xl:col-span-2']"
            :on-remove="field => model = { ...model, items: rows.filter(row => row.field !== field) }"
            @update:where-query-item="update"
            @move-section="move"
          />
        </Dnd>
      </div>
    </template>
  </div>
</template>
