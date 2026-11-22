<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { isEmptyString } from '#v/utils/string'
import type { InputProps } from '@nuxt/ui'

defineProps<{
  disabled?: boolean
  trailingString?: string
} & Pick<InputProps, 'placeholder'>>()

const modelValue = defineModel<string | null | undefined>('modelValue', { required: true })
const numberModelValue = computed<number | null>({
  get: () => (modelValue.value !== null && modelValue.value !== undefined && modelValue.value !== '') ? Number(modelValue.value) : null,
  set(newValue) {
    if (newValue === null || newValue === undefined || isEmptyString(newValue.toString()) || Number.isNaN(Number(newValue))) {
      modelValue.value = ''
      return
    }
    modelValue.value = newValue.toString()
  }
})
const input = useTemplateRef('input')
</script>

<template>
  <UFieldGroup class="w-full">
    <UInput
      ref="input"
      v-model="numberModelValue"
      class="w-full"
      type="number"
      icon="i-lucide-hash"
      :ui="{ trailing: 'pe-1' }"
      :disabled="disabled"
      :placeholder="placeholder"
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
            modelValue = ''
            input?.inputRef?.focus()
          }"
        />
      </template>
    </UInput>
    <UButton
      v-if="!isEmptyString(trailingString)"
      :label="trailingString"
      variant="outline"
      color="neutral"
      disabled
    />
  </UFieldGroup>
</template>
