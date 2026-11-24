<script setup lang="ts" generic="T">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type Sortable from 'sortablejs'
import type { SortableEvent } from 'sortablejs'
import type { TableColumn } from '@nuxt/ui'
import { useApp } from '#v/composables/useApp'
import type { Column, DndProps } from '#v/types'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import ColumnSettingsItem from './Item.vue'

const props = withDefaults(defineProps<{
  region: Column['fixed']
  list: Column[]
  name: string
  emptyDescription?: string
  rawBizColumns: TableColumn<T>[]
  group: DndProps<T>['group']
  handle: DndProps<T>['handle']
  sort?: boolean
  visibleCount?: number
  onFixCol: (col: Column, fixType: Column['fixed']) => void
  onToggleChecked?: (col: Column) => void
  columnWidths?: Record<string, number>
  onFitWidth?: (key: string) => void
  onResetWidth?: (key: string) => void
}>(), { sort: true })

const emit = defineEmits<{
  move: [key: string, from: Column['fixed'], to: Column['fixed'], newIndex: number]
}>()

const listEl = useTemplateRef<HTMLElement>('listEl')
let sortable: Sortable | undefined
let disposed = false

onMounted(async () => {
  if (!import.meta.client || !listEl.value) return
  const { default: SortableCtor } = await import('sortablejs')
  if (disposed || !listEl.value) return
  sortable = SortableCtor.create(listEl.value, {
    group: props.group,
    handle: props.handle,
    sort: props.sort,
    animation: 150,
    forceFallback: true,
    fallbackOnBody: true,
    emptyInsertThreshold: 12,
    ghostClass: 'sortable-ghost',
    fallbackClass: 'sortable-fallback',
    delay: useApp().isMobile.value ? 100 : 0,
    onEnd(evt: SortableEvent) {
      const key = evt.item.dataset.columnKey
      const fromRegion = (evt.from as HTMLElement).dataset.dndRegion as Column['fixed'] | undefined
      const toRegion = (evt.to as HTMLElement).dataset.dndRegion as Column['fixed'] | undefined
      const oldIndex = evt.oldIndex ?? -1
      const newIndex = evt.newIndex ?? -1
      if (!key || !fromRegion || !toRegion || newIndex < 0) return
      if (fromRegion === toRegion && oldIndex === newIndex) return

      // Let Vue remain the sole owner of list DOM elements across regions.
      if (fromRegion !== toRegion) {
        evt.item.parentNode?.removeChild(evt.item)
      } else if (oldIndex >= 0) {
        const children = Array.from(evt.from.children)
        const refNode = oldIndex < newIndex ? children[oldIndex] : children[oldIndex + 1]
        evt.from.insertBefore(evt.item, refNode ?? null)
      }
      emit('move', key, fromRegion, toRegion, newIndex)
    }
  })
})

watch(() => props.sort, (value) => {
  sortable?.option('sort', value)
})

onBeforeUnmount(() => {
  disposed = true
  sortable?.destroy()
  sortable = undefined
})
</script>

<template>
  <SettingsSection :title="`${name} · ${list.length}`" compact class="min-w-0">
    <div class="relative min-h-0">
      <div
        ref="listEl"
        :data-dnd-region="region"
        class="peer flex min-h-8 select-none flex-col gap-0.5"
      >
        <ColumnSettingsItem
          v-for="element in list"
          :key="element.accessorKey"
          :checked="element.checked"
          :stg-col="element"
          :columns="rawBizColumns"
          :disable-hide="visibleCount !== undefined && visibleCount <= 1 && element.checked !== false"
          :on-fix-col="onFixCol"
          :on-toggle-checked="onToggleChecked"
          :width="columnWidths?.[element.accessorKey]"
          :on-fit-width="onFitWidth"
          :on-reset-width="onResetWidth"
        />
      </div>
      <p
        v-if="!list.length && emptyDescription"
        class="pointer-events-none absolute inset-x-2 inset-y-0 flex items-center justify-center text-center text-xs text-dimmed peer-[:has(.sortable-ghost)]:hidden"
      >
        {{ emptyDescription }}
      </p>
    </div>
  </SettingsSection>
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
