<script setup lang="ts" generic="T">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

import type { InputMenuItem } from '@nuxt/ui'
import { ref, computed, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { useAsyncOptions } from '#v/composables/useAsyncOptions'
import { focusElement } from '#v/utils/focus'
import { isEmptyString } from '#v/utils/string'
import type { SelectFocusOptions, AsyncSelectCombinedValue, AsyncSelectValue, VAsyncSelectProps } from '#v/types'
import { useOverlay } from '#imports'
import TruncateTooltip from '#v/components/common/TruncateTooltip.vue'

const { text: translate } = useLibraryLocale()

const props = defineProps<VAsyncSelectProps<T>>()

const overlay = useOverlay()

const modelValue = defineModel<AsyncSelectCombinedValue>('modelValue', { required: true })

const { models: searchedModel, loading: fetching, error, load: onFetchItems, invalidate } = useAsyncOptions(props)

// models
const currentSelectedModels = computed<T[]>(() => [modelValue.value.extraModels ?? []].flat() as T[])
// searched Model + current Selected Model
const allModels = computed<T[]>(() => {
  const newSearchedModel: T[] = []
  if (props.enableEmptyOption) {
    newSearchedModel.push({
      [props.valueField]: 0,
      [props.labelField]: translate('无', 'None')
    } as T)
  }
  // 遍历 currentSelectedModels，如果其中的项在 searchedModel 中没有，则添加到 newSearchedModel 最前面
  currentSelectedModels.value.forEach((currentModel) => {
    const existInSearched = searchedModel.value.some(searched => (searched as T)[props.valueField] === currentModel[props.valueField])
    if (!existInSearched) {
      newSearchedModel.unshift(currentModel)
    }
  })
  newSearchedModel.push(...(searchedModel.value as T[]))
  return newSearchedModel
})

// items
const items = computed<InputMenuItem[]>(() => {
  const models = fetching.value ? currentSelectedModels.value : allModels.value
  return models
    .map((p: T) => ({
      label: String(props.labelRenderFn ? props.labelRenderFn(p) : p[props.labelField] ?? ''),
      value: p[props.valueField]
    }))
    .filter(p => p.label && p.value != null && !isEmptyString(String(p.value)))
})

let createdModalComponent: unknown
let createModal: ReturnType<typeof overlay.create> | undefined
const onCreateNew = async () => {
  if (!props.createModalComponent) return
  if (!createModal || createdModalComponent !== props.createModalComponent) {
    createdModalComponent = props.createModalComponent
    createModal = overlay.create(props.createModalComponent)
  }
  createModal.open({
    model: { id: 0 },
    ...props.createModalOpenProps,
    onSave: (newModel: T) => {
      searchedModel.value = [...searchedModel.value, newModel]
      const newValue = newModel[props.valueField] as any
      if (props.multiple) {
        modelValue.value = {
          values: Array.isArray(modelValue.value.values) ? [...modelValue.value.values, newValue] : [newValue],
          extraModels: [...(modelValue.value.extraModels ?? []), newModel]
        }
      } else {
        modelValue.value = {
          values: newValue,
          extraModels: [newModel]
        }
      }
      props.afterSelect?.(props.multiple ? modelValue.value.extraModels as T[] : newModel)
    }
  })
}

const onSelect = (values: AsyncSelectValue) => {
  if (props.multiple) {
    const newValues = Array.isArray(values) ? values : []
    const newExtraModels = allModels.value.filter(m => newValues.includes(m[props.valueField] as never))
    modelValue.value = {
      values: newValues,
      extraModels: newExtraModels
    }
  } else {
    const newValue = values as string | number
    const newExtraModel = allModels.value.find(m => m[props.valueField] === newValue)
    modelValue.value = {
      values: newValue,
      extraModels: newExtraModel ? [newExtraModel] : []
    }
  }
  props.afterSelect?.(props.multiple ? modelValue.value.extraModels as T[] : modelValue.value.extraModels?.[0])
}

const ui = computed(() => ({
  root: ['w-full min-w-0', props.roundedNone && 'rounded-none'].filter(Boolean).join(' '),
  base: ['peer w-full min-w-0', props.multiple ? 'overflow-hidden !pe-7' : 'truncate'].join(' '),
  content: 'min-w-fit',
  tagsItem: 'max-w-full inline-flex min-w-0',
  tagsItemText: 'truncate',
  tagsInput: 'min-w-4 w-0'
}))

const dropdownOpen = ref(false)
const searchTerm = ref('')
const onDebounceFetchItems = useDebounceFn((keyword: string) => {
  if (dropdownOpen.value) void onFetchItems(keyword)
}, 512)
watch(searchTerm, (newVal) => {
  invalidate()
  if (dropdownOpen.value) {
    onDebounceFetchItems(newVal)
  }
})
watch(() => props.extraQuery, () => {
  invalidate()
  if (dropdownOpen.value) void onFetchItems(searchTerm.value)
}, { deep: true })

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
    return (!modelValue.value.values || (Array.isArray(modelValue.value.values) && modelValue.value.values.length === 0)) ? props.placeholder : ''
  }
  return modelValue.value.values == null || modelValue.value.values === '' ? props.placeholder : ''
})
</script>

<template>
  <UInputMenu
    ref="inputMenu"
    v-model:open="dropdownOpen"
    v-model:search-term="searchTerm"
    :model-value="modelValue.values"
    :items="items"
    :multiple="multiple"
    :size="size"
    :placeholder="showPlaceholder && placeholder"
    :create-item="canCreate && createModalComponent && {
      position: 'top',
      when: 'always'
    }"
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
    :loading="fetching"
    :disabled="disabled"
    open-on-focus
    trailing
    trailing-icon=""
    ignore-filter
    :ui="ui"
    :content="{
      align: 'start'
    }"
    @update:open="opened => {
      if (opened) {
        onFetchItems(searchTerm)
      }
      else {
        invalidate()
      }
    }"
    @update:model-value="onSelect"
    @create="onCreateNew"
  >
    <template v-if="error" #content-top>
      <p role="alert" class="px-3 py-2 text-sm text-error">
        {{ translate('加载失败，请重新打开重试', 'Loading failed. Reopen to retry.') }}
      </p>
    </template>
    <template #empty>
      <span>{{ error ? translate('加载失败，请重新打开重试', 'Loading failed. Reopen to retry.') : translate('暂无选项', 'No options') }}</span>
    </template>
    <template v-if="multiple" #tags-item-text="{ item }">
      <TruncateTooltip :text="findLabel(item)" />
    </template>
  </UInputMenu>
</template>
