<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { QuickFilterRule } from '#v/composables/table/useResourceTableFilters'
import type { FilterChoice } from './filter/filterConditions'

const props = defineProps<{
  search?: string
  fields: { key: string, label: string, choices: FilterChoice[] }[]
  rules: QuickFilterRule[]
}>()
const emit = defineEmits<{
  search: [keyword: string]
  filter: [field: string, value?: FilterChoice['value']]
}>()
const { text } = useLibraryLocale()
const keyword = ref(props.search ?? '')
const controls = useTemplateRef<HTMLElement>('controls')
const { start, stop } = useTimeoutFn(submitSearch, 300, { immediate: false })

function resetSearch(value = props.search ?? '') {
  stop()
  keyword.value = value
}
watch(() => props.search, value => resetSearch(value ?? ''))

function submitSearch() {
  stop()
  emit('search', keyword.value)
}
function focusControl(key?: string) {
  const root = controls.value
  if (!key) {
    root?.querySelector('input')?.focus()
    return root?.querySelector('input') != null
  }
  const button = Array.from(root?.querySelectorAll<HTMLButtonElement>('[data-quick-field]') ?? [])
    .find(item => item.dataset.quickField === key)
  button?.focus()
  return Boolean(button)
}
function filterItems(key: string, choices: FilterChoice[]): DropdownMenuItem[] {
  const value = props.rules.find(rule => rule.field === key)?.value
  return [
    {
      type: 'checkbox',
      label: text('全部', 'All'),
      checked: value === undefined,
      onSelect: () => emit('filter', key)
    },
    ...choices.map(choice => ({
      type: 'checkbox' as const,
      label: choice.label,
      checked: choice.value === value,
      onSelect: () => emit('filter', key, choice.value)
    }))
  ]
}
defineExpose({ focusControl, resetSearch })
</script>

<template>
  <div
    ref="controls"
    class="flex shrink-0 flex-wrap items-center gap-2 px-4 py-2"
    role="region"
    :aria-label="text('快速筛选', 'Quick filters')"
  >
    <form
      v-if="search !== undefined"
      role="search"
      class="w-full @min-[32rem]:w-64"
      @submit.prevent="submitSearch"
    >
      <UInput
        v-model="keyword"
        type="search"
        icon="i-lucide-search"
        size="sm"
        class="w-full"
        :placeholder="text('搜索记录…', 'Search records…')"
        :aria-label="text('搜索记录', 'Search records')"
        @update:model-value="start()"
      />
    </form>
    <UDropdownMenu
      v-for="field in fields"
      :key="field.key"
      :items="filterItems(field.key, field.choices)"
      :content="{ align: 'start', collisionPadding: 12 }"
      size="sm"
    >
      <UButton
        size="sm"
        variant="outline"
        :color="rules.some(rule => rule.field === field.key) ? 'primary' : 'neutral'"
        :label="field.label"
        trailing-icon="i-lucide-chevron-down"
        :data-quick-field="field.key"
      />
    </UDropdownMenu>
  </div>
</template>
