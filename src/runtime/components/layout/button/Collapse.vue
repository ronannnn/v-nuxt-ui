<script setup lang="ts">
import { useApp } from '#v/composables/useApp'
import { useTheme } from '#v/composables/useTheme'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { ButtonProps } from '@nuxt/ui'

const props = withDefaults(defineProps<{
  label?: ButtonProps['label']
  size?: ButtonProps['size']
}>(), {
  label: undefined,
  size: 'sm'
})

const app = useApp()
const theme = useTheme()
const { text } = useLibraryLocale()
</script>

<template>
  <UButton
    :label="label"
    :size="props.size"
    :aria-expanded="!app.sidebarCollapsed.value"
    :icon="app.sidebarCollapsed.value
      ? (theme.sidebarSide.value === 'left' ? 'i-lucide-panel-left-open' : 'i-lucide-panel-right-open')
      : (theme.sidebarSide.value === 'left' ? 'i-lucide-panel-left' : 'i-lucide-panel-right')"
    color="neutral"
    variant="ghost"
    :aria-label="app.sidebarCollapsed.value ? text('展开侧边栏', 'Expand sidebar') : text('收起侧边栏', 'Collapse sidebar')"
    :ui="{ leadingIcon: props.size === 'sm' ? 'size-4' : 'size-4.5' }"
    @click="app.sidebarCollapsed.value = !app.sidebarCollapsed.value"
  />
</template>
