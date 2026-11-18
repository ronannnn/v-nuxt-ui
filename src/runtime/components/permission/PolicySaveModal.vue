<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import * as z from 'zod'
import { cloneJson } from '#v/utils/string'
import { useResourcePermission } from '#v/composables/useResourcePermission'
import type { Policy, RowPolicy, RowPolicyCondition, Table, TableColumn, PolicySubjectType, VFormFieldProps } from '#v/types'
import { usePolicyApi, useRowPolicyApi } from '#v/composables/api/usePolicyApi'
import { useTableApi } from '#v/composables/api/useTableApi'
import { useTableColumnApi } from '#v/composables/api/useTableColumnApi'
import FormSaveModalTemplate from '#v/components/form/save-modal-template/index.vue'

const props = defineProps<{ kind: 'policy' | 'row', subjectType: PolicySubjectType, subjectId: number, model?: Policy | RowPolicy }>()
const emit = defineEmits<{ close: [boolean] }>()
const initial = props.model
  ? cloneJson(props.model)
  : {
      id: 0, name: '', subjectType: props.subjectType, subjectId: props.subjectId,
      action: 'view', effect: 'allow', enabled: true,
      ...(props.kind === 'row' ? { tableId: 0, conditions: [] } : { resourceType: 'table', resourceId: 0, priority: 100 })
    }
const access = useResourcePermission(() => props.kind === 'row' ? 'row_policies' : 'policies')
const values = ref<Record<string, any>>(cloneJson(initial))
const tables = ref<Table[]>([])
const columns = ref<TableColumn[]>([])
const tableId = ref<number | undefined>(props.kind === 'row' ? (props.model as RowPolicy | undefined)?.tableId : (props.model as Policy | undefined)?.resourceType === 'table' ? (props.model as Policy).resourceId : (props.model as Policy | undefined)?.tableId || undefined)
const rowConditions = ref<RowPolicyCondition[]>(props.kind === 'row' ? cloneJson((props.model as RowPolicy | undefined)?.conditions ?? []) : [])
const error = ref('')
const tableItems = computed(() => tables.value.map(table => ({ label: table.label || table.name || `${table.id}`, value: table.id })))
const columnItems = computed(() => [{ label: '此表全部已注册字段', value: 0 }, ...columns.value.map(column => ({ label: column.label || column.columnKey || `${column.id}`, value: column.id }))])
const fieldItems = computed(() => columns.value.filter(column => column.dbColumn).map(column => ({ label: column.label || column.columnKey!, value: column.columnKey! })))
const actions = ['view', 'create', 'edit', 'delete', 'export', 'reset_password', 'inspect_permissions']
const operators = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'like', 'start_like', 'end_like', 'is_null', 'is_not_null']
const fields = computed<VFormFieldProps[]>(() => [
  { name: 'name', type: 'input', label: '策略名称', colSpan: '24', zodType: z.string().min(1, '请输入策略名称') },
  { name: 'action', type: 'select', label: '动作', items: actions.map(value => ({ label: value, value })), colSpan: '12' },
  { name: 'effect', type: 'select', label: '决定', items: [{ label: '允许', value: 'allow' }, { label: '拒绝', value: 'deny' }], colSpan: '12' },
  ...(props.kind === 'policy'
    ? [
        { name: 'resourceType', type: 'select', label: '资源类型', items: [{ label: '表', value: 'table' }, { label: '列', value: 'column' }], colSpan: '12' },
        { name: 'priority', type: 'input-number', label: '优先级', colSpan: '12' }
      ] as VFormFieldProps[]
    : []),
  { name: 'enabled', type: 'button-switch', label: '启用', colSpan: '12' },
  { name: 'description', type: 'input', label: '说明', colSpan: '24', zodType: z.string().nullish() }
])
let generation = 0
watch(tableId, async (id, previous) => {
  if (previous && previous !== id && props.kind === 'policy' && values.value.resourceType === 'column') values.value.resourceId = undefined
  const current = ++generation
  columns.value = []
  if (!id) return
  const { data } = await useTableColumnApi().listAll({ whereQuery: { items: [{ field: 'tableId', opr: 'eq', value: id }] } })
  if (current !== generation) return
  if (data.value.error) error.value = data.value.error.message
  else columns.value = data.value.data.list
}, { immediate: true })
onMounted(async () => {
  const { data } = await useTableApi().listAll()
  if (data.value.error) error.value = data.value.error.message
  else tables.value = data.value.data.list
  if (props.kind === 'policy' && (props.model as Policy | undefined)?.resourceType === 'column' && (props.model as Policy).resourceId > 0) {
    const result = await useTableColumnApi().getById((props.model as Policy).resourceId)
    if (result.data.value.data) tableId.value = result.data.value.data.tableId
  }
})
watch(() => values.value.resourceType, (next, old) => {
  if (old !== undefined && next !== old) values.value.resourceId = undefined
})
function addCondition() {
  rowConditions.value.push({ id: 0, groupNo: 1, joinType: 'and', fieldKey: '', operator: 'eq', valueSource: 'ctx', valueExpr: 'userId', enabled: true })
}
async function saveRow(payload: RowPolicy) {
  const api = useRowPolicyApi()
  return payload.id ? api.update(api.prune(payload)) : api.create(api.prune(payload))
}
async function savePolicy(payload: Policy) {
  const api = usePolicyApi()
  return payload.id ? api.update(api.prune(payload)) : api.create(api.prune(payload))
}
async function onSubmit() {
  error.value = ''
  if (!tableId.value) {
    error.value = '请选择资源表'
    return false
  }
  const action = props.model?.id ? 'edit' : 'create'
  if (!access.ready.value || !access.can(action)) return false
  const payload: Record<string, any> = {
    ...values.value, tableId: tableId.value, subjectType: props.subjectType, subjectId: props.subjectId,
    ...(props.kind === 'row' ? { conditions: rowConditions.value } : { resourceId: values.value.resourceType === 'table' ? tableId.value : Number(values.value.resourceId) })
  }
  if (props.kind === 'row' && rowConditions.value.some(condition => !condition.fieldKey)) {
    error.value = '请选择每条范围条件的字段'
    return false
  }
  if (props.kind === 'policy' && (!Number.isInteger(payload.resourceId) || payload.resourceId < 0)) {
    error.value = '请选择资源列'
    return false
  }
  for (const key in payload) {
    if (!['id', 'version'].includes(key) && !access.canColumn(key, action)) Reflect.deleteProperty(payload, key)
  }
  const result = props.kind === 'row'
    ? await saveRow(payload as RowPolicy)
    : await savePolicy(payload as Policy)
  if (result.data.value.error) {
    error.value = result.data.value.error.message
    return false
  }
  return true
}
</script>

<template>
  <FormSaveModalTemplate
    :resource-permission="access.permission.value"
    :title="kind === 'row' ? '行范围策略' : '表与列策略'"
    :on-close="ok => emit('close', ok)"
    :fields="fields"
    :model-value="values"
    :old-model-value="initial"
    :on-submit="onSubmit"
    @update-model-value="next => values = { ...values, ...next }"
  >
    <template #after-form>
      <div class="space-y-4">
        <UAlert v-if="error" color="error" :description="error" />
        <UFormField label="资源表" required>
          <USelect
            v-model="tableId"
            :items="tableItems"
            placeholder="请选择资源表"
            class="w-full"
          />
        </UFormField>
        <UFormField v-if="kind === 'policy' && values.resourceType === 'column'" label="资源列" required>
          <USelect v-model="values.resourceId" :items="columnItems" class="w-full" />
        </UFormField>
        <template v-if="kind === 'row'">
          <div class="flex justify-between">
            <span class="text-sm font-medium">{{ rowConditions.length ? '按条件限定范围' : '范围：全部行' }}</span><UButton label="添加条件" size="sm" @click="addCondition" />
          </div>
          <div v-for="(condition, index) in rowConditions" :key="index" class="grid grid-cols-2 gap-2 rounded border border-default p-3">
            <USelect v-model="condition.fieldKey" :items="fieldItems" placeholder="字段" />
            <USelect v-model="condition.operator" :items="operators" />
            <USelect v-model="condition.valueSource" :items="[{ label: '当前身份', value: 'ctx' }, { label: '固定值', value: 'literal' }]" />
            <USelect v-if="condition.valueSource === 'ctx'" v-model="condition.valueExpr" :items="['userId', 'roleIds', 'username']" />
            <UInput v-else v-model="condition.valueLiteral" placeholder="固定值；集合可使用 JSON 数组" />
            <UInputNumber v-model="condition.groupNo" :min="1" aria-label="条件组" />
            <div class="flex items-center gap-2">
              <USelect v-model="condition.joinType" :items="['and', 'or']" /><UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                aria-label="移除条件"
                @click="rowConditions.splice(index, 1)"
              />
            </div>
          </div>
        </template>
      </div>
    </template>
  </FormSaveModalTemplate>
</template>
