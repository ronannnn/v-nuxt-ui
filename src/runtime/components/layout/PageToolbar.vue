<script setup lang="ts">
import { computed } from 'vue'
import type { NavigationMenuItem } from '@nuxt/ui'
import UNavigationMenu from '@nuxt/ui/components/NavigationMenu.vue'
import { PAGE_TOOLBAR_NAV_UI } from '#v/constants/layout'

const props = withDefaults(defineProps<{
  items?: NavigationMenuItem[] | NavigationMenuItem[][]
  variant?: 'pill' | 'link'
  highlight?: boolean
  sticky?: boolean
  wrap?: boolean
  padded?: 'default' | 'compact'
  ariaLabel?: string
  navClass?: string
  navUi?: Record<string, any>
}>(), {
  variant: 'pill',
  highlight: true,
  sticky: false,
  wrap: false,
  padded: 'default'
})

const mergedNavUi = computed(() => (
  props.navUi
    ? { ...PAGE_TOOLBAR_NAV_UI, ...props.navUi }
    : PAGE_TOOLBAR_NAV_UI
))
</script>

<template>
  <div
    class="flex shrink-0 items-stretch justify-between gap-3 bg-default shadow-[inset_0_-1px_0_0_var(--ui-border)]"
    :class="[
      wrap ? 'min-h-11 flex-wrap gap-2 py-0' : 'h-11',
      sticky ? 'sticky top-0 z-10' : '',
      padded === 'compact' ? 'px-4' : 'px-4 sm:px-6'
    ]"
  >
    <div
      class="flex min-w-0 flex-1"
      :class="wrap ? 'min-h-11 flex-wrap items-center gap-2' : 'h-full items-stretch gap-3'"
    >
      <slot name="leading" />
      <UNavigationMenu
        v-if="items?.length"
        :items="items"
        :variant="variant"
        :highlight="highlight"
        :aria-label="ariaLabel"
        :class="[
          wrap
            ? '-ms-2.5 h-11'
            : '-ms-2.5 h-full min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          navClass
        ]"
        :ui="mergedNavUi"
      />
      <slot />
    </div>

    <div
      v-if="$slots.right"
      class="flex shrink-0 items-center gap-1.5"
      :class="wrap ? 'min-h-11 flex-wrap justify-end py-1' : 'h-full'"
    >
      <slot name="right" />
    </div>
  </div>
</template>
