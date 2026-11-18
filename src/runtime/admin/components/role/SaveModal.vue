<script setup lang="ts">
import type { TreeItem } from '@nuxt/ui'
import type { VFormFieldProps, Menu, Role } from '#v/types/index'
import * as z from 'zod'
import PolicyManager from '#v/components/permission/PolicyManager.vue'
import FormSaveModalTemplate from '#v/components/form/save-modal-template/index.vue'
import { useFormSubmission, useFormValues } from '#v/composables/form/useForm'
import { useMenuApi } from '#v/admin/composables/api/useMenuApi'
import { useRoleApi } from '#v/admin/composables/api/useRoleApi'
import { computed, onMounted, ref, toRef } from 'vue'
import { treeifyOptions } from '#v/utils/tree'

const props = defineProps<{
  model: Role
}>()

const emit = defineEmits<{
  close: [boolean]
  save: [Role]
}>()

const { oldValues, newValues } = useFormValues(toRef(props.model), { id: 0, disabled: false, isAdmin: false, menus: [] })

const { onSubmit, resourcePermission } = useFormSubmission(
  toRef(oldValues),
  toRef(newValues),
  model => emit('save', model),
  useRoleApi,
  ['menus'],
  'id',
  'version'
)

// menu related
const menus = ref<Menu[]>([])
const onFetchMenus = async () => {
  const { data } = await useMenuApi().listAll({
    orderQuery: [
      { field: 'order', order: 'asc' }
    ]
  })
  if (data.value.data) {
    menus.value = data.value.data.list
  }
}
const sourceTreeItems = computed<TreeItem[]>(() => treeifyOptions(
  menus.value,
  () => {},
  'name',
  'id',
  'parentId'
))
const targetTreeItems = computed<TreeItem[]>({
  get() {
    return treeifyOptions(
      (newValues.value.menus || []).sort((a, b) => a.order?.localeCompare(b.order || '') || 0),
      () => {},
      'name',
      'id',
      'parentId'
    )
  },
  set(newVal) {
    const newMenuIds = newVal.map(item => Number(item.value))
    newValues.value.menus = menus.value.filter(menu => newMenuIds.includes(menu.id))
  }
})

function updateTargetTreeItems(newVal: TreeItem[]) {
  targetTreeItems.value = newVal
}

const fields = computed<VFormFieldProps[]>(() => [
  { name: 'name', type: 'input', label: '角色名称', colSpan: '12', zodType: z.string().min(2, '名称字数不足') },
  { name: 'isAdmin', type: 'button-switch', label: '是否是系统角色', colSpan: '12', zodType: z.boolean() },
  {
    name: 'menus',
    label: '菜单权限',
    colSpan: '24',
    zodType: z.array(z.object({ id: z.number() })),
    type: 'tree-select-transfer',
    sourceTreeItems: sourceTreeItems.value,
    targetTreeItems: targetTreeItems.value,
    onUpdateTargetTreeItems: updateTargetTreeItems
  },
  { name: 'disabled', type: 'button-switch', label: '是否禁用', colSpan: '12', zodType: z.boolean() },
  { name: 'remark', type: 'input', label: '备注', colSpan: '24', zodType: z.string().optional().nullable() }
])

function updateModelValue(newVal: Partial<Role>) {
  newValues.value = { id: 0, ...newVal }
}

onMounted(async () => {
  await onFetchMenus()
})
</script>

<template>
  <FormSaveModalTemplate
    :resource-permission="resourcePermission"
    title="角色信息"
    :on-close="ok => emit('close', ok)"
    :fields="fields"
    :model-value="newValues"
    :old-model-value="oldValues"
    @update-model-value="updateModelValue"
    @submit="onSubmit"
  >
    <template #after-form>
      <PolicyManager v-if="model.id > 0" subject-type="role" :subject-id="model.id" />
      <p v-else class="mt-4 text-sm text-muted">
        保存角色后可配置独立的访问策略。
      </p>
    </template>
  </FormSaveModalTemplate>
</template>
