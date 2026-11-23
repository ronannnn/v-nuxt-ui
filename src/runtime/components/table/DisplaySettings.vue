<script setup lang="ts">
import { computed, useId } from 'vue'
import { tableSpacingOptions } from '#v/constants/tableSizes'
import { tableDisplayGroups } from '#v/constants/tableDisplay'
import type { TableDisplaySettings } from '#v/composables/table/useTableDisplaySettings'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'

const settings = defineModel<TableDisplaySettings>({ required: true })
const { text } = useLibraryLocale()
const id = useId()
const settingsRowHeight = 56
const sizeLabels = [
  ['特小', 'Extra small'],
  ['小', 'Small'],
  ['中', 'Medium'],
  ['大', 'Large']
] as const

interface SizeControl {
  key: keyof typeof tableSpacingOptions
  label: string
  description: string
  items: { value: number, label: string }[]
}

function sizeOptions(values: readonly [number, number, number, number]) {
  return sizeLabels.map(([zh, en], index) => ({ value: values[index]!, label: text(zh, en) }))
}

const sizeControls = computed<SizeControl[]>(() => [
  {
    key: 'rowHeight',
    label: text('行高', 'Row height'),
    description: text('调整表格数据行的高度。', 'Adjust the height of data rows.'),
    items: sizeOptions(tableSpacingOptions.rowHeight)
  },
  {
    key: 'headerHeight',
    label: text('表头高度', 'Header height'),
    description: text('调整列标题所在行的高度。', 'Adjust the height of the column header row.'),
    items: sizeOptions(tableSpacingOptions.headerHeight)
  }
])

function selectSize(control: SizeControl, value: unknown) {
  const item = control.items.find(item => item.value === value)
  if (item) settings.value = { ...settings.value, [control.key]: item.value }
}
</script>

<template>
  <div class="space-y-5">
    <SettingsSection :title="text('尺寸与间距', 'Sizing and spacing')">
      <SettingsRow
        v-for="control in sizeControls"
        :key="control.key"
        :label="control.label"
        :description="control.description"
        :min-height="settingsRowHeight"
        class="flex-wrap gap-y-1"
      >
        <UToggleGroup
          :items="control.items"
          :model-value="settings[control.key]"
          size="sm"
          :aria-label="control.label"
          class="flex-wrap"
          @update:model-value="selectSize(control, $event)"
        />
      </SettingsRow>
    </SettingsSection>
    <SettingsSection v-for="group in tableDisplayGroups" :key="group.title[0]" :title="text(group.title[0], group.title[1])">
      <SettingsRow
        v-for="option in group.options"
        :key="option.key"
        :label="text(option.label[0], option.label[1])"
        :description="text(option.description[0], option.description[1])"
        :label-for="`${id}-${option.key}`"
        :min-height="settingsRowHeight"
      >
        <USwitch
          :id="`${id}-${option.key}`"
          :model-value="settings[option.key]"
          size="sm"
          @update:model-value="settings = { ...settings, [option.key]: $event }"
        />
      </SettingsRow>
    </SettingsSection>
  </div>
</template>
