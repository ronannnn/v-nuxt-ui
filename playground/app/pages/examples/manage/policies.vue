<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { AccessPolicy } from '../../../../shared/access'
import PolicyEditorSlideover from '../../../components/access/PolicyEditorSlideover.vue'
import RuleEditorSlideover from '../../../components/access/RuleEditorSlideover.vue'
import PolicyRulesExpansion from '../../../components/access/PolicyRulesExpansion.vue'
import AccessPermissionPreview from '../../../components/access/AccessPermissionPreview.vue'

definePageMeta({
  layout: 'examples',
  middleware: [
    (to) => {
      const legacyTab = String(to.query.tab ?? '')
      if (legacyTab === 'catalog') {
        return navigateTo('/examples/manage/catalog', { replace: true })
      }
      if (['roles', 'bindings', 'grants', 'preview'].includes(legacyTab)) {
        const query: Record<string, string> = {}
        if (to.query.role) query.role = String(to.query.role)
        if (to.query.department) query.department = String(to.query.department)
        if (to.query.user) query.user = String(to.query.user)
        return navigateTo({ path: '/examples/manage/grants', query }, { replace: true })
      }
    }
  ]
})

const a = useAccessManagement()
const {
  text,
  identity,
  context,
  capabilities,
  policySearch,
  policyStatusFilter,
  policyTableFilter,
  loading,
  busy,
  error,
  editorOpen,
  editing,
  ruleEditorOpen,
  editingRule,
  ruleVersion,
  policyVersion,
  draft,
  ruleDraft,
  tableOptions,
  roleOptions,
  menuOptions,
  componentOptions,
  policiesSource
} = a

const policyTable = useTemplateRef<{ refresh: () => Promise<void> }>('policyTable')
const policyPreviewOpen = ref(false)
const policyPreviewTarget = ref<AccessPolicy>()

function openPolicyPreview(policy: AccessPolicy) {
  policyPreviewTarget.value = policy
  policyPreviewOpen.value = true
}

watch([policyVersion, ruleVersion, policySearch, policyStatusFilter, policyTableFilter], () => {
  if (capabilities.value.policies.view) {
    void policyTable.value?.refresh()
  }
})

const policyColumns = computed<TableColumn<AccessPolicy>[]>(() => [
  { accessorKey: 'name', header: text('策略名称', 'Policy'), size: 240 },
  { accessorKey: 'description', header: text('说明', 'Description'), size: 280 },
  { id: 'ruleCount', header: text('规则数', 'Rules'), size: 168 },
  { id: 'bindingCount', header: text('已分配', 'Bindings'), size: 110 },
  { accessorKey: 'enabled', header: text('状态', 'Status'), size: 88 }
])

const policyFilterChoices = computed(() => ({
  enabled: [
    { label: text('启用', 'Enabled'), value: true },
    { label: text('停用', 'Disabled'), value: false }
  ]
}))

function policyRowMenu(policy: AccessPolicy): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = []
  if (capabilities.value.preview.view) {
    items.push({
      label: text('权限预览', 'Permission preview'),
      icon: 'i-lucide-scan-eye',
      onSelect: () => openPolicyPreview(policy)
    })
  }
  if (capabilities.value.policies.edit) {
    items.push(
      {
        label: text('新增规则', 'Add rule'),
        icon: 'i-lucide-plus',
        onSelect: () => a.openRuleEditor(undefined, policy.id)
      },
      {
        label: policy.enabled ? text('停用策略', 'Disable policy') : text('启用策略', 'Enable policy'),
        icon: policy.enabled ? 'i-lucide-ban' : 'i-lucide-check-circle-2',
        onSelect: () => a.toggleEnabled(policy)
      }
    )
  }
  return items
}

const isEditorReadonly = computed(() => editing.value ? !capabilities.value.policies.edit : !capabilities.value.policies.create)
const isRuleReadonly = computed(() => !capabilities.value.policies.edit)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <template v-if="context && capabilities.policies.view">
      <ProResourceTable
        ref="policyTable"
        :key="`policies-table:${identity}`"
        :source="policiesSource"
        :columns="policyColumns"
        :title="text('权限策略', 'Policies')"
        :settings-key="`policies-table:${identity}`"
        :search-fields="['name', 'code', 'description']"
        :filter-choices="policyFilterChoices"
        :read-only="!capabilities.policies.create && !capabilities.policies.edit && !capabilities.policies.delete"
        :row-menu-items="policyRowMenu"
        :display-fn-in-delete-modal="(row: AccessPolicy) => row.name"
        expandable
        fill
        row-dblclick-action="edit"
        @create="a.edit()"
        @edit="a.edit($event)"
        @detail="a.edit($event)"
      >
        <template
          v-if="!capabilities.policies.edit"
          #toolbar-start
        >
          <UButton
            size="xs"
            color="warning"
            variant="outline"
            icon="i-lucide-rotate-ccw"
            :label="text('恢复管理员视角', 'Restore Admin')"
            @click="a.switchToAdmin()"
          />
        </template>
        <template #name-cell="{ row }">
          <div class="min-w-0">
            <div class="truncate font-medium text-highlighted">
              {{ row.original.name }}
            </div>
            <div class="truncate font-mono text-[11px] text-dimmed">
              {{ row.original.code }}
            </div>
          </div>
        </template>
        <template #description-cell="{ row }">
          <span class="line-clamp-1 text-xs text-muted">{{ row.original.description || '—' }}</span>
        </template>
        <template #ruleCount-cell="{ row }">
          <div class="flex items-center gap-1.5">
            <UBadge
              :label="`${row.original.rules.length} ${text('能力', 'cap')}`"
              color="neutral"
              variant="outline"
              size="md"
            />
            <UBadge
              v-if="row.original.rowRules.length"
              :label="`${row.original.rowRules.length} ${text('行', 'row')}`"
              color="info"
              variant="outline"
              size="md"
            />
          </div>
        </template>
        <template #bindingCount-cell="{ row }">
          <span class="text-xs text-toned tabular-nums">
            {{ a.policyBindingsFor(row.original.id).length ? `${a.policyBindingsFor(row.original.id).length} ${text('个对象', 'bound')}` : '—' }}
          </span>
        </template>
        <template #enabled-cell="{ row }">
          <ProTableCellBadge
            :label="row.original.enabled ? text('启用', 'Enabled') : text('停用', 'Disabled')"
            :color="row.original.enabled ? 'success' : 'neutral'"
          />
        </template>
        <template #expanded="{ row }">
          <PolicyRulesExpansion
            :policy="row.original"
            :context="context"
            :can-edit="capabilities.policies.edit"
            :busy="busy"
            :action-label="a.actionLabel"
            :rule-resource-name="a.ruleResourceName"
            :row-rule-table-name="a.rowRuleTableName"
            :format-row-scope="a.formatRowScope"
            @add-rule="pid => a.openRuleEditor(undefined, pid)"
            @edit-rule="({ policyId, row: ruleRow }) => a.openRuleEditor(ruleRow, policyId)"
            @toggle-rule="({ policyId, row: ruleRow }) => a.toggleRuleEnabled(ruleRow, policyId)"
            @delete-rule="({ policyId, row: ruleRow }) => a.deleteRule(ruleRow, policyId)"
            @set-menu-rule="({ policyId, menuId, effect }) => a.setMenuRule(menuId, effect, policyId)"
          />
        </template>
      </ProResourceTable>
    </template>

    <template v-else>
      <UAlert
        v-if="error && !editorOpen && !ruleEditorOpen"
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
        v-else-if="context"
        class="flex flex-1 items-center justify-center p-6"
      >
        <UEmpty
          icon="i-lucide-shield-off"
          :title="text('当前身份无权限访问权限策略', 'No access to Policies')"
          :description="text('该演示角色未授予权限策略查看或编辑能力。', 'This demo role has no policy permissions.')"
        >
          <template #actions>
            <UButton
              icon="i-lucide-shield-check"
              :label="text('切换回管理员视角', 'Switch to Administrator')"
              @click="a.switchToAdmin()"
            />
          </template>
        </UEmpty>
      </div>
    </template>

    <PolicyEditorSlideover
      v-model:open="editorOpen"
      v-model:draft="draft"
      :editing="editing"
      :context="context"
      :action-label="a.actionLabel"
      :can-save="!isEditorReadonly"
      :busy="busy"
      :error="error"
      @save="a.save()"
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
      :action-label="a.actionLabel"
      :new-condition="a.newCondition"
      :can-save="!isRuleReadonly"
      :busy="busy"
      :error="error"
      @save="a.saveRule()"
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
          :action-label="a.actionLabel"
          :subject-name="a.subjectName"
          :fetch-preview="a.fetchTargetPreview"
        />
      </template>
    </USlideover>
  </div>
</template>
