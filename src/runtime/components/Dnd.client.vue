<script setup lang="ts" generic="T">
import { computed } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { isEmptyString } from '#v/utils/string'
import { useApp } from '#v/composables/useApp'
import type { DndProps } from '#v/types'

const {
  sort = true,
  forceFallback = true,
  fallbackOnBody = true,
  emptyInsertThreshold = 12,
  chosenClass
} = defineProps<DndProps<T>>()
const model = defineModel<T[]>({
  default: () => []
})

const coalesceChosenClass = computed(() => {
  return !isEmptyString(chosenClass) ? chosenClass : (useApp().isMobile.value ? 'bg-muted' : '')
})
</script>

<template>
  <vue-draggable
    v-model="model"
    :animation="150"
    :handle="handle"
    :group="group"
    :chosen-class="coalesceChosenClass"
    :drag-class="dragClass"
    :ghost-class="ghostClass"
    :fallback-class="fallbackClass"
    :force-fallback="forceFallback"
    :fallback-on-body="fallbackOnBody"
    :empty-insert-threshold="emptyInsertThreshold"
    :delay="useApp().isMobile.value ? 100 : 0"
    :sort="sort"
    :clone="clone"
    class="select-none"
    @add="onAdd"
    @end="onEnd"
  >
    <slot />
  </vue-draggable>
</template>

<style>
.sortable-drag {
  opacity: 1 !important;
}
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
