<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useRoute } from 'nuxt/app'
import type { AccessManagementAdapter } from '../adapter'
import type { AccessPolicy } from '../engine'
import { type AccessManagementState, resolveAccessManager } from '../useAccessManagement'
import AccessGrantsPanel from './AccessGrantsPanel.vue'
import AccessSharedDrawers from './AccessSharedDrawers.vue'
import PolicyBindingSlideover from './PolicyBindingSlideover.vue'

const props = withDefaults(defineProps<{
  manager?: AccessManagementState
  adapter?: AccessManagementAdapter
  syncRouteQuery?: boolean
}>(), {
  syncRouteQuery: true
})

const route = useRoute()
const a = resolveAccessManager(props, 'AccessGrants')

const {
  text,
  context,
  capabilities,
  grantTab,
  selectedRoleId,
  selectedUser,
  selectedDepartment,
  loading,
  busy,
  error,
  editorOpen,
  ruleEditorOpen,
  bindingEditorOpen,
  bindingGrantMode,
  editingBinding,
  canManageRoles,
  roleModalOpen,
  editingRole,
  roleBusy,
  roleDraft,
  grantVersion,
  bindingDraft,
  exceptionDraft,
  tableOptions,
  roleOptions,
  policyOptions,
  menuOptions,
  componentOptions,
  usersSelectSource
} = a

const drawers = useTemplateRef<{ openPolicyPreview: (policy: AccessPolicy) => void }>('drawers')

watch(
  () => [props.syncRouteQuery, route.query.role, route.query.department, route.query.user] as const,
  ([enabled, role, department, user]) => {
    if (!enabled) return
    if (user) {
      selectedUser.value = Number(user)
      grantTab.value = 'member'
    } else if (department) {
      selectedDepartment.value = Number(department)
      grantTab.value = 'department'
    } else if (role) {
      selectedRoleId.value = Number(role)
      grantTab.value = 'role'
    }
  }
)

const hasGrantsAccess = computed(() =>
  capabilities.value.bindings.view || capabilities.value.policies.view || capabilities.value.preview.view
)
const isBindingReadonly = computed(() => editingBinding.value ? !capabilities.value.policies.edit : !capabilities.value.policies.create)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div
      v-if="context && !capabilities.policies.edit"
      class="flex shrink-0 items-center justify-between gap-2 border-b border-default bg-warning/5 px-4 py-1.5 text-xs text-warning"
    >
      <span>{{ text('当前为非管理员只读视角，仅支持浏览权限范围', 'Read-only preview outside admin edit scope') }}</span>
      <slot name="readonly-banner-action" :manager="a" />
    </div>

    <UAlert
      v-if="error && !editorOpen && !ruleEditorOpen && !bindingEditorOpen"
      :title="error"
      color="error"
      variant="soft"
      class="m-4 shrink-0"
    />

    <div
      v-if="!context && loading"
      class="flex flex-1 items-center justify-center"
    >
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
    </div>

    <div
      v-else-if="context && !hasGrantsAccess"
      class="flex flex-1 items-center justify-center p-6"
    >
      <UEmpty
        icon="i-lucide-shield-off"
        :title="text('当前身份无权限访问授权管理', 'No access to Access grants')"
        :description="text('当前身份未授予角色绑定、策略配置或权限预览能力。', 'Current identity has no bindings, policies, or preview permissions.')"
      >
        <template #actions>
          <slot name="no-access-actions" :manager="a" />
        </template>
      </UEmpty>
    </div>

    <AccessGrantsPanel
      v-else-if="context"
      v-model:active-tab="grantTab"
      v-model:selected-role-id="selectedRoleId"
      v-model:selected-department-id="selectedDepartment"
      v-model:selected-user-id="selectedUser"
      :context="context"
      :capabilities="capabilities"
      :can-manage-roles="canManageRoles"
      :busy="busy"
      :grant-version="grantVersion"
      :action-label="a.actionLabel"
      :subject-name="a.subjectName"
      :query-subjects="a.querySubjects"
      :query-policies="a.queryPolicies"
      :fetch-subject-access="a.fetchSubjectAccess"
      :fetch-preview="a.fetchTargetPreview"
      @open-role-modal="role => a.openRoleModal(role)"
      @delete-role="roleId => a.deleteRole(roleId)"
      @edit-policy="policy => a.edit(policy)"
      @preview-policy="policy => drawers?.openPolicyPreview(policy)"
      @toggle-subject-policy="p => a.toggleSubjectPolicyBinding(p.subjectType, p.subjectId, p.policyId, p.includeChildren)"
      @set-department-policy-include-children="p => a.setDepartmentPolicyIncludeChildren(p.binding, p.includeChildren)"
      @toggle-user-role="p => a.toggleUserDirectRole(p.userId, p.roleId, p.checked)"
      @set-department-roles="p => a.setDepartmentSharedRoles(p.departmentId, p.roles)"
      @create-policy-for-subject="preset => a.openNewPolicyForSubject(preset)"
      @open-exception="preset => a.openExceptionBinding(preset)"
    />

    <AccessSharedDrawers
      ref="drawers"
      :manager="a"
      with-assign-target
    />

    <PolicyBindingSlideover
      v-model:open="bindingEditorOpen"
      v-model:grant-mode="bindingGrantMode"
      v-model:binding-draft="bindingDraft"
      v-model:exception-draft="exceptionDraft"
      :editing="editingBinding"
      :context="context"
      :policy-options="policyOptions"
      :table-options="tableOptions"
      :role-options="roleOptions"
      :menu-options="menuOptions"
      :component-options="componentOptions"
      :users-source="usersSelectSource"
      :action-label="a.actionLabel"
      :can-save="!isBindingReadonly"
      :busy="busy"
      :error="error"
      @save="a.saveBinding()"
    />

    <UModal
      v-model:open="roleModalOpen"
      :title="editingRole ? text('编辑角色', 'Edit role') : text('新建角色', 'Create role')"
    >
      <template #body>
        <div class="space-y-3">
          <UFormField :label="text('角色名称', 'Role name')" required>
            <UInput v-model="roleDraft.name" class="w-full" />
          </UFormField>
          <UFormField :label="text('状态', 'Status')">
            <div class="grid grid-cols-2 gap-0.5 rounded-md border border-default bg-muted/20 p-0.5">
              <UButton
                size="xs"
                :color="roleDraft.status === 'active' ? 'success' : 'neutral'"
                :variant="roleDraft.status === 'active' ? 'solid' : 'ghost'"
                icon="i-lucide-check-circle-2"
                :label="text('启用', 'Active')"
                class="justify-center rounded-sm"
                @click="roleDraft.status = 'active'"
              />
              <UButton
                size="xs"
                :color="roleDraft.status === 'inactive' ? 'error' : 'neutral'"
                :variant="roleDraft.status === 'inactive' ? 'solid' : 'ghost'"
                icon="i-lucide-ban"
                :label="text('停用', 'Inactive')"
                class="justify-center rounded-sm"
                @click="roleDraft.status = 'inactive'"
              />
            </div>
          </UFormField>
          <UFormField :label="text('职责说明', 'Description')">
            <UTextarea
              v-model="roleDraft.description"
              :rows="3"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            @click="roleModalOpen = false"
          >
            {{ text('取消', 'Cancel') }}
          </UButton>
          <UButton
            :loading="roleBusy"
            :disabled="!roleDraft.name.trim()"
            @click="a.saveRole()"
          >
            {{ editingRole ? text('保存', 'Save') : text('创建', 'Create') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
