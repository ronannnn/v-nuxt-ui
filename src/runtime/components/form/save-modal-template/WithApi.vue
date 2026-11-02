<script setup lang="ts" generic="T extends BaseModel">
import { toRef } from 'vue'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import type { BaseModel, SaveModalFormTemplatePropsWithApi } from '#v/types'
import FormSaveModalTemplate from './index.vue'

const props = defineProps<SaveModalFormTemplatePropsWithApi<T>>()

const { oldValues, newValues } = useFormValues(toRef(props.modelValue), props.defaultModelValue)

const { onSubmit, resourcePermission } = useFormSubmission(
  toRef(oldValues) as any,
  toRef(newValues) as any,
  props.onSave,
  props.apiGroup
)
</script>

<template>
  <FormSaveModalTemplate
    v-model:model-value="newValues"
    :resource-permission="resourcePermission"
    :old-model-value="oldValues"
    :title="title"
    :description="description"
    :on-close="onClose"
    :fields="fields"
    @submit="onSubmit"
  />
</template>
