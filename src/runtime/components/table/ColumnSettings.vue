<script setup lang="ts" generic="T">
import { computed, useId } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import type { Column } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/ScrollArea.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import TableSettingsPanel from './SettingsPanel.vue'
import TableColumnDndList from './column-settings/DndList.vue'

const props = defineProps<{
  columns: TableColumn<T>[]
  settings: Column[]
  widths: Record<string, number>
  denied: { key: string, label: string }[]
}>()
const emit = defineEmits<{
  reset: []
  group: [columns: Column[], region: Column['fixed']]
  pin: [column: Column, region: Column['fixed']]
  visibility: [column: Column]
  width: [key: string, width: number]
  fitWidth: [key: string]
  resetWidth: [key: string]
}>()
const open = defineModel<boolean>('open', { required: true })
const { text } = useLibraryLocale()
const dragGroup = `resource-columns-${useId()}`
const regions = computed(() => ([
  { key: 'left', name: text('固定在左侧', 'Pinned left'), hint: text('拖拽列到这里，固定在左侧', 'Drop columns here to pin left') },
  { key: 'right', name: text('固定在右侧', 'Pinned right'), hint: text('拖拽列到这里，固定在右侧', 'Drop columns here to pin right') },
  { key: 'unfixed', name: text('未固定', 'Unpinned'), hint: text('拖拽列到这里，取消固定', 'Drop columns here to unpin') }
] as const).map(region => ({ ...region, columns: props.settings.filter(column => column.fixed === region.key) })))
</script>

<template>
  <TableSettingsPanel
    v-model:open="open"
    :title="text('列设置', 'Column settings')"
    :description="text('应用于当前表格，修改自动保存。', 'Applies to this table. Changes save automatically.')"
    :reset-label="text('重置列', 'Reset columns')"
    @reset="emit('reset')"
  >
    <ScrollArea class="min-h-0 flex-1">
      <div class="min-h-full bg-muted/40 p-5">
        <section class="space-y-4">
          <TableColumnDndList
            v-for="region in regions"
            :key="region.key"
            :list="region.columns"
            :data-pinned-region="region.key"
            :name="region.name"
            :empty-description="region.hint"
            :raw-biz-columns="columns"
            :column-widths="widths"
            :on-update-width="(key, width) => emit('width', key, width)"
            :on-fit-width="key => emit('fitWidth', key)"
            :on-reset-width="key => emit('resetWidth', key)"
            :group="dragGroup"
            handle=".col-settings-handle"
            :on-fix-col="(column, placement) => emit('pin', column, placement)"
            :on-toggle-checked="column => emit('visibility', column)"
            @update:list="emit('group', $event, region.key)"
          />
          <SettingsSection :title="`${text('无权限列', 'Restricted columns')} · ${denied.length}`">
            <div
              v-for="column in denied"
              :key="column.key"
              class="flex min-h-11 items-center gap-2 py-1 text-sm text-muted"
            >
              <UIcon name="i-lucide-lock-keyhole" class="size-4 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{{ column.label }}</span>
              <span>{{ text('无查看权限', 'No view access') }}</span>
            </div>
            <p v-if="!denied.length" class="flex min-h-11 items-center py-1 text-sm text-muted">
              {{ text('所有列均有查看权限', 'All columns are accessible') }}
            </p>
          </SettingsSection>
        </section>
      </div>
    </ScrollArea>
  </TableSettingsPanel>
</template>
