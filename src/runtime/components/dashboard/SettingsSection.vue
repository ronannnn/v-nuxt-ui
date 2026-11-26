<script setup lang="ts">
defineProps<{ title?: string, description?: string, compact?: boolean }>()
</script>

<template>
  <section :class="compact ? 'space-y-1.5' : 'space-y-2.5'">
    <div v-if="title || description">
      <h2 v-if="title" :class="compact ? 'text-xs font-medium text-muted' : 'text-sm font-medium text-muted'">
        {{ title }}
      </h2><p v-if="description" class="mt-1 text-xs leading-5 text-muted">
        {{ description }}
      </p>
    </div>
    <div
      class="bg-default"
      :class="compact
        ? 'rounded-lg border border-default p-1'
        : 'divide-y divide-default/60 rounded-xl border border-default px-4 sm:px-5'"
    >
      <slot />
      <div v-if="$slots.footer" class="flex flex-wrap justify-end gap-2 py-4">
        <slot name="footer" />
      </div>
    </div>
  </section>
</template>
