<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { ref } from 'vue'
import HeaderTrigger from './HeaderTrigger.vue'
import { useColumnActions, type ColumnActionProps } from './useColumnActions'

const props = defineProps<ColumnActionProps>()
const open = ref(false)
const { dropdownItems, onCloseAutoFocus } = useColumnActions(props, useLibraryLocale().text)
const tableAppearance = useTableAppearance()
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    :size="tableAppearance.size"
    :items="dropdownItems"
    :content="{ align: 'start', onCloseAutoFocus }"
  >
    <HeaderTrigger
      :label="label"
      :active="open || resizing"
      :disabled="disabled"
      :ordered="isOrdered"
      :direction="orderOpr"
      :order-index="orderIndex"
    />
  </UDropdownMenu>
</template>
