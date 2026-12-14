<script setup lang="ts" generic="T">
import { computed, ref, useId } from 'vue'
import type { NavigationMenuItem, TableColumn } from '@nuxt/ui'
import type { Column } from '#v/types'
import { defaultTableDisplaySettings, type TableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { getColumnKey } from '#v/utils/columns'
import ScrollArea from '#v/components/common/ScrollArea.vue'
import SearchInput from '#v/components/input/SearchInput.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SettingsPanel from './SettingsPanel.vue'
import DisplaySettings from './DisplaySettings.vue'
import FieldSettingsList from './field-settings/FieldSettingsList.vue'
import { useFieldSettingsSearch } from './field-settings/useFieldSettingsSearch'
import ColumnSettingsItem from './column-settings/Item.vue'

const props = defineProps<{
  columns: TableColumn<T>[]
  settings: Column[]
  widths: Record<string, number>
  denied: { key: string, label: string }[]
  resetColumnsDisabled?: boolean
  disableFitWidth?: boolean
  fitAllDisabled?: boolean
}>()
const emit = defineEmits<{
  resetColumns: []
  group: [columns: Column[], region: Column['fixed']]
  pin: [column: Column, region: Column['fixed']]
  visibility: [column: Column]
  fitWidth: [key: string]
  fitAllWidths: []
  resetWidth: [key: string]
}>()
const open = defineModel<boolean>('open', { required: true })
const appearance = defineModel<TableDisplaySettings>('appearance', { required: true })
const { text } = useLibraryLocale()
const section = ref<'appearance' | 'columns'>('appearance')
const navigation = computed<NavigationMenuItem[]>(() => [
  {
    label: text('外观', 'Appearance'),
    icon: 'i-lucide-sliders-horizontal',
    active: section.value === 'appearance',
    onSelect: () => {
      section.value = 'appearance'
    }
  },
  {
    label: text('列', 'Columns'),
    icon: 'i-lucide-columns-3',
    active: section.value === 'columns',
    onSelect: () => {
      section.value = 'columns'
    }
  }
])
const isAppearanceDefault = computed(() => JSON.stringify(appearance.value) === JSON.stringify(defaultTableDisplaySettings))
const dragGroup = `resource-columns-${useId()}`
const visibleCount = computed(() => props.settings.filter(column => column.checked !== false).length)
const { search, searching, matches } = useFieldSettingsSearch(open)
const columnsByKey = computed(() => new Map(props.columns.map(column => [getColumnKey(column), column])))
const matchingColumns = computed(() => props.settings.filter(({ accessorKey }) => matches(columnLabel(accessorKey), accessorKey)))
const matchingDenied = computed(() => props.denied.filter(({ key, label }) => matches(label, key)))
const canFitAll = computed(() => !props.fitAllDisabled && props.settings.some(column =>
  column.checked !== false && columnsByKey.value.get(column.accessorKey)?.enableResizing !== false
))
type ColumnRegion = Column['fixed']
const regions = computed(() => ([
  { key: 'left', name: text('固定在左侧', 'Pinned left'), hint: text('拖拽列到这里，固定在左侧', 'Drop columns here to pin left') },
  { key: 'right', name: text('固定在右侧', 'Pinned right'), hint: text('拖拽列到这里，固定在右侧', 'Drop columns here to pin right') },
  { key: 'unfixed', name: text('未固定', 'Unpinned'), hint: text('拖拽列到这里，取消固定', 'Drop columns here to unpin') }
] as const).map(region => ({
  ...region,
  columns: matchingColumns.value.filter(column => column.fixed === region.key)
})))

function columnLabel(key: string) {
  const header = columnsByKey.value.get(key)?.header
  return typeof header === 'string' ? header : key
}

function resetCurrentSection() {
  if (section.value === 'columns') emit('resetColumns')
  else appearance.value = { ...defaultTableDisplaySettings }
}

function onColumnMove(key: string, _from: ColumnRegion, to: ColumnRegion, newIndex: number) {
  const moved = props.settings.find(column => column.accessorKey === key)
  if (!moved) return
  const remaining = props.settings.filter(column => column.fixed === to && column.accessorKey !== key)
  const matchesInRegion = remaining.filter(({ accessorKey }) => matches(columnLabel(accessorKey), accessorKey))
  // Resolve the drop index against the unfiltered list, keeping non-matching columns in order.
  const next = matchesInRegion[newIndex]
  const previous = matchesInRegion[newIndex - 1]
  const insertAt = next ? remaining.indexOf(next) : previous ? remaining.indexOf(previous) + 1 : remaining.length
  remaining.splice(insertAt, 0, { ...moved, fixed: to })
  emit('group', remaining, to)
}
</script>

<template>
  <SettingsPanel
    v-model:open="open"
    :title="text('表格设置', 'Table settings')"
    :description="text('外观应用于所有表格，列设置应用于当前表格。', 'Appearance applies to all tables. Column settings apply to this table.')"
    :navigation="navigation"
    :reset-label="section === 'columns' ? text('重置列', 'Reset columns') : text('重置外观', 'Reset appearance')"
    :reset-disabled="section === 'columns' ? resetColumnsDisabled : isAppearanceDefault"
    @reset="resetCurrentSection"
  >
    <ScrollArea v-if="section === 'appearance'" class="min-h-0 flex-1" viewport-class="bg-muted/40">
      <DisplaySettings v-model="appearance" class="p-4" />
    </ScrollArea>
    <div v-else class="flex min-h-0 flex-1 flex-col bg-muted/40">
      <div class="shrink-0 px-4 py-3">
        <SearchInput
          v-model="search"
          :label="text('搜索列', 'Search columns')"
          variant="soft"
          class="w-full"
        />
      </div>
      <ScrollArea class="min-h-0 flex-1">
        <div class="px-4 pb-4">
          <section class="space-y-3">
            <p v-if="searching && !matchingColumns.length && !matchingDenied.length" class="text-sm text-muted" role="status">
              {{ text('没有匹配的列', 'No matching columns') }}
            </p>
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
                :stg-col="column"
                :label="columnLabel(column.accessorKey)"
                :resizable="columnsByKey.get(column.accessorKey)?.enableResizing !== false"
                :disable-hide="visibleCount <= 1 && column.checked !== false"
                :on-fix-col="(item, placement) => emit('pin', item, placement)"
                :on-toggle-checked="item => emit('visibility', item)"
                :width="widths[column.accessorKey]"
                :on-fit-width="disableFitWidth ? undefined : key => emit('fitWidth', key)"
                :on-reset-width="key => emit('resetWidth', key)"
              />
            </FieldSettingsList>
            <SettingsSection
              :title="`${text('无权限列', 'Restricted columns')} · ${matchingDenied.length}`"
              compact
            >
              <div
                v-for="column in matchingDenied"
                :key="column.key"
                class="flex min-h-8 items-center gap-2 ps-2.5 pe-2 py-1 text-xs text-muted"
              >
                <UIcon name="i-lucide-lock-keyhole" class="size-3.5 shrink-0" />
                <span class="min-w-0 flex-1 truncate">{{ column.label }}</span>
                <span>{{ text('无查看权限', 'No view access') }}</span>
              </div>
              <p v-if="!matchingDenied.length" class="flex min-h-8 items-center ps-2.5 pe-2 py-1 text-xs text-muted">
                {{ denied.length
                  ? text('没有匹配的无权限列', 'No matching restricted columns')
                  : text('所有列均有查看权限', 'All columns are accessible') }}
              </p>
            </SettingsSection>
          </section>
        </div>
      </ScrollArea>
    </div>
    <template v-if="section === 'columns'" #footer-actions>
      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-columns-2"
        :label="text('适应列宽', 'Fit widths')"
        :aria-label="text('按当前页内容适应列宽', 'Fit columns to page contents')"
        :title="disableFitWidth ? text('当前为卡片布局，切换至表格布局后可用', 'Switch to table layout to fit column widths') : text('按当前页内容适应列宽', 'Fit columns to page contents')"
        :disabled="disableFitWidth || !canFitAll"
        @click="emit('fitAllWidths')"
      />
    </template>
  </SettingsPanel>
</template>
