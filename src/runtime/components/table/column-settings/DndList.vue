<script setup lang="ts" generic="T">
import type { TableColumn } from '@nuxt/ui'
import type { Column, DndProps } from '#v/types'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import ScrollArea from '#v/components/ScrollArea.vue'
import Dnd from '#v/components/Dnd.client.vue'
import ColumnSettingsItem from './Item.vue'

defineProps<{
  name: string
  emptyDescription?: string
  rawBizColumns: TableColumn<T>[]
  group: DndProps<T>['group']
  handle: DndProps<T>['handle']
  onFixCol: (col: Column, fixType: Column['fixed']) => void
  onToggleChecked?: (col: Column) => void
  onAfterDrag?: () => void
  columnWidths?: Record<string, number>
  onUpdateWidth?: (key: string, width: number) => void
  onFitWidth?: (key: string) => void
  onResetWidth?: (key: string) => void
}>()
const list = defineModel<Column[]>('list', { required: true })
</script>

<template>
  <SettingsSection :title="`${name} · ${list.length}`" class="min-w-0">
    <div class="relative min-h-0">
      <ScrollArea
        enable-bottom-transparent
        enable-top-transparent
        viewport-class="!overscroll-auto"
      >
        <Dnd
          v-model="list"
          :group="group"
          :handle="handle"
          class="flex h-fit flex-col divide-y divide-default/60"
          :class="!list.length && 'min-h-11'"
          @after-drag="onAfterDrag"
        >
          <ColumnSettingsItem
            v-for="element in list"
            :key="element.accessorKey"
            v-model:checked="element.checked"
            :stg-col="element"
            :columns="rawBizColumns"
            :on-fix-col="onFixCol"
            :on-toggle-checked="onToggleChecked"
            :width="columnWidths?.[element.accessorKey]"
            :on-update-width="onUpdateWidth"
            :on-fit-width="onFitWidth"
            :on-reset-width="onResetWidth"
          />
        </Dnd>
      </ScrollArea>
      <p v-if="!list.length && emptyDescription" class="pointer-events-none absolute inset-x-2 inset-y-0 flex items-center justify-center text-center text-sm text-dimmed">
        {{ emptyDescription }}
      </p>
    </div>
  </SettingsSection>
</template>
