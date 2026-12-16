<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AccessPolicy } from '../engine'
import type { AccessManagementState } from '../useAccessManagement'
import AccessPermissionPreview from './AccessPermissionPreview.vue'
import PolicyEditorSlideover from './PolicyEditorSlideover.vue'
import RuleEditorSlideover from './RuleEditorSlideover.vue'

const props = withDefaults(defineProps<{
  manager: AccessManagementState
  withAssignTarget?: boolean
}>(), {
  withAssignTarget: false
})

const {
  text,
  context,
  capabilities,
  busy,
  error,
  editorOpen,
  editing,
  pendingAssignTarget,
  pendingSubjectAccess,
  ruleEditorOpen,
  editingRule,
  draft,
  ruleDraft,
  tableOptions,
  roleOptions,
  menuOptions,
  componentOptions
} = props.manager

const policyPreviewOpen = ref(false)
const policyPreviewTarget = ref<AccessPolicy>()

function openPolicyPreview(policy: AccessPolicy) {
  policyPreviewTarget.value = policy
  policyPreviewOpen.value = true
}

const isEditorReadonly = computed(() => editing.value ? !capabilities.value.policies.edit : !capabilities.value.policies.create)
const isRuleReadonly = computed(() => !capabilities.value.policies.edit)

defineExpose({ openPolicyPreview })
</script>

<template>
  <PolicyEditorSlideover
    v-if="withAssignTarget"
    v-model:open="editorOpen"
    v-model:assign-target="pendingAssignTarget"
    v-model:draft="draft"
    :editing="editing"
    :existing-subject-access="!editing && pendingAssignTarget ? pendingSubjectAccess : undefined"
    :context="context"
    :action-label="manager.actionLabel"
    :can-save="!isEditorReadonly"
    :busy="busy"
    :error="error"
    @save="manager.save()"
    @preview-policy="policy => openPolicyPreview(policy)"
  />
  <PolicyEditorSlideover
    v-else
    v-model:open="editorOpen"
    v-model:draft="draft"
    :editing="editing"
    :context="context"
    :action-label="manager.actionLabel"
    :can-save="!isEditorReadonly"
    :busy="busy"
    :error="error"
    @save="manager.save()"
    @preview-policy="policy => openPolicyPreview(policy)"
  />

  <RuleEditorSlideover
    v-model:open="ruleEditorOpen"
    v-model:rule-draft="ruleDraft"
    :editing="editingRule"
    :context="context"
    :table-options="tableOptions"
    :role-options="roleOptions"
    :menu-options="menuOptions"
    :component-options="componentOptions"
    :action-label="manager.actionLabel"
    :new-condition="manager.newCondition"
    :can-save="!isRuleReadonly"
    :busy="busy"
    :error="error"
    @save="manager.saveRule()"
  />

  <USlideover
    v-model:open="policyPreviewOpen"
    :title="policyPreviewTarget ? `${text('策略权限预览', 'Policy preview')} · ${policyPreviewTarget.name}` : text('策略权限预览', 'Policy preview')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <AccessPermissionPreview
        v-if="policyPreviewTarget && context"
        target-type="policy"
        :target-id="policyPreviewTarget.id"
        :context="context"
        :capabilities="capabilities"
        :action-label="manager.actionLabel"
        :subject-name="manager.subjectName"
        :fetch-preview="manager.fetchTargetPreview"
      />
    </template>
  </USlideover>
</template>
