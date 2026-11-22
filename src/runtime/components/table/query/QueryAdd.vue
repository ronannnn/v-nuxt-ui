<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { DropdownMenuItem, DropdownMenuProps } from '@nuxt/ui'
import { DropdownMenuItem as MenuItem } from 'reka-ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

withDefaults(defineProps<{
  items: DropdownMenuItem[]
  disabled?: boolean
  content?: DropdownMenuProps['content']
  footerActions?: Pick<DropdownMenuItem, 'label' | 'icon' | 'onSelect'>[]
  modal?: boolean
}>(), { modal: true })
const open = defineModel<boolean>('open', { default: false })
const { text } = useLibraryLocale()
const tableAppearance = useTableAppearance()
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :size="tableAppearance.size"
    :items="items"
    :disabled="disabled"
    :modal="modal"
    :filter="{ placeholder: text('搜索字段…', 'Search fields…'), class: 'w-[min(16rem,calc(100vw-24px))]' }"
    :content="{ align: 'start', onCloseAutoFocus: (event: Event) => event.preventDefault(), ...content }"
  >
    <slot>
      <UButton
        data-query-add
        :size="tableAppearance.size"
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        class="border border-dashed border-accented ring-0"
        :disabled="disabled"
        :label="text('添加条件', 'Add condition')"
      />
    </slot>
    <template v-if="footerActions?.length" #content-bottom="{ sub }">
      <div v-if="!sub" class="shrink-0 border-t border-default p-1">
        <MenuItem
          v-for="action in footerActions"
          :key="action.label"
          as-child
          @select="action.onSelect"
        >
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="ghost"
            class="w-full justify-start data-highlighted:bg-elevated"
            :icon="action.icon"
            :label="action.label"
          />
        </MenuItem>
      </div>
    </template>
  </UDropdownMenu>
</template>
