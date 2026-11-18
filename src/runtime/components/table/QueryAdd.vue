<script setup lang="ts">
import { ref } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineProps<{
  items: { label: string, icon?: string, onSelect: () => void }[]
  actions?: { label: string, icon?: string, onSelect: () => void }[]
  empty?: boolean
  disabled?: boolean
  label: string
}>()
const open = ref(false)
const { text } = useLibraryLocale()
</script>

<template>
  <div :class="empty ? 'w-full' : 'inline-flex'" data-query-add :data-empty="!!empty">
    <UDropdownMenu
      v-model:open="open"
      size="sm"
      :items="[items, ...(actions?.length ? [actions] : [])]"
      :filter="{ placeholder: text('搜索字段或操作…', 'Search fields or actions…') }"
      :content="{ align: 'start', onCloseAutoFocus: (event: Event) => event.preventDefault() }"
      :ui="{ content: 'w-64 max-h-80' }"
    >
      <button
        v-if="empty"
        type="button"
        :disabled="disabled"
        class="flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-accented bg-muted/20 px-4 py-5 text-muted transition-colors hover:border-primary/50 hover:bg-muted/50 hover:text-default focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50"
        :aria-label="text('添加第一个条件', 'Add first condition')"
      >
        <UIcon name="i-lucide-plus" class="size-4" />
        <span class="text-sm">{{ text('点击添加条件', 'Click to add a condition') }}</span>
      </button>
      <UButton
        v-else
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-plus"
        :disabled="disabled"
        class="justify-center rounded-md border border-dashed border-accented"
        :label="label"
      />
    </UDropdownMenu>
  </div>
</template>
