<script setup lang="ts">
defineProps<{ title: string, description?: string }>()
</script>

<template>
  <section class="min-w-0 overflow-hidden rounded-xl border border-default bg-default">
    <header class="flex min-h-14 flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
      <div class="min-w-0">
        <h2 class="text-sm font-semibold text-highlighted">
          {{ title }}
        </h2>
        <p v-if="description" class="mt-1 text-xs leading-5 text-muted">
          {{ description }}
        </p>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-2">
        <slot name="actions" />
      </div>
    </header>
    <slot />
    <footer v-if="$slots.footer" class="border-t border-default px-5 py-3 text-xs text-muted sm:px-6">
      <slot name="footer" />
    </footer>
  </section>
</template>
