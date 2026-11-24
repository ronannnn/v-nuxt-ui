<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useTemplateRef } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/ScrollArea.vue'

const props = defineProps<{
  title: string
  closeLabel: string
  applyLabel: string
  applyIcon?: string
  width?: number
  loading?: boolean
  dirty?: boolean
  showApplyShortcut?: boolean
  clearDisabled?: boolean
  applyDisabled?: boolean
  emptyState?: { icon: string, title: string, description?: string }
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
function onPointerDownOutside(event: Event) {
  const detail = (event as CustomEvent<{ originalEvent?: Event }>).detail
  const target = detail?.originalEvent?.target ?? event.target
  if (!(target instanceof Node) || !target.isConnected) {
    event.preventDefault()
    return
  }
  // When an inner USelect / UDropdownMenu locks pointer-events on body, clicking its trigger again
  // hits documentElement/body instead of the trigger; keep the QueryPanel open so the inner layer handles it.
  if (document.body.style.pointerEvents === 'none' || target === document.documentElement || target === document.body) {
    event.preventDefault()
    return
  }
  if (target instanceof Element && target.closest('[data-active-filter-chip], [data-active-sort-chip], [data-column-sort], [data-dismissable-layer], [data-save-query-popover], [data-filter-overflow-popover], [role="listbox"], [role="menu"]')) {
    event.preventDefault()
  }
}
function onFocusOutside(event: Event) {
  const detail = (event as CustomEvent<{ originalEvent?: Event }>).detail
  const target = detail?.originalEvent?.target ?? event.target
  if (target instanceof Element && target.closest('[data-active-sort-chip], [data-column-sort], [data-dismissable-layer], [data-save-query-popover], [data-filter-overflow-popover], [role="listbox"], [role="menu"], [role="dialog"]')) {
    event.preventDefault()
  }
}
function onShortcutApply() {
  if (!props.applyDisabled && !props.loading) emit('apply')
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8, collisionPadding: 12, onOpenAutoFocus: focusTitle, onPointerDownOutside, onFocusOutside }"
  >
    <slot name="trigger" />
    <template #content>
      <div
        class="max-w-[calc(100vw-24px)]"
        :style="{ width: `${width ?? 480}px` }"
        @keydown.meta.enter.prevent="onShortcutApply"
        @keydown.ctrl.enter.prevent="onShortcutApply"
      >
        <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-2.5">
          <div class="flex items-center gap-2">
            <h3
              ref="heading"
              tabindex="-1"
              class="font-medium outline-none"
              :class="tableAppearance.text"
            >
              {{ title }}
            </h3>
            <UBadge
              v-if="dirty"
              size="xs"
              color="warning"
              variant="subtle"
            >
              {{ text('未应用', 'Not applied') }}
            </UBadge>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-1">
            <UButton
              :size="tableAppearance.size"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              :aria-label="closeLabel"
              @click="open = false"
            />
          </div>
        </div>
        <ScrollArea viewport-class="max-h-[min(58vh,440px)]">
          <div class="@container p-4" :style="{ '--table-query-control-height': `${tableAppearance.controlHeight}px` }">
            <UEmpty
              v-if="emptyState"
              v-bind="emptyState"
              :as="{ title: 'h4' }"
              variant="naked"
              size="xs"
              class="py-2 sm:py-2 lg:py-2"
            />
            <slot :add-target="addTarget" />
          </div>
        </ScrollArea>
        <slot name="above-footer" />
        <div class="flex flex-wrap items-center gap-2 border-t border-default px-4 py-2.5">
          <div ref="addTarget" class="flex items-center gap-2">
            <slot name="footer-start" />
          </div>
          <div class="ms-auto flex flex-wrap items-center justify-end gap-2">
            <slot name="footer-actions" />
            <UButton
              :size="tableAppearance.size"
              color="neutral"
              variant="outline"
              :disabled="clearDisabled || loading"
              :label="text('清空条件', 'Clear rules')"
              @click="emit('clear')"
            />
            <UButton
              :size="tableAppearance.size"
              :icon="applyIcon"
              :disabled="applyDisabled"
              :loading="loading"
              :label="applyLabel"
              @click="emit('apply')"
            >
              <template v-if="showApplyShortcut" #trailing>
                <span class="hidden items-center gap-0.5 sm:inline-flex">
                  <UKbd size="sm" variant="subtle" class="bg-inverted/15 text-inverted ring-0">
                    ⌘
                  </UKbd>
                  <UKbd size="sm" variant="subtle" class="bg-inverted/15 text-inverted ring-0">
                    ↵
                  </UKbd>
                </span>
              </template>
            </UButton>
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>
