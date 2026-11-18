<script setup lang="ts">
import { computed } from 'vue'
import type { Sort } from '#v/infra/contracts'
import Dnd from '#v/components/Dnd.client.vue'
import QueryAdd from './QueryAdd.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{ fields: { label: string, value: string }[], loading?: boolean }>()
const model = defineModel<Sort[]>({ required: true })
const emit = defineEmits<{ close: [] }>()
const { text } = useLibraryLocale()
const available = computed(() => props.fields.filter(field => !model.value.some(rule => rule.field === field.value)))
const addItems = computed(() => available.value.map(field => ({ label: field.label, icon: 'i-lucide-text', onSelect: () => {
  model.value = [...model.value, { field: field.value, direction: 'asc' }]
} })))
function update(index: number, rule: Sort) {
  model.value = model.value.map((current, i) => index === i ? rule : current)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-medium">
        {{ text('排序', 'Sort') }}
      </h3>
      <div class="flex items-center gap-2">
        <span class="text-xs text-muted">{{ model.length }} {{ text('条规则', 'rules') }}</span>
        <UBadge
          size="sm"
          variant="soft"
          :color="loading ? 'neutral' : 'primary'"
          :icon="loading ? 'i-lucide-loader-circle' : 'i-lucide-zap'"
          :label="loading ? text('正在应用', 'Applying') : text('即时生效', 'Auto apply')"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          :aria-label="text('关闭排序', 'Close sorting')"
          @click="emit('close')"
        />
      </div>
    </div>

    <Dnd
      v-if="model.length"
      v-model="model"
      handle=".sort-rule-handle"
      class="space-y-2"
    >
      <div v-for="(rule, index) in model" :key="rule.field" class="flex items-center gap-2 rounded-md border border-default bg-default p-2">
        <button
          type="button"
          class="sort-rule-handle flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-dimmed hover:bg-elevated active:cursor-grabbing"
          :aria-label="`${text('调整排序优先级', 'Move sort rule')} ${index + 1}`"
          @keydown.up.prevent="index > 0 && (model = model.toSpliced(index - 1, 2, rule, model[index - 1]!))"
          @keydown.down.prevent="index < model.length - 1 && (model = model.toSpliced(index, 2, model[index + 1]!, rule))"
        >
          <UIcon name="i-lucide-grip-vertical" class="size-4" />
        </button>
        <span class="w-4 shrink-0 text-center text-xs tabular-nums text-dimmed">{{ index + 1 }}</span>
        <USelect
          variant="ghost"
          size="sm"
          class="min-w-0 flex-1"
          :model-value="rule.field"
          :items="fields.filter(field => field.value === rule.field || available.some(item => item.value === field.value))"
          :aria-label="text('排序字段', 'Sort field')"
          :disabled="loading"
          @update:model-value="update(index, { ...rule, field: String($event) })"
        />
        <USelect
          variant="ghost"
          size="sm"
          class="w-24 shrink-0"
          :model-value="rule.direction"
          :items="[{ label: text('升序', 'Ascending'), value: 'asc', icon: 'i-lucide-arrow-up-narrow-wide' }, { label: text('降序', 'Descending'), value: 'desc', icon: 'i-lucide-arrow-down-wide-narrow' }]"
          :aria-label="text('排序方向', 'Sort direction')"
          :disabled="loading"
          @update:model-value="update(index, { ...rule, direction: $event as 'asc' | 'desc' })"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          :aria-label="text('移除排序', 'Remove sort')"
          :disabled="loading"
          @click="model = model.filter((_, i) => i !== index)"
        />
      </div>
    </Dnd>
    <div class="flex flex-wrap items-center gap-2">
      <QueryAdd
        v-if="available.length"
        :empty="!model.length"
        :items="addItems"
        :disabled="loading"
        :label="text('添加条件', 'Add condition')"
      />
      <UButton
        v-if="model.length"
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-list-x"
        :disabled="loading"
        :label="text('清除排序', 'Clear sorting')"
        @click="model = []"
      />
    </div>
  </div>
</template>
