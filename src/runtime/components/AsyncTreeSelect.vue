<script setup lang="ts" generic="T">
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

import { ref, computed, watch } from 'vue'
import { useAsyncOptions } from '#v/composables/useAsyncOptions'
import type { AsyncSelectCombinedValue, AsyncSelectValue, VAsyncSelectProps } from '#v/types'
import { flattenTree, treeifyOptions } from '#v/utils/tree'
import type { TreeItem } from '@nuxt/ui'

const { text: translate } = useLibraryLocale()

const props = withDefaults(defineProps<VAsyncSelectProps<T>>(), {
  extraQuery: () => ({}),
  fetchAll: true
})

const modelValue = defineModel<AsyncSelectCombinedValue>('modelValue', { required: true })

const treeSelectedItems = computed(() => {
  const flat = flattenTree(items.value)
  if (props.multiple) {
    return flat.filter(i => (modelValue.value.values as any[])?.includes(i.value))
  }
  return flat.find(i => i.value === modelValue.value.values) ?? undefined
})

const open = ref(false)
const expandedKeys = ref<string[]>([])
const { models: searchedModel, loading: fetching, error, load: onFetchItems, invalidate } = useAsyncOptions(props)

// models
const currentSelectedModels = computed<T[]>(() => [modelValue.value.extraModels ?? []].flat() as T[])
// searched Data + current Selected Data
const allModels = computed<T[]>(() => {
  const newSearchedModel: T[] = []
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
    open.value = false
  }
  props.afterSelect?.(props.multiple ? modelValue.value.extraModels as T[] : modelValue.value.extraModels?.[0])
}
const items = computed<TreeItem[]>(() => {
  const parentField = (props.parentField ?? 'parentId') as keyof T
  const options = treeifyOptions(
    allModels.value,
    () => {},
    props.labelField,
    props.valueField,
    parentField
  )
  function stripOnSelect(nodes: TreeItem[]): TreeItem[] {
    return nodes.map(({ onSelect: _onSelect, children, ...item }) => ({
      ...item,
      ...children && { children: stripOnSelect(children) }
    }))
  }
  const tree = stripOnSelect(options)
  if (props.enableEmptyOption) {
    tree.unshift({
      label: translate('无', 'None'),
      value: 0 as any
    })
  }
  return tree
})
watch(items, (nextItems) => {
  if (!expandedKeys.value.length && nextItems.length) {
    expandedKeys.value = flattenTree(nextItems)
      .filter(item => item.value !== undefined)
      .map(item => String(item.value))
  }
}, { immediate: true })

watch(() => props.extraQuery, () => {
  invalidate()
  if (open.value) void onFetchItems()
}, { deep: true })
const displayLabel = computed(() => {
  if (props.multiple) return allModels.value.filter(item => (modelValue.value.values as unknown[] | undefined)?.includes(item[props.valueField])).map(item => String(item[props.labelField] ?? '')).join(', ') || props.placeholder || translate('请选择', 'Select an option')
  if (modelValue.value.values === 0 && props.enableEmptyOption) return translate('无', 'None')
  return String(allModels.value.find(item => item[props.valueField] === modelValue.value.values)?.[props.labelField] ?? props.placeholder ?? translate('请选择', 'Select an option'))
})
</script>

<template>
  <UPopover
    :open="open"
    :ui="{
      content: 'min-w-(--reka-popover-trigger-width)'
    }"
    @update:open="newOpen => {
      open = newOpen
      if (newOpen) {
        onFetchItems()
      }
      else {
        invalidate()
      }
    }"
  >
    <UButton
      :label="displayLabel"
      color="neutral"
      variant="outline"
      block
      icon="i-lucide-folder-tree"
      :loading="fetching"
      trailing-icon="i-lucide-chevron-down"
      :disabled="disabled"
      :ui="{
        leadingIcon: 'text-dimmed',
        trailingIcon: 'text-dimmed'
      }"
    />

    <template #content>
      <p v-if="error" role="alert" class="p-3 text-sm text-error">
        {{ translate('加载失败，请重新打开重试', 'Loading failed. Reopen to retry.') }}
      </p>
      <UTree
        v-else
        v-model:expanded="expandedKeys"
        :model-value="treeSelectedItems"
        :items="items"
        :disabled="fetching"
        :multiple="multiple"
        :get-key="item => String(item.value ?? '')"
        class="p-1 max-h-80 overflow-auto"
        @update:model-value="selected => onSelect(Array.isArray(selected) ? selected.map(item => item.value) as AsyncSelectValue : selected?.value as AsyncSelectValue)"
      />
    </template>
  </UPopover>
</template>
