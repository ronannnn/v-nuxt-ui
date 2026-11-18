<script setup lang="ts">
import type { IssueRecord } from '#v/types/index'
import * as z from 'zod'
import FormSaveModalTemplateWithApi from '#v/components/form/save-modal-template/WithApi.vue'
import { useIssueRecordApi } from '#v/admin/composables/api/useIssueRecordApi'

defineProps<{
  model: IssueRecord
}>()
const emit = defineEmits<{
  close: [boolean]
  save: [IssueRecord]
}>()
</script>

<template>
  <FormSaveModalTemplateWithApi
    title="改进建议"
    description="您可以针对该网页提出任何改进建议或直接联系chenrn@mail.veken.com"
    :on-close="ok => emit('close', ok)"
    :on-save="model => emit('save', model)"
    :fields="[
      { name: 'description', type: 'textarea', label: '描述', colSpan: '24', zodType: z.string() }
    ]"
    :model-value="model"
    :api-group="useIssueRecordApi"
  />
</template>
