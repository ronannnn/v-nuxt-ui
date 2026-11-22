<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { computed, ref, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { DropdownMenuItem, ToggleGroupItem } from '@nuxt/ui'
import UToggleGroup from '@nuxt/ui/components/ToggleGroup.vue'
import type { Sort } from '#v/infra/contracts'
import Dnd from '#v/components/Dnd.client.vue'
import QueryPanel from '../QueryPanel.vue'
import QueryAdd from '../QueryAdd.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ fields: { label: string, value: string, icon?: string }[], loading?: boolean }>()
const model = defineModel<Sort[]>({ required: true })
const open = defineModel<boolean>('open', { required: true })
const draft = ref<Sort[]>([])
const editing = ref(false)
const canReorder = computed(() => draft.value.length > 1 && !props.loading)
const showEditor = computed(() => editing.value || model.value.length > 0)
const [DefineTrigger, ReuseTrigger] = createReusableTemplate()
const { text } = useLibraryLocale()
watch(model, (value) => {
  draft.value = [...value]
}, { immediate: true })
watch(open, (value) => {
  if (!value) {
    editing.value = false
    draft.value = [...model.value]
  }
}, { flush: 'sync' })
const available = computed(() => props.fields.filter(field => !draft.value.some(rule => rule.field === field.value)))
const addItems = computed<DropdownMenuItem[]>(() => available.value.map(field => ({
  label: field.label,
  icon: field.icon ?? 'i-lucide-text',
  disabled: props.loading,
  onSelect: (event) => {
    // Keep the overlay open when swapping the field menu for the editor.
    if (!showEditor.value) event.preventDefault()
    editing.value = true
    draft.value = [...draft.value, { field: field.value, direction: 'asc' }]
  }
})))
const initialItems = computed(() => addItems.value.length
  ? addItems.value
  : [{ label: text('没有可排序的字段', 'No sortable fields'), disabled: true }])
const sortActions = computed<ToggleGroupItem[]>(() => [
  { 'label': text('升序', 'Asc'), 'aria-label': text('升序', 'Ascending'), 'value': 'asc', 'icon': 'i-lucide-arrow-up-narrow-wide' },
  { 'label': text('降序', 'Desc'), 'aria-label': text('降序', 'Descending'), 'value': 'desc', 'icon': 'i-lucide-arrow-down-wide-narrow' },
  {
    'label': text('移除', 'Remove'),
    'aria-label': text('移除排序', 'Remove sort'),
    'value': 'remove',
    'icon': 'i-lucide-trash-2',
    'class': 'hover:bg-error/10 hover:text-error'
  }
])
function update(index: number, rule: Sort) {
  draft.value = draft.value.map((current, i) => index === i ? rule : current)
}
function selectSortAction(index: number, action: unknown) {
  const rule = draft.value[index]
  if (!rule) return
  if (action === 'remove') draft.value = draft.value.toSpliced(index, 1)
  else if (action === 'asc' || action === 'desc') update(index, { ...rule, direction: action })
}
function apply() {
  model.value = [...draft.value]
  open.value = false
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <DefineTrigger>
    <UButton
      icon="i-lucide-arrow-up-down"
      :color="model.length ? 'primary' : 'neutral'"
      variant="ghost"
      size="sm"
      :label="text('排序', 'Sort')"
      :aria-label="text('排序', 'Sort')"
      class="resource-toolbar-control"
    >
      <template #trailing>
        <UBadge
          v-if="model.length"
          :label="String(model.length)"
          size="xs"
          variant="outline"
          class="pointer-events-none"
        />
      </template>
    </UButton>
  </DefineTrigger>
  <QueryAdd
    v-if="!showEditor"
    v-model:open="open"
    :items="initialItems"
    :modal="false"
    :content="{ align: 'end', onCloseAutoFocus: undefined }"
  >
    <ReuseTrigger />
  </QueryAdd>
  <QueryPanel
    v-else
    v-model:open="open"
    :width="432"
    :title="text('排序', 'Sort')"
    :close-label="text('关闭排序', 'Close sorting')"
    :apply-label="!draft.length && model.length ? text('清除排序', 'Clear sort') : text('应用排序', 'Apply sort')"
    apply-icon="i-lucide-check"
    :loading="loading"
    :clear-disabled="!draft.length"
    :apply-disabled="!draft.length && !model.length"
    :empty-state="!draft.length ? {
      icon: 'i-lucide-arrow-up-down',
      title: text('暂无排序条件', 'No sort rules'),
      description: model.length ? text('清除排序后将恢复默认顺序。', 'Clear the applied sort to restore the default order.') : undefined
    } : undefined"
    @apply="apply"
    @clear="draft = []"
  >
    <template #trigger>
      <ReuseTrigger />
    </template>
    <Dnd
      v-if="draft.length"
      v-model="draft"
      handle=".sort-rule-handle"
      :sort="canReorder"
      class="space-y-2"
    >
      <div v-for="(rule, index) in draft" :key="rule.field" class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 @min-[22rem]:grid-cols-[auto_minmax(0,1fr)_auto]">
        <UButton
          :size="tableAppearance.size"
          color="neutral"
          variant="ghost"
          icon="i-lucide-grip-vertical"
          class="sort-rule-handle size-(--table-query-control-height) cursor-grab justify-center p-0 text-muted active:cursor-grabbing"
          :disabled="!canReorder"
          :aria-label="`${text('调整排序优先级', 'Move sort rule')} ${index + 1}`"
          @keydown.up.prevent="index > 0 && (draft = draft.toSpliced(index - 1, 2, rule, draft[index - 1]!))"
          @keydown.down.prevent="index < draft.length - 1 && (draft = draft.toSpliced(index, 2, draft[index + 1]!, rule))"
        />
        <USelect
          :size="tableAppearance.size"
          color="neutral"
          variant="outline"
          class="min-w-0"
          :model-value="rule.field"
          :icon="fields.find(field => field.value === rule.field)?.icon"
          :items="fields.filter(field => field.value === rule.field || available.includes(field))"
          :aria-label="text('排序字段', 'Sort field')"
          :disabled="loading"
          @update:model-value="update(index, { ...rule, field: String($event) })"
        />
        <UToggleGroup
          :size="tableAppearance.size"
          class="col-start-2 justify-self-start gap-0.5 @min-[22rem]:col-start-auto [&_[data-slot=item]]:gap-1 [&_[data-slot=item]]:px-1.5"
          :model-value="rule.direction"
          :items="sortActions"
          :aria-label="text('排序操作', 'Sort actions')"
          :disabled="loading"
          @update:model-value="selectSortAction(index, $event)"
        />
      </div>
    </Dnd>
    <template #footer-start>
      <QueryAdd
        v-if="available.length"
        :items="addItems"
        :disabled="loading"
        :modal="false"
        :content="{ onCloseAutoFocus: undefined }"
      />
    </template>
  </QueryPanel>
</template>
