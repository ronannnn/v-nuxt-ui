<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { resourceCardLayouts } from '#v/constants/table'

// Adapted from Nuxt UI v4.13.1 ThemeStudioColorModeTabs.vue (MIT, copyright Nuxt).
const model = defineModel<string | number>({ required: true })
const { text } = useLibraryLocale()
const items = computed(() => Object.entries(resourceCardLayouts).map(([value, { label, description, icon }]) => ({
  value,
  label: value === 'auto' ? text('自动', 'Auto') : text(label[0], label[1]),
  description: text(description[0], description[1]),
  icon
})))
</script>

<template>
  <UTabs
    v-model="model"
    :items="items"
    :content="false"
    color="neutral"
    size="xs"
    class="w-full"
    :ui="{
      list: 'bg-elevated/50 p-0.5',
      indicator: 'bg-default inset-y-0.5',
      trigger: 'data-[state=active]:text-highlighted shrink-0 in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:before:bg-default p-1 whitespace-nowrap',
      leadingIcon: 'size-3.5'
    }"
    :aria-label="text('记录布局', 'Record layout')"
  >
    <template #default="{ item }">
      <UTooltip :text="item.description" :content="{ side: 'top', sideOffset: 6 }">
        <span class="after:absolute after:inset-0">
          {{ item.label }}
          <span class="sr-only">. {{ item.description }}</span>
        </span>
      </UTooltip>
    </template>
  </UTabs>
</template>
