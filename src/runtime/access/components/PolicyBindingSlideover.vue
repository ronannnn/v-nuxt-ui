<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import ProAsyncSelect from '#v/components/input/AsyncSelect.vue'
import ProTreeSelect from '#v/components/input/TreeSelect.vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import type { AsyncSelectCombinedValue } from '#v/types'
import { makeField, makeMetadata, useAccessTargetOptions } from '../catalogHelpers'
import { applyLocalAccessQuery } from '../useAccessManagement'
import type {
  AccessContext,
  AccessEffect,
  AccessPolicyBinding,
  AccessRuleLayer,
  AccessSubjectType
} from '../engine'

const open = defineModel<boolean>('open', { required: true })
const grantMode = defineModel<'policy' | 'exception'>('grantMode', { required: true })
const bindingDraft = defineModel<{
  policyId: number
  subjectType: AccessSubjectType
  subjectId: number
  includeChildren: boolean
  enabled: boolean
  description: string
}>('bindingDraft', { required: true })
const exceptionDraft = defineModel<{
  name: string
  resourceType: AccessRuleLayer
  tableId: number
  resourceId: number
  action: string
  effect: AccessEffect
  priority: number
}>('exceptionDraft', { required: true })

const props = defineProps<{
  editing?: AccessPolicyBinding
  context?: AccessContext
  policyOptions: { label: string, value: number }[]
  tableOptions: { label: string, value: number }[]
  roleOptions: { label: string, value: number, disabled?: boolean }[]
  menuOptions: { label: string, value: number }[]
  componentOptions: { label: string, value: number }[]
  usersSource?: QuerySource<any>
  actionLabel: (action: string) => string
  busy: boolean
  error: string
  canSave: boolean
}>()

const emit = defineEmits<{ save: [] }>()
const { text } = useLibraryLocale()
const usersResource = computed<QuerySource<any>>(() => props.usersSource ?? {
  query: async req => applyLocalAccessQuery(props.context?.users ?? [], req),
  metadata: async () => makeMetadata([
    makeField('nickname', 'string', ['contains', 'eq']),
    makeField('username', 'string', ['contains', 'eq']),
    makeField('department', 'string', ['contains', 'eq'])
  ]),
  permissions: async (): Promise<ResourcePermission> => ({ resource: 'users', controlled: false, rowControlled: false, actions: { view: true }, columns: {} })
})

const userSelectValue = ref<AsyncSelectCombinedValue>({ values: 1, extraModels: [] })

function syncUserSelect(userId?: number) {
  const id = userId || props.context?.users[0]?.id || 1
  const matched = props.context?.users.find(u => u.id === id)
  userSelectValue.value = { values: id, extraModels: matched ? [matched] : [] }
}

function onUserSelect(selected: Record<string, any> | Record<string, any>[] | undefined) {
  const user = Array.isArray(selected) ? selected[0] : selected
  if (!user) return
  bindingDraft.value.subjectId = Number(user.id)
}

watch(open, (isOpen) => {
  if (isOpen && bindingDraft.value.subjectType === 'user') {
    syncUserSelect(bindingDraft.value.subjectId)
  }
})

function setSubjectType(type: AccessSubjectType) {
  bindingDraft.value.subjectType = type
  if (type !== 'department') {
    bindingDraft.value.includeChildren = false
  }
  if (type === 'role') {
    const first = props.roleOptions.find(r => !r.disabled)?.value ?? props.roleOptions[0]?.value ?? 1
    if (!props.roleOptions.some(r => r.value === bindingDraft.value.subjectId)) {
      bindingDraft.value.subjectId = first
    }
  } else if (type === 'department') {
    const depts = props.context?.departments ?? []
    if (!depts.some(d => d.id === bindingDraft.value.subjectId)) {
      bindingDraft.value.subjectId = depts[0]?.id ?? 1
    }
  } else {
    const users = props.context?.users ?? []
    if (!users.some(u => u.id === bindingDraft.value.subjectId)) {
      bindingDraft.value.subjectId = users[0]?.id ?? 1
    }
    syncUserSelect(bindingDraft.value.subjectId)
  }
}

const deptIdModel = computed<number | undefined>({
  get: () => bindingDraft.value.subjectId || undefined,
  set: (val) => {
    bindingDraft.value.subjectId = Number(val ?? 0)
  }
})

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
  resourceType: computed(() => exceptionDraft.value.resourceType),
  resourceId: computed(() => exceptionDraft.value.resourceId),
  includeRow: false
})

watch(() => exceptionDraft.value.resourceType, (next) => {
  const tId = exceptionDraft.value.tableId || props.tableOptions[0]?.value || 1
  if (next === 'table') exceptionDraft.value.resourceId = tId
  else if (next === 'column') exceptionDraft.value.resourceId = tableFields(tId)[0]?.id ?? 0
  else if (next === 'api') exceptionDraft.value.resourceId = apiOptions.value[0]?.value ?? 0
  else if (next === 'menu') exceptionDraft.value.resourceId = props.menuOptions[0]?.value ?? 0
  else if (next === 'component') exceptionDraft.value.resourceId = props.componentOptions[0]?.value ?? 0
  else if (next === 'role' || next === 'department' || next === 'user') exceptionDraft.value.resourceId = 0
  if (!availableActions.value.includes(exceptionDraft.value.action)) {
    exceptionDraft.value.action = availableActions.value[0]!
  }
})

watch(() => exceptionDraft.value.resourceId, () => {
  if (!availableActions.value.includes(exceptionDraft.value.action)) {
    exceptionDraft.value.action = availableActions.value[0]!
  }
})

watch(() => exceptionDraft.value.tableId, (tId) => {
  if (exceptionDraft.value.resourceType === 'table') exceptionDraft.value.resourceId = tId
  else if (exceptionDraft.value.resourceType === 'column') exceptionDraft.value.resourceId = tableFields(tId)[0]?.id ?? 0
})

const saveDisabled = computed(() => {
  if (!props.canSave || !bindingDraft.value.subjectId) return true
  if (props.editing || grantMode.value === 'policy') {
    return !bindingDraft.value.policyId
  }
  if (['role', 'department', 'user'].includes(exceptionDraft.value.resourceType)) {
    return exceptionDraft.value.resourceId === undefined || exceptionDraft.value.resourceId < 0
  }
  return !exceptionDraft.value.resourceId
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="editing ? text('编辑策略分配', 'Edit policy binding') : text('新建授权分配', 'New access assignment')"
    :ui="{ content: 'sm:max-w-lg', body: 'p-0 sm:p-0 overflow-hidden flex flex-col' }"
  >
    <template #body>
      <ProScrollArea
        class="min-h-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="space-y-4 p-4 sm:p-6">
          <div
            v-if="!editing"
            class="grid grid-cols-2 gap-1.5 rounded-lg border border-default bg-muted/20 p-1"
          >
            <UButton
              size="xs"
              :color="grantMode === 'policy' ? 'primary' : 'neutral'"
              :variant="grantMode === 'policy' ? 'solid' : 'ghost'"
              icon="i-lucide-shield-check"
              :label="text('分配已有策略', 'Assign policy pack')"
              class="justify-center"
              @click="grantMode = 'policy'"
            />
            <UButton
              size="xs"
              :color="grantMode === 'exception' ? 'primary' : 'neutral'"
              :variant="grantMode === 'exception' ? 'solid' : 'ghost'"
              icon="i-lucide-zap"
              :label="text('额外单条授权', 'Single-rule exception')"
              class="justify-center"
              @click="grantMode = 'exception'"
            />
          </div>

          <UAlert
            v-if="!editing && grantMode === 'exception'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-zap"
            :title="text('无需手动新建策略，保存时自动生成单条例外策略并立即分配给所选角色、部门或用户（适合隐藏某列或临时放行）。', 'Creates a targeted exception policy and assigns it in one step — ideal for hiding a column or granting an override to a user, role, or department.')"
          />

          <UFormField :label="text('授权对象类型', 'Subject type')">
            <div class="grid grid-cols-3 gap-1.5 rounded-md border border-default p-1">
              <UButton
                size="xs"
                :color="bindingDraft.subjectType === 'role' ? 'primary' : 'neutral'"
                :variant="bindingDraft.subjectType === 'role' ? 'solid' : 'ghost'"
                icon="i-lucide-shield"
                :label="text('角色', 'Role')"
                class="justify-center"
                @click="setSubjectType('role')"
              />
              <UButton
                size="xs"
                :color="bindingDraft.subjectType === 'department' ? 'primary' : 'neutral'"
                :variant="bindingDraft.subjectType === 'department' ? 'solid' : 'ghost'"
                icon="i-lucide-building-2"
                :label="text('部门', 'Department')"
                class="justify-center"
                @click="setSubjectType('department')"
              />
              <UButton
                size="xs"
                :color="bindingDraft.subjectType === 'user' ? 'primary' : 'neutral'"
                :variant="bindingDraft.subjectType === 'user' ? 'solid' : 'ghost'"
                icon="i-lucide-user"
                :label="text('用户', 'User')"
                class="justify-center"
                @click="setSubjectType('user')"
              />
            </div>
          </UFormField>

          <UFormField :label="bindingDraft.subjectType === 'role' ? text('选择角色', 'Role') : bindingDraft.subjectType === 'department' ? text('选择部门', 'Department') : text('选择用户', 'User')">
            <USelectMenu
              v-if="bindingDraft.subjectType === 'role'"
              v-model="bindingDraft.subjectId"
              :items="roleOptions"
              value-key="value"
              label-key="label"
              class="w-full"
            />
            <ProTreeSelect
              v-else-if="bindingDraft.subjectType === 'department'"
              v-model="deptIdModel"
              :items="context?.departments ?? []"
              value-key="id"
              label-key="name"
              parent-key="parentId"
              :clearable="false"
              :placeholder="text('选择部门', 'Select department')"
            />
            <ProAsyncSelect
              v-else
              v-model="userSelectValue"
              :source="usersResource"
              label-field="nickname"
              value-field="id"
              :search-fields="['nickname', 'username', 'email']"
              :label-render-fn="(u: Record<string, any>) => `${u.nickname} (${u.username})`"
              :placeholder="text('搜索并选择用户', 'Search and select user')"
              :after-select="onUserSelect"
            />
          </UFormField>

          <UFormField
            v-if="bindingDraft.subjectType === 'department'"
            :label="text('继承子部门', 'Include child departments')"
          >
            <div class="flex items-center gap-2">
              <USwitch v-model="bindingDraft.includeChildren" />
              <span class="text-xs text-muted">
                {{ text('开启后该部门及所有下级部门成员均继承此授权。', 'Members of child departments inherit this assignment.') }}
              </span>
            </div>
          </UFormField>

          <template v-if="editing || grantMode === 'policy'">
            <UFormField :label="text('权限策略', 'Policy')">
              <USelectMenu
                v-model="bindingDraft.policyId"
                :items="policyOptions"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="text('启用状态', 'Enabled')">
              <USwitch v-model="bindingDraft.enabled" />
            </UFormField>

            <UFormField :label="text('说明', 'Description')">
              <UTextarea
                v-model="bindingDraft.description"
                class="w-full"
                :rows="3"
                :placeholder="text('例如：研发中心含子部门继承导出权限', 'e.g. Engineering dept inherits export permission')"
              />
            </UFormField>
          </template>

          <template v-else>
            <div class="grid gap-3 sm:grid-cols-2">
              <UFormField :label="text('权限层级', 'Layer')">
                <USelectMenu
                  v-model="exceptionDraft.resourceType"
                  :items="layerOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField :label="text('动作', 'Action')">
                <USelectMenu
                  v-model="exceptionDraft.action"
                  :items="availableActions.map(a => ({ label: actionLabel(a), value: a }))"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <UFormField
                v-if="['table', 'column'].includes(exceptionDraft.resourceType)"
                :label="text('目标表', 'Table')"
              >
                <USelectMenu
                  v-model="exceptionDraft.tableId"
                  :items="tableOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-if="exceptionDraft.resourceType === 'column'"
                :label="text('目标列', 'Column')"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="tableFields(exceptionDraft.tableId).map(f => ({ label: f.label, value: f.id }))"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'api'"
                :label="text('目标接口', 'API')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="apiOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'menu'"
                :label="text('目标菜单', 'Menu')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="menuOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'component'"
                :label="text('目标组件', 'Component')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="componentOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'role'"
                :label="text('目标角色', 'Role')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="roleTargetOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'department'"
                :label="text('目标部门 / 范围', 'Department / scope')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="departmentTargetOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                v-else-if="exceptionDraft.resourceType === 'user'"
                :label="text('目标成员 / 范围', 'Member / scope')"
                class="sm:col-span-2"
              >
                <USelectMenu
                  v-model="exceptionDraft.resourceId"
                  :items="userTargetOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                />
              </UFormField>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <UFormField :label="text('效果', 'Effect')">
                <div class="grid grid-cols-2 gap-1.5 rounded-md border border-default p-1">
                  <UButton
                    size="xs"
                    :color="exceptionDraft.effect === 'allow' ? 'success' : 'neutral'"
                    :variant="exceptionDraft.effect === 'allow' ? 'solid' : 'ghost'"
                    :label="text('允许', 'Allow')"
                    class="justify-center"
                    @click="exceptionDraft.effect = 'allow'"
                  />
                  <UButton
                    size="xs"
                    :color="exceptionDraft.effect === 'deny' ? 'error' : 'neutral'"
                    :variant="exceptionDraft.effect === 'deny' ? 'solid' : 'ghost'"
                    :label="text('拒绝', 'Deny')"
                    class="justify-center"
                    @click="exceptionDraft.effect = 'deny'"
                  />
                </div>
              </UFormField>
              <UFormField :label="text('优先级', 'Priority')">
                <UInput
                  v-model.number="exceptionDraft.priority"
                  type="number"
                  class="w-full"
                />
              </UFormField>
            </div>

            <UFormField :label="text('策略名称（可选）', 'Policy name (optional)')">
              <UInput
                v-model="exceptionDraft.name"
                class="w-full"
                :placeholder="text('留空将自动生成可读名称', 'Leave blank to auto-generate')"
              />
            </UFormField>
          </template>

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
          :disabled="saveDisabled"
          @click="emit('save')"
        >
          {{ editing || grantMode === 'policy' ? text('保存分配', 'Save binding') : text('立即生效', 'Apply now') }}
        </UButton>
      </div>
    </template>
  </USlideover>
</template>
