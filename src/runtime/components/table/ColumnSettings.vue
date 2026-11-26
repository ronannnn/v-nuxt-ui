<script setup lang="ts" generic="T">
import { computed, useId } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import type { Column } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/ScrollArea.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import TableSettingsPanel from './SettingsPanel.vue'
import FieldSettingsList from './field-settings/FieldSettingsList.vue'
import ColumnSettingsItem from './column-settings/Item.vue'

const props = defineProps<{
  columns: TableColumn<T>[]
  settings: Column[]
  widths: Record<string, number>
  denied: { key: string, label: string }[]
  resetDisabled?: boolean
  disableFitWidth?: boolean
}>()
const emit = defineEmits<{
  reset: []
  group: [columns: Column[], region: Column['fixed']]
  pin: [column: Column, region: Column['fixed']]
  visibility: [column: Column]
  fitWidth: [key: string]
  resetWidth: [key: string]
}>()
const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()
const dragGroup = `resource-columns-${useId()}`
const visibleCount = computed(() => props.settings.filter(column => column.checked !== false).length)
type ColumnRegion = Column['fixed']
const regions = computed(() => ([
  { key: 'left', name: text('固定在左侧', 'Pinned left'), hint: text('拖拽列到这里，固定在左侧', 'Drop columns here to pin left') },
  { key: 'right', name: text('固定在右侧', 'Pinned right'), hint: text('拖拽列到这里，固定在右侧', 'Drop columns here to pin right') },
  { key: 'unfixed', name: text('未固定', 'Unpinned'), hint: text('拖拽列到这里，取消固定', 'Drop columns here to unpin') }
] as const).map(region => ({
  ...region,
  columns: props.settings.filter(column => column.fixed === region.key)
})))
function onColumnMove(key: string, fromRegion: ColumnRegion, toRegion: ColumnRegion, newIndex: number) {
  const moved = props.settings.find(column => column.accessorKey === key)
  if (!moved) return
  const target = props.settings.filter(column => column.fixed === toRegion)
  if (fromRegion === toRegion && target[newIndex]?.accessorKey === key) return
  const remaining = target.filter(column => column.accessorKey !== key)
  const insertAt = Math.min(Math.max(0, newIndex), remaining.length)
  remaining.splice(insertAt, 0, { ...moved, fixed: toRegion })
  emit('group', remaining, toRegion)
}
</script>

<template>
  <TableSettingsPanel
    v-model:open="open"
    :title="text('列设置', 'Column settings')"
    :description="text('应用于当前表格，修改自动保存。', 'Applies to this table. Changes save automatically.')"
    :reset-label="text('重置列', 'Reset columns')"
    :reset-disabled="resetDisabled"
    @reset="emit('reset')"
  >
    <ScrollArea class="min-h-0 flex-1">
      <div class="min-h-full bg-muted/40 p-4">
        <section class="space-y-3">
          <FieldSettingsList
            v-for="region in regions"
            :key="region.key"
            :region="region.key"
            :count="region.columns.length"
            :data-pinned-region="region.key"
            :name="region.name"
            :empty-description="region.hint"
            :group="dragGroup"
            @move="onColumnMove"
          >
            <ColumnSettingsItem
              v-for="column in region.columns"
              :key="column.accessorKey"
              :checked="column.checked"
              :stg-col="column"
              :columns="columns"
              :disable-hide="visibleCount <= 1 && column.checked !== false"
              :on-fix-col="(item, placement) => emit('pin', item, placement)"
              :on-toggle-checked="item => emit('visibility', item)"
              :width="widths[column.accessorKey]"
              :on-fit-width="disableFitWidth ? undefined : key => emit('fitWidth', key)"
              :on-reset-width="key => emit('resetWidth', key)"
            />
          </FieldSettingsList>
          <SettingsSection :title="`${text('无权限列', 'Restricted columns')} · ${denied.length}`" compact>
            <div
              v-for="column in denied"
              :key="column.key"
              class="flex min-h-8 items-center gap-2 ps-2.5 pe-2 py-1 text-xs text-muted"
            >
              <UIcon name="i-lucide-lock-keyhole" class="size-3.5 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{{ column.label }}</span>
              <span>{{ text('无查看权限', 'No view access') }}</span>
            </div>
            <p v-if="!denied.length" class="flex min-h-8 items-center ps-2.5 pe-2 py-1 text-xs text-muted">
              {{ text('所有列均有查看权限', 'All columns are accessible') }}
            </p>
          </SettingsSection>
        </section>
      </div>
    </ScrollArea>
  </TableSettingsPanel>
</template>
