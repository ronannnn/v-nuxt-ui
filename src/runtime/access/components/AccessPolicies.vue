<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import ProTableCellBadge from '#v/components/table/CellBadge.vue'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import type { AccessManagementAdapter } from '../adapter'
import type { AccessPolicy } from '../engine'
import { type AccessManagementState, resolveAccessManager } from '../useAccessManagement'
import AccessSharedDrawers from './AccessSharedDrawers.vue'
import PolicyRulesExpansion from './PolicyRulesExpansion.vue'

const props = defineProps<{
  manager?: AccessManagementState
  adapter?: AccessManagementAdapter
}>()

const a = resolveAccessManager(props, 'AccessPolicies')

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
  ruleEditorOpen,
  ruleVersion,
  policyVersion,
  policiesSource
} = a

const policyTable = useTemplateRef<{ refresh: () => Promise<void> }>('policyTable')
const drawers = useTemplateRef<{ openPolicyPreview: (policy: AccessPolicy) => void }>('drawers')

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
      onSelect: () => drawers.value?.openPolicyPreview(policy)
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
        <template #toolbar-start>
          <slot name="toolbar-start" :manager="a" />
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
          :description="text('当前身份未授予权限策略查看或编辑能力。', 'Current identity has no policy permissions.')"
        >
          <template #actions>
            <slot name="no-access-actions" :manager="a" />
          </template>
        </UEmpty>
      </div>
    </template>

    <AccessSharedDrawers
      ref="drawers"
      :manager="a"
    />
  </div>
</template>
