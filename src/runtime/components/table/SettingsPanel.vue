<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

defineProps<{
  title: string
  description: string
  navigation?: NavigationMenuItem[]
  resetLabel: string
  resetDisabled?: boolean
}>()
const emit = defineEmits<{ reset: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :description="description"
    :overlay="false"
    :modal="false"
    :content="{ onInteractOutside: (event: Event) => event.preventDefault() }"
    :close="{ size: 'sm' }"
    inset
    side="right"
    class="table-settings-panel sm:max-w-md"
  >
    <template #body>
      <div class="flex min-h-0 flex-1 flex-col">
        <div v-if="navigation?.length" class="relative z-10 shrink-0 border-b border-default px-4">
          <UNavigationMenu
            :items="navigation"
            :aria-label="title"
            variant="pill"
            highlight
            class="-mx-2.5 -mb-px"
          />
        </div>
        <slot />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full items-center justify-between gap-3">
        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-rotate-ccw"
            :disabled="resetDisabled"
            :label="resetLabel"
            @click="emit('reset')"
          />
          <slot name="footer-actions" />
        </div>
        <UButton
          size="sm"
          color="neutral"
          variant="subtle"
          icon="i-lucide-panel-right-close"
          :label="text('收起', 'Close panel')"
          class="shrink-0"
          @click="open = false"
        />
      </div>
    </template>
  </USlideover>
</template>

<style scoped>
:global(.table-settings-panel > [data-slot="header"] [data-slot="description"]) {
  margin-top: 0.375rem;
}

:global(.table-settings-panel > [data-slot="body"]) {
  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}
</style>
