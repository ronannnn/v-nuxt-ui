<script setup lang="ts">
defineProps<{ label: string, description?: string }>()
</script>

<template>
  <div class="flex items-center justify-between gap-6 py-5">
    <div class="min-w-0">
      <h3 class="text-sm font-medium text-highlighted">
        {{ label }}
      </h3><p v-if="description" class="mt-1 text-sm leading-6 text-muted">
        {{ description }}
      </p>
    </div>
    <div class="shrink-0">
      <slot />
    </div>
  </div>
</template>
