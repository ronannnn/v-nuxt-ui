<script setup lang="ts" generic="T">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { OrderQueryOption, VColumn } from '#v/types'
import type { CommandPaletteGroup } from '@nuxt/ui'
import { ref, computed } from 'vue'

const props = defineProps<{
  options: OrderQueryOption<T>[]
  unselectedFields: string[]
  bizColumns: VColumn<T>[]
  disabled?: boolean
}>()
const emit = defineEmits<{
  new: [string]
}>()

const popoverOpen = ref(false)

const unselectedOptions = computed(() => {
  const options: CommandPaletteGroup<any>[] = [
    {
      id: 'unselected-fields',
      label: '新增排序字段',
      items: props.unselectedFields.map((field) => {
        const option = props.options.find(option => option.field === field)
        const column = props.bizColumns.find(column => (column as any)['accessorKey'] === field)
        return {
          label: column?.header as string || option?.label || field,
          onSelect: () => {
            emit('new', field)
            popoverOpen.value = false
          }
        }
      })
    }
  ]
  return options
})
const tableAppearance = useTableAppearance()
</script>

<template>
  <UPopover v-model:open="popoverOpen">
    <UButton
      :size="tableAppearance.size"
      icon="i-lucide-plus"
      variant="ghost"
      square
      :disabled="disabled"
    >
      新增排序条件
    </UButton>

    <template #content>
      <UCommandPalette
        :size="tableAppearance.size"
        :groups="unselectedOptions"
        :input="{ size: tableAppearance.size }"
        placeholder="搜索未选字段"
      />
    </template>
  </UPopover>
</template>
