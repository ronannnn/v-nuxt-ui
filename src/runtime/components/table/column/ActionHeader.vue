<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { ref } from 'vue'
import HeaderTrigger from './HeaderTrigger.vue'
import { useColumnActions, type ColumnActionProps } from './useColumnActions'

const props = defineProps<ColumnActionProps & { filtered?: boolean, dragging?: boolean }>()
const open = ref(false)
const { dropdownItems, onCloseAutoFocus } = useColumnActions(props, useLibraryLocale().text)
const tableAppearance = useTableAppearance()
</script>

<template>
  <HeaderTrigger
    :label="label"
    :active="open || resizing"
    :disabled="disabled"
    :ordered="isOrdered"
    :direction="orderOpr"
    :order-index="orderIndex"
    :filtered="filtered"
    :pinned="isPinned"
    :can-sort="enableOrder"
    :align="align"
    :dragging="dragging"
    @filter-click="onFilterClick?.(accessorKey)"
    @sort-click="onSortClick?.(accessorKey)"
  >
    <template #menu="{ triggerClass, textClass }">
      <UDropdownMenu
        v-model:open="open"
        :size="tableAppearance.size"
        :items="dropdownItems"
        :content="{ align: 'start', onCloseAutoFocus }"
      >
        <button
          type="button"
          :disabled="disabled"
          :class="triggerClass"
        >
          <span class="min-w-0 truncate" :class="textClass">{{ label }}</span>
        </button>
      </UDropdownMenu>
    </template>
  </HeaderTrigger>
</template>
