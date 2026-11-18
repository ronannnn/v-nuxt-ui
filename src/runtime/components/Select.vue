<script setup lang="ts" generic="T">
import type { SelectFocusOptions, VSelectProps } from '#v/types'
import { focusElement } from '#v/utils/focus'
import { computed, ref, useTemplateRef } from 'vue'
import TruncateTooltip from '#v/components/TruncateTooltip.vue'

const props = defineProps<VSelectProps<T>>()

const modelValue = defineModel<string | number | string[] | number[] | undefined>('modelValue', { required: true })

const searchTerm = ref('')
const dropdownOpen = ref(false)
const items = computed(() => props.enableEmptyOption && !props.items.some(item => typeof item === 'object' ? item?.value === 0 : item === 0)
  ? [{ label: '无', value: 0 }, ...props.items]
  : props.items)
function onSelect(value: unknown) {
  const selected = (raw: unknown) => items.value.find(item => typeof item === 'object' ? item?.value === raw : item === raw) as T | undefined
  props.afterSelect?.(Array.isArray(value) ? value.map(selected).filter((item): item is T => item !== undefined) : selected(value))
}

const ui = computed(() => ({
  root: ['w-full min-w-0', props.roundedNone && 'rounded-none'].filter(Boolean).join(' '),
  base: ['peer w-full min-w-0', props.multiple ? 'overflow-hidden !pe-7' : 'truncate'].join(' '),
  content: 'min-w-fit',
  tagsItem: 'max-w-full inline-flex min-w-0',
  tagsInput: 'min-w-4 w-0'
}))

const inputMenuRef = useTemplateRef('inputMenu')

function getInputElement() {
  return inputMenuRef.value?.inputRef
}

defineExpose({
  focus: (options?: SelectFocusOptions) => {
    focusElement(getInputElement, {
      afterFocus: options?.open ? () => dropdownOpen.value = true : undefined,
      waitForStablePosition: options?.waitForStablePosition
    })
  }
})

function findLabel(tagItem: unknown): string {
  if (tagItem && typeof tagItem === 'object' && 'label' in tagItem) {
    return String((tagItem as Record<string, unknown>).label ?? '')
  }
  const match = items.value.find(i => i != null && String((i as any).value) === String(tagItem))
  return (match as any)?.label ?? String(tagItem ?? '')
}

const showPlaceholder = computed(() => {
  if (props.multiple) {
    return (!modelValue.value || (Array.isArray(modelValue.value) && modelValue.value.length === 0)) ? props.placeholder : ''
  }
  return modelValue.value == null || modelValue.value === '' ? props.placeholder : ''
})
</script>

<template>
  <UInputMenu
    ref="inputMenu"
    v-model:open="dropdownOpen"
    v-model:search-term="searchTerm"
    v-model="modelValue"
    :items="items"
    :placeholder="showPlaceholder && placeholder"
    :multiple="multiple"
    :size="size"
    color="neutral"
    delete-icon="i-lucide-trash"
    value-key="value"
    :clear="{
      ui: {
        leadingIcon: 'size-3 text-dimmed'
      }
    }"
    clear-icon="i-lucide-circle-x"
    :icon="icon"
    :disabled="disabled"
    open-on-focus
    trailing
    trailing-icon=""
    :ui="ui"
    :content="{
      align: 'start'
    }"
    @update:model-value="onSelect"
  >
    <template v-if="multiple" #tags-item-text="{ item }">
      <TruncateTooltip :text="findLabel(item)" />
    </template>
  </UInputMenu>
</template>
