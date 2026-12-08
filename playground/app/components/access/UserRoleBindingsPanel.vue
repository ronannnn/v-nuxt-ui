<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from '@nuxt/ui'
import type { FieldMetadata } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import type { AccessCapabilities, AccessContext, AccessDepartment, AccessDepartmentRole } from '../../../shared/access'
import { createLocalQuerySource } from '#v/infra/local'

type AccessUser = AccessContext['users'][number]
type DeptRoleDraft = Omit<AccessDepartmentRole, 'departmentId'>

const props = defineProps<{
  identity: string
  context?: AccessContext
  capabilities: AccessCapabilities
  usersSource: QuerySource<Record<string, any>>
  selectedBindingUser?: AccessUser
  selectedBindingDepartment?: AccessDepartment
  bindingRoles: { id: number, name: string, status: string }[]
  changedRoles: boolean
  changedDepartmentRoles: boolean
  busy?: boolean
  hideModeSwitch?: boolean
}>()

const emit = defineEmits<{
  saveRoles: []
  saveDepartmentRoles: []
  inspectUser: [userId: number]
  viewUserPolicies: [userId: number]
  viewDepartmentPolicies: [departmentId: number]
  viewRolePolicies: [roleId: number]
  editAssignment: [roleId: number]
}>()

const selectedUser = defineModel<number>('selectedUser', { required: true })
const selectedDepartment = defineModel<number>('selectedDepartment', { required: true })
const bindingMode = defineModel<'member' | 'department'>('bindingMode', { required: true })
const selectedRoles = defineModel<number[]>('selectedRoles', { required: true })
const selectedDepartmentRoles = defineModel<DeptRoleDraft[]>('selectedDepartmentRoles', { required: true })
const roleSearch = defineModel<string>('roleSearch', { required: true })
const roleFilter = defineModel<number>('roleFilter', { required: true })

const { text } = useLibraryLocale()
const userTable = useTemplateRef<{ refresh: () => Promise<void> }>('userTable')
const mobileDrawerOpen = ref(false)

watch(roleFilter, () => {
  void userTable.value?.refresh()
})

const roleFilterItems = computed(() => [
  { label: text('全部角色', 'All roles'), value: 0 },
  ...(props.context?.roles ?? []).map(r => ({ label: r.name, value: r.id }))
])

const userColumns = computed<TableColumn<Record<string, any>>[]>(() => [
  { accessorKey: 'nickname', header: text('成员', 'Member'), size: 200 },
  { accessorKey: 'department', header: text('部门', 'Department'), size: 120 },
  { accessorKey: 'status', header: text('状态', 'Status'), size: 96 },
  { accessorKey: 'roles', header: text('已绑定角色', 'Assigned roles'), size: 260 }
])

const filterChoices = computed(() => ({
  department: [
    { value: 'engineering', label: text('研发中心', 'Engineering') },
    { value: 'product', label: text('产品设计', 'Product & Design') },
    { value: 'operations', label: text('运营中心', 'Operations') },
    { value: 'finance', label: text('财务中心', 'Finance') }
  ],
  status: [
    { value: 'active', label: text('正常', 'Active') },
    { value: 'inactive', label: text('停用', 'Inactive') },
    { value: 'pending', label: text('待处理', 'Pending') }
  ]
}))

const departmentLabel = (value?: string) => filterChoices.value.department.find(d => d.value === value)?.label ?? value ?? '—'
const departmentNameById = (id?: number) => props.context?.departments.find(d => d.id === id)?.name ?? (id ? `#${id}` : '—')
const statusColor = (value?: string) => value === 'active' ? 'success' : value === 'pending' ? 'warning' : 'neutral'
const statusLabel = (value?: string) => filterChoices.value.status.find(s => s.value === value)?.label ?? value ?? '—'

const departmentRows = computed(() => (props.context?.departments ?? []).map(dept => ({
  id: dept.id,
  name: dept.name,
  parentId: dept.parentId,
  parentName: dept.parentId ? departmentNameById(dept.parentId) : text('顶级组织', 'Root'),
  owner: dept.owner,
  sharedRoles: (props.context?.departmentRoles ?? []).filter(r => r.departmentId === dept.id),
  status: dept.status
})))

const departmentMeta = computed<FieldMetadata[]>(() => [
  { key: 'name', type: 'string', nullable: false, operators: ['contains', 'eq'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'parentName', type: 'string', nullable: false, operators: ['contains', 'eq'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'owner', type: 'string', nullable: false, operators: ['contains', 'eq'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false },
  { key: 'status', type: 'string', nullable: false, operators: ['eq'], readable: true, filterable: true, sortable: true, aggregatable: false, groupable: false }
])

const departmentSource = computed(() => createLocalQuerySource({
  rows: departmentRows,
  fields: departmentMeta,
  resource: 'access_departments'
}))

const departmentColumns = computed<TableColumn<Record<string, any>>[]>(() => [
  { accessorKey: 'name', header: text('部门', 'Department'), size: 200 },
  { accessorKey: 'parentName', header: text('上级部门', 'Parent'), size: 140 },
  { accessorKey: 'owner', header: text('负责人', 'Owner'), size: 120 },
  { id: 'sharedRoles', header: text('部门共享角色', 'Shared roles'), size: 240 }
])

function selectUser(row: Record<string, any>) {
  selectedUser.value = Number(row.id)
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    mobileDrawerOpen.value = true
  }
}

function selectDepartment(row: Record<string, any>) {
  selectedDepartment.value = Number(row.id)
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    mobileDrawerOpen.value = true
  }
}

function userRowMenu(row: Record<string, any>): DropdownMenuItem[] {
  const id = Number(row.id)
  const items: DropdownMenuItem[] = [
    { label: text('配置角色', 'Manage roles'), icon: 'i-lucide-user-cog', onSelect: () => selectUser(row) }
  ]
  if (props.capabilities.preview.view) {
    items.push({ label: text('预览权限', 'Preview access'), icon: 'i-lucide-scan-eye', onSelect: () => emit('inspectUser', id) })
  }
  if (props.capabilities.policies.view) {
    items.push({ label: text('查看直接策略', 'Direct policies'), icon: 'i-lucide-shield-check', onSelect: () => emit('viewUserPolicies', id) })
  }
  return items
}

function departmentRowMenu(row: Record<string, any>): DropdownMenuItem[] {
  const id = Number(row.id)
  const items: DropdownMenuItem[] = [
    { label: text('配置共享角色', 'Manage shared roles'), icon: 'i-lucide-building-2', onSelect: () => selectDepartment(row) }
  ]
  if (props.capabilities.policies.view) {
    items.push({ label: text('查看部门策略', 'Department policies'), icon: 'i-lucide-shield-check', onSelect: () => emit('viewDepartmentPolicies', id) })
  }
  return items
}

function roleMenu(roleId: number): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = []
  if (props.capabilities.policies.view) {
    items.push({ label: text('查看角色策略', 'Role policies'), icon: 'i-lucide-shield-check', onSelect: () => emit('viewRolePolicies', roleId) })
  }
  if (props.capabilities.policies.create) {
    items.push({ label: text('配置分配权限', 'Configure assignment'), icon: 'i-lucide-user-plus', onSelect: () => emit('editAssignment', roleId) })
  }
  return items
}

const inheritedRoles = computed(() => (props.selectedBindingUser?.resolvedRoles ?? []).filter(r => r.source === 'department'))

const pendingDiff = computed(() => {
  const initial = new Set(props.selectedBindingUser?.roles ?? [])
  const current = new Set(selectedRoles.value)
  let added = 0
  let removed = 0
  for (const id of current) if (!initial.has(id)) added++
  for (const id of initial) if (!current.has(id)) removed++
  return { added, removed }
})

function deptRoleEntry(roleId: number) {
  return selectedDepartmentRoles.value.find(r => r.roleId === roleId)
}

function toggleDeptRole(roleId: number, checked: boolean) {
  if (checked) {
    if (!deptRoleEntry(roleId)) {
      selectedDepartmentRoles.value = [...selectedDepartmentRoles.value, { roleId, includeChildren: true }]
    }
  } else {
    selectedDepartmentRoles.value = selectedDepartmentRoles.value.filter(r => r.roleId !== roleId)
  }
}

function toggleDeptIncludeChildren(roleId: number, includeChildren: boolean) {
  selectedDepartmentRoles.value = selectedDepartmentRoles.value.map(r => r.roleId === roleId ? { ...r, includeChildren } : r)
}

function resetRoles() {
  selectedRoles.value = [...(props.selectedBindingUser?.roles ?? [])]
}

function resetDepartmentRoles() {
  selectedDepartmentRoles.value = (props.context?.departmentRoles ?? [])
    .filter(r => r.departmentId === selectedDepartment.value)
    .map(({ roleId, includeChildren }) => ({ roleId, includeChildren }))
}
</script>

<template>
  <div class="flex min-h-0 flex-1 overflow-hidden">
    <div class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <ProResourceTable
        v-if="bindingMode === 'member'"
        ref="userTable"
        :key="`access-users:${identity}`"
        :source="usersSource"
        :columns="userColumns"
        :settings-key="`access-users:${identity}`"
        :search-fields="['nickname', 'username']"
        :filter-choices="filterChoices"
        :row-menu-items="userRowMenu"
        :selectable="false"
        hide-views
        read-only
        fill
        row-click-action="detail"
        @detail="selectUser"
      >
        <template #toolbar-start>
          <div class="flex items-center gap-2">
            <UFieldGroup v-if="!hideModeSwitch" size="xs">
              <UButton
                :label="text('按成员', 'By member')"
                icon="i-lucide-user"
                color="primary"
                variant="subtle"
                @click="bindingMode = 'member'"
              />
              <UButton
                :label="text('按部门', 'By dept')"
                icon="i-lucide-building-2"
                color="neutral"
                variant="outline"
                @click="bindingMode = 'department'"
              />
            </UFieldGroup>
            <USelect
              v-model="roleFilter"
              :items="roleFilterItems"
              size="sm"
              class="w-36"
              :aria-label="text('按角色筛选成员', 'Filter users by role')"
            />
          </div>
        </template>
        <template #nickname-cell="{ row }">
          <button
            type="button"
            class="flex w-full min-w-0 cursor-pointer items-center gap-2 text-left"
            @click="selectUser(row.original)"
          >
            <span
              class="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-shadow"
              :class="row.original.id === selectedUser ? 'bg-primary text-inverted ring-2 ring-primary/30' : 'bg-elevated text-muted'"
            >
              {{ String(row.original.nickname ?? '?').slice(0, 1) }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium text-highlighted">{{ row.original.nickname }}</span>
              <span class="block truncate text-[11px] text-dimmed">{{ row.original.username }}</span>
            </span>
            <UIcon
              v-if="row.original.id === selectedUser"
              name="i-lucide-chevron-right"
              class="size-3.5 shrink-0 text-primary"
            />
          </button>
        </template>
        <template #department-cell="{ row }">
          <UBadge
            :label="row.original.departmentId ? departmentNameById(row.original.departmentId) : departmentLabel(row.original.department)"
            color="neutral"
            variant="outline"
            size="xs"
          />
        </template>
        <template #status-cell="{ row }">
          <ProTableCellBadge :label="statusLabel(row.original.status)" :color="statusColor(row.original.status)" />
        </template>
        <template #roles-cell="{ row }">
          <div class="flex flex-wrap gap-1">
            <UBadge
              v-for="id in (row.original.roles ?? [])"
              :key="`direct-${id}`"
              :label="context?.roles.find(r => r.id === id)?.name ?? `#${id}`"
              :color="id === roleFilter ? 'primary' : 'neutral'"
              variant="outline"
              size="xs"
              class="cursor-pointer"
              @click.stop="roleFilter = roleFilter === id ? 0 : id"
            />
            <UBadge
              v-for="item in (context?.users.find(u => u.id === row.original.id)?.resolvedRoles ?? []).filter(r => r.source === 'department')"
              :key="`dept-${item.id}-${item.departmentId}`"
              :label="`${item.name} · ${text('部门', 'Dept')}`"
              color="info"
              variant="outline"
              size="xs"
            />
            <span v-if="!(row.original.roles?.length)" class="text-xs text-dimmed">—</span>
          </div>
        </template>
      </ProResourceTable>

      <ProResourceTable
        v-else
        :key="`access-departments:${identity}`"
        :source="departmentSource"
        :columns="departmentColumns"
        :settings-key="`access-departments:${identity}`"
        :search-fields="['name', 'owner']"
        :row-menu-items="departmentRowMenu"
        :selectable="false"
        hide-views
        read-only
        fill
        row-click-action="detail"
        @detail="selectDepartment"
      >
        <template v-if="!hideModeSwitch" #toolbar-start>
          <UFieldGroup size="xs">
            <UButton
              :label="text('按成员', 'By member')"
              icon="i-lucide-user"
              color="neutral"
              variant="outline"
              @click="bindingMode = 'member'"
            />
            <UButton
              :label="text('按部门', 'By dept')"
              icon="i-lucide-building-2"
              color="primary"
              variant="subtle"
              @click="bindingMode = 'department'"
            />
          </UFieldGroup>
        </template>
        <template #name-cell="{ row }">
          <button
            type="button"
            class="flex w-full min-w-0 cursor-pointer items-center gap-2 text-left"
            @click="selectDepartment(row.original)"
          >
            <UIcon
              name="i-lucide-building-2"
              class="size-4 shrink-0"
              :class="row.original.id === selectedDepartment ? 'text-primary' : 'text-dimmed'"
            />
            <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ row.original.name }}</span>
            <UIcon
              v-if="row.original.id === selectedDepartment"
              name="i-lucide-chevron-right"
              class="size-3.5 shrink-0 text-primary"
            />
          </button>
        </template>
        <template #sharedRoles-cell="{ row }">
          <div class="flex flex-wrap gap-1">
            <UBadge
              v-for="item in row.original.sharedRoles"
              :key="item.roleId"
              :label="`${context?.roles.find(r => r.id === item.roleId)?.name ?? `#${item.roleId}`}${item.includeChildren ? ` · ${text('含子部门', 'Subtree')}` : ''}`"
              :color="item.includeChildren ? 'primary' : 'neutral'"
              variant="outline"
              size="xs"
            />
            <span v-if="!row.original.sharedRoles.length" class="text-xs text-dimmed">—</span>
          </div>
        </template>
      </ProResourceTable>
    </div>

    <aside class="hidden w-88 shrink-0 flex-col border-s border-default bg-muted/10 lg:flex xl:w-96">
      <div class="flex h-(--ui-header-height) shrink-0 items-center justify-between gap-2 border-b border-default px-4">
        <div class="min-w-0">
          <div v-if="bindingMode === 'member'" class="flex items-center gap-2">
            <span class="truncate text-sm font-semibold text-highlighted">
              {{ selectedBindingUser?.nickname ?? text('选择成员', 'Select user') }}
            </span>
            <span class="truncate text-xs text-dimmed">
              {{ selectedBindingUser?.username }}
            </span>
          </div>
          <div v-else class="flex items-center gap-2">
            <span class="truncate text-sm font-semibold text-highlighted">
              {{ selectedBindingDepartment?.name ?? text('选择部门', 'Select department') }}
            </span>
            <span class="truncate text-xs text-dimmed">
              {{ selectedBindingDepartment?.owner }}
            </span>
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <template v-if="bindingMode === 'member'">
            <UTooltip v-if="capabilities.preview.view && selectedBindingUser" :text="text('预览该用户权限', 'Preview access')">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-scan-eye"
                :aria-label="text('预览该用户权限', 'Preview access')"
                @click="emit('inspectUser', selectedUser)"
              />
            </UTooltip>
            <UTooltip v-if="capabilities.policies.view && selectedBindingUser" :text="text('查看直接策略', 'Direct policies')">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-shield-check"
                :aria-label="text('查看直接策略', 'Direct policies')"
                @click="emit('viewUserPolicies', selectedUser)"
              />
            </UTooltip>
          </template>
          <UTooltip v-else-if="capabilities.policies.view && selectedBindingDepartment" :text="text('查看部门策略', 'Department policies')">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-shield-check"
              :aria-label="text('查看部门策略', 'Department policies')"
              @click="emit('viewDepartmentPolicies', selectedDepartment)"
            />
          </UTooltip>
        </div>
      </div>

      <div class="flex shrink-0 flex-col gap-2 border-b border-default p-3">
        <UAlert
          v-if="!capabilities.bindings.edit"
          color="neutral"
          variant="soft"
          icon="i-lucide-lock"
          :title="text('当前身份仅可查看角色绑定', 'Read-only role bindings')"
        />
        <div v-if="bindingMode === 'member' && inheritedRoles.length" class="space-y-1.5 rounded-md border border-default bg-default p-2.5">
          <div class="text-[11px] font-medium text-dimmed">
            {{ text('部门继承角色（只读）', 'Inherited from department (read-only)') }}
          </div>
          <div class="flex flex-wrap gap-1">
            <UBadge
              v-for="item in inheritedRoles"
              :key="`${item.id}-${item.departmentId}`"
              :label="`${item.name} · ${departmentNameById(item.departmentId)}${item.viaAncestor ? ` (${text('上级', 'Parent')})` : ''}`"
              color="info"
              variant="outline"
              size="xs"
            />
          </div>
        </div>
        <UInput
          v-model="roleSearch"
          size="sm"
          icon="i-lucide-search"
          :placeholder="text('搜索角色…', 'Find a role…')"
          :aria-label="text('查找角色', 'Find a role')"
          class="w-full"
        />
      </div>

      <ProScrollArea
        class="min-h-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="p-3">
          <div v-if="bindingMode === 'member'" class="space-y-2">
            <div
              v-for="role in bindingRoles"
              :key="role.id"
              class="rounded-lg border p-2.5 transition-colors"
              :class="selectedRoles.includes(role.id) ? 'border-primary/40 bg-primary/5' : 'border-default bg-default'"
            >
              <div class="flex items-start gap-2">
                <UCheckbox
                  :model-value="selectedRoles.includes(role.id)"
                  :label="role.name"
                  :disabled="!capabilities.bindings.edit || !(context?.assignableRoles.includes(role.id)) || (!selectedRoles.includes(role.id) && role.status !== 'active')"
                  class="min-w-0 flex-1"
                  @update:model-value="selectedRoles = $event ? [...selectedRoles, role.id] : selectedRoles.filter(id => id !== role.id)"
                />
                <UTooltip
                  v-if="capabilities.bindings.edit && !(context?.assignableRoles.includes(role.id))"
                  :text="text('当前身份无权分配该角色', 'Not permitted to assign this role')"
                >
                  <UBadge
                    :label="text('受限', 'Locked')"
                    color="neutral"
                    variant="outline"
                    size="xs"
                  />
                </UTooltip>
                <UDropdownMenu v-if="roleMenu(role.id).length" :items="roleMenu(role.id)">
                  <UButton
                    icon="i-lucide-ellipsis"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`${text('角色操作', 'Role actions')} · ${role.name}`"
                  />
                </UDropdownMenu>
              </div>
              <div class="mt-2 flex items-center justify-between text-xs text-muted">
                <span>{{ context?.users.filter(u => u.roles.includes(role.id)).length ?? 0 }} {{ text('位成员', 'users') }}</span>
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :label="roleFilter === role.id ? text('显示全部', 'Show all') : text('筛选成员', 'Filter members')"
                  @click="roleFilter = roleFilter === role.id ? 0 : role.id"
                />
              </div>
            </div>
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="role in bindingRoles"
              :key="role.id"
              class="rounded-lg border p-2.5 transition-colors"
              :class="deptRoleEntry(role.id) ? 'border-primary/40 bg-primary/5' : 'border-default bg-default'"
            >
              <div class="flex items-start gap-2">
                <UCheckbox
                  :model-value="Boolean(deptRoleEntry(role.id))"
                  :label="role.name"
                  :disabled="!capabilities.bindings.edit || !(context?.assignableRoles.includes(role.id)) || (!deptRoleEntry(role.id) && role.status !== 'active')"
                  class="min-w-0 flex-1"
                  @update:model-value="toggleDeptRole(role.id, Boolean($event))"
                />
                <UDropdownMenu v-if="roleMenu(role.id).length" :items="roleMenu(role.id)">
                  <UButton
                    icon="i-lucide-ellipsis"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`${text('角色操作', 'Role actions')} · ${role.name}`"
                  />
                </UDropdownMenu>
              </div>
              <div v-if="deptRoleEntry(role.id)" class="mt-2 flex items-center justify-between border-t border-default/60 pt-2">
                <span class="text-xs text-muted">{{ text('向下级子部门共享', 'Inherit by child depts') }}</span>
                <USwitch
                  :model-value="Boolean(deptRoleEntry(role.id)?.includeChildren)"
                  size="xs"
                  :disabled="!capabilities.bindings.edit"
                  @update:model-value="toggleDeptIncludeChildren(role.id, Boolean($event))"
                />
              </div>
            </div>
          </div>
        </div>
      </ProScrollArea>

      <div
        v-if="capabilities.bindings.edit"
        class="flex h-(--ui-footer-height) shrink-0 items-center justify-between gap-2 border-t border-default bg-default px-3"
      >
        <template v-if="bindingMode === 'member'">
          <div class="text-xs text-muted">
            <template v-if="changedRoles">
              <span v-if="pendingDiff.added" class="text-success">+{{ pendingDiff.added }}</span>
              <span v-if="pendingDiff.added && pendingDiff.removed" class="mx-1">/</span>
              <span v-if="pendingDiff.removed" class="text-error">-{{ pendingDiff.removed }}</span>
            </template>
            <span v-else>{{ text('未修改', 'No changes') }}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :disabled="!changedRoles || busy"
              :label="text('重置', 'Reset')"
              @click="resetRoles"
            />
            <UButton
              size="xs"
              :disabled="!changedRoles"
              :loading="busy"
              icon="i-lucide-check"
              :label="text('保存绑定', 'Save roles')"
              @click="emit('saveRoles')"
            />
          </div>
        </template>
        <template v-else>
          <div class="text-xs text-muted">
            {{ changedDepartmentRoles ? text('有未保存更改', 'Unsaved changes') : text('未修改', 'No changes') }}
          </div>
          <div class="flex items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :disabled="!changedDepartmentRoles || busy"
              :label="text('重置', 'Reset')"
              @click="resetDepartmentRoles"
            />
            <UButton
              size="xs"
              :disabled="!changedDepartmentRoles"
              :loading="busy"
              icon="i-lucide-check"
              :label="text('保存共享', 'Save shared')"
              @click="emit('saveDepartmentRoles')"
            />
          </div>
        </template>
      </div>
    </aside>

    <USlideover
      v-model:open="mobileDrawerOpen"
      inset
      :title="bindingMode === 'member' ? (selectedBindingUser?.nickname ?? text('角色绑定', 'Role bindings')) : (selectedBindingDepartment?.name ?? text('部门共享角色', 'Department shared roles'))"
      :description="bindingMode === 'member' ? selectedBindingUser?.username : selectedBindingDepartment?.owner"
      :ui="{ content: 'sm:max-w-md', footer: 'justify-end' }"
    >
      <template #body>
        <div class="space-y-3">
          <UInput
            v-model="roleSearch"
            size="sm"
            icon="i-lucide-search"
            :placeholder="text('搜索角色…', 'Find a role…')"
            class="w-full"
          />
          <template v-if="bindingMode === 'member'">
            <div
              v-for="role in bindingRoles"
              :key="role.id"
              class="flex items-center justify-between rounded-lg border p-3"
              :class="selectedRoles.includes(role.id) ? 'border-primary/40 bg-primary/5' : 'border-default'"
            >
              <UCheckbox
                :model-value="selectedRoles.includes(role.id)"
                :label="role.name"
                :disabled="!capabilities.bindings.edit || !(context?.assignableRoles.includes(role.id)) || (!selectedRoles.includes(role.id) && role.status !== 'active')"
                @update:model-value="selectedRoles = $event ? [...selectedRoles, role.id] : selectedRoles.filter(id => id !== role.id)"
              />
              <UBadge
                v-if="capabilities.bindings.edit && !(context?.assignableRoles.includes(role.id))"
                :label="text('受限', 'Locked')"
                color="neutral"
                variant="outline"
                size="xs"
              />
            </div>
          </template>
          <template v-else>
            <div
              v-for="role in bindingRoles"
              :key="role.id"
              class="space-y-2 rounded-lg border p-3"
              :class="deptRoleEntry(role.id) ? 'border-primary/40 bg-primary/5' : 'border-default'"
            >
              <UCheckbox
                :model-value="Boolean(deptRoleEntry(role.id))"
                :label="role.name"
                :disabled="!capabilities.bindings.edit || !(context?.assignableRoles.includes(role.id)) || (!deptRoleEntry(role.id) && role.status !== 'active')"
                @update:model-value="toggleDeptRole(role.id, Boolean($event))"
              />
              <div v-if="deptRoleEntry(role.id)" class="flex items-center justify-between text-xs text-muted">
                <span>{{ text('向下级子部门共享', 'Inherit by child depts') }}</span>
                <USwitch
                  :model-value="Boolean(deptRoleEntry(role.id)?.includeChildren)"
                  size="xs"
                  :disabled="!capabilities.bindings.edit"
                  @update:model-value="toggleDeptIncludeChildren(role.id, Boolean($event))"
                />
              </div>
            </div>
          </template>
        </div>
      </template>
      <template v-if="capabilities.bindings.edit" #footer>
        <UButton
          color="neutral"
          variant="outline"
          :label="text('取消', 'Cancel')"
          @click="mobileDrawerOpen = false"
        />
        <UButton
          :disabled="bindingMode === 'member' ? !changedRoles : !changedDepartmentRoles"
          :loading="busy"
          icon="i-lucide-check"
          :label="bindingMode === 'member' ? text('保存绑定', 'Save roles') : text('保存共享', 'Save shared')"
          @click="bindingMode === 'member' ? emit('saveRoles') : emit('saveDepartmentRoles'); mobileDrawerOpen = false"
        />
      </template>
    </USlideover>
  </div>
</template>
