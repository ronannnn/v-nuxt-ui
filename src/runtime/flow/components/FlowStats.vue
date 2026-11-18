<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const { text } = useLibraryLocale()

defineProps<{
  nodeCount: number
  edgeCount: number
}>()
</script>

<template>
  <div class="bg-default rounded-md p-2 flex flex-col items-center gap-1 shadow-sm">
    <UBadge variant="outline" color="neutral" icon="i-lucide-circle-dot">
      {{ text('节点数', 'Nodes') }} {{ nodeCount }}
    </UBadge>
    <UBadge variant="outline" color="neutral" icon="i-lucide-arrow-right-left">
      {{ text('连接数', 'Connections') }} {{ edgeCount }}
    </UBadge>
  </div>
</template>
