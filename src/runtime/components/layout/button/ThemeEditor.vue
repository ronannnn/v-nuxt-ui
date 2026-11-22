<script setup lang="ts">
import { useTheme } from '#v/composables/useTheme'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const open = defineModel<boolean>('open', { default: false })
const theme = useTheme()
const { text } = useLibraryLocale()
</script>

<template>
  <USlideover v-model:open="open" :title="text('编辑主题', 'Customize theme')" :description="text('设置即时生效，并保存在当前浏览器。', 'Changes apply immediately and save locally.')">
    <template #body>
      <div class="flex flex-col gap-6">
        <UFormField :label="text('主题预设', 'Preset')">
          <USelect
            :model-value="theme.preset.value.id"
            :items="theme.presets.map(item => ({ label: item.label, value: item.id }))"
            class="w-full"
            @update:model-value="theme.applyPreset"
          />
        </UFormField>
        <UFormField :label="text('主色调', 'Primary color')">
          <USelect v-model="theme.primary.value" :items="theme.primaryColors" class="w-full" />
        </UFormField>
        <USwitch v-model="theme.blackAsPrimary.value" :label="text('使用黑白主色', 'Use black/white as primary')" />
        <UFormField :label="text('中性色', 'Neutral color')">
          <USelect v-model="theme.neutral.value" :items="theme.neutralColors" class="w-full" />
        </UFormField>
        <UFormField :label="text('字体', 'Font')">
          <USelect v-model="theme.font.value" :items="theme.fonts.map(font => String(font))" class="w-full" />
        </UFormField>
        <UFormField :label="text('图标', 'Icon pack')">
          <USelect v-model="theme.icon.value" :items="theme.icons.map(item => ({ label: item.label, value: String(item.value) }))" class="w-full" />
        </UFormField>
        <UFormField :label="text('圆角', 'Radius')">
          <USelect v-model="theme.radius.value" :items="theme.radiuses.map(value => ({ label: `${value}rem`, value }))" class="w-full" />
        </UFormField>
        <UFormField :label="text('明暗模式', 'Color mode')">
          <UTabs
            v-model="theme.mode.value"
            :items="theme.modes.value"
            :content="false"
            class="w-full"
          />
        </UFormField>
        <UFormField :label="text('语言', 'Language')">
          <USelect v-model="theme.locale.value" :items="[{ label: '简体中文', value: 'zh-CN' }, { label: 'English', value: 'en' }]" class="w-full" />
        </UFormField>
        <UFormField :label="text('侧边栏样式', 'Sidebar style')">
          <USelect v-model="theme.sidebarVariant.value" :items="theme.sidebarVariantOptions.value" class="w-full" />
        </UFormField>
        <div class="rounded-lg border border-default p-4">
          <h3 class="font-semibold text-highlighted">
            {{ text('主题预览', 'Preview') }}
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ text('文字、控件与菜单共用当前主题。', 'Typography, controls and menus share this theme.') }}
          </p>
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <UButton :label="text('主要操作', 'Primary')" /><UButton :label="text('次要操作', 'Secondary')" color="neutral" variant="outline" /><UBadge :label="text('已生效', 'Active')" variant="subtle" />
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        :label="text('恢复预设', 'Reset preset')"
        color="neutral"
        variant="outline"
        @click="theme.applyPreset(theme.preset.value.id)"
      /><UButton :label="text('完成', 'Done')" class="ms-auto" @click="open = false" />
    </template>
  </USlideover>
</template>
