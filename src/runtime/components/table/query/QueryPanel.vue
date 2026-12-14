<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useTemplateRef } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'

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
function onCloseAutoFocus(event: Event) {
  const active = document.activeElement
  if (document.querySelector('[data-query-panel]') || active?.closest('[data-query-panel], [role="dialog"], [role="menu"]')) {
    event.preventDefault()
  }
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
  if (target instanceof Element && target.closest('[data-query-panel], [data-active-filter-chip], [data-active-sort-chip], [data-column-sort], [data-dismissable-layer], [data-save-query-popover], [data-filter-overflow-popover], [role="listbox"], [role="menu"]')) {
    event.preventDefault()
  }
}
function onFocusOutside(event: Event) {
  const detail = (event as CustomEvent<{ originalEvent?: Event }>).detail
  const target = detail?.originalEvent?.target ?? event.target
  if (target instanceof Element && target.closest('[data-query-panel], [data-active-filter-chip], [data-active-sort-chip], [data-column-sort], [data-dismissable-layer], [data-save-query-popover], [data-filter-overflow-popover], [role="listbox"], [role="menu"], [role="dialog"]')) {
    event.preventDefault()
  }
}
function onShortcutApply() {
  if (!props.applyDisabled && props.dirty && !props.loading) emit('apply')
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 8, collisionPadding: 12, onOpenAutoFocus: focusTitle, onCloseAutoFocus, onPointerDownOutside, onFocusOutside }"
  >
    <slot name="trigger" />
    <template #content>
      <div
        data-query-panel
        class="flex max-h-[min(70vh,520px)] max-w-[calc(100vw-24px)] flex-col overflow-hidden sm:flex-row"
        :class="$slots.sidebar && 'sm:min-h-60'"
        :style="{ width: `${(width ?? 448) + ($slots.sidebar ? 160 : 0)}px` }"
        @keydown.meta.enter.prevent="onShortcutApply"
        @keydown.ctrl.enter.prevent="onShortcutApply"
      >
        <aside
          v-if="$slots.sidebar"
          class="flex max-h-36 shrink-0 flex-col border-b border-default bg-muted/25 sm:relative sm:max-h-none sm:w-40 sm:border-e sm:border-b-0"
        >
          <div class="flex min-h-0 flex-1 flex-col sm:absolute sm:inset-0">
            <slot name="sidebar" />
          </div>
        </aside>
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <div class="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-default px-3">
            <h3
              ref="heading"
              tabindex="-1"
              class="text-xs font-medium text-highlighted outline-none"
            >
              {{ title }}
            </h3>
            <div class="flex flex-wrap items-center justify-end gap-1">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-x"
                :aria-label="closeLabel"
                @click="open = false"
              />
            </div>
          </div>
          <ScrollArea viewport-class="max-h-[min(56vh,420px)]" class="min-h-0 flex-1">
            <div class="@container p-3" :style="{ '--table-query-control-height': `${tableAppearance.controlHeight}px` }">
              <UEmpty
                v-if="emptyState"
                v-bind="emptyState"
                :as="{ title: 'h4' }"
                variant="naked"
                size="xs"
                class="py-1.5 sm:py-1.5 lg:py-1.5"
              />
              <slot :add-target="addTarget" />
            </div>
          </ScrollArea>
          <slot name="above-footer" />
          <div class="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-default px-3 py-2">
            <div ref="addTarget" class="flex items-center gap-1.5">
              <slot name="footer-start" />
            </div>
            <div class="ms-auto flex flex-wrap items-center justify-end gap-1.5">
              <slot name="footer-actions" />
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                :disabled="clearDisabled || loading"
                :label="text('清空条件', 'Clear rules')"
                @click="emit('clear')"
              />
              <UButton
                size="xs"
                :color="dirty && !applyDisabled ? 'primary' : 'neutral'"
                :variant="dirty && !applyDisabled ? 'solid' : 'soft'"
                :icon="applyIcon"
                :disabled="applyDisabled || !dirty || loading"
                :loading="loading"
                :label="applyLabel"
                @click="emit('apply')"
              >
                <template v-if="showApplyShortcut" #trailing>
                  <span class="hidden items-center gap-0.5 sm:inline-flex">
                    <UKbd
                      size="sm"
                      variant="subtle"
                      :class="dirty && !applyDisabled ? 'bg-inverted/15 text-inverted ring-0' : 'bg-elevated text-dimmed ring-0'"
                    >
                      ⌘
                    </UKbd>
                    <UKbd
                      size="sm"
                      variant="subtle"
                      :class="dirty && !applyDisabled ? 'bg-inverted/15 text-inverted ring-0' : 'bg-elevated text-dimmed ring-0'"
                    >
                      ↵
                    </UKbd>
                  </span>
                </template>
              </UButton>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UPopover>
</template>
