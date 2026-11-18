<script setup lang="ts" generic="T">
import type { TableColumn } from '@nuxt/ui'
import type { FixType } from './index.vue'
import type { Column, DndProps } from '#v/types'
import ScrollArea from '#v/components/ScrollArea.vue'
import Dnd from '#v/components/Dnd.client.vue'
import TableHeaderSettingsColumnsItem from '#v/components/table/header/settings/columns/Item.vue'

defineProps<{
  name: string
  emptyDescription?: string
  rawBizColumns: TableColumn<T>[]
  group: DndProps<T>['group']
  handle: DndProps<T>['handle']
  onFixCol: (col: Column, fixType: FixType) => void
  onToggleChecked?: (col: Column) => void
  onAfterDrag?: () => void
  columnWidths?: Record<string, number>
  onUpdateWidth?: (key: string, width: number) => void
}>()
const list = defineModel<Column[]>('list', { required: true })
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center gap-1">
      <span class="text-sm font-semibold text-dimmed">{{ name }}</span>
      <span class="text-sm text-dimmed">{{ list.length }}</span>
    </div>
    <div class="relative min-h-0">
      <ScrollArea
        class="min-w-48 border border-dashed border-default rounded-md p-2"
        enable-bottom-transparent
        enable-top-transparent
        viewport-class="!overscroll-auto"
      >
        <Dnd
          v-model="list"
          :group="group"
          :handle="handle"
          class="flex flex-col gap-2 h-fit"
          :class="list.length === 0 ? 'min-h-10.5': ''"
          @after-drag="onAfterDrag"
        >
          <TableHeaderSettingsColumnsItem
            v-for="element in list"
            :key="element.accessorKey"
            v-model:checked="element.checked"
            :stg-col="element"
            :columns="rawBizColumns"
            :on-fix-col="onFixCol"
            :on-toggle-checked="onToggleChecked"
            :width="columnWidths?.[element.accessorKey]"
            :on-update-width="onUpdateWidth"
          />
        </Dnd>
      </ScrollArea>
      <p v-if="!list.length && emptyDescription" class="pointer-events-none absolute inset-x-2 inset-y-0 flex items-center justify-center text-center text-xs text-dimmed">
        {{ emptyDescription }}
      </p>
    </div>
  </div>
</template>
