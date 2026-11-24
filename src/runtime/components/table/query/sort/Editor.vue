<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { DropdownMenuItem, ToggleGroupItem } from '@nuxt/ui'
import UToggleGroup from '@nuxt/ui/components/ToggleGroup.vue'
import type { Sort } from '#v/infra/contracts'
import Dnd from '#v/components/Dnd.client.vue'
import QueryPanel from '../QueryPanel.vue'
import QueryAdd from '../QueryAdd.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ fields: { label: string, value: string, icon?: string }[], loading?: boolean, highlightedField?: string }>()
const applied = defineModel<Sort[]>({ required: true })
const model = ref<Sort[]>([])
const open = defineModel<boolean>('open', { required: true })
const editing = ref(false)
const rows = useTemplateRef<HTMLElement[]>('rows')
function revealHighlightedRule() {
  const row = rows.value?.find(el => el.dataset.sortField === props.highlightedField)
  if (!row) return
  row.scrollIntoView({ block: 'nearest' })
  row.focus({ preventScroll: true })
}
watch(() => props.highlightedField, revealHighlightedRule, { flush: 'post' })
const canReorder = computed(() => model.value.length > 1 && !props.loading)
const showEditor = computed(() => editing.value || applied.value.length > 0)
const [DefineTrigger, ReuseTrigger] = createReusableTemplate()
const { text } = useLibraryLocale()
watch(open, (value) => {
  if (value) model.value = [...applied.value]
  else editing.value = false
}, { flush: 'sync' })
const dirty = computed(() => JSON.stringify(model.value) !== JSON.stringify(applied.value))
function apply() {
  applied.value = model.value
  open.value = false
}
const available = computed(() => {
  const rules = open.value ? model.value : applied.value
  return props.fields.filter(field => !rules.some(rule => rule.field === field.value))
})
function commit(next: Sort[]) {
  model.value = [...next]
}
const addItems = computed<DropdownMenuItem[]>(() => available.value.map(field => ({
  label: field.label,
  icon: field.icon ?? 'i-lucide-text',
  disabled: props.loading,
  onSelect: (event) => {
    // Keep the overlay open when swapping the field menu for the editor.
    if (!showEditor.value) event.preventDefault()
    editing.value = true
    commit([...model.value, { field: field.value, direction: 'asc' }])
  }
})))
const initialItems = computed(() => addItems.value.length
  ? addItems.value
  : [{ label: text('没有可排序的字段', 'No sortable fields'), disabled: true }])
const sortDirections = computed<ToggleGroupItem[]>(() => [
  { 'label': text('升序', 'Asc'), 'aria-label': text('升序', 'Ascending'), 'value': 'asc', 'icon': 'i-lucide-arrow-up-narrow-wide' },
  { 'label': text('降序', 'Desc'), 'aria-label': text('降序', 'Descending'), 'value': 'desc', 'icon': 'i-lucide-arrow-down-wide-narrow' }
])
function update(index: number, rule: Sort) {
  commit(model.value.map((current, i) => index === i ? rule : current))
}
function remove(index: number) {
  editing.value = true
  commit(model.value.toSpliced(index, 1))
}
function setDirection(index: number, direction: unknown) {
  const rule = model.value[index]
  if (!rule || (direction !== 'asc' && direction !== 'desc')) return
  update(index, { ...rule, direction })
}
function clearAll() {
  editing.value = true
  commit([])
}
const tableAppearance = useTableAppearance()
</script>

<template>
  <DefineTrigger>
    <UButton
      icon="i-lucide-arrow-up-down"
      :color="applied.length ? 'primary' : 'neutral'"
      variant="ghost"
      size="sm"
      :label="text('排序', 'Sort')"
      :aria-label="text('排序', 'Sort')"
      class="resource-toolbar-control"
    >
      <template #trailing>
        <UBadge
          v-if="applied.length"
          :label="String(applied.length)"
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
    :width="448"
    :title="text('排序', 'Sort')"
    :close-label="text('关闭排序', 'Close sorting')"
    :apply-label="text('应用排序', 'Apply sorting')"
    apply-icon="i-lucide-check"
    :loading="loading"
    :dirty="dirty"
    :apply-disabled="!dirty"
    :clear-disabled="!model.length"
    :empty-state="!model.length ? {
      icon: 'i-lucide-arrow-up-down',
      title: text('暂无排序条件', 'No sort rules')
    } : undefined"
    @focus="revealHighlightedRule"
    @apply="apply"
    @clear="clearAll"
  >
    <template #trigger>
      <ReuseTrigger />
    </template>
    <Dnd
      v-if="model.length"
      :model-value="model"
      handle=".sort-rule-handle"
      :sort="canReorder"
      class="space-y-2"
      @update:model-value="commit($event)"
    >
      <div
        v-for="(rule, index) in model"
        :key="rule.field"
        ref="rows"
        :data-sort-field="rule.field"
        :data-highlighted="rule.field === highlightedField || undefined"
        tabindex="-1"
        class="-mx-1.5 grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 rounded-md px-1.5 py-1 outline-none @min-[22rem]:grid-cols-[auto_minmax(0,1fr)_auto]"
        :class="rule.field === highlightedField && 'bg-primary/8 ring-1 ring-inset ring-primary/25'"
      >
        <UButton
          :size="tableAppearance.size"
          color="neutral"
          variant="ghost"
          :class="model.length > 1
            ? 'sort-rule-handle h-(--table-query-control-height) cursor-grab gap-1 px-1.5 text-muted active:cursor-grabbing'
            : 'sort-rule-handle size-(--table-query-control-height) cursor-grab justify-center p-0 text-muted active:cursor-grabbing'"
          :disabled="!canReorder"
          :aria-label="`${text('调整排序优先级', 'Move sort rule')} ${index + 1}`"
          @keydown.up.prevent="index > 0 && commit(model.toSpliced(index - 1, 2, rule, model[index - 1]!))"
          @keydown.down.prevent="index < model.length - 1 && commit(model.toSpliced(index, 2, model[index + 1]!, rule))"
        >
          <UIcon name="i-lucide-grip-vertical" class="size-3.5 shrink-0" />
          <span v-if="model.length > 1" class="min-w-3 text-center text-xs font-medium tabular-nums">{{ index + 1 }}</span>
        </UButton>
        <USelectMenu
          :size="tableAppearance.size"
          color="neutral"
          variant="outline"
          value-key="value"
          :search-input="false"
          class="min-w-0 hover:bg-default"
          :model-value="rule.field"
          :icon="fields.find(field => field.value === rule.field)?.icon"
          :items="fields.filter(field => field.value === rule.field || available.includes(field))"
          :aria-label="text('排序字段', 'Sort field')"
          :disabled="loading"
          @update:model-value="update(index, { ...rule, field: String($event) })"
        />
        <div class="col-start-2 flex items-center gap-1 justify-self-start @min-[22rem]:col-start-auto">
          <UToggleGroup
            :size="tableAppearance.size"
            class="gap-0.5 [&_[data-slot=item]]:gap-1 [&_[data-slot=item]]:px-1.5"
            :model-value="rule.direction"
            :items="sortDirections"
            :aria-label="text('排序方向', 'Sort direction')"
            :disabled="loading"
            @update:model-value="setDirection(index, $event)"
          />
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="ghost"
            icon="i-lucide-trash-2"
            :disabled="loading"
            :aria-label="text('移除排序', 'Remove sort')"
            class="size-(--table-query-control-height) justify-center p-0 text-muted hover:bg-error/10 hover:text-error"
            @click="remove(index)"
          />
        </div>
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
