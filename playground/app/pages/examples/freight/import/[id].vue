<script setup lang="ts">
defineOptions({ name: 'FreightImportEditPage' })
definePageMeta({
  layout: 'examples',
  tabIcon: 'i-lucide-file-pen-line'
})
</script>

<template>
  <FreightOrderEditorPage direction="import" mode="edit" />
</template>
