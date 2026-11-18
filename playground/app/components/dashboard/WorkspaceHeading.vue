<script setup lang="ts">
defineProps<{ title?: string }>()
</script>

<template>
  <div class="flex min-w-0 items-center gap-3">
    <div class="flex w-4 shrink-0 justify-center">
      <ProLayoutButtonCollapse class="shrink-0" />
    </div>
    <h1 v-if="title" class="min-w-0 truncate text-sm font-semibold text-highlighted">
      {{ title }}
    </h1>
  </div>
</template>
