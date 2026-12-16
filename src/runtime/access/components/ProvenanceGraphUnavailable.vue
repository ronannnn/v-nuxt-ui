<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const { text } = useLibraryLocale()
</script>

<template>
  <UAlert
    color="neutral"
    variant="subtle"
    :title="text('溯源图谱功能未启用', 'Provenance graph is unavailable')"
    :description="text('请启用 vNuxtUI.features.flow 并安装 @vue-flow/core 后查看权限溯源图谱。', 'Enable vNuxtUI.features.flow and install @vue-flow/core to view the provenance graph.')"
  />
</template>
