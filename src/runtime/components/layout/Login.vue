<script setup lang="ts">
defineProps<{
  title: string
  backgroundImage?: string
  backgroundImageClass?: string
  backgroundAlt?: string
  logo?: string
  logoAlt?: string
  logoClass?: string
}>()
</script>

<template>
  <div class="fixed inset-0 flex flex-col items-center justify-center px-3">
    <img
      v-if="backgroundImage"
      :src="backgroundImage"
      :alt="backgroundAlt ?? title"
      class="absolute h-screen w-screen object-cover object-left opacity-8"
      :class="backgroundImageClass"
    >
    <UCard class="z-10 w-full max-w-md">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <img
            v-if="logo"
            :src="logo"
            :alt="logoAlt ?? title"
            class="h-9"
            :class="logoClass"
          >
          <div class="text-lg font-bold">
            {{ title }}
          </div>
        </div>
      </template>
      <slot />
    </UCard>
  </div>
</template>
