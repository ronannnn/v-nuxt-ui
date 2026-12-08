<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ButtonProps, DropdownMenuItem } from '@nuxt/ui'
import { useTheme } from '#v/composables/useTheme'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ThemeEditor from './ThemeEditor.vue'

const props = withDefaults(defineProps<{
  popoverSide?: 'top' | 'right' | 'bottom' | 'left'
  popoverAlign?: 'start' | 'center' | 'end'
  embedEditor?: boolean
  size?: ButtonProps['size']
}>(), {
  popoverSide: undefined,
  popoverAlign: undefined,
  embedEditor: true,
  size: 'sm'
})

const theme = useTheme()
const { text } = useLibraryLocale()
const open = ref(false)
const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)
const neutralSwatch = (color: string) =>
  color === 'neutral' ? 'var(--color-old-neutral-500, oklch(55.6% 0 none))' : `var(--color-${color}-500)`
const keep = (apply: () => void) => (event: Event) => {
  event.preventDefault()
  apply()
}
const choice = (label: string, checked: boolean, apply: () => void, extra: Partial<DropdownMenuItem> = {}): DropdownMenuItem => ({ label, type: 'checkbox', checked, onSelect: keep(apply), ...extra })
function setting(label: string, icon: string, value: string, children: DropdownMenuItem[], dot?: string, contentClass = 'w-44 max-h-72 overflow-y-auto'): DropdownMenuItem {
  return { label, icon, value, dot, slot: 'setting', children, content: { class: contentClass }, ui: { itemWrapper: 'flex-none', itemTrailing: 'min-w-0' } }
}
const items = computed<DropdownMenuItem[][]>(() => [[{
  label: theme.preset.value.label,
  slot: 'preset',
  color: theme.modified.value ? 'primary' : 'neutral',
  ui: { itemLabel: 'font-semibold text-highlighted' },
  children: theme.presets.map(preset => choice(preset.label, theme.preset.value.id === preset.id, () => theme.applyPreset(preset.id), { icon: 'i-lucide-palette' }))
}], [
  setting(
    text('主色调', 'Primary'),
    'i-lucide-paintbrush',
    theme.blackAsPrimary.value ? 'Black' : titleCase(theme.primary.value),
    [
      choice('Black', theme.blackAsPrimary.value, () => {
        theme.blackAsPrimary.value = true
      }, { slot: 'color', dot: 'var(--ui-text-highlighted)' }),
      ...theme.primaryColors.map(color => choice(titleCase(color), !theme.blackAsPrimary.value && theme.primary.value === color, () => {
        theme.primary.value = color
      }, { slot: 'color', dot: `var(--color-${color}-500)` }))
    ],
    'var(--ui-primary)',
    'w-44 max-h-72 overflow-y-auto'
  ),
  setting(
    text('中性色', 'Neutral'),
    'i-lucide-contrast',
    titleCase(theme.neutral.value),
    theme.neutralColors.map(color => choice(titleCase(color), theme.neutral.value === color, () => {
      theme.neutral.value = color
    }, { slot: 'color', dot: neutralSwatch(color) })),
    neutralSwatch(theme.neutral.value)
  ),
  setting(text('字体', 'Font'), 'i-lucide-type', theme.font.value, theme.fonts.map(font => choice(font, theme.font.value === font, () => {
    theme.font.value = font
  }))),
  setting(text('图标', 'Icons'), 'i-lucide-shapes', theme.icons.find(pack => pack.value === theme.icon.value)?.label ?? 'Lucide', theme.icons.map(pack => choice(pack.label, theme.icon.value === pack.value, () => {
    theme.icon.value = pack.value
  }, { icon: pack.icon }))),
  setting(text('圆角', 'Radius'), 'i-lucide-square-round-corner', `${theme.radius.value}rem`, theme.radiuses.map(radius => choice(`${radius}rem`, theme.radius.value === radius, () => {
    theme.radius.value = radius
  })))
], [{
  type: 'label',
  slot: 'color-mode',
  label: theme.modes.value.find(mode => mode.value === theme.mode.value)?.label ?? text('系统', 'System'),
  icon: theme.modes.value.find(mode => mode.value === theme.mode.value)?.icon
}], [{
  label: text('偏好设置', 'Edit theme'),
  icon: 'i-lucide-sliders-horizontal',
  slot: 'edit',
  onSelect: () => {
    open.value = false
    theme.editorOpen.value = true
  }
}]])
function asRow(item: unknown) {
  return item as { value?: string, dot?: string, label?: string, icon?: string }
}
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :items="items"
    size="sm"
    :content="{ ...(props.popoverSide ? { side: props.popoverSide } : {}), align: props.popoverAlign ?? 'end', sideOffset: 8 }"
    :ui="{ content: 'w-56 max-w-[calc(100vw-1rem)]', item: 'items-center', label: 'flex items-center gap-2 py-0.5 font-normal text-xs text-default' }"
  >
    <UButton
      icon="i-lucide-palette"
      :size="props.size"
      color="neutral"
      variant="ghost"
      square
      class="justify-center hover:bg-accented/75 active:bg-accented dark:hover:bg-white/10 dark:active:bg-white/15"
      :aria-label="text('主题设置', 'Theme settings')"
      :ui="{ leadingIcon: 'size-4 text-primary' }"
    />
    <template #preset-leading>
      <span class="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
        <UIcon name="i-lucide-palette" class="size-3" />
      </span>
    </template>
    <template #setting-trailing="{ item }">
      <span class="flex min-w-0 items-center gap-1.5 text-muted">
        <span v-if="asRow(item).dot" class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: asRow(item).dot }" />
        <span class="truncate">{{ asRow(item).value }}</span>
      </span>
      <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0 text-dimmed" />
    </template>
    <template #color-leading="{ item }">
      <span class="flex size-4 shrink-0 items-center justify-center"><span class="size-2 rounded-full" :style="{ backgroundColor: asRow(item).dot }" /></span>
    </template>
    <template #color-mode="{ item }">
      <UIcon :name="asRow(item).icon" class="size-4 shrink-0 text-dimmed" />
      <span>{{ asRow(item).label }}</span>
      <UTabs
        v-model="theme.mode.value"
        :items="theme.modes.value"
        :content="false"
        color="neutral"
        size="xs"
        class="ms-auto"
        :aria-label="text('明暗模式', 'Color mode')"
        :ui="{
          label: 'sr-only',
          list: 'rounded-md bg-elevated/80 p-0.5',
          indicator: 'inset-y-0.5 rounded-sm bg-default shadow-xs ring-1 ring-default/60',
          trigger: 'size-6 justify-center gap-0 p-0 text-muted data-[state=active]:text-highlighted',
          leadingIcon: 'size-3.5'
        }"
      />
    </template>
    <template #edit-trailing>
      <UIcon name="i-lucide-arrow-right" class="size-3.5 text-dimmed" />
    </template>
  </UDropdownMenu>
  <ThemeEditor
    v-if="props.embedEditor"
    v-model:open="theme.editorOpen.value"
  />
</template>
