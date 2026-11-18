<script setup lang="ts">
import * as z from 'zod'
import FormSaveModalTemplate from '#v/components/form/save-modal-template/index.vue'
import { useCompanyApi } from '#v/admin/composables/api/useCompanyApi'
import { useDepartmentApi } from '#v/admin/composables/api/useDepartmentApi'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import { useUserApi } from '#v/admin/composables/api/useUserApi'
import { toRef, watch } from 'vue'
import type { Department } from '#v/types/index'

const props = defineProps<{
  model: Department
}>()

const emit = defineEmits<{
  close: [boolean]
  save: [Department]
}>()

const { oldValues, newValues } = useFormValues(toRef(props.model), { id: 0 })
watch(
  () => newValues.value.parentId,
  () => {
    if (!newValues.value.companyId) {
      newValues.value.companyId = newValues.value.parent?.companyId
      newValues.value.company = newValues.value.parent?.company
    }
  }
)

const { onSubmit, resourcePermission } = useFormSubmission(
  toRef(oldValues),
  toRef(newValues),
  model => emit('save', model),
  useDepartmentApi
)
</script>

<template>
  <FormSaveModalTemplate
    :resource-permission="resourcePermission"
    title="部门信息"
    :on-close="ok => emit('close', ok)"
    :fields="[
      { name: 'name', type: 'input', label: '部门名称', colSpan: '12', zodType: z.string().min(2, '名称字数不足') },
      {
        name: 'parentId',
        label: '上级部门',
        colSpan: '12',
        type: 'async-tree-select',
        labelField: 'name',
        valueField: 'id',
        likeSearchFields: ['name'],
        listApi: useDepartmentApi().list,
        fetchAll: true,
        initModel: newValues.parent,
        onUpdateInitModel: newInitModelValues => newValues.parent = newInitModelValues,
        zodType: z.number().min(0)
      },
      {
        name: 'companyId',
        label: '隶属公司',
        colSpan: '12',
        type: 'async-select',
        labelField: 'nickname',
        valueField: 'id',
        likeSearchFields: ['nickname'],
        listApi: useCompanyApi().list,
        initModel: newValues.company,
        onUpdateInitModel: newInitModelValues => newValues.company = newInitModelValues,
        zodType: z.number().min(0)
      },
      {
        name: 'leaderId',
        label: '直属领导',
        colSpan: '12',
        type: 'async-select',
        labelField: 'nickname',
        valueField: 'id',
        likeSearchFields: ['nickname'],
        listApi: useUserApi().list,
        initModel: newValues.leader,
        onUpdateInitModel: newInitModelValues => newValues.leader = newInitModelValues,
        zodType: z.number().min(0)
      }
    ]"
    :model-value="newValues"
    :old-model-value="oldValues"
    @update-model-value="newVal => newValues = { id: 0, ...newVal }"
    @submit="onSubmit"
  />
</template>
