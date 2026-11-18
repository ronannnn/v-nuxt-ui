<script setup lang="ts">
import * as z from 'zod'
import type { Flow } from '#v/types/index'
import FormSaveModalTemplate from '#v/components/form/save-modal-template/index.vue'
import { useFlowApi } from '#v/admin/composables/api/useFlowApi'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import { toRef } from 'vue'

const props = defineProps<{
  model: Flow
}>()

const emit = defineEmits<{
  close: [boolean]
  save: [Flow]
}>()

const { oldValues, newValues } = useFormValues(toRef(props.model), { id: 0 })

const { onSubmit, resourcePermission } = useFormSubmission(
  toRef(oldValues),
  toRef(newValues),
  model => emit('save', model),
  useFlowApi
)
</script>

<template>
  <FormSaveModalTemplate
    :resource-permission="resourcePermission"
    title="流程信息"
    :on-close="ok => emit('close', ok)"
    :fields="[
      { name: 'name', type: 'input', label: '流程名称', colSpan: '24', zodType: z.string().min(2, '名称字数不足') },
      { name: 'description', type: 'textarea', label: '流程描述', colSpan: '24' }
    ]"
    :model-value="newValues"
    :old-model-value="oldValues"
    @update-model-value="newVal => newValues = { ...newValues, ...newVal }"
    @submit="onSubmit"
  />
</template>
