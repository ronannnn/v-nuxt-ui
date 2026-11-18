<script setup lang="ts">
import type { EmptyProps } from '@nuxt/ui'

const props = withDefaults(defineProps<EmptyProps & { extraClass?: string }>(), {
  variant: 'naked', icon: 'i-lucide-inbox', title: '暂无数据', size: 'xs'
})
</script>

<template>
  <UEmpty v-bind="props" :class="extraClass" class="h-full">
    <template v-for="(_, name) in $slots" :key="name" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps || {}" />
    </template>
  </UEmpty>
</template>
