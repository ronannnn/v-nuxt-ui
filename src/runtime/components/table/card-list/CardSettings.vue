<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, nextTick, ref, useId } from 'vue'
import type { NavigationMenuItem } from '@nuxt/ui'
import type { ResourceCardField, ResourceCardSettings } from '#v/types'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { resourceCardColumnCounts, resourceCardDensities, resourceCardGaps } from '#v/constants/table'
import ScrollArea from '#v/components/common/ScrollArea.vue'
import SettingsRow from '#v/components/dashboard/SettingsRow.vue'
import SettingsSection from '#v/components/dashboard/SettingsSection.vue'
import SearchInput from '#v/components/input/SearchInput.vue'
import FieldSettingsItem from '../field-settings/FieldSettingsItem.vue'
import FieldSettingsList from '../field-settings/FieldSettingsList.vue'
import { useFieldSettingsSearch } from '../field-settings/useFieldSettingsSearch'
import SettingsPanel from '../SettingsPanel.vue'

type LayoutSettingKey = 'columns' | 'gap' | 'density'
interface LayoutSetting {
  key: LayoutSettingKey
  label: string
  description?: string
  items: { value: NonNullable<ResourceCardSettings[LayoutSettingKey]>, label: string }[]
}

const props = defineProps<{ fields: ResourceCardField[], items: T[] }>()
const open = defineModel<boolean>('open', { required: true })
const settings = defineModel<ResourceCardSettings>({ required: true })
const emit = defineEmits<{ reset: [] }>()
defineSlots<{ preview?: (props: { items: T[] }) => unknown }>()
const { text } = useLibraryLocale()
const id = useId()
const dragGroup = `resource-card-fields-${id}`
const settingsRowHeight = 56
const layoutRows = computed<LayoutSetting[]>(() => [
  {
    key: 'columns',
    label: text('每行卡片数', 'Cards per row'),
    description: text('空间不足时自动减少列数。', 'Narrower containers show fewer columns.'),
    items: resourceCardColumnCounts.map(value => ({ value, label: String(value) }))
  },
  {
    key: 'gap',
    label: text('卡片间距', 'Card gap'),
    items: resourceCardGaps.map(value => ({ value, label: `${value} px` }))
  },
  {
    key: 'density',
    label: text('内容密度', 'Content density'),
    items: resourceCardDensities.map(({ value, label: [zh, en] }) => ({ value, label: text(zh, en) }))
  }
])
const fullWidthFields = computed(() => new Set(settings.value.fullWidthFields))
const previewItems = computed(() => props.items.slice(0, 1))
const previewOpen = ref(true)
const section = ref<'layout' | 'properties'>('layout')
const navigation = computed<NavigationMenuItem[]>(() => [
  {
    label: text('卡片布局', 'Card layout'),
    icon: 'i-lucide-layout-grid',
    active: section.value === 'layout',
    onSelect: () => {
      section.value = 'layout'
    }
  },
  {
    label: text('卡片内容', 'Card content'),
    icon: 'i-lucide-list-checks',
    active: section.value === 'properties',
    onSelect: () => {
      section.value = 'properties'
    }
  }
])

const options = computed(() => props.fields.map(field => ({ value: field.key, label: field.label })))
// Keep the non-modal settings panel in the pointer hit path while a field menu is open.
const fieldMenuContent = { bodyLock: false, disableOutsidePointerEvents: false }
const noStatus = '__resource-card-no-status__'
const statusOptions = computed(() => [
  { value: noStatus, label: text('不显示', 'None') },
  ...options.value.filter(item => item.value !== settings.value.titleField)
])
const available = computed(() => props.fields.filter(({ key }) => key !== settings.value.titleField && key !== settings.value.statusField))
const { search, searching, matches } = useFieldSettingsSearch(open)
const matchingFields = computed(() => available.value.filter(({ key, label }) => matches(label, key)))
const groups = computed(() => {
  if (!matchingFields.value.length) return []
  const order = settings.value.fields
  const byKey = new Map(matchingFields.value.map(field => [field.key, field]))
  return [
    { key: 'shown' as const, fields: order.flatMap(key => byKey.get(key) ?? []) },
    { key: 'hidden' as const, fields: matchingFields.value.filter(({ key }) => !order.includes(key)) }
  ]
})

type PropertyRegion = 'shown' | 'hidden'

function updateLayout(row: LayoutSetting, value: unknown) {
  const option = row.items.find(item => item.value === value)
  if (option) settings.value = { ...settings.value, [row.key]: option.value }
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

function toggleFullWidth(key: string) {
  const fields = new Set(fullWidthFields.value)
  if (fields.has(key)) fields.delete(key)
  else fields.add(key)
  settings.value = { ...settings.value, fullWidthFields: [...fields] }
}
</script>

<template>
  <SettingsPanel
    v-model:open="open"
    :title="text('卡片设置', 'Card settings')"
    :description="text('自定义卡片布局和显示内容，修改立即生效。', 'Customize the grid and card contents. Changes apply immediately.')"
    :navigation="navigation"
    :reset-label="text('恢复默认', 'Reset defaults')"
    @reset="emit('reset')"
  >
    <ScrollArea class="min-h-0 flex-1" viewport-class="bg-muted/40">
      <div class="p-4">
        <SettingsSection v-if="section === 'layout'">
          <SettingsRow
            v-for="row in layoutRows"
            :key="row.key"
            :label="row.label"
            :description="row.description"
            :min-height="settingsRowHeight"
          >
            <UToggleGroup
              :items="row.items"
              :model-value="settings[row.key]"
              size="sm"
              :aria-label="row.label"
              @update:model-value="value => updateLayout(row, value)"
            />
          </SettingsRow>
        </SettingsSection>
        <div v-else class="space-y-5">
          <SettingsSection :title="text('卡片头部', 'Card header')">
            <SettingsRow :label="text('标题字段', 'Title field')" :label-for="`${id}-title`" :min-height="settingsRowHeight">
              <USelect
                :id="`${id}-title`"
                class="w-30"
                size="sm"
                :items="options"
                :content="fieldMenuContent"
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
                :content="fieldMenuContent"
                :model-value="settings.statusField ?? noStatus"
                @update:model-value="statusField => settings = { ...settings, statusField: statusField === noStatus ? null : statusField }"
              />
            </SettingsRow>
          </SettingsSection>
          <section data-card-properties class="space-y-2.5" :aria-labelledby="`${id}-properties`">
            <h2 :id="`${id}-properties`" class="text-sm font-medium text-muted">
              {{ text('正文属性', 'Body properties') }}
            </h2>
            <SearchInput
              v-model="search"
              :label="text('搜索属性', 'Search properties')"
              class="w-full"
            />
            <SettingsSection v-if="groups.length" compact>
              <FieldSettingsList
                v-for="group in groups"
                :key="group.key"
                :region="group.key"
                :count="group.fields.length"
                :group="dragGroup"
                :sort="group.key === 'shown'"
                :drag-disabled="searching"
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
                >
                  <template v-if="group.key === 'shown'" #details>
                    <UButton
                      icon="i-lucide-columns-2"
                      :label="text('整行', 'Full width')"
                      :aria-label="text(`${field.label}占整行`, `Full width: ${field.label}`)"
                      :aria-pressed="fullWidthFields.has(field.key)"
                      :color="fullWidthFields.has(field.key) ? 'primary' : 'neutral'"
                      :variant="fullWidthFields.has(field.key) ? 'soft' : 'ghost'"
                      size="xs"
                      @click="toggleFullWidth(field.key)"
                    />
                  </template>
                </FieldSettingsItem>
              </FieldSettingsList>
            </SettingsSection>
            <p v-else class="text-sm text-muted" role="status">
              {{ searching ? text('没有匹配的属性', 'No matching properties') : text('暂无其他可用属性。', 'No other properties are available.') }}
            </p>
          </section>
        </div>
      </div>
    </ScrollArea>
    <UCollapsible v-if="section === 'properties' && $slots.preview" v-model:open="previewOpen" class="shrink-0 border-t border-default bg-muted">
      <template #default>
        <button
          type="button"
          class="flex w-full items-center gap-2 px-4 py-2 text-sm font-semibold text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <UIcon name="i-lucide-eye" class="size-4 shrink-0 text-muted" />
          {{ text('实时预览', 'Live preview') }}
          <UIcon :name="previewOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="ms-auto size-4 shrink-0 text-muted" />
        </button>
      </template>
      <template #content>
        <ScrollArea viewport-class="max-h-[min(30dvh,16rem)]">
          <div class="px-4 pt-1 pb-4">
            <slot v-if="previewItems.length" name="preview" :items="previewItems" />
            <p v-else class="rounded-md border border-default px-3 py-2 text-sm text-muted">
              {{ text('当前页暂无可预览的记录。', 'There are no records to preview on this page.') }}
            </p>
          </div>
        </ScrollArea>
      </template>
    </UCollapsible>
  </SettingsPanel>
</template>
