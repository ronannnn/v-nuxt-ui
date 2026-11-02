<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { InputProps } from '@nuxt/ui'

defineProps<{
  disabled?: boolean
  onTriggerSubmit?: (e: Event) => void
  enterKeydownSubmit?: boolean
} & Pick<InputProps, 'placeholder'>>()

const modelValue = defineModel<string | undefined>('modelValue', { required: true })
const input = useTemplateRef('input')
</script>

<template>
  <UInput
    ref="input"
    v-model="modelValue"
    class="w-full"
    :disabled="disabled"
    :placeholder="placeholder"
    :model-modifiers="{ trim: true }"
    :ui="{ trailing: 'pe-1' }"
    @keydown.enter="(e: Event) => {
      if (enterKeydownSubmit) {
        onTriggerSubmit?.(e)
      }
    }"
  >
    <template v-if="!disabled && modelValue?.length" #trailing>
      <UButton
        color="neutral"
        variant="link"
        size="sm"
        icon="i-lucide-circle-x"
        :ui="{
          leadingIcon: 'size-3 text-dimmed'
        }"
        aria-label="Clear input"
        @click="() => {
          modelValue = undefined
          input?.inputRef?.focus()
        }"
      />
    </template>
  </UInput>
</template>
