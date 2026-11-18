<script setup lang="ts">
defineProps<{ title: string, description?: string }>()
</script>

<template>
  <section class="space-y-5">
    <div>
      <h2 class="text-base font-semibold text-highlighted">
        {{ title }}
      </h2><p v-if="description" class="mt-1 text-sm leading-6 text-muted">
        {{ description }}
      </p>
    </div>
    <div class="divide-y divide-default rounded-lg border border-default bg-elevated/40 px-5 sm:px-7">
      <slot />
    </div>
    <div v-if="$slots.footer" class="flex justify-end gap-2">
      <slot name="footer" />
    </div>
  </section>
</template>
