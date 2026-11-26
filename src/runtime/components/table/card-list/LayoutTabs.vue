<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { resourceCardLayouts } from '#v/constants/table'

// Adapted from Nuxt UI v4.13.1 ThemeStudioColorModeTabs.vue (MIT, copyright Nuxt).
const model = defineModel<string | number>({ required: true })
const { text } = useLibraryLocale()
const items = computed(() => Object.entries(resourceCardLayouts).map(([value, { label: [zh, en], icon }]) => ({ value, label: text(zh, en), icon })))
</script>

<template>
  <UTabs
    v-model="model"
    :items="items"
    :content="false"
    color="neutral"
    size="xs"
    :ui="{
      label: 'sr-only',
      list: 'bg-elevated/50 ring ring-default p-0.5',
      indicator: 'bg-default inset-y-0.5',
      trigger: 'data-[state=active]:text-highlighted w-full in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:before:bg-default p-1'
    }"
    :aria-label="text('记录布局', 'Record layout')"
  />
</template>
