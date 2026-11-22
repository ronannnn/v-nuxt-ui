<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useTheme } from '#v/composables/useTheme'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ThemeEditor from './ThemeEditor.vue'

const theme = useTheme()
const { text } = useLibraryLocale()
const open = ref(false)
const editorOpen = ref(false)
const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)
const keep = (apply: () => void) => (event: Event) => {
  event.preventDefault()
  apply()
}
const choice = (label: string, checked: boolean, apply: () => void, extra: Partial<DropdownMenuItem> = {}): DropdownMenuItem => ({ label, type: 'checkbox', checked, onSelect: keep(apply), ...extra })
function setting(label: string, icon: string, value: string, children: DropdownMenuItem[], dot?: string): DropdownMenuItem {
  return { label, icon, value, dot, slot: 'setting', children, content: { class: 'w-48 max-h-80 overflow-y-auto' }, ui: { itemWrapper: 'flex-none', itemTrailing: 'min-w-0' } }
}
const items = computed<DropdownMenuItem[][]>(() => [[{
  label: theme.preset.value.label,
  icon: 'i-lucide-palette',
  color: theme.modified.value ? 'primary' : 'neutral',
  ui: { itemLabel: 'font-semibold' },
  children: theme.presets.map(preset => choice(preset.label, theme.preset.value.id === preset.id, () => theme.applyPreset(preset.id), { icon: 'i-lucide-palette' }))
}], [
  setting(text('主色调', 'Primary'), 'i-lucide-paintbrush', theme.blackAsPrimary.value ? 'Black' : titleCase(theme.primary.value), [
    choice('Black', theme.blackAsPrimary.value, () => theme.blackAsPrimary.value = true),
    ...theme.primaryColors.map(color => choice(titleCase(color), !theme.blackAsPrimary.value && theme.primary.value === color, () => theme.primary.value = color, { slot: 'color', dot: `var(--color-${color}-500)` }))
  ], 'var(--ui-primary)'),
  setting(text('中性色', 'Neutral'), 'i-lucide-contrast', titleCase(theme.neutral.value), theme.neutralColors.map(color => choice(titleCase(color), theme.neutral.value === color, () => theme.neutral.value = color, { slot: 'color', dot: `var(--color-${color}-500)` })), `var(--color-${theme.neutral.value}-500)`),
  setting(text('字体', 'Font'), 'i-lucide-type', theme.font.value, theme.fonts.map(font => choice(font, theme.font.value === font, () => theme.font.value = font))),
  setting(text('图标', 'Icons'), 'i-lucide-shapes', theme.icons.find(pack => pack.value === theme.icon.value)?.label ?? 'Lucide', theme.icons.map(pack => choice(pack.label, theme.icon.value === pack.value, () => theme.icon.value = pack.value, { icon: pack.icon }))),
  setting(text('圆角', 'Radius'), 'i-lucide-square', `${theme.radius.value}rem`, theme.radiuses.map(radius => choice(`${radius}rem`, theme.radius.value === radius, () => theme.radius.value = radius)))
], [{ type: 'label', slot: 'color-mode', label: theme.modes.value.find(mode => mode.value === theme.mode.value)?.label ?? text('系统', 'System'), icon: theme.modes.value.find(mode => mode.value === theme.mode.value)?.icon }], [
  setting(text('侧边栏', 'Sidebar'), 'i-lucide-panel-left', theme.sidebarVariantOptions.value.find(item => item.value === theme.sidebarVariant.value)?.label ?? '', theme.sidebarVariantOptions.value.map(item => choice(item.label, theme.sidebarVariant.value === item.value, () => theme.sidebarVariant.value = item.value))),
  { label: text('编辑主题', 'Customize theme'), icon: 'i-lucide-settings-2', slot: 'edit', onSelect: () => {
    open.value = false
    editorOpen.value = true
  } }
]])
function asRow(item: unknown) {
  return item as { value?: string, dot?: string, label?: string, icon?: string }
}
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :items="items"
    :content="{ align: 'end' }"
    :ui="{ content: 'w-64 max-w-[calc(100vw-1rem)]', label: 'flex items-center gap-2 font-normal text-sm text-default' }"
  >
    <UButton
      icon="i-lucide-palette"
      size="sm"
      color="neutral"
      variant="ghost"
      square
      class="size-8 justify-center"
      :aria-label="text('主题设置', 'Theme settings')"
      :ui="{ leadingIcon: 'size-4.5 text-primary' }"
    />
    <template #setting-trailing="{ item }">
      <span class="flex min-w-0 items-center gap-1.5 text-muted">
        <span v-if="asRow(item).dot" class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: asRow(item).dot }" />
        <span class="truncate">{{ asRow(item).value }}</span>
      </span>
      <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-dimmed" />
    </template>
    <template #color-leading="{ item }">
      <span class="flex size-5 shrink-0 items-center justify-center"><span class="size-2 rounded-full" :style="{ backgroundColor: asRow(item).dot }" /></span>
    </template>
    <template #color-mode="{ item }">
      <UIcon :name="asRow(item).icon" class="size-5 shrink-0 text-dimmed" />
      <span>{{ asRow(item).label }}</span>
      <UTabs
        v-model="theme.mode.value"
        :items="theme.modes.value"
        :content="false"
        color="neutral"
        size="xs"
        class="ms-auto"
        :aria-label="text('明暗模式', 'Color mode')"
        :ui="{ label: 'sr-only', list: 'p-0.5 bg-elevated/50', trigger: 'p-1.5' }"
      />
    </template>
    <template #edit-trailing>
      <UIcon name="i-lucide-arrow-right" class="size-4 text-dimmed" />
    </template>
  </UDropdownMenu>
  <ThemeEditor v-model:open="editorOpen" />
</template>
