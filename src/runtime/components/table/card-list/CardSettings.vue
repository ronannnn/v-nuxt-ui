<script setup lang="ts">
import { computed, nextTick, useId } from 'vue'
import type { ResourceCardField, ResourceCardSettings } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { resourceCardColumnCounts } from '#v/constants/table'
import ScrollArea from '#v/components/ScrollArea.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import FieldSettingsItem from '../field-settings/FieldSettingsItem.vue'
import FieldSettingsList from '../field-settings/FieldSettingsList.vue'
import SettingsPanel from '../SettingsPanel.vue'

const props = defineProps<{ fields: ResourceCardField[] }>()
const open = defineModel<boolean>('open', { required: true })
const settings = defineModel<ResourceCardSettings>({ required: true })
const emit = defineEmits<{ reset: [] }>()
const { text } = useLibraryLocale()
const id = useId()
const dragGroup = `resource-card-fields-${id}`
const settingsRowHeight = 56
const columnChoices = resourceCardColumnCounts.map(value => ({ value, label: String(value) }))

const options = computed(() => props.fields.map(field => ({ value: field.key, label: field.label })))
const noStatus = '__resource-card-no-status__'
const statusOptions = computed(() => [
  { value: noStatus, label: text('不显示', 'None') },
  ...options.value.filter(item => item.value !== settings.value.titleField)
])
const available = computed(() => props.fields.filter(({ key }) => key !== settings.value.titleField && key !== settings.value.statusField))
const groups = computed(() => {
  const order = settings.value.fields
  const byKey = new Map(available.value.map(field => [field.key, field]))
  return [
    { key: 'shown' as const, label: text('已显示', 'Shown'), empty: text('将属性拖到这里以显示。', 'Drop properties here to show them.'), fields: order.flatMap(key => byKey.get(key) ?? []) },
    { key: 'hidden' as const, label: text('已隐藏', 'Hidden'), empty: text('将属性拖到这里以隐藏。', 'Drop properties here to hide them.'), fields: available.value.filter(({ key }) => !order.includes(key)) }
  ]
})

type PropertyRegion = 'shown' | 'hidden'

function selectColumns(value: unknown) {
  const columns = resourceCardColumnCounts.find(count => count === value)
  if (columns) settings.value = { ...settings.value, columns }
}

function placeField(key: string, shown: boolean, index = settings.value.fields.length) {
  const fields = settings.value.fields.filter(field => field !== key)
  if (shown) fields.splice(index, 0, key)
  settings.value = { ...settings.value, fields }
}

function moveProperty(key: string, _from: PropertyRegion, to: PropertyRegion, index: number) {
  placeField(key, to === 'shown', index)
}

function toggle(key: string, shown: boolean, event: MouseEvent) {
  const section = (event.currentTarget as HTMLElement).closest('[data-card-properties]')
  placeField(key, !shown)
  if (event.detail === 0) {
    void nextTick(() => section?.querySelector<HTMLElement>(`[data-card-property="${CSS.escape(key)}"] [data-field-settings-visibility]`)?.focus())
  }
}

function moveWithKeyboard(key: string, delta: number) {
  const fields = settings.value.fields
  const index = fields.indexOf(key)
  const target = index + delta
  if (index >= 0 && target >= 0 && target < fields.length) placeField(key, true, target)
}
</script>

<template>
  <SettingsPanel
    v-model:open="open"
    :title="text('卡片设置', 'Card settings')"
    :description="text('自定义卡片布局和显示内容，修改立即生效。', 'Customize the grid and card contents. Changes apply immediately.')"
    :reset-label="text('恢复默认', 'Reset defaults')"
    @reset="emit('reset')"
  >
    <ScrollArea class="min-h-0 flex-1" :enable-horizontal="false">
      <div class="min-h-full space-y-5 bg-muted/40 p-4">
        <SettingsSection :title="text('布局与内容', 'Layout and content')">
          <SettingsRow
            :label="text('每行卡片数', 'Cards per row')"
            :description="text('空间不足时自动减少列数。', 'Narrower containers show fewer columns.')"
            :min-height="settingsRowHeight"
          >
            <UToggleGroup
              :items="columnChoices"
              :model-value="settings.columns"
              size="sm"
              :aria-label="text('每行卡片数', 'Cards per row')"
              @update:model-value="selectColumns"
            />
          </SettingsRow>
          <SettingsRow :label="text('标题字段', 'Title field')" :label-for="`${id}-title`" :min-height="settingsRowHeight">
            <USelect
              :id="`${id}-title`"
              class="w-30"
              size="sm"
              :items="options"
              :model-value="settings.titleField"
              :disabled="!options.length"
              @update:model-value="titleField => settings = { ...settings, titleField }"
            />
          </SettingsRow>
          <SettingsRow :label="text('状态字段', 'Status field')" :label-for="`${id}-status`" :min-height="settingsRowHeight">
            <USelect
              :id="`${id}-status`"
              class="w-30"
              size="sm"
              :items="statusOptions"
              :model-value="settings.statusField ?? noStatus"
              @update:model-value="statusField => settings = { ...settings, statusField: statusField === noStatus ? null : statusField }"
            />
          </SettingsRow>
        </SettingsSection>
        <section data-card-properties class="space-y-3" :aria-label="text('卡片属性', 'Card properties')">
          <h3 class="text-sm font-medium text-muted">
            {{ text('卡片属性', 'Card properties') }}
          </h3>
          <template v-if="available.length">
            <FieldSettingsList
              v-for="group in groups"
              :key="group.key"
              :region="group.key"
              :name="group.label"
              :count="group.fields.length"
              :empty-description="group.empty"
              :group="dragGroup"
              :sort="group.key === 'shown'"
              @move="moveProperty"
            >
              <FieldSettingsItem
                v-for="field in group.fields"
                :key="field.key"
                :field-key="field.key"
                :data-card-property="field.key"
                :label="field.label"
                :visible="group.key === 'shown'"
                :handle-label="text(`拖动 ${field.label}`, `Drag ${field.label}`)"
                :keyboard-sort="group.key === 'shown'"
                :visibility-label="group.key === 'shown' ? text(`隐藏 ${field.label}`, `Hide ${field.label}`) : text(`显示 ${field.label}`, `Show ${field.label}`)"
                @toggle="toggle(field.key, group.key === 'shown', $event)"
                @reorder="moveWithKeyboard(field.key, $event)"
              />
            </FieldSettingsList>
          </template>
          <p v-else class="text-sm text-muted">
            {{ text('暂无其他可用属性。', 'No other properties are available.') }}
          </p>
        </section>
      </div>
    </ScrollArea>
  </SettingsPanel>
</template>
