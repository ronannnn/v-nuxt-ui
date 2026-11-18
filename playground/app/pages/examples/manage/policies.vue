<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { adminResources } from '../../../../shared/resources'
import type { AccessPolicy } from '../../../../shared/access'

definePageMeta({ layout: 'examples' })
const a = useAccessManagement()
const { text, context, assignmentPolicies, layer, section, resourceId, subjectFilter, page, loading, busy, error, editorOpen, editing, deleting, preview, previewing, selectedUser, selectedRoles, changedRoles, roleSearch, draft, layers, table, draftTable, tableOptions, userOptions, subjects, actions, selectedBindingUser, filtered, rows, subjectOptions, bindingRoles } = a
const memberRole = ref<number | undefined>(Number(useRoute().query.role) || undefined)
const membersOpen = computed({ get: () => !!memberRole.value, set: (open: boolean) => {
  if (!open) memberRole.value = undefined
} })
const memberRoleName = computed(() => context.value?.roles.find(r => r.id === memberRole.value)?.name ?? '')
const members = computed(() => context.value?.users.filter(u => u.roles.includes(memberRole.value!)) ?? [])
const sections = computed(() => [
  { label: text('权限策略', 'Policies'), icon: 'i-lucide-shield-check', active: section.value === 'policies', onSelect: () => {
    section.value = 'policies'
  } },
  { label: text('用户角色', 'User roles'), icon: 'i-lucide-users', active: section.value === 'bindings', onSelect: () => {
    section.value = 'bindings'
  } },
  { label: text('权限预览', 'Access preview'), icon: 'i-lucide-scan-eye', active: section.value === 'preview', onSelect: () => {
    section.value = 'preview'
  } }
])
const layerNavigation = computed(() => layers.value.map(item => ({ ...item, active: layer.value === item.value, onSelect: () => {
  layer.value = item.value as typeof layer.value
} })))
const columns = computed<TableColumn<AccessPolicy>[]>(() => [
  { accessorKey: 'name', header: text('策略名称', 'Policy') },
  { id: 'subject', header: text('授权对象', 'Subject') },
  { id: 'target', header: text('目标资源', 'Resource') },
  { id: 'operation', header: text('动作', 'Action') },
  { id: 'effect', header: text('效果', 'Effect') },
  { accessorKey: 'priority', header: text('优先级', 'Priority') },
  { id: 'enabled', header: text('状态', 'Status') },
  ...(layer.value === 'row' ? [{ id: 'scope', header: text('行范围', 'Row scope') }] : []),
  { id: 'actions', header: '' }
])
const previewColumns = computed(() => table.value?.fields.map(field => ({ key: field.key, label: field.label, ...preview.value?.permission.columns[field.key] })) ?? [])
const fieldCapabilities = ['view', 'create', 'edit', 'filter', 'sort', 'export'] as const
const fieldColumns = computed(() => [{ accessorKey: 'label', header: text('列', 'Column') }, ...fieldCapabilities.map(action => ({ id: action, header: a.actionLabel(action) }))])
const sampleColumns = computed(() => table.value?.fields.filter(field => preview.value?.permission.columns[field.key]?.view && field.key !== 'roles').map(field => ({ accessorKey: field.key, header: field.label })) ?? [])
const editorLayers = computed(() => [...layers.value, { value: 'role', label: text('角色分配', 'Role assignment'), icon: 'i-lucide-user-plus' }])
const assignmentRoleOptions = computed(() => context.value?.roles.map(role => ({ value: role.id, label: role.name })) ?? [])
function roleMenu(roleId: number) {
  return [
    { label: text('查看角色策略', 'Role policies'), icon: 'i-lucide-shield-check', onSelect: () => {
      section.value = 'policies'
      subjectFilter.value = `role:${roleId}`
    } },
    ...(context.value?.policyActions.create ? [{ label: text('配置分配权限', 'Configure assignment'), icon: 'i-lucide-user-plus', onSelect: () => a.editAssignment(roleId) }] : [])
  ]
}
const apiOptions = computed(() => context.value?.catalogue.apis.filter(api => api.tableId === draft.tableId).map(api => ({ label: `${api.key} · ${api.method}`, value: api.id })) ?? [])
const columnOptions = computed(() => draftTable.value?.fields.map(field => ({ label: field.label, value: field.id })) ?? [])
const actionsOptions = computed(() => actions.value.map(value => ({ label: `${a.actionLabel(value)} · ${value}`, value })))
const deleteOpen = computed({ get: () => !!deleting.value, set: (open: boolean) => {
  if (!open) deleting.value = undefined
} })
const gridUi = { th: 'px-4 h-(--ui-table-header-height) font-bold bg-default border-b', td: 'border-b border-default' }
function rowMenu(policy: AccessPolicy) {
  return [
    ...(context.value?.policyActions.edit ? [{ label: text('编辑策略', 'Edit policy'), icon: 'i-lucide-pencil', onSelect: () => a.edit(policy) }] : []),
    ...(context.value?.policyActions.delete
      ? [{ label: text('删除策略', 'Delete policy'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => {
          deleting.value = policy
        } }]
      : [])
  ]
}
function conditionChoices(field: string) {
  return adminResources[draftTable.value?.key ?? '']?.fields.find(f => f.key === field)?.options?.map(option => ({ value: option.value, label: text(...option.label) })) ?? []
}
const rowOperators = computed(() => Object.entries({ eq: text('等于', 'Equals'), ne: text('不等于', 'Not equal'), gt: '>', gte: '≥', lt: '<', lte: '≤', in: text('属于', 'In'), not_in: text('不属于', 'Not in'), like: text('包含', 'Contains'), start_like: text('开头为', 'Starts with'), end_like: text('结尾为', 'Ends with'), is_null: text('为空', 'Is null'), is_not_null: text('非空', 'Is not null') }).map(([value, label]) => ({ value, label })))
function scopeLabel(policy: AccessPolicy) {
  return policy.conditions.filter(c => c.enabled).map((condition, index) => {
    const field = table.value?.fields.find(f => f.key === condition.fieldKey)?.label ?? condition.fieldKey
    const operator = rowOperators.value.find(op => op.value === condition.operator)?.label ?? condition.operator
    const option = adminResources[table.value?.key ?? '']?.fields.find(f => f.key === condition.fieldKey)?.options?.find(option => option.value === condition.valueLiteral)
    const value = condition.valueSource === 'ctx' ? text('当前用户 ID', 'Current user ID') : option ? text(...option.label) : condition.valueLiteral ?? ''
    return `${index ? condition.joinType === 'or' ? text(' 或 ', ' OR ') : text(' 且 ', ' AND ') : ''}${field} ${operator} ${value}`
  }).join('')
}
function pickMember(id: number) {
  selectedUser.value = id
  section.value = 'bindings'
  memberRole.value = undefined
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex min-h-(--ui-header-height) shrink-0 items-center gap-3 border-b border-default px-4 py-2">
      <div class="flex w-4 shrink-0 justify-center">
        <ProLayoutButtonCollapse class="size-8 shrink-0 justify-center" />
      </div>
      <h1 class="min-w-0 flex-1 truncate font-semibold">
        {{ text('权限中心', 'Access management') }}
      </h1>
      <UBadge label="Mock" color="neutral" variant="outline" />
      <UButton
        v-if="section === 'policies' && context?.policyActions.create"
        icon="i-lucide-plus"
        :label="text('新建策略', 'New policy')"
        @click="a.edit()"
      />
      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="ghost"
        :loading="loading"
        :aria-label="text('刷新权限数据', 'Refresh access data')"
        @click="a.load"
      />
      <DashboardWorkspaceActions />
    </div>
    <div class="shrink-0 border-b border-default px-4">
      <UNavigationMenu :items="sections" highlight variant="pill" />
    </div>
    <UAlert
      v-if="error"
      :title="error"
      color="error"
      variant="soft"
      class="m-4 shrink-0"
    />
    <div v-if="!context && loading" class="flex flex-1 items-center justify-center">
      <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
    </div>
    <template v-if="context">
      <template v-if="section === 'policies'">
        <div class="flex shrink-0 flex-wrap items-center gap-3 border-b border-default px-4">
          <UNavigationMenu
            :items="layerNavigation"
            highlight
            variant="pill"
            class="min-w-0 overflow-x-auto"
          />
          <USelect
            v-model="resourceId"
            :items="tableOptions"
            class="ml-auto w-40"
            :aria-label="text('权限资源表', 'Resource table')"
          />
          <USelectMenu
            v-model="subjectFilter"
            :items="subjectOptions"
            value-key="value"
            class="w-56"
            :aria-label="text('筛选授权对象', 'Filter subject')"
          />
        </div>
        <p class="shrink-0 border-b border-default px-4 py-2.5 text-xs leading-5 text-muted">
          {{ layer === 'row' ? text('行权限组合允许范围，再排除拒绝范围；每次查询和写入都会重新判断。', 'Row scopes combine allowed ranges and subtract denied ranges.') : text('按优先级从高到低匹配；相同优先级拒绝优先，取首条匹配策略。', 'Highest priority first; deny wins ties. The first matching policy decides.') }}
        </p>
        <UTable
          :data="rows"
          :columns="columns"
          :loading="loading"
          sticky
          :ui="gridUi"
          class="min-h-0 flex-1"
        >
          <template #subject-cell="{ row }">
            <div class="flex items-center gap-2">
              <UBadge :label="row.original.subjectType === 'role' ? text('角色', 'Role') : text('用户', 'User')" color="neutral" variant="outline" /><span>{{ a.subjectName(row.original) }}</span>
            </div>
          </template>
          <template #target-cell="{ row }">
            <span class="whitespace-nowrap">{{ a.resourceName(row.original) }}</span>
          </template>
          <template #operation-cell="{ row }">
            {{ a.actionLabel(row.original.action) }}
          </template>
          <template #effect-cell="{ row }">
            <UBadge :label="row.original.effect === 'allow' ? text('允许', 'Allow') : text('拒绝', 'Deny')" :color="row.original.effect === 'allow' ? 'success' : 'error'" variant="outline" />
          </template>
          <template #enabled-cell="{ row }">
            <UBadge :label="row.original.enabled ? text('启用', 'Enabled') : text('停用', 'Disabled')" :color="row.original.enabled ? 'success' : 'neutral'" variant="outline" />
          </template>
          <template #scope-cell="{ row }">
            <span class="text-sm">{{ scopeLabel(row.original) }}</span>
          </template>
          <template #actions-cell="{ row }">
            <UDropdownMenu v-if="rowMenu(row.original).length" :items="rowMenu(row.original)">
              <UButton
                icon="i-lucide-ellipsis"
                variant="ghost"
                color="neutral"
                :aria-label="text('策略操作', 'Policy actions')"
              />
            </UDropdownMenu>
          </template>
          <template #empty>
            <div class="py-12 text-center text-muted">
              {{ text('该范围暂无策略，可新建角色或用户授权。', 'No policies in this scope. Add a role or user policy.') }}
            </div>
          </template>
        </UTable>
        <div class="flex shrink-0 items-center justify-between border-t border-default px-4 py-2">
          <span class="text-sm text-muted">{{ text(`共 ${filtered.length} 条策略`, `${filtered.length} policies`) }}</span><UPagination v-model:page="page" :total="filtered.length" :items-per-page="10" />
        </div>
      </template>
      <div v-else-if="section === 'bindings'" class="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        <div class="mx-auto max-w-5xl space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 class="font-semibold">
                {{ text('用户与角色绑定', 'Assign roles to users') }}
              </h2><p class="mt-1 text-sm text-muted">
                {{ text('用户继承角色策略，也可以通过用户策略单独授权。', 'Users inherit role policies and can also receive direct user policies.') }}
              </p>
            </div><UButton
              v-if="context.canAssignRoles"
              :disabled="!changedRoles"
              :loading="busy"
              icon="i-lucide-check"
              :label="text('保存角色绑定', 'Save roles')"
              @click="a.saveRoles"
            />
          </div>
          <div class="flex flex-wrap items-center gap-4 rounded-md border border-default p-4">
            <USelectMenu
              v-model="selectedUser"
              :items="userOptions"
              value-key="value"
              class="w-full sm:w-72"
              :aria-label="text('选择绑定用户', 'Select user')"
            /><span class="text-sm text-muted">{{ selectedBindingUser?.username }}</span><UBadge
              v-for="id in selectedBindingUser?.roles"
              :key="id"
              :label="context.roles.find(r => r.id === id)?.name ?? `#${id}`"
              color="neutral"
              variant="outline"
            /><UButton
              v-if="context.canInspect"
              color="neutral"
              variant="ghost"
              icon="i-lucide-scan-eye"
              :label="text('预览该用户权限', 'Preview access')"
              class="sm:ml-auto"
              @click="section = 'preview'; a.inspect()"
            />
          </div>
          <UInput
            v-model="roleSearch"
            icon="i-lucide-search"
            :placeholder="text('查找角色', 'Find a role')"
            :aria-label="text('查找角色', 'Find a role')"
            class="w-full sm:w-64"
          />
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="role in bindingRoles"
              :key="role.id"
              class="rounded-md border p-4"
              :class="selectedRoles.includes(role.id) ? 'border-primary bg-primary/5' : 'border-default'"
            >
              <UCheckbox
                :model-value="selectedRoles.includes(role.id)"
                :label="role.name"
                :disabled="!context.canAssignRoles || !context.assignableRoles.includes(role.id) || (!selectedRoles.includes(role.id) && role.status !== 'active')"
                @update:model-value="selectedRoles = $event ? [...selectedRoles, role.id] : selectedRoles.filter(id => id !== role.id)"
              />
              <div class="mt-3 flex items-center justify-between">
                <span class="text-xs text-muted">{{ context.users.filter(u => u.roles.includes(role.id)).length }} {{ text('位用户', 'users') }}</span><UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :label="text('查看成员', 'View members')"
                  :aria-label="`${text('查看成员', 'View members')} · ${role.name}`"
                  @click="memberRole = role.id"
                />
                <UDropdownMenu :items="roleMenu(role.id)">
                  <UButton
                    icon="i-lucide-ellipsis"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`${text('角色操作', 'Role actions')} · ${role.name}`"
                  />
                </UDropdownMenu>
              </div>
            </div>
          </div>
          <div class="flex items-center justify-between border-t border-default pt-4">
            <p class="text-sm text-muted">
              {{ text('直接绑定用户的权限，在策略中选择“用户”作为授权对象。', 'For direct grants, choose User as the policy subject.') }}
            </p><UButton
              color="neutral"
              variant="outline"
              :label="text('配置直接授权', 'Direct user policies')"
              @click="section = 'policies'; subjectFilter = `user:${selectedUser}`"
            />
          </div>
        </div>
      </div>
      <div v-else class="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        <div class="mx-auto max-w-6xl space-y-5">
          <div>
            <h2 class="font-semibold">
              {{ text('按用户验证四层权限', 'Inspect user access') }}
            </h2><p class="mt-1 text-sm text-muted">
              {{ text('先选用户和资源，查看继承策略、可见字段及实际数据范围。', 'Inspect inherited policies, visible fields and the actual row scope.') }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <USelectMenu
              v-model="selectedUser"
              :items="userOptions"
              value-key="value"
              class="w-72"
              :aria-label="text('预览用户', 'Preview user')"
            /><USelect
              v-model="resourceId"
              :items="tableOptions"
              class="w-44"
              :aria-label="text('预览资源', 'Preview resource')"
            /><UButton
              icon="i-lucide-scan-eye"
              :label="text('计算权限', 'Inspect access')"
              :loading="previewing"
              :disabled="!context.canInspect"
              @click="a.inspect"
            /><UButton
              v-if="preview"
              icon="i-lucide-log-in"
              color="neutral"
              variant="outline"
              :label="text('切换为该用户体验', 'Try as this user')"
              @click="a.impersonate"
            />
          </div>
          <template v-if="preview">
            <div class="flex flex-wrap items-center gap-3 rounded-md border border-default p-4">
              <span class="font-semibold">{{ preview.user.nickname }}</span><UBadge
                v-for="id in preview.user.roles"
                :key="id"
                :label="context.roles.find(r => r.id === id)?.name ?? `#${id}`"
                color="neutral"
                variant="outline"
              /><span class="ml-auto text-sm text-muted">{{ text(`可见 ${preview.total} 条记录`, `${preview.total} visible rows`) }}</span>
            </div>
            <section class="rounded-md border border-default">
              <h3 class="border-b border-default px-4 py-3 text-sm font-semibold">
                {{ text('表操作能力', 'Table actions') }}
              </h3><div class="flex flex-wrap gap-3 p-4">
                <UBadge
                  v-for="(allowed, action) in preview.permission.actions"
                  :key="action"
                  :label="`${a.actionLabel(String(action))} · ${allowed ? text('允许', 'Allow') : text('拒绝', 'Deny')}`"
                  :color="allowed ? 'success' : 'neutral'"
                  variant="outline"
                />
              </div>
            </section>
            <section class="overflow-hidden rounded-md border border-default">
              <h3 class="border-b border-default px-4 py-3 text-sm font-semibold">
                {{ text('接口调用权限', 'API access') }}
              </h3><div v-for="api in preview.apis" :key="api.id" class="flex items-center justify-between gap-3 border-b border-default px-4 py-2.5 last:border-0">
                <span class="text-sm"><span class="mr-3 font-mono text-xs text-muted">{{ api.method }}</span>{{ api.key }}</span><UBadge :label="api.allowed ? text('允许', 'Allow') : text('拒绝', 'Deny')" :color="api.allowed ? 'success' : 'error'" variant="outline" />
              </div>
            </section>
            <section class="overflow-hidden rounded-md border border-default">
              <h3 class="border-b border-default px-4 py-3 text-sm font-semibold">
                {{ text('列能力', 'Column capabilities') }}
              </h3><UTable :data="previewColumns" :columns="fieldColumns" :ui="gridUi">
                <template v-for="action in fieldCapabilities" :key="action" #[`${action}-cell`]="{ row }">
                  <UIcon :name="row.original[action] ? 'i-lucide-check' : 'i-lucide-minus'" :class="row.original[action] ? 'text-success' : 'text-dimmed'" /><span class="sr-only">{{ row.original[action] ? text('允许', 'Allow') : text('拒绝', 'Deny') }}</span>
                </template>
              </UTable>
            </section>
            <section class="overflow-hidden rounded-md border border-default">
              <h3 class="border-b border-default px-4 py-3 text-sm font-semibold">
                {{ text('行范围预览 · 最多 5 条', 'Row preview · up to 5 records') }}
              </h3><UTable :data="preview.items" :columns="sampleColumns" :ui="gridUi" />
            </section>
            <section class="rounded-md border border-default">
              <h3 class="border-b border-default px-4 py-3 text-sm font-semibold">
                {{ text('匹配策略', 'Matching policies') }} · {{ preview.matchedPolicies.length }}
              </h3><div class="max-h-72 overflow-auto">
                <div v-for="policy in [...preview.matchedPolicies].sort((a, b) => b.priority - a.priority)" :key="policy.id" class="flex items-center gap-3 border-b border-default px-4 py-2 text-sm last:border-0">
                  <UBadge :label="policy.effect" :color="policy.effect === 'allow' ? 'success' : 'error'" variant="outline" /><span>{{ policy.name }}</span><span class="ml-auto text-xs text-muted">{{ a.subjectName(policy) }} · {{ policy.priority }}</span>
                </div>
              </div>
            </section>
          </template>
        </div>
      </div>
    </template>

    <USlideover
      v-model:open="editorOpen"
      inset
      :title="editing ? text('编辑权限策略', 'Edit policy') : text('新建权限策略', 'New policy')"
      :description="text('将一个资源动作授权给角色或用户。', 'Grant a resource action to a role or user.')"
      :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
      :dismissible="false"
    >
      <template #body>
        <UAlert
          v-if="error"
          :title="error"
          color="error"
          variant="soft"
          class="mb-4"
        />
        <div class="space-y-5">
          <UFormField :label="text('策略名称', 'Policy name')" required>
            <UInput v-model="draft.name" class="w-full" :aria-label="text('策略名称', 'Policy name')" />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="text('授权对象类型', 'Subject type')">
              <USelect
                v-model="draft.subjectType"
                :items="[{ label: text('角色', 'Role'), value: 'role' }, { label: text('用户', 'User'), value: 'user' }]"
                class="w-full"
                :aria-label="text('授权对象类型', 'Subject type')"
                @update:model-value="draft.subjectId = subjects[0]?.value ?? 1"
              />
            </UFormField><UFormField :label="text('授权对象', 'Subject')" required>
              <USelectMenu
                v-model="draft.subjectId"
                :items="subjects"
                value-key="value"
                class="w-full"
                :aria-label="text('授权对象', 'Subject')"
              />
            </UFormField>
          </div>
          <USeparator />
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="text('权限层级', 'Layer')">
              <USelect
                :model-value="draft.resourceType"
                :items="editorLayers"
                value-key="value"
                disabled
                class="w-full"
              />
            </UFormField><UFormField v-if="draft.resourceType !== 'role'" :label="text('所属资源表', 'Resource table')" required>
              <USelect
                :model-value="draft.tableId"
                :items="tableOptions"
                class="w-full"
                :aria-label="text('策略资源表', 'Policy table')"
                @update:model-value="a.setDraftTable(Number($event))"
              />
            </UFormField>
          </div>
          <UFormField v-if="draft.resourceType === 'role'" :label="text('可分配的角色', 'Assignable role')" required>
            <USelect
              v-model="draft.resourceId"
              :items="assignmentRoleOptions"
              class="w-full"
              :aria-label="text('可分配的角色', 'Assignable role')"
              @update:model-value="a.loadAssignments(Number($event))"
            />
          </UFormField>
          <UFormField v-if="draft.resourceType === 'api'" :label="text('接口', 'API')" required>
            <USelectMenu
              v-model="draft.resourceId"
              :items="apiOptions"
              value-key="value"
              class="w-full"
              :aria-label="text('策略接口', 'Policy API')"
            />
          </UFormField>
          <UFormField v-if="draft.resourceType === 'column'" :label="text('数据列', 'Column')" required>
            <USelect
              v-model="draft.resourceId"
              :items="columnOptions"
              class="w-full"
              :aria-label="text('策略数据列', 'Policy column')"
            />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="text('权限动作', 'Action')">
              <USelect
                v-model="draft.action"
                :items="actionsOptions"
                class="w-full"
                :aria-label="text('权限动作', 'Action')"
              />
            </UFormField><UFormField :label="text('效果', 'Effect')">
              <USelect
                v-model="draft.effect"
                :items="[{ label: text('允许', 'Allow'), value: 'allow' }, { label: text('拒绝', 'Deny'), value: 'deny' }]"
                class="w-full"
                :aria-label="text('权限效果', 'Effect')"
              />
            </UFormField>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="text('优先级', 'Priority')">
              <UInputNumber
                v-model="draft.priority"
                :min="0"
                :max="1000"
                :disabled="draft.resourceType === 'row'"
                class="w-full"
                :aria-label="text('优先级', 'Priority')"
              />
            </UFormField><UFormField :label="text('启用策略', 'Enabled')">
              <USwitch v-model="draft.enabled" :label="draft.enabled ? text('启用', 'Enabled') : text('停用', 'Disabled')" class="mt-2" />
            </UFormField>
          </div>
          <template v-if="draft.resourceType === 'row'">
            <USeparator :label="text('行范围条件', 'Row conditions')" />
            <div v-for="(condition, index) in draft.conditions" :key="index" class="space-y-3 rounded-md border border-default p-3">
              <div class="flex items-center gap-2">
                <span class="flex-1 text-sm font-medium">{{ text('条件', 'Condition') }} {{ index + 1 }}</span><USelect
                  v-if="index"
                  v-model="condition.joinType"
                  :items="['and', 'or']"
                  class="w-24"
                  :aria-label="text('行条件关系', 'Row condition logic')"
                /><UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  :aria-label="text('移除行条件', 'Remove row condition')"
                  @click="draft.conditions.splice(index, 1)"
                />
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <USelect v-model="condition.fieldKey" :items="draftTable?.fields.filter(f => f.key !== 'roles').map(f => ({ label: f.label, value: f.key }))" :aria-label="text('行条件字段', 'Row condition field')" /><USelect v-model="condition.operator" :items="rowOperators" :aria-label="text('行条件运算符', 'Row condition operator')" />
              </div>
              <div v-if="!condition.operator.startsWith('is_')" class="grid gap-3 sm:grid-cols-2">
                <USelect
                  v-model="condition.valueSource"
                  :items="[{ label: text('固定值', 'Literal'), value: 'literal' }, { label: text('当前用户 ID', 'Current user ID'), value: 'ctx' }]"
                  :aria-label="text('行条件值来源', 'Row value source')"
                  @update:model-value="condition.valueExpr = condition.valueSource === 'ctx' ? 'ctx.userId' : undefined"
                /><USelect
                  v-if="condition.valueSource === 'literal' && ['eq', 'ne'].includes(condition.operator) && conditionChoices(condition.fieldKey).length"
                  v-model="condition.valueLiteral"
                  :items="conditionChoices(condition.fieldKey)"
                  :aria-label="text('行条件值', 'Row condition value')"
                /><UInput
                  v-else-if="condition.valueSource === 'literal'"
                  v-model="condition.valueLiteral"
                  :placeholder="text('多个值用逗号分隔', 'Comma separated values')"
                  :aria-label="text('行条件值', 'Row condition value')"
                /><UInput v-else model-value="ctx.userId" readonly />
              </div>
            </div>
            <UButton
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              :label="text('添加行条件', 'Add row condition')"
              @click="draft.conditions.push(a.newCondition())"
            />
          </template>
          <section v-if="draft.resourceType === 'role'" class="rounded-md border border-default">
            <h3 class="border-b border-default px-3 py-2 text-sm font-semibold">
              {{ text('该角色现有分配策略', 'Existing assignment policies') }}
            </h3>
            <p v-if="!assignmentPolicies.length" class="p-3 text-sm text-muted">
              {{ text('暂无分配策略，保存后生效。', 'No assignment policies yet.') }}
            </p>
            <div v-for="policy in assignmentPolicies" :key="policy.id" class="flex items-center gap-2 border-b border-default p-3 last:border-0">
              <UBadge :label="policy.effect === 'allow' ? text('允许', 'Allow') : text('拒绝', 'Deny')" :color="policy.effect === 'allow' ? 'success' : 'error'" variant="outline" />
              <span class="min-w-0 flex-1 text-sm">{{ a.subjectName(policy) }} · {{ policy.priority }}</span>
              <UDropdownMenu :items="rowMenu(policy)">
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  :aria-label="`${text('分配策略操作', 'Assignment policy actions')} ${policy.id}`"
                />
              </UDropdownMenu>
            </div>
          </section>
          <UFormField :label="text('说明', 'Description')">
            <UTextarea v-model="draft.description" class="w-full" :rows="3" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :label="text('取消', 'Cancel')"
          :disabled="busy"
          @click="editorOpen = false"
        /><UButton
          :label="text('保存策略', 'Save policy')"
          :disabled="!draft.name.trim() || !draft.subjectId"
          :loading="busy"
          @click="a.save"
        />
      </template>
    </USlideover>
    <USlideover
      v-model:open="membersOpen"
      inset
      :title="`${memberRoleName} · ${text('角色成员', 'Members')}`"
      :description="text('从成员列表进入该用户的角色设置。', 'Open a member to manage their role assignments.')"
      :ui="{ content: 'sm:max-w-lg' }"
    >
      <template #body>
        <div v-for="user in members" :key="user.id" class="flex items-center justify-between gap-3 border-b border-default py-3">
          <div>
            <p class="text-sm font-medium">
              {{ user.nickname }}
            </p><p class="text-xs text-muted">
              {{ user.username }}
            </p>
          </div><UButton
            color="neutral"
            variant="outline"
            :label="text('设置', 'Manage')"
            :aria-label="`${text('设置用户', 'Manage user')} ${user.username}`"
            @click="pickMember(user.id)"
          />
        </div>
      </template>
    </USlideover>
    <UModal v-model:open="deleteOpen" :title="text('删除权限策略', 'Delete policy')" :description="text('删除后，该策略将不再参与下一次权限判断。', 'This policy will no longer affect subsequent permission checks.')">
      <template #body>
        <p>{{ deleting?.name }}</p>
      </template><template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :label="text('取消', 'Cancel')"
          @click="deleting = undefined"
        /><UButton
          color="error"
          :label="text('确认删除策略', 'Delete policy')"
          :loading="busy"
          @click="a.remove"
        />
      </template>
    </UModal>
  </div>
</template>
