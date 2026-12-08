<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import type { ContextMenuItem, DropdownMenuItem, SplitterItem, TableColumn } from '@nuxt/ui'
import { createInfraClient } from '#v/infra/client'
import type { Filter } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import type { AsyncSelectCombinedValue } from '#v/types'
import type { AccessContext, AccessDepartment } from '../../../../shared/access'
import { adminResources, type DemoRow } from '../../../../shared/resources'

definePageMeta({ layout: 'examples' })

type DeptNode = AccessDepartment & { children: DeptNode[], depth: number }

const { text } = useLibraryLocale()
const workspace = useWorkspace()
const toast = useToast()
const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })

const client = createInfraClient({
  baseURL: '/api/access',
  headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': demoRole.value })
})

const [DefineOrgTree, ReuseOrgTree] = createReusableTemplate<{ inDrawer?: boolean }>()

const context = shallowRef<AccessContext>()
const selectedDeptId = ref<number>(0)
const expandedIds = ref<number[]>([1, 2, 3])
const deptSearch = ref('')
const deptDrawerOpen = ref(false)
const orgSplitter = useTemplateRef<{ panelsRef?: Array<{ resize: (size: number) => void }> }>('orgSplitter')
const desktopUserTable = useTemplateRef<{ refresh: () => Promise<void> }>('desktopUserTable')
const mobileUserTable = useTemplateRef<{ refresh: () => Promise<void> }>('mobileUserTable')
const splitterActive = ref(true)

onActivated(() => {
  splitterActive.value = true
})

onDeactivated(() => {
  splitterActive.value = false
})

const deptModalOpen = ref(false)
const editingDept = ref<AccessDepartment>()
const deptBusy = ref(false)
const deptDraft = reactive({
  code: '',
  name: '',
  leaderId: 1 as number | undefined,
  owner: '',
  parentId: 1 as number | undefined,
  sort: 1,
  status: 'active' as 'active' | 'inactive',
  description: ''
})

const userModalOpen = ref(false)
const editingUser = ref<Record<string, any>>()
const userReadOnly = ref(false)
const userBusy = ref(false)
const userDraft = reactive({
  nickname: '',
  username: '',
  email: '',
  departmentId: 1 as number | undefined,
  status: 'active' as 'active' | 'pending' | 'inactive',
  description: ''
})

const leaderSelectValue = ref<AsyncSelectCombinedValue>({ values: 1, extraModels: [] })

const splitItems: SplitterItem[] = [
  { id: 'org-tree', slot: 'tree', defaultSize: 22, minSize: 15, maxSize: 38 },
  { id: 'org-members', slot: 'members', defaultSize: 78, minSize: 55 }
]

async function refreshUserTables() {
  await Promise.all([
    desktopUserTable.value?.refresh(),
    mobileUserTable.value?.refresh()
  ])
}

async function loadContext() {
  try {
    context.value = await client.request<AccessContext>('/context')
  } catch {
    context.value = undefined
  }
}

onMounted(loadContext)
watch([demoUser, demoRole], () => {
  void loadContext()
  void refreshUserTables()
})

const departments = computed(() => context.value?.departments ?? [])
const departmentRoles = computed(() => context.value?.departmentRoles ?? [])
const rolesById = computed(() => new Map((context.value?.roles ?? []).map(r => [r.id, r.name])))

function buildTree(items: AccessDepartment[]): DeptNode[] {
  const map = new Map<number, DeptNode>()
  for (const d of items) map.set(d.id, { ...d, children: [], depth: 0 })
  const roots: DeptNode[] = []
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  const sortNodes = (list: DeptNode[]) => {
    list.sort((a, b) => (a.sort - b.sort) || (a.id - b.id))
    for (const n of list) sortNodes(n.children)
  }
  sortNodes(roots)
  const assignDepth = (list: DeptNode[], depth: number) => {
    for (const n of list) {
      n.depth = depth
      assignDepth(n.children, depth + 1)
    }
  }
  assignDepth(roots, 0)
  return roots
}

function filterTreeByQuery(nodes: DeptNode[], q: string): DeptNode[] {
  const out: DeptNode[] = []
  for (const node of nodes) {
    const selfMatch = node.name.toLowerCase().includes(q) || node.code.toLowerCase().includes(q)
    const matchedChildren = node.children.length ? filterTreeByQuery(node.children, q) : []
    if (selfMatch || matchedChildren.length) {
      out.push({
        ...node,
        children: matchedChildren.length ? matchedChildren : (selfMatch ? node.children : [])
      })
    }
  }
  return out
}

const deptTree = computed(() => buildTree(departments.value))

const visibleDepts = computed(() => {
  const q = deptSearch.value.trim().toLowerCase()
  const source = q ? filterTreeByQuery(deptTree.value, q) : deptTree.value
  const out: DeptNode[] = []
  const walk = (nodes: DeptNode[]) => {
    for (const n of nodes) {
      out.push(n)
      if (n.children.length && (q || expandedIds.value.includes(n.id))) {
        walk(n.children)
      }
    }
  }
  walk(source)
  return out
})

const allExpandableIds = computed(() => {
  const ids: number[] = []
  const walk = (nodes: DeptNode[]) => {
    for (const n of nodes) {
      if (n.children.length) {
        ids.push(n.id)
        walk(n.children)
      }
    }
  }
  walk(deptTree.value)
  return ids
})

const allExpanded = computed(() => allExpandableIds.value.length > 0 && allExpandableIds.value.every(id => expandedIds.value.includes(id)))

function toggleExpandAll() {
  expandedIds.value = allExpanded.value ? [] : [...allExpandableIds.value]
}

function splitHighlight(label: string): { text: string, match: boolean }[] {
  const q = deptSearch.value.trim()
  if (!q) return [{ text: label, match: false }]
  const lower = label.toLowerCase()
  const qLower = q.toLowerCase()
  const parts: { text: string, match: boolean }[] = []
  let idx = 0
  while (idx < label.length) {
    const hit = lower.indexOf(qLower, idx)
    if (hit < 0) {
      parts.push({ text: label.slice(idx), match: false })
      break
    }
    if (hit > idx) parts.push({ text: label.slice(idx, hit), match: false })
    parts.push({ text: label.slice(hit, hit + q.length), match: true })
    idx = hit + q.length
  }
  return parts
}

function collectSubtreeIds(rootId: number): number[] {
  if (!rootId) return []
  const childrenMap = new Map<number, number[]>()
  for (const d of departments.value) {
    if (!d.parentId) continue
    childrenMap.set(d.parentId, [...(childrenMap.get(d.parentId) ?? []), d.id])
  }
  const out: number[] = []
  const queue = [rootId]
  while (queue.length) {
    const id = queue.shift()!
    if (out.includes(id)) continue
    out.push(id)
    for (const c of childrenMap.get(id) ?? []) queue.push(c)
  }
  return out
}

const selectedDepartment = computed(() => departments.value.find(d => d.id === selectedDeptId.value))
const selectedSubtreeIds = computed(() => collectSubtreeIds(selectedDeptId.value))
const disabledParentIds = computed(() => editingDept.value ? collectSubtreeIds(editingDept.value.id) : [])
const selectedDeptSharedRoles = computed(() => {
  if (!selectedDeptId.value) return []
  return departmentRoles.value
    .filter(r => r.departmentId === selectedDeptId.value)
    .map(r => ({
      roleId: r.roleId,
      name: rolesById.value.get(r.roleId) ?? `#${r.roleId}`,
      includeChildren: r.includeChildren
    }))
})

function deptMemberCount(deptId: number) {
  const ids = collectSubtreeIds(deptId)
  return (context.value?.users ?? []).filter(u => u.departmentId && ids.includes(u.departmentId)).length
}

function hasChildrenDept(deptId: number) {
  return departments.value.some(d => d.parentId === deptId)
}

function toggleExpand(id: number) {
  if (expandedIds.value.includes(id)) expandedIds.value = expandedIds.value.filter(x => x !== id)
  else expandedIds.value = [...expandedIds.value, id]
}

watch(selectedDeptId, () => {
  void refreshUserTables()
})

const rawUsers = workspace.resource('users')

function mergeDeptFilter(filter?: Filter): Filter | undefined {
  const ids = selectedSubtreeIds.value
  const deptFilter: Filter | undefined = ids.length ? { field: 'departmentId', op: 'in', value: ids } : undefined
  return deptFilter && filter ? { and: [deptFilter, filter] } : (deptFilter ?? filter)
}

const usersSource = computed<QuerySource<Record<string, any>> & {
  delete: (id: number) => Promise<void>
  batchDelete: (ids: number[]) => Promise<void>
  exportAll: (req: any, onItem: (item: Record<string, any>) => void, signal?: AbortSignal) => Promise<number>
}>(() => ({
  query: (req, signal) => rawUsers.query({ ...req, filter: mergeDeptFilter(req.filter) }, signal),
  metadata: signal => rawUsers.metadata(signal),
  permissions: signal => rawUsers.permissions(signal),
  delete: async (id: number) => {
    await rawUsers.delete(id)
    await loadContext()
  },
  batchDelete: async (ids: number[]) => {
    await rawUsers.batchDelete(ids)
    await loadContext()
  },
  exportAll: (req, onItem, signal) => rawUsers.exportAll({ ...req, filter: mergeDeptFilter(req.filter) }, onItem, signal)
}))

const canEditUsers = ref(false)
const canManageDepts = ref(false)
const canManageAccess = computed(() => Boolean(context.value?.capabilities.bindings.edit || context.value?.capabilities.policies.view))

onMounted(async () => {
  try {
    canEditUsers.value = (await rawUsers.permissions()).actions.create === true
  } catch {
    canEditUsers.value = false
  }
  try {
    canManageDepts.value = (await workspace.resource('departments').permissions()).actions.create === true
  } catch {
    canManageDepts.value = false
  }
})

const departmentsById = computed(() => new Map(departments.value.map(d => [d.id, d])))

function departmentName(row: Record<string, any>): string {
  const deptId = Number(row.departmentId)
  if (deptId && departmentsById.value.has(deptId)) return departmentsById.value.get(deptId)!.name
  const slug = String(row.department ?? '')
  const fallback: Record<string, string> = {
    engineering: text('研发中心', 'Engineering'),
    product: text('产品设计', 'Product & Design'),
    operations: text('运营中心', 'Operations'),
    finance: text('财务中心', 'Finance')
  }
  return fallback[slug] ?? (slug || '—')
}

function resetOrgWidth() {
  orgSplitter.value?.panelsRef?.[0]?.resize(22)
}

function userValueLabel(key: string, value: unknown): string {
  if (key === 'departmentId') {
    const dept = departmentsById.value.get(Number(value))
    return dept ? dept.name : (value ? `#${value}` : '—')
  }
  if (key === 'department') {
    return departmentName({ department: value })
  }
  if (key === 'status') {
    if (value === 'active') return text('正常', 'Active')
    if (value === 'pending') return text('待激活', 'Pending')
    if (value === 'inactive') return text('停用', 'Inactive')
  }
  const field = adminResources.users?.fields.find(f => f.key === key)
  const option = field?.options?.find(o => o.value === String(value))
  if (option) return text(...option.label)
  return value === undefined || value === null || value === '' ? '—' : String(value)
}

function resolveDepartmentSlug(deptId?: number, fallback?: string): string {
  let cursor = deptId ? departmentsById.value.get(deptId) : undefined
  const visited = new Set<number>()
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id)
    const code = cursor.code.toUpperCase()
    if (code.startsWith('ENG')) return 'engineering'
    if (code.startsWith('PRD')) return 'product'
    if (code.startsWith('OPS')) return 'operations'
    if (code.startsWith('FIN')) return 'finance'
    cursor = cursor.parentId ? departmentsById.value.get(cursor.parentId) : undefined
  }
  return fallback || 'engineering'
}

async function openUserModal(row?: Record<string, any>, readOnly = false) {
  editingUser.value = row
  userReadOnly.value = readOnly
  if (row) {
    Object.assign(userDraft, {
      nickname: String(row.nickname ?? ''),
      username: String(row.username ?? ''),
      email: String(row.email ?? ''),
      departmentId: Number(row.departmentId) || undefined,
      status: (row.status === 'pending' || row.status === 'inactive') ? row.status : 'active',
      description: String(row.description ?? '')
    })
    userModalOpen.value = true
    try {
      const fresh = await rawUsers.detail(Number(row.id))
      editingUser.value = fresh
      Object.assign(userDraft, {
        nickname: String(fresh.nickname ?? ''),
        username: String(fresh.username ?? ''),
        email: String(fresh.email ?? ''),
        departmentId: Number(fresh.departmentId) || undefined,
        status: (fresh.status === 'pending' || fresh.status === 'inactive') ? fresh.status : 'active',
        description: String(fresh.description ?? '')
      })
    } catch {
      // Keep row snapshot if detail endpoint is restricted
    }
    return
  }
  Object.assign(userDraft, {
    nickname: '',
    username: '',
    email: '',
    departmentId: selectedDeptId.value || 1,
    status: 'active',
    description: ''
  })
  userModalOpen.value = true
}

async function saveUser() {
  if (userBusy.value || !userDraft.nickname.trim() || !userDraft.username.trim() || !userDraft.email.trim()) return
  userBusy.value = true
  try {
    const deptId = userDraft.departmentId || 1
    const payload = {
      nickname: userDraft.nickname.trim(),
      username: userDraft.username.trim(),
      email: userDraft.email.trim(),
      departmentId: deptId,
      department: resolveDepartmentSlug(deptId, editingUser.value?.department),
      status: userDraft.status,
      description: userDraft.description.trim()
    }
    if (editingUser.value) {
      await rawUsers.update({
        id: Number(editingUser.value.id),
        version: Number(editingUser.value.version ?? 1),
        ...payload
      })
      toast.add({ title: text('成员信息已更新', 'Member updated'), color: 'success' })
    } else {
      await rawUsers.create(payload)
      toast.add({ title: text('成员已创建', 'Member created'), color: 'success' })
    }
    userModalOpen.value = false
    await Promise.all([loadContext(), refreshUserTables()])
  } catch (err: any) {
    toast.add({ title: err?.message ?? text('保存失败', 'Save failed'), color: 'error' })
  } finally {
    userBusy.value = false
  }
}

const userColumns = computed<TableColumn<Record<string, any>>[]>(() => [
  { accessorKey: 'nickname', header: text('成员', 'Member'), size: 180 },
  { accessorKey: 'username', header: text('账号', 'Username'), size: 130 },
  { accessorKey: 'email', header: text('邮箱', 'Email'), size: 200 },
  { accessorKey: 'department', header: text('部门', 'Department'), size: 130 },
  { accessorKey: 'status', header: text('状态', 'Status'), size: 96 }
])

function userRowMenu(row: Record<string, any>): DropdownMenuItem[] {
  const items: DropdownMenuItem[] = []
  if (canManageAccess.value) {
    items.push({
      label: text('角色与权限', 'Roles & access'),
      icon: 'i-lucide-shield-check',
      to: `/examples/manage/grants?user=${row.id}`
    })
  }
  return items
}

function deptContextMenu(dept: DeptNode): ContextMenuItem[][] {
  const groups: ContextMenuItem[][] = []
  if (canManageDepts.value) {
    groups.push([
      { label: text('新建子部门', 'New sub-department'), icon: 'i-lucide-folder-plus', onSelect: () => openDeptModal(undefined, dept.id) },
      { label: text('编辑部门', 'Edit department'), icon: 'i-lucide-pencil', onSelect: () => openDeptModal(dept) }
    ])
  }
  if (canManageAccess.value) {
    groups.push([
      { label: text('部门共享角色', 'Dept shared roles'), icon: 'i-lucide-users', to: `/examples/manage/grants?department=${dept.id}` }
    ])
  }
  if (dept.children.length) {
    groups.push([
      {
        label: expandedIds.value.includes(dept.id) ? text('收起下级', 'Collapse') : text('展开下级', 'Expand'),
        icon: expandedIds.value.includes(dept.id) ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down',
        onSelect: () => toggleExpand(dept.id)
      }
    ])
  }
  if (canManageDepts.value) {
    groups.push([
      {
        label: text('删除部门', 'Delete department'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        disabled: hasChildrenDept(dept.id),
        onSelect: () => removeDepartment(dept)
      }
    ])
  }
  return groups
}

function openDeptModal(dept?: AccessDepartment, presetParentId?: number) {
  editingDept.value = dept
  if (dept) {
    const leaderId = dept.leaderId ?? dept.leaderIds[0] ?? 1
    const matchedUser = context.value?.users.find(u => u.id === leaderId)
    Object.assign(deptDraft, {
      code: dept.code,
      name: dept.name,
      leaderId,
      owner: dept.owner,
      parentId: dept.parentId || undefined,
      sort: dept.sort,
      status: dept.status === 'inactive' ? 'inactive' : 'active',
      description: dept.description
    })
    leaderSelectValue.value = { values: leaderId, extraModels: matchedUser ? [matchedUser] : [] }
  } else {
    const defaultUser = context.value?.users[0]
    const leaderId = defaultUser?.id ?? 1
    Object.assign(deptDraft, {
      code: '',
      name: '',
      leaderId,
      owner: defaultUser?.nickname ?? '',
      parentId: presetParentId ?? (selectedDeptId.value || 1),
      sort: departments.value.length + 1,
      status: 'active',
      description: ''
    })
    leaderSelectValue.value = { values: leaderId, extraModels: defaultUser ? [defaultUser] : [] }
  }
  deptModalOpen.value = true
}

function onLeaderSelect(selected: Record<string, any> | Record<string, any>[] | undefined) {
  const user = Array.isArray(selected) ? selected[0] : selected
  if (!user) return
  deptDraft.leaderId = Number(user.id)
  deptDraft.owner = String(user.nickname ?? user.username ?? '')
}

async function saveDepartment() {
  if (deptBusy.value || !deptDraft.name.trim()) return
  deptBusy.value = true
  try {
    const payload = {
      code: deptDraft.code.trim() || `DEPT-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      name: deptDraft.name.trim(),
      leaderId: deptDraft.leaderId ?? 1,
      owner: deptDraft.owner.trim() || text('待指定', 'TBD'),
      parentId: deptDraft.parentId || 0,
      sort: deptDraft.sort || 1,
      status: deptDraft.status,
      description: deptDraft.description.trim()
    }
    if (editingDept.value) {
      const current = await workspace.resource('departments').detail(editingDept.value.id)
      await workspace.resource('departments').update({ id: editingDept.value.id, version: current.version, ...payload })
      toast.add({ title: text('部门已更新', 'Department updated'), color: 'success' })
    } else {
      await workspace.resource('departments').create(payload)
      toast.add({ title: text('部门已创建', 'Department created'), color: 'success' })
    }
    deptModalOpen.value = false
    await loadContext()
  } catch (err: any) {
    toast.add({ title: err?.message ?? text('保存失败', 'Save failed'), color: 'error' })
  } finally {
    deptBusy.value = false
  }
}

async function removeDepartment(dept: AccessDepartment) {
  if (hasChildrenDept(dept.id)) {
    toast.add({ title: text('请先删除或移出下级部门', 'Remove child departments first'), color: 'warning' })
    return
  }
  try {
    await workspace.resource('departments').delete(dept.id)
    if (selectedDeptId.value === dept.id) selectedDeptId.value = 0
    await loadContext()
    toast.add({ title: text('部门已删除', 'Department deleted'), color: 'success' })
  } catch (err: any) {
    toast.add({ title: err?.message ?? text('删除失败', 'Delete failed'), color: 'error' })
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <DefineOrgTree v-slot="{ inDrawer }">
      <aside class="flex min-h-0 flex-1 flex-col bg-default">
        <div
          v-if="!inDrawer"
          class="flex h-(--ui-header-height) shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3"
        >
          <span class="truncate text-sm font-semibold text-highlighted">
            {{ text('组织架构', 'Departments') }}
          </span>
          <div class="flex shrink-0 items-center gap-0.5">
            <UTooltip :text="allExpanded ? text('全部收起', 'Collapse all') : text('全部展开', 'Expand all')">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
                @click="toggleExpandAll"
              />
            </UTooltip>
            <UTooltip
              v-if="canManageDepts"
              :text="text('新建部门', 'Create department')"
            >
              <UButton
                size="xs"
                color="primary"
                variant="ghost"
                icon="i-lucide-plus"
                @click="openDeptModal()"
              />
            </UTooltip>
          </div>
        </div>

        <div
          class="flex min-h-0 flex-1 flex-col bg-muted/15"
          :class="!inDrawer && 'border-e border-default'"
        >
          <div class="flex shrink-0 items-center gap-1.5 px-2 pt-2 pb-1">
            <UInput
              v-model="deptSearch"
              size="xs"
              icon="i-lucide-search"
              class="min-w-0 flex-1"
              :placeholder="text('搜索部门名称或编码...', 'Search departments...')"
            />
            <template v-if="inDrawer">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
                @click="toggleExpandAll"
              />
              <UButton
                v-if="canManageDepts"
                size="xs"
                color="primary"
                variant="ghost"
                icon="i-lucide-plus"
                @click="openDeptModal()"
              />
            </template>
          </div>

          <ProScrollArea
            class="min-h-0 flex-1"
            :enable-horizontal="false"
          >
            <nav class="space-y-0.5 p-2">
              <button
                type="button"
                class="flex h-8 w-full cursor-pointer items-center justify-between rounded-md px-2.5 text-left text-xs transition-colors"
                :class="selectedDeptId === 0 ? 'bg-primary/10 font-medium text-primary' : 'text-toned hover:bg-elevated/70'"
                @click="selectedDeptId = 0; if (inDrawer) deptDrawerOpen = false"
              >
                <span class="flex items-center gap-2 truncate">
                  <UIcon name="i-lucide-building-2" class="size-4 shrink-0" />
                  <span>{{ text('全部成员', 'All members') }}</span>
                </span>
                <UBadge
                  :label="String(context?.users.length ?? 0)"
                  color="neutral"
                  variant="outline"
                  size="xs"
                />
              </button>

              <UContextMenu
                v-for="dept in visibleDepts"
                :key="dept.id"
                size="xs"
                :items="deptContextMenu(dept)"
                :ui="{ content: 'min-w-32', item: 'py-1 gap-1.5 text-xs', itemLeadingIcon: 'size-3.5' }"
              >
                <div
                  class="group flex h-8 items-center rounded-md pr-1.5 transition-colors"
                  :class="selectedDeptId === dept.id ? 'bg-primary/10 font-medium text-primary' : 'text-toned hover:bg-elevated/70'"
                  :style="{ paddingLeft: `${dept.depth * 14 + 6}px` }"
                >
                  <button
                    v-if="dept.children.length && !deptSearch.trim()"
                    type="button"
                    class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed hover:text-highlighted"
                    @click.stop="toggleExpand(dept.id)"
                  >
                    <UIcon :name="expandedIds.includes(dept.id) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-3.5" />
                  </button>
                  <span v-else class="size-5 shrink-0" />
                  <button
                    type="button"
                    class="flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 py-0 text-left text-xs"
                    @click="selectedDeptId = dept.id; if (inDrawer) deptDrawerOpen = false"
                  >
                    <span class="truncate">
                      <template
                        v-for="(part, idx) in splitHighlight(dept.name)"
                        :key="idx"
                      >
                        <mark
                          v-if="part.match"
                          class="rounded bg-primary/15 px-0.5 text-primary font-medium"
                        >{{ part.text }}</mark>
                        <template v-else>{{ part.text }}</template>
                      </template>
                    </span>
                    <span class="flex h-6 shrink-0 items-center">
                      <UBadge
                        :label="String(deptMemberCount(dept.id))"
                        color="neutral"
                        variant="outline"
                        size="xs"
                        class="group-hover:hidden"
                      />
                      <span
                        v-if="canManageDepts"
                        class="hidden items-center gap-0.5 group-hover:flex"
                        @click.stop
                      >
                        <UButton
                          size="xs"
                          color="neutral"
                          variant="ghost"
                          icon="i-lucide-folder-plus"
                          :ui="{ base: 'p-1', leadingIcon: 'size-3' }"
                          @click="openDeptModal(undefined, dept.id)"
                        />
                        <UButton
                          size="xs"
                          color="neutral"
                          variant="ghost"
                          icon="i-lucide-pencil"
                          :ui="{ base: 'p-1', leadingIcon: 'size-3' }"
                          @click="openDeptModal(dept)"
                        />
                        <UButton
                          size="xs"
                          color="error"
                          variant="ghost"
                          icon="i-lucide-trash-2"
                          :ui="{ base: 'p-1', leadingIcon: 'size-3' }"
                          :disabled="hasChildrenDept(dept.id)"
                          @click="removeDepartment(dept)"
                        />
                      </span>
                    </span>
                  </button>
                </div>
              </UContextMenu>
            </nav>
          </ProScrollArea>

          <div
            v-if="selectedDepartment"
            class="shrink-0 p-2"
          >
            <div class="space-y-2.5 rounded-lg border border-default bg-default p-3 text-xs">
              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-1.5">
                  <UTooltip :text="selectedDepartment.status === 'active' ? text('已启用', 'Active') : text('已停用', 'Inactive')">
                    <span
                      class="size-1.5 shrink-0 rounded-full"
                      :class="selectedDepartment.status === 'active' ? 'bg-success' : 'bg-muted'"
                    />
                  </UTooltip>
                  <span class="truncate font-semibold text-highlighted">{{ selectedDepartment.name }}</span>
                  <span class="shrink-0 rounded bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] leading-none text-dimmed">{{ selectedDepartment.code }}</span>
                </div>
                <UTooltip
                  v-if="canManageDepts"
                  :text="text('编辑部门', 'Edit department')"
                >
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-pencil"
                    :ui="{ base: 'p-1', leadingIcon: 'size-3' }"
                    @click="openDeptModal(selectedDepartment)"
                  />
                </UTooltip>
              </div>

              <p
                v-if="selectedDepartment.description"
                class="line-clamp-2 text-[11px] leading-relaxed text-muted"
              >
                {{ selectedDepartment.description }}
              </p>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-toned">
                <UTooltip :text="text('负责人', 'Owner')">
                  <span class="inline-flex min-w-0 items-center gap-1">
                    <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 text-dimmed" />
                    <span class="truncate">{{ selectedDepartment.owner }}</span>
                  </span>
                </UTooltip>
                <UTooltip :text="text('成员人数', 'Members')">
                  <span class="inline-flex shrink-0 items-center gap-1 tabular-nums">
                    <UIcon name="i-lucide-users" class="size-3.5 shrink-0 text-dimmed" />
                    <span>{{ deptMemberCount(selectedDepartment.id) }}</span>
                  </span>
                </UTooltip>
              </div>

              <div class="flex items-center justify-between gap-2 border-t border-default/60 pt-2">
                <div class="flex min-w-0 flex-wrap items-center gap-1">
                  <UIcon name="i-lucide-shield" class="size-3.5 shrink-0 text-dimmed" />
                  <UBadge
                    v-for="role in selectedDeptSharedRoles"
                    :key="role.roleId"
                    :label="role.includeChildren ? `${role.name} · ${text('含子级', 'Sub')}` : role.name"
                    color="neutral"
                    variant="subtle"
                    size="xs"
                  />
                  <span
                    v-if="!selectedDeptSharedRoles.length"
                    class="text-[11px] text-dimmed"
                  >
                    {{ text('未配置共享角色', 'No shared roles') }}
                  </span>
                </div>
                <UTooltip
                  v-if="canManageAccess"
                  :text="text('配置部门共享角色', 'Manage shared roles')"
                >
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-arrow-up-right"
                    :to="`/examples/manage/grants?department=${selectedDepartment.id}`"
                    :ui="{ base: 'p-1', leadingIcon: 'size-3.5' }"
                    @click="() => { if (inDrawer) deptDrawerOpen = false }"
                  />
                </UTooltip>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </DefineOrgTree>

    <div class="hidden min-h-0 flex-1 lg:flex">
      <USplitter
        id="org-members-splitter"
        ref="orgSplitter"
        :items="splitItems"
        :disabled="!splitterActive"
        :hit-area-margins="{ fine: 12, coarse: 20 }"
        class="size-full min-h-0 flex-1"
        :ui="{
          panel: 'min-w-0 min-h-0 flex flex-col overflow-hidden',
          handle: 'w-0 z-30 outline-none focus-visible:outline-none after:absolute after:top-(--ui-header-height) after:bottom-0 after:-start-px after:w-px after:bg-accented after:opacity-0 hover:after:opacity-100 data-[state=drag]:after:opacity-100'
        }"
      >
        <template #resize-handle>
          <span
            class="absolute inset-y-0 -start-2 w-4 cursor-col-resize"
            :title="text('拖拽调整宽度，双击恢复默认', 'Drag to resize. Double-click to reset.')"
            @dblclick="resetOrgWidth"
          />
        </template>
        <template #tree>
          <ReuseOrgTree />
        </template>

        <template #members>
          <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
            <ProResourceTable
              ref="desktopUserTable"
              :key="`org-members:${demoUser}:${demoRole}`"
              :source="usersSource"
              :columns="userColumns"
              :settings-key="`org-members:${demoUser}:${demoRole}`"
              :search-fields="['nickname', 'username', 'email']"
              :row-menu-items="userRowMenu"
              :display-fn-in-delete-modal="row => String(row.nickname || row.username || row.id)"
              :read-only="!canEditUsers"
              expandable
              row-dblclick-action="edit"
              fill
              @create="openUserModal()"
              @edit="openUserModal($event)"
              @detail="openUserModal($event, true)"
            >
              <template #toolbar-start>
                <h2 class="truncate text-sm font-semibold text-highlighted">
                  {{ selectedDepartment ? selectedDepartment.name : text('全部成员', 'All members') }}
                </h2>
              </template>
              <template #department-cell="{ row }">
                <span class="text-xs text-toned">{{ departmentName(row.original) }}</span>
              </template>
              <template #status-cell="{ row }">
                <ProTableCellBadge
                  :label="row.original.status === 'active' ? text('正常', 'Active') : row.original.status === 'pending' ? text('待激活', 'Pending') : text('停用', 'Inactive')"
                  :color="row.original.status === 'active' ? 'success' : row.original.status === 'pending' ? 'warning' : 'neutral'"
                />
              </template>
              <template #expanded="{ row }">
                <DashboardResourceExpansion
                  :row="row.original as DemoRow"
                  :config="adminResources.users!"
                  :value-label="userValueLabel"
                />
              </template>
            </ProResourceTable>
          </div>
        </template>
      </USplitter>
    </div>

    <div class="flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
      <ProResourceTable
        ref="mobileUserTable"
        :key="`org-members-mobile:${demoUser}:${demoRole}`"
        :source="usersSource"
        :columns="userColumns"
        :settings-key="`org-members:${demoUser}:${demoRole}`"
        :search-fields="['nickname', 'username', 'email']"
        :row-menu-items="userRowMenu"
        :display-fn-in-delete-modal="row => String(row.nickname || row.username || row.id)"
        :read-only="!canEditUsers"
        expandable
        row-dblclick-action="edit"
        fill
        @create="openUserModal()"
        @edit="openUserModal($event)"
        @detail="openUserModal($event, true)"
      >
        <template #toolbar-start>
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-building-2"
            trailing-icon="i-lucide-chevron-down"
            :label="selectedDepartment ? selectedDepartment.name : text('全部成员', 'All members')"
            @click="deptDrawerOpen = true"
          />
        </template>
        <template #department-cell="{ row }">
          <span class="text-xs text-toned">{{ departmentName(row.original) }}</span>
        </template>
        <template #status-cell="{ row }">
          <ProTableCellBadge
            :label="row.original.status === 'active' ? text('正常', 'Active') : row.original.status === 'pending' ? text('待激活', 'Pending') : text('停用', 'Inactive')"
            :color="row.original.status === 'active' ? 'success' : row.original.status === 'pending' ? 'warning' : 'neutral'"
          />
        </template>
        <template #expanded="{ row }">
          <DashboardResourceExpansion
            :row="row.original as DemoRow"
            :config="adminResources.users!"
            :value-label="userValueLabel"
          />
        </template>
      </ProResourceTable>
    </div>

    <UDrawer
      v-model:open="deptDrawerOpen"
      direction="bottom"
      :title="text('组织架构', 'Departments')"
      :ui="{ content: 'max-h-[82dvh]', body: 'p-0 flex flex-col min-h-0 overflow-hidden' }"
    >
      <template #body>
        <ReuseOrgTree :in-drawer="true" />
      </template>
    </UDrawer>

    <UModal
      v-model:open="deptModalOpen"
      :title="editingDept ? text('编辑部门', 'Edit department') : text('新建部门', 'Create department')"
    >
      <template #body>
        <div class="space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('部门名称', 'Department name')">
              <UInput v-model="deptDraft.name" class="w-full" />
            </UFormField>
            <UFormField :label="text('部门编码', 'Department code')">
              <UInput
                v-model="deptDraft.code"
                class="w-full"
                :placeholder="text('例如：ENG-PLAT', 'e.g. ENG-PLAT')"
              />
            </UFormField>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('上级部门', 'Parent department')">
              <ProTreeSelect
                v-model="deptDraft.parentId"
                :items="departments"
                value-key="id"
                label-key="name"
                parent-key="parentId"
                :disabled-values="disabledParentIds"
                :placeholder="text('无（作为顶级部门）', 'None (top-level)')"
              />
            </UFormField>
            <UFormField :label="text('部门负责人', 'Department leader')">
              <ProAsyncSelect
                v-model="leaderSelectValue"
                :source="rawUsers"
                label-field="nickname"
                value-field="id"
                :search-fields="['nickname', 'username']"
                :label-render-fn="(u: Record<string, any>) => `${u.nickname} (${u.username})`"
                :placeholder="text('选择负责人', 'Select leader')"
                :after-select="onLeaderSelect"
              />
            </UFormField>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('排序', 'Sort')">
              <UInput
                v-model.number="deptDraft.sort"
                type="number"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="text('状态', 'Status')">
              <div class="grid grid-cols-2 gap-1.5 rounded-md border border-default p-1">
                <UButton
                  size="xs"
                  :color="deptDraft.status === 'active' ? 'success' : 'neutral'"
                  :variant="deptDraft.status === 'active' ? 'solid' : 'ghost'"
                  icon="i-lucide-check-circle-2"
                  :label="text('启用', 'Active')"
                  class="justify-center"
                  @click="deptDraft.status = 'active'"
                />
                <UButton
                  size="xs"
                  :color="deptDraft.status === 'inactive' ? 'error' : 'neutral'"
                  :variant="deptDraft.status === 'inactive' ? 'solid' : 'ghost'"
                  icon="i-lucide-ban"
                  :label="text('停用', 'Inactive')"
                  class="justify-center"
                  @click="deptDraft.status = 'inactive'"
                />
              </div>
            </UFormField>
          </div>
          <UFormField :label="text('部门职责', 'Description')">
            <UTextarea
              v-model="deptDraft.description"
              :rows="3"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="outline"
            @click="deptModalOpen = false"
          >
            {{ text('取消', 'Cancel') }}
          </UButton>
          <UButton
            :loading="deptBusy"
            :disabled="!deptDraft.name.trim()"
            @click="saveDepartment"
          >
            {{ editingDept ? text('保存', 'Save') : text('创建', 'Create') }}
          </UButton>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="userModalOpen"
      :title="userReadOnly ? text('成员详情', 'Member details') : (editingUser ? text('编辑成员', 'Edit member') : text('新建成员', 'Create member'))"
    >
      <template #body>
        <div class="space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('姓名', 'Name')" required>
              <UInput
                v-model="userDraft.nickname"
                :disabled="userReadOnly"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="text('账号', 'Username')" required>
              <UInput
                v-model="userDraft.username"
                :disabled="userReadOnly"
                class="w-full"
              />
            </UFormField>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField :label="text('邮箱', 'Email')" required>
              <UInput
                v-model="userDraft.email"
                type="email"
                :disabled="userReadOnly"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="text('所属部门', 'Department')">
              <ProTreeSelect
                v-model="userDraft.departmentId"
                :items="departments"
                value-key="id"
                label-key="name"
                parent-key="parentId"
                :disabled="userReadOnly"
                :placeholder="text('选择所属部门', 'Select department')"
              />
            </UFormField>
          </div>
          <UFormField :label="text('状态', 'Status')">
            <div class="grid grid-cols-3 gap-1.5 rounded-md border border-default p-1">
              <UButton
                size="xs"
                :disabled="userReadOnly"
                :color="userDraft.status === 'active' ? 'success' : 'neutral'"
                :variant="userDraft.status === 'active' ? 'solid' : 'ghost'"
                icon="i-lucide-check-circle-2"
                :label="text('正常', 'Active')"
                class="justify-center"
                @click="userDraft.status = 'active'"
              />
              <UButton
                size="xs"
                :disabled="userReadOnly"
                :color="userDraft.status === 'pending' ? 'warning' : 'neutral'"
                :variant="userDraft.status === 'pending' ? 'solid' : 'ghost'"
                icon="i-lucide-clock"
                :label="text('待激活', 'Pending')"
                class="justify-center"
                @click="userDraft.status = 'pending'"
              />
              <UButton
                size="xs"
                :disabled="userReadOnly"
                :color="userDraft.status === 'inactive' ? 'error' : 'neutral'"
                :variant="userDraft.status === 'inactive' ? 'solid' : 'ghost'"
                icon="i-lucide-ban"
                :label="text('停用', 'Inactive')"
                class="justify-center"
                @click="userDraft.status = 'inactive'"
              />
            </div>
          </UFormField>
          <UFormField :label="text('备注', 'Notes')">
            <UTextarea
              v-model="userDraft.description"
              :rows="3"
              :disabled="userReadOnly"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <template v-if="userReadOnly">
            <UButton
              color="neutral"
              variant="outline"
              @click="userModalOpen = false"
            >
              {{ text('关闭', 'Close') }}
            </UButton>
            <UButton
              v-if="canEditUsers"
              icon="i-lucide-pencil"
              @click="userReadOnly = false"
            >
              {{ text('编辑', 'Edit') }}
            </UButton>
          </template>
          <template v-else>
            <UButton
              color="neutral"
              variant="outline"
              @click="userModalOpen = false"
            >
              {{ text('取消', 'Cancel') }}
            </UButton>
            <UButton
              :loading="userBusy"
              :disabled="!userDraft.nickname.trim() || !userDraft.username.trim() || !userDraft.email.trim()"
              @click="saveUser"
            >
              {{ editingUser ? text('保存', 'Save') : text('创建', 'Create') }}
            </UButton>
          </template>
        </div>
      </template>
    </UModal>
  </div>
</template>
