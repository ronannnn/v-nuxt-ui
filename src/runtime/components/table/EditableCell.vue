<script setup lang="ts">
import { ref, nextTick, useTemplateRef, watch } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = defineProps<{
  modelValue: string | number | boolean
  save: (value: any) => Promise<void>
  type?: 'text' | 'number' | 'select' | 'boolean'
  options?: { label: string, value: string | number }[]
  disabled?: boolean
  label?: string
}>()
const { text } = useLibraryLocale()
const editing = ref(false)
const value = ref<string | number | boolean>(props.modelValue)
const busy = ref(false)
const error = ref('')
const input = useTemplateRef('input')
const triggerButton = useTemplateRef<HTMLButtonElement>('triggerButton')
watch(
  () => props.modelValue,
  (next) => {
    if (!editing.value) value.value = next
  }
)
async function restoreTriggerFocus() {
  await nextTick()
  triggerButton.value?.focus()
}
async function cancel() {
  if (busy.value) return
  editing.value = false
  error.value = ''
  await restoreTriggerFocus()
}
async function begin() {
  if (props.disabled) return
  value.value = props.modelValue
  error.value = ''
  editing.value = true
  await nextTick()
  input.value?.inputRef?.focus()
}
async function commit() {
  if (busy.value) return
  if (props.type === 'number' && String(value.value).trim() === '') {
    error.value = text('请输入有效数字', 'Enter a valid number')
    return
  }
  const next = props.type === 'number'
    ? Number(value.value)
    : props.type === 'boolean'
      ? Boolean(value.value)
      : value.value
  if (next === props.modelValue) {
    editing.value = false
    await restoreTriggerFocus()
    return
  }
  if (typeof next === 'number' && !Number.isFinite(next)) {
    error.value = text('请输入有效数字', 'Enter a valid number')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await props.save(next)
    editing.value = false
    await restoreTriggerFocus()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}

function displayLabel(val: string | number | boolean) {
  if (props.type === 'boolean') return val ? text('是', 'Yes') : text('否', 'No')
  if (props.type === 'select' && props.options?.length) {
    const found = props.options.find(item => item.value === val)
    if (found) return found.label
  }
  return val === '' || val == null ? '—' : String(val)
}
</script>

<template>
  <div v-if="editing" class="min-w-48 space-y-1.5" @keydown.escape.prevent="cancel">
    <div class="flex items-center gap-1">
      <USelect
        v-if="type === 'select'"
        :model-value="(value as any)"
        :items="options ?? []"
        size="sm"
        class="min-w-32"
        :disabled="busy"
        :aria-label="label ?? text('编辑单元格', 'Edit cell')"
        @update:model-value="value = $event as string | number"
      />
      <USwitch
        v-else-if="type === 'boolean'"
        :model-value="Boolean(value)"
        size="sm"
        :disabled="busy"
        :aria-label="label ?? text('编辑单元格', 'Edit cell')"
        @update:model-value="value = Boolean($event)"
      />
      <UInput
        v-else
        ref="input"
        :model-value="String(value)"
        :type="type ?? 'text'"
        size="sm"
        :disabled="busy"
        :aria-label="label ?? text('编辑单元格', 'Edit cell')"
        @update:model-value="value = $event"
        @keydown.enter.prevent="commit"
        @keydown.escape.prevent="cancel"
      />
      <UButton
        icon="i-lucide-check"
        size="xs"
        :loading="busy"
        :aria-label="text('保存单元格', 'Save cell')"
        @click="commit"
      />
      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="xs"
        :disabled="busy"
        :aria-label="text('取消编辑', 'Cancel editing')"
        @click="cancel"
      />
    </div>
    <p
      v-if="error"
      class="max-w-72 whitespace-normal text-xs text-error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
  <button
    v-else
    ref="triggerButton"
    type="button"
    class="group flex min-h-7 min-w-10 items-center gap-2 rounded px-1 py-1 text-left hover:bg-elevated disabled:cursor-default disabled:hover:bg-transparent"
    :disabled="disabled"
    :aria-label="`${label ?? text('编辑', 'Edit')} ${displayLabel(modelValue)}`"
    @click="begin"
  >
    <span>{{ displayLabel(modelValue) }}</span>
    <UIcon
      v-if="!disabled"
      name="i-lucide-pencil"
      class="size-3 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    />
  </button>
</template>
