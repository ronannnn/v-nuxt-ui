<script setup lang="ts">
import { useApp } from '#v/composables/useApp'
import { useTheme } from '#v/composables/useTheme'
import type { ButtonProps } from '@nuxt/ui'

defineProps<{
  label?: ButtonProps['label']
}>()

const app = useApp()
const theme = useTheme()
</script>

<template>
  <UButton
    :label="label"
    :aria-expanded="!app.sidebarCollapsed.value"
    :icon="theme.sidebarSide.value === 'left' ? 'i-lucide-panel-left' : 'i-lucide-panel-right'"
    color="neutral"
    variant="ghost"
    aria-label="Toggle sidebar"
    :ui="{ leadingIcon: 'size-4.5' }"
    @click="app.sidebarCollapsed.value = !app.sidebarCollapsed.value"
  />
</template>
