<script setup lang="ts">
import { computed, onActivated, onDeactivated, ref } from 'vue'
import type { SplitterItem } from '@nuxt/ui'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  defaultSize?: number
  minSize?: number
  maxSize?: number
  mobileTitle?: string
  mobileTriggerLabel?: string
}>(), {
  defaultSize: 32,
  minSize: 24,
  maxSize: 44,
  mobileTitle: undefined,
  mobileTriggerLabel: undefined
})

const mobileListOpen = defineModel<boolean>('mobileListOpen', { default: false })
const { text } = useLibraryLocale()

const splitterActive = ref(true)
onActivated(() => {
  splitterActive.value = true
})
onDeactivated(() => {
  splitterActive.value = false
})

const splitItems = computed<SplitterItem[]>(() => [
  { id: 'split-list', slot: 'list', defaultSize: props.defaultSize, minSize: props.minSize, maxSize: props.maxSize },
  { id: 'split-detail', slot: 'detail', minSize: 45 }
])
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex shrink-0 items-center justify-between gap-2 border-b border-default px-3 py-2 lg:hidden">
      <UButton
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-panel-left"
        :label="mobileTriggerLabel ?? text('列表目录', 'Browse list')"
        @click="mobileListOpen = true"
      />
      <slot name="mobile-bar" />
    </div>

    <div class="hidden min-h-0 flex-1 overflow-hidden lg:flex">
      <USplitter
        :items="splitItems"
        :disabled="!splitterActive"
        :ui="{
          root: 'min-h-0 flex-1',
          panel: 'min-h-0 min-w-0 flex flex-col overflow-hidden',
          handle: 'bg-border w-px hover:bg-primary/50 transition-colors'
        }"
      >
        <template #list>
          <slot name="list" />
        </template>
        <template #detail>
          <slot name="detail" />
        </template>
      </USplitter>
    </div>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
      <slot name="detail" />
    </div>

    <USlideover
      v-model:open="mobileListOpen"
      side="left"
      :title="mobileTitle ?? text('列表', 'Items')"
      :ui="{ body: 'p-0 sm:p-0 flex-1 flex flex-col overflow-hidden' }"
    >
      <template #body>
        <slot name="list" />
      </template>
    </USlideover>
  </div>
</template>
