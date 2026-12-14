<script setup lang="ts">
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import { queryRuleHighlightActive, queryRuleHighlightBase, queryRuleHighlightIdle } from '#v/constants/table'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { createReusableTemplate, useTimeoutFn } from '@vueuse/core'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Sort } from '#v/infra/contracts'
import Dnd from '#v/components/common/Dnd.client.vue'
import QueryPanel from '../QueryPanel.vue'
import QueryAdd from '../QueryAdd.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  fields: { label: string, value: string, icon?: string }[]
  loading?: boolean
  iconOnly?: boolean
  size?: 'xs' | 'sm'
}>(), {
  iconOnly: false,
  size: 'sm'
})
const emit = defineEmits<{ focus: [] }>()
const applied = defineModel<Sort[]>({ required: true })
const model = ref<Sort[]>([])
const open = defineModel<boolean>('open', { required: true })
const editing = ref(false)
const rows = useTemplateRef<HTMLElement[]>('rows')
const activeHighlight = ref<string>()
const { start: scheduleHighlightClear, stop: cancelHighlightClear } = useTimeoutFn(() => {
  activeHighlight.value = undefined
}, 1800, { immediate: false })
function revealHighlightedRule() {
  const target = activeHighlight.value
  if (!target) return
  const row = rows.value?.find(el => el.dataset.sortField === target)
  if (!row) return
  row.scrollIntoView({ block: 'nearest' })
  row.focus({ preventScroll: true })
}
function highlightField(field: string) {
  if (!model.value.some(rule => rule.field === field)) return false
  activeHighlight.value = field
  scheduleHighlightClear()
  void nextTick(revealHighlightedRule)
  return true
}
defineExpose({ highlightField })
const canReorder = computed(() => model.value.length > 1 && !props.loading)
const showEditor = computed(() => editing.value || applied.value.length > 0)
const [DefineTrigger, ReuseTrigger] = createReusableTemplate()
const { text } = useLibraryLocale()
watch(open, (value) => {
  if (value) {
    model.value = [...applied.value]
  } else {
    editing.value = false
    cancelHighlightClear()
    activeHighlight.value = undefined
  }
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
const sortDirections = computed(() => [
  { value: 'asc' as const, label: text('升序', 'Asc'), ariaLabel: text('升序', 'Ascending'), icon: 'i-lucide-arrow-up-narrow-wide' },
  { value: 'desc' as const, label: text('降序', 'Desc'), ariaLabel: text('降序', 'Descending'), icon: 'i-lucide-arrow-down-wide-narrow' }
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
      :variant="iconOnly && applied.length ? 'soft' : 'ghost'"
      :size="size"
      :square="iconOnly && !applied.length"
      :label="iconOnly ? undefined : text('排序', 'Sort')"
      :title="iconOnly ? text('排序', 'Sort') : undefined"
      :aria-label="text('排序', 'Sort')"
      class="resource-toolbar-control"
    >
      <span
        v-if="iconOnly && applied.length"
        class="text-[11px] font-semibold tabular-nums"
      >
        {{ applied.length }}
      </span>
      <template v-if="!iconOnly" #trailing>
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
    @focus="emit('focus')"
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
      ghost-class="sort-rule-ghost"
      fallback-class="sort-rule-fallback"
      :sort="canReorder"
      class="space-y-2"
      @update:model-value="commit($event)"
    >
      <div
        v-for="(rule, index) in model"
        :key="rule.field"
        ref="rows"
        :data-sort-field="rule.field"
        :data-highlighted="rule.field === activeHighlight || undefined"
        tabindex="-1"
        class="min-w-0 outline-none"
        :style="{ '--table-query-control-height': `${tableAppearance.controlHeight}px` }"
      >
        <UFieldGroup
          :size="tableAppearance.size"
          class="flex w-full min-w-0"
          :class="[queryRuleHighlightBase, rule.field === activeHighlight ? queryRuleHighlightActive : queryRuleHighlightIdle]"
        >
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            icon="i-lucide-grip-vertical"
            class="sort-rule-handle size-(--table-query-control-height) shrink-0 justify-center p-0 text-muted"
            :class="canReorder && 'cursor-grab active:cursor-grabbing'"
            :disabled="!canReorder"
            :aria-label="`${text('调整排序优先级', 'Move sort rule')} ${index + 1}`"
            @keydown.up.prevent="index > 0 && commit(model.toSpliced(index - 1, 2, rule, model[index - 1]!))"
            @keydown.down.prevent="index < model.length - 1 && commit(model.toSpliced(index, 2, model[index + 1]!, rule))"
          />
          <USelectMenu
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            value-key="value"
            :search-input="false"
            class="min-w-0 flex-1 hover:bg-default"
            :model-value="rule.field"
            :icon="fields.find(field => field.value === rule.field)?.icon"
            :items="fields.filter(field => field.value === rule.field || available.includes(field))"
            :aria-label="text('排序字段', 'Sort field')"
            :disabled="loading"
            @update:model-value="update(index, { ...rule, field: String($event) })"
          />
          <UButton
            v-for="dir in sortDirections"
            :key="dir.value"
            :size="tableAppearance.size"
            :color="rule.direction === dir.value ? 'primary' : 'neutral'"
            :variant="rule.direction === dir.value ? 'subtle' : 'outline'"
            :icon="dir.icon"
            :label="dir.label"
            :aria-label="dir.ariaLabel"
            :aria-pressed="rule.direction === dir.value"
            :disabled="loading"
            class="shrink-0"
            :class="rule.direction === dir.value && 'z-1'"
            @click="setDirection(index, dir.value)"
          />
          <UButton
            :size="tableAppearance.size"
            color="neutral"
            variant="outline"
            icon="i-lucide-trash-2"
            :disabled="loading"
            :aria-label="text('移除排序', 'Remove sort')"
            class="size-(--table-query-control-height) shrink-0 justify-center p-0 text-muted hover:bg-error/10 hover:text-error"
            @click="remove(index)"
          />
        </UFieldGroup>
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

<style>
.sort-rule-ghost {
  border-radius: var(--ui-radius, 0.375rem);
  background-color: var(--ui-bg-muted);
  outline: 1px dashed var(--ui-border-accented);
  outline-offset: -1px;
}
.sort-rule-ghost > * {
  opacity: 0 !important;
  pointer-events: none;
}
.sort-rule-fallback {
  opacity: 1 !important;
  border-radius: var(--ui-radius, 0.375rem);
  background-color: var(--ui-bg);
  box-shadow: 0 10px 24px -4px rgb(0 0 0 / 0.14), 0 2px 6px -1px rgb(0 0 0 / 0.08);
  cursor: grabbing;
}
.sort-rule-fallback * {
  cursor: grabbing !important;
}
</style>
