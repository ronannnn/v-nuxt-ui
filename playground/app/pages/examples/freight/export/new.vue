<script setup lang="ts">
defineOptions({ name: 'FreightExportCreatePage' })
definePageMeta({
  layout: 'examples',
  tabTitle: '新建出口货代单',
  tabIcon: 'i-lucide-file-plus-2'
})
</script>

<template>
  <FreightOrderEditorPage direction="export" mode="create" />
</template>
