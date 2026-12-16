<script setup lang="ts">
import { computed, watch } from 'vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type {
  AccessCondition,
  AccessContext,
  AccessEffect,
  AccessLayer
} from '../engine'
import type { AccessRuleRow } from '../useAccessManagement'
import { useAccessTargetOptions } from '../catalogHelpers'
import RowConditionBuilder from './RowConditionBuilder.vue'

const open = defineModel<boolean>('open', { required: true })
const ruleDraft = defineModel<{
  resourceType: AccessLayer
  tableId: number
  resourceId: number
  action: string
  effect: AccessEffect
  priority: number
  enabled: boolean
  conditions: AccessCondition[]
}>('ruleDraft', { required: true })

const props = defineProps<{
  editing?: AccessRuleRow
  context?: AccessContext
  tableOptions: { label: string, value: number }[]
  roleOptions: { label: string, value: number, disabled?: boolean }[]
  menuOptions: { label: string, value: number }[]
  componentOptions: { label: string, value: number }[]
  actionLabel: (action: string) => string
  newCondition: (fieldKey?: string) => AccessCondition
  busy: boolean
  error: string
  canSave: boolean
}>()

const emit = defineEmits<{ save: [] }>()
const { text } = useLibraryLocale()

const {
  layerOptions,
  apiOptions,
  roleTargetOptions,
  departmentTargetOptions,
  userTargetOptions,
  tableFields,
  availableActions
} = useAccessTargetOptions({
  context: computed(() => props.context),
  roleOptions: computed(() => props.roleOptions),
  resourceType: computed(() => ruleDraft.value.resourceType),
  resourceId: computed(() => ruleDraft.value.resourceId),
  includeRow: true
})

watch(() => ruleDraft.value.resourceType, (next) => {
  const tId = ruleDraft.value.tableId || props.tableOptions[0]?.value || 1
  if (next === 'table') ruleDraft.value.resourceId = tId
  else if (next === 'column') ruleDraft.value.resourceId = tableFields(tId)[0]?.id ?? 0
  else if (next === 'api') ruleDraft.value.resourceId = apiOptions.value[0]?.value ?? 0
  else if (next === 'menu') ruleDraft.value.resourceId = props.menuOptions[0]?.value ?? 0
  else if (next === 'component') ruleDraft.value.resourceId = props.componentOptions[0]?.value ?? 0
  else if (next === 'role') ruleDraft.value.resourceId = 0
  else if (next === 'department') ruleDraft.value.resourceId = 0
  else if (next === 'user') ruleDraft.value.resourceId = 0
  else if (next === 'row' && !ruleDraft.value.conditions.length) {
    ruleDraft.value.conditions = [props.newCondition(tableFields(tId)[0]?.key)]
  }
  if (!availableActions.value.includes(ruleDraft.value.action)) {
    ruleDraft.value.action = availableActions.value[0]!
  }
})

watch(() => ruleDraft.value.resourceId, () => {
  if (!availableActions.value.includes(ruleDraft.value.action)) {
    ruleDraft.value.action = availableActions.value[0]!
  }
})

watch(() => ruleDraft.value.tableId, (tId) => {
  if (ruleDraft.value.resourceType === 'table') ruleDraft.value.resourceId = tId
  else if (ruleDraft.value.resourceType === 'column') ruleDraft.value.resourceId = tableFields(tId)[0]?.id ?? 0
  else if (ruleDraft.value.resourceType === 'row') {
    const firstField = tableFields(tId)[0]?.key ?? 'id'
    for (const cond of ruleDraft.value.conditions) cond.fieldKey = firstField
  }
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="editing ? text('编辑规则', 'Edit rule') : text('新增规则', 'Add rule')"
    :ui="{ content: 'sm:max-w-xl', body: 'p-0 sm:p-0 overflow-hidden flex flex-col' }"
  >
    <template #body>
      <ProScrollArea
        class="min-h-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="space-y-4 p-4 sm:p-6">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('规则层级', 'Layer')">
              <USelectMenu
                v-model="ruleDraft.resourceType"
                :items="layerOptions"
                value-key="value"
                label-key="label"
                :disabled="Boolean(editing)"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="text('动作', 'Action')">
              <USelectMenu
                v-model="ruleDraft.action"
                :items="availableActions.map(a => ({ label: actionLabel(a), value: a }))"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField
              v-if="['table', 'column', 'row'].includes(ruleDraft.resourceType)"
              :label="text('目标表', 'Table')"
            >
              <USelectMenu
                v-model="ruleDraft.tableId"
                :items="tableOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="ruleDraft.resourceType === 'column'"
              :label="text('目标列', 'Column')"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="tableFields(ruleDraft.tableId).map(f => ({ label: f.label, value: f.id }))"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'api'"
              :label="text('目标接口', 'API')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="apiOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'menu'"
              :label="text('目标菜单', 'Menu')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="menuOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'component'"
              :label="text('目标组件', 'Component')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="componentOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'role'"
              :label="text('目标角色', 'Role')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="roleTargetOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'department'"
              :label="text('目标部门 / 范围', 'Department / scope')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="departmentTargetOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-else-if="ruleDraft.resourceType === 'user'"
              :label="text('目标成员 / 范围', 'Member / scope')"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="ruleDraft.resourceId"
                :items="userTargetOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="grid gap-3 sm:grid-cols-3">
            <UFormField
              v-if="ruleDraft.resourceType !== 'row'"
              :label="text('效果', 'Effect')"
            >
              <USelectMenu
                v-model="ruleDraft.effect"
                :items="[{ label: text('允许', 'Allow'), value: 'allow' }, { label: text('拒绝', 'Deny'), value: 'deny' }]"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="ruleDraft.resourceType !== 'row'"
              :label="text('优先级', 'Priority')"
            >
              <UInput
                v-model.number="ruleDraft.priority"
                type="number"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="text('启用', 'Enabled')">
              <USwitch v-model="ruleDraft.enabled" />
            </UFormField>
          </div>

          <div
            v-if="ruleDraft.resourceType === 'row'"
            class="space-y-2.5 border-t border-default pt-4"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-toned">{{ text('行范围条件', 'Row conditions') }}</span>
            </div>
            <RowConditionBuilder
              v-model="ruleDraft.conditions"
              :fields="tableFields(ruleDraft.tableId)"
              :disabled="!canSave"
            />
          </div>

          <UAlert
            v-if="error"
            color="error"
            variant="soft"
            :title="error"
          />
        </div>
      </ProScrollArea>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          color="neutral"
          variant="outline"
          @click="open = false"
        >
          {{ text('取消', 'Cancel') }}
        </UButton>
        <UButton
          :loading="busy"
          :disabled="!canSave"
          @click="emit('save')"
        >
          {{ text('保存规则', 'Save rule') }}
        </UButton>
      </div>
    </template>
  </USlideover>
</template>
