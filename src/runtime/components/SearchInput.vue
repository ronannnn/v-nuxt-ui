<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

withDefaults(defineProps<{ label: string, placeholder?: string, variant?: 'outline' | 'soft' }>(), {
  variant: 'outline'
})
const search = defineModel<string>({ required: true })
const input = useTemplateRef('input')
const { text } = useLibraryLocale()

function clearSearch() {
  search.value = ''
  input.value?.inputRef?.focus()
}
</script>

<template>
  <UInput
    ref="input"
    v-model="search"
    type="search"
    autocomplete="off"
    leading-icon="i-lucide-search"
    size="sm"
    :variant="variant"
    :ui="{
      base: ['placeholder:text-muted [&::-webkit-search-cancel-button]:hidden', variant === 'soft' && 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary/50'],
      leadingIcon: 'text-muted',
      trailing: 'pe-1'
    }"
    :placeholder="placeholder ?? label"
    :aria-label="label"
  >
    <template v-if="search" #trailing>
      <UButton
        type="button"
        color="neutral"
        variant="link"
        size="sm"
        icon="i-lucide-circle-x"
        :ui="{ leadingIcon: 'size-3.5' }"
        :aria-label="text('清空搜索', 'Clear search')"
        @mousedown.prevent
        @click="clearSearch"
      />
    </template>
  </UInput>
</template>
