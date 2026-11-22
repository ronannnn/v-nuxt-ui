<script setup lang="ts" generic="T">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { WhereQueryOption, WhereQueryItem } from '#v/types'
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import TableQueryWhereSimpleItemOprPicker from '#v/components/table/query/filter/simple/item/OprPicker.vue'
import TableQueryWhereSimpleItemOpr from '#v/components/table/query/filter/simple/item/opr/index.vue'
import { tableWhereQueryItemIconMap } from '#v/constants/table'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

type WhereQuerySection = 'preferred' | 'other'
type HandlePointerStart = {
  clientX: number
  clientY: number
  wasOpen: boolean
}

const CLICK_DISTANCE = 4

const props = defineProps<{
  options: WhereQueryOption<T>[]
  fetching?: boolean
  triggerFetching?: () => Promise<void>
  onRemove: (field: string) => void
  handleClassName?: string
  section: WhereQuerySection
}>()
const emit = defineEmits<{
  moveSection: [field: string, section: WhereQuerySection]
}>()
const whereQueryItem = defineModel<WhereQueryItem<T>>('whereQueryItem', { required: true })

const { text } = useLibraryLocale()
const option = computed(() => props.options.find(option => option.field === whereQueryItem.value.field))
const fieldLabel = computed(() => String(option.value?.label ?? whereQueryItem.value.field))
const moveMenuOpen = shallowRef(false)
const moveSectionItems = computed<DropdownMenuItem[]>(() => {
  const targetSection = props.section === 'preferred' ? 'other' : 'preferred'
  return [{
    label: props.section === 'preferred' ? text('移动到其他查询条件', 'Move to other filters') : text('移动到常用查询条件', 'Move to common filters'),
    icon: props.section === 'preferred' ? 'i-lucide-folder-input' : 'i-lucide-star',
    onSelect: () => emit('moveSection', whereQueryItem.value.field as string, targetSection)
  }, {
    label: text('移除字段', 'Remove field'),
    icon: 'i-lucide-x',
    onSelect: () => props.onRemove(String(whereQueryItem.value.field))
  }]
})

let handlePointerStart: HandlePointerStart | null = null

function onHandlePointerDown(event: PointerEvent) {
  handlePointerStart = {
    clientX: event.clientX,
    clientY: event.clientY,
    wasOpen: moveMenuOpen.value
  }
}

// 拖拽库可能吞掉一次 click。这里只兜底打开，不反向关闭，避免和 DropdownMenuTrigger 抢状态。
function onHandlePointerUp(event: PointerEvent) {
  const start = handlePointerStart
  handlePointerStart = null
  if (!start || start.wasOpen) return

  const distance = Math.hypot(
    event.clientX - start.clientX,
    event.clientY - start.clientY
  )

  if (distance > CLICK_DISTANCE) return

  window.setTimeout(() => {
    if (!moveMenuOpen.value) {
      moveMenuOpen.value = true
    }
  })
}

watch(
  () => option.value?.custom,
  (newCustom) => {
    if (whereQueryItem.value.custom === newCustom) return
    whereQueryItem.value = { ...whereQueryItem.value, custom: newCustom }
  },
  { immediate: true }
)

const oprRef = useTemplateRef('opr')
defineExpose({
  focus: () => oprRef.value?.focus()
})
const tableAppearance = useTableAppearance()
</script>

<template>
  <UFieldGroup
    :size="tableAppearance.size"
    class="flex w-full min-w-0"
    role="group"
    :aria-label="fieldLabel"
  >
    <div class="flex min-w-0 max-w-2/5 shrink-0 items-center gap-1.5 rounded-s-md bg-elevated/50 px-2.5 text-xs font-medium text-highlighted ring ring-inset ring-accented">
      <UIcon :name="tableWhereQueryItemIconMap.get(option?.type ?? 'unknown')!" class="size-3.5 shrink-0 text-muted" />
      <span class="truncate" :title="fieldLabel">{{ fieldLabel }}</span>
    </div>
    <TableQueryWhereSimpleItemOprPicker
      v-if="option?.type !== 'custom'"
      v-model:where-query-item="whereQueryItem"
      :options="options"
      :fetching="fetching"
      :focus="() => oprRef?.focus()"
      :disabled="option?.disableOprSelector"
    />
    <TableQueryWhereSimpleItemOpr
      ref="opr"
      v-model:where-query-item="whereQueryItem"
      :options="options"
      :fetching="fetching"
      :trigger-fetching="triggerFetching"
      class="min-w-0 flex-1"
    />
    <UDropdownMenu v-model:open="moveMenuOpen" :items="moveSectionItems" :size="tableAppearance.size">
      <UButton
        variant="outline"
        icon="i-lucide-grip-vertical"
        color="neutral"
        class="cursor-move [&_[data-slot=leadingIcon]]:text-dimmed"
        :class="handleClassName"
        :aria-label="`${fieldLabel} · ${text('字段操作', 'Field actions')}`"
        @pointerdown="onHandlePointerDown"
        @pointerup="onHandlePointerUp"
        @pointercancel="handlePointerStart = null"
      />
    </UDropdownMenu>
  </UFieldGroup>
</template>
