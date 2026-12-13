<script setup lang="ts">
defineOptions({ name: 'FreightImportCreatePage' })
definePageMeta({
  layout: 'examples',
  tabTitle: '新建进口货代单',
  tabIcon: 'i-lucide-file-plus-2'
})
</script>

<template>
  <FreightOrderEditorPage direction="import" mode="create" />
</template>
