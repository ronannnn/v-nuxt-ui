<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const { text } = useLibraryLocale()
</script>

<template>
  <UAlert
    color="neutral"
    variant="subtle"
    :title="text('代码编辑功能未启用', 'Code editor feature is disabled')"
    :description="text('请启用 vNuxtUI.features.code 后使用此字段。', 'Enable vNuxtUI.features.code to use this field.')"
  />
</template>
