<script setup lang="ts">
import { useApp, useTheme } from '#v/composables'
import type { ButtonProps } from '@nuxt/ui/runtime/components/Button.vue.js'

defineProps<{
  label?: ButtonProps['label']
}>()

const app = useApp()
const theme = useTheme()
</script>

<template>
  <UButton
    :label="label"
    :icon="theme.sidebarSide.value === 'left' ? 'i-lucide-panel-left' : 'i-lucide-panel-right'"
    color="neutral"
    variant="ghost"
    aria-label="Toggle sidebar"
    @click="app.sidebarCollapsed.value = !app.sidebarCollapsed.value"
  />
</template>
