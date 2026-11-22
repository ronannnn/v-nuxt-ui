<script setup lang="ts" generic="T extends BaseModel">
import { toRef } from 'vue'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import type { BaseModel, SaveModalFormTemplatePropsWithApi } from '#v/types'
import FormSaveModalTemplate from './index.vue'

const props = defineProps<SaveModalFormTemplatePropsWithApi<T>>()

const { oldValues, newValues } = useFormValues(toRef(props, 'modelValue'), props.defaultModelValue)

const { onSubmit, resourcePermission } = useFormSubmission(
  oldValues,
  newValues,
  props.onSave,
  () => props.source,
  {
    editableFields: () => props.editableFields,
    valuePruneFn: props.valuePruneFn,
    rowKey: props.rowKey,
    versionKey: props.versionKey
  }
)
</script>

<template>
  <FormSaveModalTemplate
    v-model:model-value="newValues"
    :resource-permission="resourcePermission"
    :old-model-value="oldValues"
    :title="title"
    :description="description"
    :row-key="rowKey"
    :fullscreen="fullscreen"
    :on-close="onClose"
    :fields="fields"
    :on-update-model-value="onUpdateModelValue"
    @submit="onSubmit"
  />
</template>
