<script setup lang="ts" generic="Region extends string">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { usePreferredReducedMotion } from '@vueuse/core'
import type Sortable from 'sortablejs'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'

const props = withDefaults(defineProps<{
  region: Region
  name?: string
  count: number
  emptyDescription?: string
  group: string
  sort?: boolean
  dragDisabled?: boolean
}>(), { sort: true })
const emit = defineEmits<{ move: [key: string, from: Region, to: Region, newIndex: number] }>()
const list = useTemplateRef<HTMLElement>('list')
const motion = usePreferredReducedMotion()
let sortable: Sortable | undefined
let disposed = false
let originalNextSibling: ChildNode | null = null

onMounted(async () => {
  const { default: SortableCtor } = await import('sortablejs')
  if (disposed || !list.value) return
  sortable = SortableCtor.create(list.value, {
    group: props.group,
    handle: '[data-field-settings-handle]',
    sort: props.sort,
    disabled: props.dragDisabled,
    animation: motion.value === 'reduce' ? 0 : 150,
    forceFallback: true,
    fallbackOnBody: true,
    emptyInsertThreshold: 12,
    ghostClass: 'sortable-ghost',
    fallbackClass: 'sortable-fallback',
    delay: 120,
    delayOnTouchOnly: true,
    onChoose({ item }) {
      originalNextSibling = item.nextSibling
    },
    onEnd({ item, from, to, oldIndex, newIndex }) {
      // Restore the node before Vue's slot boundary, even when it was the last row.
      const anchor = originalNextSibling
      originalNextSibling = null
      if (item.parentNode !== from || item.nextSibling !== anchor) {
        from.insertBefore(item, anchor?.parentNode === from ? anchor : null)
      }

      const key = item.dataset.fieldSettingsKey
      const fromRegion = from.dataset.fieldSettingsRegion as Region | undefined
      const toRegion = to.dataset.fieldSettingsRegion as Region | undefined
      if (!key || !fromRegion || !toRegion || oldIndex == null || newIndex == null) return
      if (from === to && oldIndex === newIndex) return
      emit('move', key, fromRegion, toRegion, newIndex)
    }
  })
})

watch(() => props.sort, sort => sortable?.option('sort', sort))
watch(() => props.dragDisabled, disabled => sortable?.option('disabled', disabled))
watch(motion, value => sortable?.option('animation', value === 'reduce' ? 0 : 150))
onBeforeUnmount(() => {
  disposed = true
  sortable?.destroy()
})
</script>

<template>
  <component
    :is="name ? SettingsSection : 'div'"
    v-bind="name ? { title: `${name} · ${count}`, compact: true } : {}"
    class="min-w-0"
  >
    <div class="relative min-h-0">
      <div
        ref="list"
        :data-field-settings-region="region"
        class="peer flex select-none flex-col"
        :class="[
          name && 'gap-0.5',
          dragDisabled && '[&_[data-field-settings-handle]]:hidden',
          count || emptyDescription ? 'min-h-8' : 'in-[body:has(.sortable-fallback)]:min-h-8'
        ]"
      >
        <slot />
      </div>
      <p
        v-if="!count && emptyDescription"
        class="pointer-events-none absolute inset-x-2 inset-y-0 flex items-center justify-center text-center text-xs text-dimmed peer-[:has(.sortable-ghost)]:hidden"
      >
        {{ emptyDescription }}
      </p>
    </div>
  </component>
</template>

<style>
.sortable-ghost {
  opacity: 0.35 !important;
}
.sortable-fallback {
  opacity: 0.96 !important;
  border-radius: var(--ui-radius, 0.375rem);
  background-color: var(--ui-bg);
  box-shadow: 0 8px 20px -4px rgb(0 0 0 / 0.12), 0 0 0 1px var(--ui-border);
}
</style>
