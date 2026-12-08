<script setup lang="ts">
import type { BadgeProps } from '@nuxt/ui'
import UBadge from '@nuxt/ui/components/Badge.vue'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'

defineProps<{ size?: BadgeProps['size'], color?: BadgeProps['color'], variant?: BadgeProps['variant'], label?: BadgeProps['label'] }>()
const appearance = useTableAppearance()
</script>

<template>
  <UBadge
    :size="size ?? appearance.badgeSize"
    :color="color"
    :variant="variant ?? 'outline'"
    :label="label"
  >
    <slot>{{ label }}</slot>
  </UBadge>
</template>
