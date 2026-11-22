<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useTemplateRef } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/ScrollArea.vue'

defineProps<{
  title: string
  closeLabel: string
  applyLabel: string
  applyIcon?: string
  count?: number
  width?: number
  loading?: boolean
  clearDisabled?: boolean
}>()
const emit = defineEmits<{ focus: [], apply: [], clear: [] }>()
const open = defineModel<boolean>('open', { required: true })
const heading = useTemplateRef<HTMLElement>('heading')
const addTarget = useTemplateRef<HTMLElement>('addTarget')
const { text } = useLibraryLocale()
function focusTitle(event: Event) {
  event.preventDefault()
  heading.value?.focus({ preventScroll: true })
  emit('focus')
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8, collisionPadding: 12, onOpenAutoFocus: focusTitle }"
  >
    <slot name="trigger" />
    <template #content>
      <div class="max-w-[calc(100vw-24px)]" :style="{ width: `${width ?? 480}px` }">
        <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-2.5">
          <h3
            ref="heading"
            tabindex="-1"
            class="font-medium outline-none"
            :class="tableAppearance.text"
          >
            {{ title }}
          </h3>
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            :aria-label="closeLabel"
            @click="open = false"
          />
        </div>
        <ScrollArea viewport-class="max-h-[min(58vh,440px)]">
          <div class="@container p-4" :style="{ '--table-query-control-height': `${tableAppearance.controlHeight}px` }">
            <slot :add-target="addTarget" />
          </div>
        </ScrollArea>
        <div class="flex flex-wrap items-center gap-2 border-t border-default px-4 py-2.5">
          <div ref="addTarget" class="flex items-center gap-2">
            <slot name="footer-start" />
          </div>
          <div class="ms-auto flex flex-wrap items-center justify-end gap-2">
            <slot name="footer" />
            <UButton
              :size="tableAppearance.size"
              color="neutral"
              variant="outline"
              :disabled="clearDisabled || loading"
              :label="text('清空', 'Clear')"
              @click="emit('clear')"
            />
            <UButton
              :size="tableAppearance.size"
              :icon="applyIcon"
              :loading="loading"
              :label="count ? `${applyLabel} · ${count}` : applyLabel"
              @click="emit('apply')"
            />
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>
