<script setup lang="ts">
import TruncateTooltip from '#v/components/TruncateTooltip.vue'

defineProps<{ text: string }>()
</script>

<template>
  <TruncateTooltip :text="text" focusable data-table-text />
</template>
