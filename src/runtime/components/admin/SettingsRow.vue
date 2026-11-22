<script setup lang="ts">
defineProps<{ label: string, description?: string, labelFor?: string, minHeight?: number }>()
</script>

<template>
  <div
    class="flex items-center justify-between gap-3 sm:gap-5"
    :class="minHeight === undefined ? 'min-h-13 py-3' : 'py-px'"
    :style="{ minHeight: minHeight === undefined ? undefined : `${minHeight}px` }"
  >
    <div class="min-w-0">
      <label
        v-if="labelFor"
        :for="labelFor"
        class="block text-sm font-medium text-highlighted"
      >{{ label }}</label>
      <h3 v-else class="text-sm font-medium text-highlighted">
        {{ label }}
      </h3>
      <p v-if="description" class="mt-0.5 text-xs text-muted" :class="minHeight === undefined ? 'leading-5' : 'leading-4'">
        {{ description }}
      </p>
    </div>
    <div class="max-w-full shrink-0">
      <slot />
    </div>
  </div>
</template>
