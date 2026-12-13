<script setup lang="ts">
defineOptions({ name: 'FreightExportEditPage' })
definePageMeta({
  layout: 'examples',
  tabIcon: 'i-lucide-file-pen-line'
})
</script>

<template>
  <FreightOrderEditorPage direction="export" mode="edit" />
</template>
