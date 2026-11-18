<script setup lang="ts">
import { ref } from 'vue'
import HeaderTrigger from './HeaderTrigger.vue'
import { useColumnActions, type ColumnActionProps } from './useColumnActions'

const props = defineProps<ColumnActionProps>()
const open = ref(false)
const { dropdownItems, onCloseAutoFocus } = useColumnActions(props)
</script>

<template>
  <UDropdownMenu
    v-model:open="open"
    size="sm"
    :items="dropdownItems"
    :content="{ align: 'start', onCloseAutoFocus }"
    :ui="{ content: 'min-w-52' }"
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
