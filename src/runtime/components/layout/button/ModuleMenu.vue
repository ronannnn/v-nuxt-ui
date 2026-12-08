<script setup lang="ts">
import type { AvatarProps, ButtonProps, DropdownMenuItem } from '@nuxt/ui'
import { ref, computed, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface LayoutBrandItem {
  label: string
  icon?: string
  avatar?: AvatarProps
  to?: string
}

const props = withDefaults(defineProps<{
  collapsed?: boolean
  brand?: LayoutBrandItem
  modules?: LayoutBrandItem[]
  size?: ButtonProps['size']
}>(), {
  brand: undefined,
  modules: undefined,
  size: 'sm'
})

const { text } = useLibraryLocale()

const moduleList = computed<LayoutBrandItem[]>(() => {
  if (props.modules?.length) return props.modules
  if (props.brand) return [props.brand]
  return [{
    label: text('工作台', 'Workspace'),
    icon: 'i-lucide-layers'
  }]
})

const selectedModule = ref<LayoutBrandItem>(moduleList.value[0]!)
watch(moduleList, (list) => {
  if (!list.some(item => item.label === selectedModule.value?.label)) {
    selectedModule.value = list[0]!
  }
})

const items = computed<DropdownMenuItem[][]>(() => {
  return [moduleList.value.map(entry => ({
    ...entry,
    onSelect() {
      selectedModule.value = entry
    }
  }))]
})
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{ content: collapsed ? 'w-40' : 'w-(--reka-dropdown-menu-trigger-width)' }"
  >
    <UButton
      :label="collapsed ? undefined : selectedModule?.label"
      :aria-label="collapsed ? selectedModule?.label : undefined"
      :icon="!selectedModule?.avatar ? (selectedModule?.icon ?? 'i-lucide-layers') : undefined"
      :avatar="selectedModule?.avatar"
      :size="size"
      color="neutral"
      variant="ghost"
      square
      class="data-[state=open]:bg-elevated"
    />
  </UDropdownMenu>
</template>
