<script setup lang="ts" generic="T extends BaseModel">
import { computed, useTemplateRef } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { useOverlay } from '#imports'
import { canAccess, canAccessColumn } from '#v/utils/permissions'
import { useSubmitting } from '#v/composables/useBoolean'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { BaseModel, SaveModalFormTemplateProps } from '#v/types'
import Form from '../index.vue'
import ConfirmUpdateModal from './ConfirmUpdateModal.vue'
import type { ConfirmDiffItem } from './ConfirmUpdateModal.vue'

const props = withDefaults(defineProps<SaveModalFormTemplateProps<T>>(), {
  rowKey: 'id',
  presentation: 'modal'
})

const [DefineBody, ReuseBody] = createReusableTemplate()
const [DefineFooter, ReuseFooter] = createReusableTemplate()

const { text } = useLibraryLocale()
const form = useTemplateRef('form')
const isCreate = computed(() => {
  const value = props.modelValue[props.rowKey]
  return value === undefined || value === null || value === 0 || value === ''
})
const operation = computed(() => isCreate.value ? 'create' : 'edit')
const permittedFields = computed(() =>
  props.resourcePermission === undefined
    ? props.fields
    : props.fields.filter(field => !field.name || canAccessColumn(props.resourcePermission, field.name, operation.value))
)
const maySubmit = computed(() => props.resourcePermission === undefined || canAccess(props.resourcePermission, operation.value))

const action = computed(() => isCreate.value ? text('创建', 'Create') : text('更新', 'Update'))
const isUpdate = computed(() => !isCreate.value)
const titleWithAction = computed(() => `${action.value} · ${props.title}`)
const descWithAction = computed(() => props.description ?? `${action.value}${props.title}`)
const submitIcon = computed(() => isCreate.value ? 'i-lucide-clipboard-plus' : 'i-lucide-clipboard-pen-line')

const overlay = useOverlay()
const confirmModal = overlay.create(ConfirmUpdateModal)

function computeDiff(): ConfirmDiffItem[] {
  const items: ConfirmDiffItem[] = []
  for (const field of permittedFields.value) {
    if (!field.name || field.hidden) continue
    const name = field.name
    const oldVal = (props.oldModelValue as Record<string, unknown>)[name]
    const newVal = (props.modelValue as Record<string, unknown>)[name]

    // Both empty
    if ((oldVal === null || oldVal === undefined) && (newVal === null || newVal === undefined)) continue
    // Same value
    if (oldVal === newVal) continue
    // Object/array deep compare
    if (typeof oldVal === 'object' && typeof newVal === 'object' && oldVal !== null && newVal !== null) {
      if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue
    }

    items.push({
      fieldName: name,
      oldValue: oldVal,
      newValue: newVal
    })
  }
  return items
}

const { submitting, startSubmitting, endSubmitting } = useSubmitting()

defineExpose({
  validate: () => form.value?.validate?.()
})

async function onSubmitWithValidation(e: Event) {
  if (!maySubmit.value) return
  e.preventDefault()
  e.stopPropagation()

  try {
    await form.value?.validate?.()
  } catch {
    return
  }

  startSubmitting()
  let keepSubmitting = false

  try {
    if (isUpdate.value) {
      const items = computeDiff()
      if (items.length > 0) {
        const confirmed = await confirmModal.open({
          fields: permittedFields.value,
          diffItems: items,
          oldModelValue: props.oldModelValue as Record<string, unknown>,
          newModelValue: props.modelValue as Record<string, unknown>
        }).result
        if (!confirmed) {
          return
        }
      }
    }

    keepSubmitting = await props.onSubmit() === true
    if (keepSubmitting) {
      props.onClose(true)
    }
  } finally {
    if (!keepSubmitting) {
      endSubmitting()
    }
  }
}
</script>

<template>
  <DefineBody>
    <Form
      ref="form"
      :fields="permittedFields"
      :model-value="modelValue"
      @trigger-submit="onSubmitWithValidation"
      @update-model-value="onUpdateModelValue"
    />
    <slot name="after-form" />
  </DefineBody>

  <DefineFooter>
    <UButton
      :label="text('取消', 'Cancel')"
      color="neutral"
      variant="subtle"
      icon="i-lucide-x"
      @click="props.onClose(false)"
    />
    <UButton
      :label="action"
      color="primary"
      variant="solid"
      :icon="submitIcon"
      :loading="submitting"
      :disabled="!maySubmit"
      @click="onSubmitWithValidation"
    />
  </DefineFooter>

  <USlideover
    v-if="presentation === 'slideover'"
    :title="titleWithAction"
    :description="descWithAction"
    :close="{ onClick: () => props.onClose(false) }"
    :dismissible="false"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <ReuseBody />
    </template>
    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <ReuseFooter />
      </div>
    </template>
  </USlideover>

  <UModal
    v-else
    :title="titleWithAction"
    :description="descWithAction"
    :close="{ onClick: () => props.onClose(false) }"
    :dismissible="false"
    :fullscreen="fullscreen"
  >
    <template #body>
      <ReuseBody />
    </template>
    <template #footer>
      <ReuseFooter />
    </template>
  </UModal>
</template>
