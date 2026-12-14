<script setup lang="ts">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const { text: translate } = useLibraryLocale()

defineProps<{
  loading: boolean | undefined
}>()
</script>

<template>
  <div class="relative" :aria-busy="loading">
    <Transition name="fade">
      <div
        v-if="loading"
        role="status"
        class="absolute inset-0 bg-default/75 flex items-center justify-center rounded-md z-10"
      >
        <span class="sr-only">{{ translate('正在加载', 'Loading') }}</span>
        <UIcon
          name="i-lucide-loader-circle"
          class="animate-spin text-muted size-6"
        />
      </div>
    </Transition>
    <slot />
  </div>
</template>
