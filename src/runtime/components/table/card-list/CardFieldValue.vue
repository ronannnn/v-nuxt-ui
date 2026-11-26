<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { ResourceCardValue } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import CellCopyButton from '../CellCopyButton.vue'

defineProps<{ field: ResourceCardValue, formatted: string, copyable: boolean }>()
const value = useTemplateRef<HTMLElement>('value')
const { text } = useLibraryLocale()
</script>

<template>
  <div class="group/cell inline-flex w-fit min-w-0 max-w-full items-end gap-1 align-top">
    <div ref="value" class="min-w-0">
      <slot>{{ formatted }}</slot>
    </div>
    <CellCopyButton
      v-if="copyable && field.value != null && field.value !== '' && (formatted !== '—' || $slots.default)"
      :text="() => value?.textContent ?? ''"
      :label="text(`复制 ${field.label}`, `Copy ${field.label}`)"
    />
  </div>
</template>
