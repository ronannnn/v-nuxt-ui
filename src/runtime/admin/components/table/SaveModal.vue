<script setup lang="ts">
import type { VFormFieldProps, Table } from '#v/types/index'
import * as z from 'zod'
import FormSaveModalTemplate from '#v/components/form/save-modal-template/index.vue'
import TableColumnList from './TableColumnList.vue'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import { useTableApi } from '#v/composables/api/useTableApi'
import { computed, toRef } from 'vue'

const props = defineProps<{
  model: Table
}>()

const emit = defineEmits<{
  close: [boolean]
  save: [Table]
}>()

const { oldValues, newValues } = useFormValues(toRef(props.model), { id: 0 })

const { onSubmit, resourcePermission } = useFormSubmission(
  toRef(oldValues),
  toRef(newValues),
  async (model) => {
    emit('save', model)
  },
  useTableApi
)

const fields = computed<VFormFieldProps[]>(() => [
  { name: 'name', type: 'input', label: '表名', disabled: true, colSpan: '12', zodType: z.string().min(1, '表名不能为空') },
  { name: 'label', type: 'input', label: '显示名', colSpan: '12', zodType: z.string().min(1, '显示名不能为空') }
])

function updateModelValue(newVal: Partial<Table>) {
  newValues.value = { id: 0, ...newVal }
}
</script>

<template>
  <FormSaveModalTemplate
    :resource-permission="resourcePermission"
    title="Table"
    :on-close="ok => emit('close', ok)"
    :fields="fields"
    :model-value="newValues"
    :old-model-value="oldValues"
    @update-model-value="updateModelValue"
    @submit="onSubmit"
  >
    <template #after-form>
      <TableColumnList :table-id="model.id" />
    </template>
  </FormSaveModalTemplate>
</template>
