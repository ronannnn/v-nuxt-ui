<script setup lang="ts">
defineProps<{ title: string, description?: string }>()
</script>

<template>
  <section class="space-y-2.5">
    <div>
      <h2 class="text-sm font-medium text-muted">
        {{ title }}
      </h2><p v-if="description" class="mt-1 text-xs leading-5 text-muted">
        {{ description }}
      </p>
    </div>
    <div class="divide-y divide-default/60 rounded-xl border border-default bg-default px-4 sm:px-5">
      <slot />
      <div v-if="$slots.footer" class="flex flex-wrap justify-end gap-2 py-4">
        <slot name="footer" />
      </div>
    </div>
  </section>
</template>
