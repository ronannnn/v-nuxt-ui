<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Size } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ page: number, pageCount: number, size: Size, disabled?: boolean, onUpdatePage: (page: number) => void }>()
const { text } = useLibraryLocale()
const anchor = useTemplateRef<HTMLElement>('anchor')
const start = ref(1)
const end = ref(1)
const cursor = ref(1)
const search = ref('')
function readRange() {
  const findPage = (direction: 'previousElementSibling' | 'nextElementSibling', fallback: number) => {
    let node = anchor.value?.[direction]
    while (node) {
      if (node.matches('[data-slot="item"]')) return Number(node.textContent?.trim()) || fallback
      node = node[direction]
    }
    return fallback
  }
  start.value = findPage('previousElementSibling', 0) + 1
  end.value = findPage('nextElementSibling', props.pageCount + 1) - 1
  cursor.value = start.value
  search.value = ''
}
const items = computed<DropdownMenuItem[]>(() => {
  const select = (page: number): DropdownMenuItem => ({ label: String(page), onSelect: () => props.onUpdatePage(page) })
  if (search.value.trim()) {
    const page = Number(search.value)
    return Number.isInteger(page) && page >= start.value && page <= end.value ? [select(page)] : []
  }
  const count = Math.min(100, Math.max(0, end.value - cursor.value + 1))
  const pages = Array.from({ length: count }, (_, index) => select(cursor.value + index))
  if (cursor.value > start.value) pages.unshift({ label: text('前 100 页', 'Previous 100 pages'), icon: 'i-lucide-chevron-up', onSelect: (event) => {
    event.preventDefault()
    cursor.value = Math.max(start.value, cursor.value - 100)
  } })
  if (cursor.value + count <= end.value) pages.push({ label: text('后 100 页', 'Next 100 pages'), icon: 'i-lucide-chevron-down', onSelect: (event) => {
    event.preventDefault()
    cursor.value += count
  } })
  return pages
})
onMounted(readRange)
watch(() => [props.page, props.pageCount], async () => {
  await nextTick()
  readRange()
})
</script>

<template>
  <span ref="anchor" class="inline-flex pointer-events-auto">
    <UDropdownMenu
      v-model:search-term="search"
      :items="items"
      :size="size"
      :disabled="disabled"
      :filter="{ placeholder: text('搜索页码…', 'Search page…') }"
      :ignore-filter="true"
      :content="{ side: 'top', align: 'center' }"
      :ui="{ content: 'w-28 max-h-64', item: 'justify-center tabular-nums', itemWrapper: 'flex-none' }"
      @update:open="value => { if (value) readRange() }"
    >
      <UButton
        icon="i-lucide-ellipsis"
        :size="size"
        color="neutral"
        variant="ghost"
        :aria-label="text('选择省略页码', 'Select omitted page')"
        :disabled="disabled"
      />
    </UDropdownMenu>
  </span>
</template>
