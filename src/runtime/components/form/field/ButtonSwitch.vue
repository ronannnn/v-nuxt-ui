<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineProps<{
  disabled?: boolean
  yesLabel?: string
  noLabel?: string
}>()
const value = defineModel<boolean | undefined | null>('modelValue', { required: true })
const { text } = useLibraryLocale()
</script>

<template>
  <UFieldGroup class="w-full">
    <UButton
      :label="yesLabel ?? text('是', 'Yes')"
      :disabled="disabled"
      :color="value === true ? 'primary' : 'neutral'"
      :variant="value === true ? 'subtle' : 'outline'"
      block
      @click="value = true"
    />
    <UButton
      :label="noLabel ?? text('否', 'No')"
      :disabled="disabled"
      :color="value === false ? 'primary' : 'neutral'"
      :variant="value === false ? 'subtle' : 'outline'"
      block
      @click="value = false"
    />
  </UFieldGroup>
</template>
