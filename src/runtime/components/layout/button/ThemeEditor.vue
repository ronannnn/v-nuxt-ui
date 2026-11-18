<script setup lang="ts">
import { useTheme } from '#v/composables/useTheme'

const open = defineModel<boolean>('open', { default: false })
const theme = useTheme()
</script>

<template>
  <USlideover v-model:open="open" title="编辑主题" description="设置即时生效，并保存在当前浏览器。">
    <template #body>
      <div class="flex flex-col gap-6">
        <UFormField label="主题预设">
          <USelect
            :model-value="theme.preset.value.id"
            :items="theme.presets.map(item => ({ label: item.label, value: item.id }))"
            class="w-full"
            @update:model-value="theme.applyPreset"
          />
        </UFormField>
        <UFormField label="主色调">
          <USelect v-model="theme.primary.value" :items="theme.primaryColors" class="w-full" />
        </UFormField>
        <USwitch v-model="theme.blackAsPrimary.value" label="使用黑白主色" />
        <UFormField label="中性色">
          <USelect v-model="theme.neutral.value" :items="theme.neutralColors" class="w-full" />
        </UFormField>
        <UFormField label="字体">
          <USelect v-model="theme.font.value" :items="theme.fonts.map(font => String(font))" class="w-full" />
        </UFormField>
        <UFormField label="图标">
          <USelect v-model="theme.icon.value" :items="theme.icons.map(item => ({ label: item.label, value: String(item.value) }))" class="w-full" />
        </UFormField>
        <UFormField label="圆角">
          <USelect v-model="theme.radius.value" :items="theme.radiuses.map(value => ({ label: `${value}rem`, value }))" class="w-full" />
        </UFormField>
        <UFormField label="明暗模式">
          <UTabs
            v-model="theme.mode.value"
            :items="theme.modes.value"
            :content="false"
            class="w-full"
          />
        </UFormField>
        <UFormField label="语言">
          <USelect v-model="theme.locale.value" :items="[{ label: '简体中文', value: 'zh-CN' }, { label: 'English', value: 'en' }]" class="w-full" />
        </UFormField>
        <UFormField label="侧边栏样式">
          <USelect v-model="theme.sidebarVariant.value" :items="theme.sidebarVariantOptions.value" class="w-full" />
        </UFormField>
        <div class="rounded-lg border border-default p-4">
          <h3 class="font-semibold text-highlighted">
            主题预览
          </h3>
          <p class="mt-1 text-sm text-muted">
            文字、控件与菜单共用当前主题。
          </p>
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <UButton label="主要操作" /><UButton label="次要操作" color="neutral" variant="outline" /><UBadge label="已生效" variant="subtle" />
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        label="恢复预设"
        color="neutral"
        variant="outline"
        @click="theme.applyPreset(theme.preset.value.id)"
      /><UButton label="完成" class="ms-auto" @click="open = false" />
    </template>
  </USlideover>
</template>
