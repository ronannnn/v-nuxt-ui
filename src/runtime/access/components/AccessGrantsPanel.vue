<script setup lang="ts">
import { defineShortcuts } from '@nuxt/ui/composables/defineShortcuts'
import { computed, nextTick, onActivated, onDeactivated, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { createReusableTemplate, refDebounced } from '@vueuse/core'
import type { NavigationMenuItem, SplitterItem } from '@nuxt/ui'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import ProScrollArea from '#v/components/common/ScrollArea.vue'
import ProPageToolbar from '#v/components/layout/PageToolbar.vue'
import ProResourceList from '#v/components/table/ResourceList.vue'
import { useApp } from '#v/composables/useApp'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import type { Filter, QueryRequest, ResourcePermission, Sort } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import { filterAccessTree, makeField, makeMetadata, toggleIdInList } from '../catalogHelpers'
import { accessPolicyDotClass } from '../policyColor'
import type {
  AccessCapabilities,
  AccessContext,
  AccessDepartment,
  AccessPaginatedResult,
  AccessPolicy,
  AccessPolicyBinding,
  AccessPreview,
  AccessPreviewTargetType,
  AccessRuleLayer,
  AccessSubjectAccessDetail,
  AccessSubjectPolicyDetail,
  AccessSubjectQueryItem,
  AccessSubjectType
} from '../engine'
import AccessPermissionPreview from './AccessPermissionPreview.vue'

interface DeptTreeNode extends AccessDepartment {
  children: DeptTreeNode[]
  depth: number
}

type GrantTab = 'role' | 'department' | 'member'

const grantSplitItems: SplitterItem[] = [
  { id: 'access-subjects', slot: 'subjects', defaultSize: 20, minSize: 16, maxSize: 30 },
  { id: 'access-policies', slot: 'policies', defaultSize: 32, minSize: 24, maxSize: 46 },
  { id: 'access-preview', slot: 'preview', defaultSize: 48, minSize: 36 }
]

interface AccessSubjectPolicyRow {
  id: number
  name: string
  code: string
  description: string
  enabled: boolean
  bindingStatus: 'direct' | 'inherited' | 'unbound'
  sourceChannel: 'direct' | 'role' | 'department' | 'unbound'
  ruleCount: number
  summaryTags: { label: string, color: 'neutral' | 'error' | 'info' }[]
  policy: AccessPolicy
  entry?: AccessSubjectPolicyDetail
}

const props = defineProps<{
  context: AccessContext
  capabilities: AccessCapabilities
  canManageRoles: boolean
  busy: boolean
  grantVersion: number
  actionLabel: (action: string) => string
  subjectName: (p: Pick<AccessPolicyBinding, 'subjectType' | 'subjectId'>) => string
  querySubjects: (params: {
    subjectType: AccessSubjectType
    q?: string
    departmentId?: number
    filter?: Filter
    sort?: Sort[]
    page?: number
    pageSize?: number
  }) => Promise<AccessPaginatedResult<AccessSubjectQueryItem>>
  queryPolicies: (params: { q?: string, status?: 'all' | 'enabled' | 'disabled', excludeIds?: number[], page?: number, pageSize?: number }) => Promise<AccessPaginatedResult<AccessPolicy>>
  fetchSubjectAccess: (subjectType: AccessSubjectType, subjectId: number) => Promise<AccessSubjectAccessDetail>
  fetchPreview: (targetType: AccessPreviewTargetType, targetId: number, resource: string) => Promise<AccessPreview>
}>()

const emit = defineEmits<{
  openRoleModal: [role?: { id: number, name: string, status: string, description?: string }]
  deleteRole: [roleId: number]
  editPolicy: [policy: AccessPolicy]
  previewPolicy: [policy: AccessPolicy]
  toggleSubjectPolicy: [payload: { subjectType: AccessSubjectType, subjectId: number, policyId: number, includeChildren?: boolean }]
  setDepartmentPolicyIncludeChildren: [payload: { binding: AccessPolicyBinding, includeChildren: boolean }]
  toggleUserRole: [payload: { userId: number, roleId: number, checked: boolean }]
  setDepartmentRoles: [payload: { departmentId: number, roles: { roleId: number, includeChildren: boolean }[] }]
  createPolicyForSubject: [preset: { subjectType: AccessSubjectType, subjectId: number, includeChildren?: boolean }]
  openException: [preset: { subjectType: AccessSubjectType, subjectId: number, resourceType?: AccessRuleLayer }]
}>()

const activeTab = defineModel<GrantTab>('activeTab', { required: true })
const selectedRoleId = defineModel<number>('selectedRoleId', { required: true })
const selectedDepartmentId = defineModel<number>('selectedDepartmentId', { required: true })
const selectedUserId = defineModel<number>('selectedUserId', { required: true })

interface DeptTreeMeta {
  directMembers: number
  subtreeMembers: number
  directPolicyCount: number
  directRoleCount: number
  directTotal: number
  broadcastsSubtree: boolean
  inheritedCount: number
}

const railRowBaseClass = 'group relative flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-primary'
const railRowActiveClass = 'bg-muted/85 text-highlighted dark:bg-white/[0.09]'
const railRowIdleClass = 'text-toned hover:bg-muted/45 hover:text-highlighted dark:hover:bg-white/[0.04]'

const memberAvatarTones = [
  'bg-sky-500/[0.11] text-sky-700 dark:bg-sky-400/[0.14] dark:text-sky-300',
  'bg-violet-500/[0.11] text-violet-700 dark:bg-violet-400/[0.14] dark:text-violet-300',
  'bg-emerald-500/[0.11] text-emerald-700 dark:bg-emerald-400/[0.14] dark:text-emerald-300',
  'bg-amber-500/[0.12] text-amber-700 dark:bg-amber-400/[0.14] dark:text-amber-300',
  'bg-rose-500/[0.11] text-rose-700 dark:bg-rose-400/[0.14] dark:text-rose-300',
  'bg-slate-500/[0.12] text-slate-700 dark:bg-slate-400/[0.15] dark:text-slate-300'
] as const

function memberAvatarClass(id: number): string {
  return memberAvatarTones[Math.abs(id) % memberAvatarTones.length]!
}

const cardBaseClass = 'group min-h-11 rounded-lg border px-3 py-2 transition-[background-color,border-color,color] duration-200 ease-out'
const cardSelectedClass = 'border-primary/35 bg-primary/[0.035] text-highlighted'
const cardInheritedClass = 'border-default/80 bg-muted/25 text-highlighted'
const cardIdleClass = 'border-default/60 bg-default text-muted'

const { text } = useLibraryLocale()

const grantsSplitter = useTemplateRef<{ panelsRef: Array<{ resize: (size: number) => void }> }>('grantsSplitter')
const subjectListRef = useTemplateRef<{ refresh: (reload?: boolean) => Promise<void> }>('subjectListRef')
const policyListRef = useTemplateRef<{ refresh: (reload?: boolean) => Promise<void> }>('policyListRef')
const splitterActive = ref(true)

onActivated(() => {
  splitterActive.value = true
})

onDeactivated(() => {
  splitterActive.value = false
})

function resetGrantSplit() {
  grantsSplitter.value?.panelsRef[0]?.resize(20)
  grantsSplitter.value?.panelsRef[1]?.resize(32)
  grantsSplitter.value?.panelsRef[2]?.resize(48)
}

const subjectDetail = shallowRef<AccessSubjectAccessDetail>()
const detailLoading = ref(false)
const detailError = ref('')
let detailGen = 0

const addRoleSearch = ref('')
const debouncedAddRoleSearch = refDebounced(addRoleSearch, 200)
const addRoleOptions = ref<AccessSubjectQueryItem[]>([])
const loadingAddRoles = ref(false)
const selectedAddRoleId = ref<number | undefined>(undefined)

const currentSubjectType = computed<AccessSubjectType>(() =>
  activeTab.value === 'member' ? 'user' : activeTab.value
)

const activeSubjectId = computed<number | undefined>({
  get: () => {
    if (activeTab.value === 'role') return selectedRoleId.value
    if (activeTab.value === 'department') return selectedDepartmentId.value
    return selectedUserId.value
  },
  set: (val) => {
    if (val == null) return
    const id = Number(val)
    if (activeTab.value === 'role') selectedRoleId.value = id
    else if (activeTab.value === 'department') selectedDepartmentId.value = id
    else selectedUserId.value = id
  }
})

const subjectNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: text('按角色授权', 'By role'),
    icon: 'i-lucide-shield',
    active: activeTab.value === 'role',
    onSelect: () => {
      activeTab.value = 'role'
    }
  },
  {
    label: text('按部门授权', 'By department'),
    icon: 'i-lucide-building-2',
    active: activeTab.value === 'department',
    onSelect: () => {
      activeTab.value = 'department'
    }
  },
  {
    label: text('按成员授权', 'By member'),
    icon: 'i-lucide-user',
    active: activeTab.value === 'member',
    onSelect: () => {
      activeTab.value = 'member'
    }
  }
])

const deptTreeSearch = ref('')
const deptTreeSearchInput = useTemplateRef<HTMLInputElement>('deptTreeSearchInput')
const subjectSearch = ref('')
const debouncedSubjectSearch = refDebounced(subjectSearch, 180)
const subjectSearchInput = useTemplateRef<HTMLInputElement>('subjectSearchInput')
const subjectTotal = ref(0)
const deptOnlyGranted = ref(false)
const expandedDeptIds = ref<number[]>([])
const hoveredPolicyId = ref<number | null>(null)
const selectedPreviewPolicyId = ref<number | null>(null)

const deptTree = computed<DeptTreeNode[]>(() => {
  const map = new Map<number, DeptTreeNode>()
  for (const d of props.context.departments) {
    map.set(d.id, { ...d, children: [], depth: 0 })
  }
  const roots: DeptTreeNode[] = []
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  const sortNodes = (list: DeptTreeNode[]) => {
    list.sort((a, b) => (a.sort - b.sort) || (a.id - b.id))
    for (const n of list) sortNodes(n.children)
  }
  sortNodes(roots)
  const assignDepth = (list: DeptTreeNode[], depth: number) => {
    for (const n of list) {
      n.depth = depth
      assignDepth(n.children, depth + 1)
    }
  }
  assignDepth(roots, 0)
  return roots
})

const expandableDeptIds = computed(() => {
  const ids: number[] = []
  const walk = (nodes: DeptTreeNode[]) => {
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

watch(() => props.context.departments, () => {
  if (!expandedDeptIds.value.length && expandableDeptIds.value.length) {
    expandedDeptIds.value = [...expandableDeptIds.value]
  }
}, { immediate: true })

const visibleDeptNodes = computed(() => {
  const q = deptTreeSearch.value.trim().toLowerCase()
  const onlyGranted = deptOnlyGranted.value
  const source = (q || onlyGranted)
    ? filterAccessTree(deptTree.value, (n) => {
        const matchesQuery = !q || n.name.toLowerCase().includes(q) || n.code.toLowerCase().includes(q)
        if (!matchesQuery) return false
        if (!onlyGranted) return true
        const meta = deptMetaMap.value.get(n.id)
        return Boolean(meta && (meta.directTotal > 0 || meta.inheritedCount > 0))
      })
    : deptTree.value
  const out: DeptTreeNode[] = []
  const walk = (nodes: DeptTreeNode[]) => {
    for (const n of nodes) {
      out.push(n)
      if (n.children.length && (q || onlyGranted || expandedDeptIds.value.includes(n.id))) {
        walk(n.children)
      }
    }
  }
  walk(source)
  return out
})

const allDeptsExpanded = computed(() =>
  expandableDeptIds.value.length > 0
  && expandableDeptIds.value.every(id => expandedDeptIds.value.includes(id))
)

function toggleExpandAllDepts() {
  expandedDeptIds.value = allDeptsExpanded.value ? [] : [...expandableDeptIds.value]
}

const toggleDeptExpand = (id: number) => toggleIdInList(expandedDeptIds, id)

watch([activeTab, () => activeSubjectId], () => {
  hoveredPolicyId.value = null
  selectedPreviewPolicyId.value = null
})

const memberCountByDept = computed(() => {
  const counts = new Map<number, number>()
  for (const u of props.context.users) {
    if (u.departmentId) counts.set(u.departmentId, (counts.get(u.departmentId) ?? 0) + 1)
  }
  return counts
})

const deptMetaMap = computed(() => {
  const bindingsByDept = new Map<number, AccessPolicyBinding[]>()
  for (const b of props.context.bindings) {
    if (b.subjectType === 'department' && b.enabled) {
      const list = bindingsByDept.get(b.subjectId) ?? []
      list.push(b)
      bindingsByDept.set(b.subjectId, list)
    }
  }
  const rolesByDept = new Map<number, typeof props.context.departmentRoles>()
  for (const dr of props.context.departmentRoles) {
    const list = rolesByDept.get(dr.departmentId) ?? []
    list.push(dr)
    rolesByDept.set(dr.departmentId, list)
  }

  const meta = new Map<number, DeptTreeMeta>()

  const walk = (
    nodes: DeptTreeNode[],
    inheritedPolicies: number,
    inheritedRoles: number
  ): number => {
    let branchTotalMembers = 0
    for (const node of nodes) {
      const directBindings = bindingsByDept.get(node.id) ?? []
      const directRoles = rolesByDept.get(node.id) ?? []
      const cascadePolicies = directBindings.filter(b => b.includeChildren).length
      const cascadeRoles = directRoles.filter(r => r.includeChildren).length

      const childMembers = walk(
        node.children,
        inheritedPolicies + cascadePolicies,
        inheritedRoles + cascadeRoles
      )
      const directMembers = memberCountByDept.value.get(node.id) ?? 0
      const subtreeMembers = directMembers + childMembers
      branchTotalMembers += subtreeMembers

      meta.set(node.id, {
        directMembers,
        subtreeMembers,
        directPolicyCount: directBindings.length,
        directRoleCount: directRoles.length,
        directTotal: directBindings.length + directRoles.length,
        broadcastsSubtree: cascadePolicies > 0 || cascadeRoles > 0,
        inheritedCount: inheritedPolicies + inheritedRoles
      })
    }
    return branchTotalMembers
  }

  walk(deptTree.value, 0, 0)
  return meta
})

function directGrantTooltip(m: DeptTreeMeta): string {
  const parts: string[] = []
  if (m.directRoleCount) parts.push(text(`${m.directRoleCount} 个共享角色`, `${m.directRoleCount} role(s)`))
  if (m.directPolicyCount) parts.push(text(`${m.directPolicyCount} 条直授策略`, `${m.directPolicyCount} policy(ies)`))
  const suffix = m.broadcastsSubtree ? text('（含下发子部门）', ' (cascades)') : ''
  return `${text('直接授权', 'Direct')}: ${parts.join(' · ')}${suffix}`
}

function splitDeptHighlight(value: string): Array<{ text: string, match: boolean }> {
  const q = deptTreeSearch.value.trim()
  if (!q || !value) return [{ text: value, match: false }]
  const lower = value.toLowerCase()
  const needle = q.toLowerCase()
  const out: Array<{ text: string, match: boolean }> = []
  let cursor = 0
  let idx = lower.indexOf(needle, cursor)
  while (idx !== -1) {
    if (idx > cursor) out.push({ text: value.slice(cursor, idx), match: false })
    out.push({ text: value.slice(idx, idx + q.length), match: true })
    cursor = idx + q.length
    idx = lower.indexOf(needle, cursor)
  }
  if (cursor < value.length) out.push({ text: value.slice(cursor), match: false })
  return out
}

const assignedRoleTotal = computed(() =>
  (activeDetail.value?.directRoles?.length ?? 0) + (activeDetail.value?.inheritedRoles?.length ?? 0)
)

const subjectSearchFields = computed(() => {
  if (activeTab.value === 'role') return ['label']
  if (activeTab.value === 'department') return ['label', 'code']
  return ['label', 'subtitle']
})

const subjectFieldLabels = computed<Record<string, string>>(() => ({
  label: activeTab.value === 'role' ? text('角色名称', 'Role') : activeTab.value === 'department' ? text('部门名称', 'Department') : text('成员姓名', 'Name'),
  subtitle: text('账号', 'Username'),
  code: text('部门编码', 'Code'),
  owner: text('负责人', 'Owner'),
  status: text('状态', 'Status'),
  departmentId: text('所属部门', 'Department'),
  memberCount: text('成员数', 'Members')
}))

const subjectFilterChoices = computed(() => ({
  status: [
    { label: text('启用 / 在职', 'Active'), value: 'active' },
    { label: text('停用', 'Inactive'), value: 'inactive' }
  ],
  departmentId: props.context.departments.map(d => ({ label: d.name, value: d.id }))
}))

const subjectListTitle = computed(() => {
  if (activeTab.value === 'role') return text('角色列表', 'Roles')
  if (activeTab.value === 'department') return text('部门列表', 'Departments')
  return text('成员列表', 'Members')
})

const activeTargetLabel = computed(() => {
  if (!activeDetail.value) return ''
  if (activeTab.value === 'role') return activeDetail.value.role?.name ?? ''
  if (activeTab.value === 'department') return activeDetail.value.department?.name ?? ''
  return activeDetail.value.user?.nickname ?? ''
})

const memberDeptInfo = computed(() => {
  const user = activeDetail.value?.user
  if (!user?.departmentId) return null
  const dept = props.context.departments.find(d => d.id === user.departmentId)
  return {
    id: user.departmentId,
    name: dept?.name || user.department || `#${user.departmentId}`,
    breadcrumb: user.breadcrumb || ''
  }
})

const emptyPermission: ResourcePermission = {
  resource: 'subjects',
  controlled: false,
  rowControlled: false,
  actions: { view: true },
  columns: {}
}

const subjectSource = computed<QuerySource<AccessSubjectQueryItem>>(() => {
  const type = currentSubjectType.value
  return {
    query: async (req: QueryRequest) => {
      const page = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
      const pageSize = req.page?.size ?? 15
      const q = subjectSearch.value.trim()
        ? debouncedSubjectSearch.value.trim() || subjectSearch.value.trim()
        : undefined
      const res = await props.querySubjects({
        subjectType: type,
        q,
        filter: req.filter,
        sort: req.sort,
        page,
        pageSize
      })
      subjectTotal.value = res.total
      return {
        items: res.items,
        total: req.includeTotal ? res.total : undefined,
        pageInfo: { hasMore: res.hasMore, size: res.pageSize, number: res.page }
      }
    },
    metadata: async () => {
      const textOps = ['contains', 'eq', 'ne', 'starts_with']
      const statusField = makeField('status', 'string', ['eq', 'ne'])
      if (type === 'role') {
        return makeMetadata([makeField('label', 'string', textOps), statusField])
      }
      if (type === 'department') {
        return makeMetadata([
          makeField('label', 'string', textOps),
          makeField('code', 'string', textOps),
          makeField('owner', 'string', textOps),
          makeField('memberCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte']),
          statusField
        ])
      }
      return makeMetadata([
        makeField('label', 'string', textOps),
        makeField('subtitle', 'string', textOps),
        makeField('departmentId', 'integer', ['eq', 'ne', 'in']),
        statusField
      ])
    },
    permissions: async () => emptyPermission
  }
})

const activeDetail = computed(() =>
  subjectDetail.value?.subjectType === currentSubjectType.value ? subjectDetail.value : undefined
)

const canGrantActiveSubject = computed(() =>
  props.capabilities.policies.edit || Boolean(activeDetail.value?.canGrant)
)

async function loadDetail() {
  if (!activeSubjectId.value) return
  const current = ++detailGen
  detailLoading.value = true
  detailError.value = ''
  try {
    const res = await props.fetchSubjectAccess(currentSubjectType.value, activeSubjectId.value)
    if (current === detailGen) subjectDetail.value = res
  } catch (err) {
    if (current === detailGen) {
      detailError.value = err instanceof Error ? err.message : text('加载授权详情失败', 'Failed to load access details')
    }
  } finally {
    if (current === detailGen) detailLoading.value = false
  }
}

watch(currentSubjectType, () => {
  subjectDetail.value = undefined
  detailError.value = ''
})

watch([currentSubjectType, activeSubjectId, () => props.grantVersion, () => props.context], () => {
  void loadDetail()
}, { immediate: true })

watch(() => props.grantVersion, () => {
  void subjectListRef.value?.refresh()
})

watch(debouncedSubjectSearch, () => {
  if (activeTab.value !== 'department') {
    void subjectListRef.value?.refresh()
  }
})

watch(activeTab, () => {
  subjectSearch.value = ''
  subjectTotal.value = 0
  addRoleSearch.value = ''
  selectedAddRoleId.value = undefined
})

const directRoleIds = computed(() =>
  new Set((activeDetail.value?.directRoles ?? []).map(r => r.roleId))
)

async function loadAddRoles() {
  if (!props.capabilities.bindings.edit || activeTab.value === 'role') return
  loadingAddRoles.value = true
  try {
    const res = await props.querySubjects({
      subjectType: 'role',
      q: debouncedAddRoleSearch.value,
      page: 1,
      pageSize: 20
    })
    addRoleOptions.value = res.items
  } catch {
    addRoleOptions.value = []
  } finally {
    loadingAddRoles.value = false
  }
}

watch([debouncedAddRoleSearch, activeTab, () => props.capabilities.bindings.edit], () => {
  void loadAddRoles()
}, { immediate: true })

const addRoleSelectItems = computed(() =>
  addRoleOptions.value
    .filter(r => !directRoleIds.value.has(r.id) && props.context.assignableRoles.includes(r.id) && r.status === 'active')
    .map(r => ({
      label: r.label,
      value: r.id
    }))
)

function onPickAddRole(roleId: number | undefined) {
  if (!roleId || !activeSubjectId.value) return
  if (activeTab.value === 'member') {
    emit('toggleUserRole', { userId: activeSubjectId.value, roleId, checked: true })
  } else if (activeTab.value === 'department') {
    const current = (activeDetail.value?.directRoles ?? []).map(r => ({
      roleId: r.roleId,
      includeChildren: Boolean(r.includeChildren)
    }))
    if (!current.some(r => r.roleId === roleId)) {
      emit('setDepartmentRoles', {
        departmentId: activeSubjectId.value,
        roles: [...current, { roleId, includeChildren: true }]
      })
    }
  }
  void nextTick(() => {
    selectedAddRoleId.value = undefined
  })
}

function removeDepartmentRole(roleId: number) {
  if (!activeSubjectId.value) return
  const next = (activeDetail.value?.directRoles ?? [])
    .filter(r => r.roleId !== roleId)
    .map(r => ({ roleId: r.roleId, includeChildren: Boolean(r.includeChildren) }))
  emit('setDepartmentRoles', { departmentId: activeSubjectId.value, roles: next })
}

function toggleDepartmentRoleSubtree(roleId: number, includeChildren: boolean) {
  if (!activeSubjectId.value) return
  const next = (activeDetail.value?.directRoles ?? []).map(r => ({
    roleId: r.roleId,
    includeChildren: r.roleId === roleId ? includeChildren : Boolean(r.includeChildren)
  }))
  emit('setDepartmentRoles', { departmentId: activeSubjectId.value, roles: next })
}

function matchesFilter(row: Record<string, any>, filter?: Filter): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matchesFilter(row, f))
  if ('or' in filter) return filter.or.some(f => matchesFilter(row, f))
  if ('not' in filter) return !matchesFilter(row, filter.not)
  if (!('field' in filter)) return true
  const val = row[filter.field]
  const fv = 'value' in filter ? filter.value : undefined
  if (filter.op === 'eq') return val === fv
  if (filter.op === 'ne') return val !== fv
  if (filter.op === 'gt') return Number(val) > Number(fv)
  if (filter.op === 'gte') return Number(val) >= Number(fv)
  if (filter.op === 'lt') return Number(val) < Number(fv)
  if (filter.op === 'lte') return Number(val) <= Number(fv)
  if (filter.op === 'in') return Array.isArray(fv) && fv.includes(val)
  if (filter.op === 'not_in') return Array.isArray(fv) && !fv.includes(val)
  if (filter.op === 'contains') return String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'not_contains') return !String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'starts_with') return String(val ?? '').toLowerCase().startsWith(String(fv ?? '').toLowerCase())
  return true
}

const policyFieldLabels = computed<Record<string, string>>(() => ({
  name: text('策略名称', 'Policy name'),
  code: text('策略编码', 'Code'),
  bindingStatus: text('绑定状态', 'Binding'),
  sourceChannel: text('授权来源', 'Source'),
  description: text('说明', 'Description'),
  enabled: text('状态', 'Status'),
  ruleCount: text('规则数', 'Rules')
}))

const policyFilterChoices = computed(() => ({
  bindingStatus: [
    { label: text('已直绑', 'Direct'), value: 'direct' },
    { label: text('继承生效', 'Inherited'), value: 'inherited' },
    { label: text('未绑定', 'Unbound'), value: 'unbound' }
  ],
  sourceChannel: [
    { label: text('直接授权', 'Direct'), value: 'direct' },
    { label: text('来自角色', 'From role'), value: 'role' },
    { label: text('来自部门', 'From dept'), value: 'department' },
    { label: text('未绑定', 'Unbound'), value: 'unbound' }
  ],
  enabled: [
    { label: text('启用', 'Enabled'), value: true },
    { label: text('停用', 'Disabled'), value: false }
  ]
}))

const policyListSource: QuerySource<AccessSubjectPolicyRow> = {
  query: async (req) => {
    const detail = activeDetail.value
    const detailByPolicyId = new Map((detail?.policies ?? []).map(entry => [entry.policy.id, entry]))

    const rows: AccessSubjectPolicyRow[] = props.context.policies
      .map((policy) => {
        const entry = detailByPolicyId.get(policy.id)
        const bindingStatus: AccessSubjectPolicyRow['bindingStatus'] = entry?.directBinding
          ? 'direct'
          : entry
            ? 'inherited'
            : 'unbound'
        const sourceChannel: AccessSubjectPolicyRow['sourceChannel'] = entry?.directBinding
          ? 'direct'
          : (entry?.viaUserRoles?.length || entry?.viaRoles?.some(vr => !vr.viaDeptId))
              ? 'role'
              : entry
                ? 'department'
                : 'unbound'
        const tableCount = new Set([
          ...policy.rules.filter(r => r.resourceType === 'table' && r.resourceId).map(r => r.resourceId!),
          ...policy.rowRules.map(rr => rr.tableId)
        ]).size
        const menuCount = policy.rules.filter(r => r.resourceType === 'menu').length
        const hasDelegation = policy.rules.some(r => ['role', 'department', 'user'].includes(r.resourceType))
        const hasDeny = policy.rules.some(r => r.effect === 'deny')
        const summaryTags: AccessSubjectPolicyRow['summaryTags'] = []
        if (hasDeny) summaryTags.push({ label: text('拒绝覆盖', 'Deny'), color: 'error' })
        if (tableCount) summaryTags.push({ label: `${text('表', 'T')} ${tableCount}`, color: 'neutral' })
        if (menuCount && summaryTags.length < 2) summaryTags.push({ label: `${text('菜单', 'M')} ${menuCount}`, color: 'neutral' })
        if (policy.rowRules.length && summaryTags.length < 2) summaryTags.push({ label: text('行限', 'Row'), color: 'info' })
        if (hasDelegation && summaryTags.length < 2) summaryTags.push({ label: text('委派', 'Delegate'), color: 'info' })
        return {
          id: policy.id,
          name: policy.name,
          code: policy.code,
          description: policy.description,
          enabled: policy.enabled,
          bindingStatus,
          sourceChannel,
          ruleCount: policy.rules.length + policy.rowRules.length,
          summaryTags,
          policy,
          entry
        }
      })

    const list = req.filter ? rows.filter(r => matchesFilter(r, req.filter)) : [...rows]
    if (req.sort?.length) {
      list.sort((a, b) => {
        for (const s of req.sort!) {
          const av = (a as Record<string, any>)[s.field]
          const bv = (b as Record<string, any>)[s.field]
          if (av === bv) continue
          const cmp = av > bv ? 1 : -1
          return s.direction === 'desc' ? -cmp : cmp
        }
        return 0
      })
    } else {
      list.sort((a, b) => a.id - b.id)
    }
    const page = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
    const size = req.page?.size ?? 15
    const start = (page - 1) * size
    const items = list.slice(start, start + size)
    return {
      items,
      total: req.includeTotal ? list.length : undefined,
      pageInfo: { hasMore: start + items.length < list.length, size, number: page }
    }
  },
  metadata: async () => makeMetadata([
    makeField('name', 'string', ['contains', 'eq', 'ne']),
    makeField('code', 'string', ['contains', 'eq', 'ne']),
    makeField('bindingStatus', 'string', ['eq', 'ne', 'in']),
    makeField('sourceChannel', 'string', ['eq', 'ne', 'in']),
    makeField('description', 'string', ['contains'], false),
    makeField('enabled', 'boolean', ['eq']),
    makeField('ruleCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte'])
  ]),
  permissions: async () => emptyPermission
}

watch([activeDetail, () => props.context.policies], () => {
  void policyListRef.value?.refresh()
})

function onTogglePolicyCard(row: AccessSubjectPolicyRow) {
  if (!canGrantActiveSubject.value || props.busy || !activeSubjectId.value) return
  emit('toggleSubjectPolicy', {
    subjectType: currentSubjectType.value,
    subjectId: activeSubjectId.value,
    policyId: row.id,
    includeChildren: currentSubjectType.value === 'department'
  })
}

function provenanceTags(entry: AccessSubjectPolicyDetail) {
  return [
    ...(entry.viaUserRoles ?? []).map(ur => ({ key: `ur-${ur.roleId}`, icon: 'i-lucide-shield', label: `${text('直绑角色', 'Direct role')} · ${ur.roleName}` })),
    ...(entry.viaDeptRoles ?? []).map(dr => ({ key: `dr-${dr.roleId}-${dr.deptId}`, icon: 'i-lucide-building-2', label: `${dr.deptName} → ${dr.roleName}` })),
    ...(entry.viaDeptDirect ?? []).map(dd => ({ key: `dd-${dd.deptId}`, icon: 'i-lucide-building-2', label: `${dd.viaAncestor ? text('上级下发', 'Inherited') : text('所属部门', 'Dept')} · ${dd.deptName}` })),
    ...(entry.viaRoles ?? []).map(vr => ({ key: `vr-${vr.roleId}-${vr.viaDeptId ?? 0}`, icon: vr.viaDeptId ? 'i-lucide-building-2' : 'i-lucide-shield', label: vr.viaDeptName ? `${text('上级角色', 'Inherited role')} · ${vr.viaDeptName} → ${vr.roleName}` : `${text('共享角色', 'Shared role')} · ${vr.roleName}` })),
    ...(entry.viaAncestors ?? []).map(va => ({ key: `va-${va.deptId}`, icon: 'i-lucide-building-2', label: `${text('上级下发', 'Inherited')} · ${va.deptName}` }))
  ]
}

const [DefineSubjectsPane, ReuseSubjectsPane] = createReusableTemplate()
const [DefineCompactSubjectBar, ReuseCompactSubjectBar] = createReusableTemplate()
const [DefinePoliciesPane, ReusePoliciesPane] = createReusableTemplate()
const [DefinePreviewPane, ReusePreviewPane] = createReusableTemplate()

const app = useApp()
const isCompact = computed(() => app.isSidebarMobile.value)
const subjectsDrawerOpen = ref(false)
const compactPane = ref<'policies' | 'preview'>('policies')

watch(activeSubjectId, () => {
  subjectsDrawerOpen.value = false
})

defineShortcuts({
  '/': () => {
    if (activeTab.value === 'department') {
      deptTreeSearchInput.value?.focus()
    } else {
      subjectSearchInput.value?.focus()
    }
  }
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProPageToolbar :items="subjectNavItems" padded="compact" />

    <DefineSubjectsPane>
      <div
        class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default"
        :class="!isCompact && 'border-e border-default'"
      >
        <div
          v-if="activeTab === 'department'"
          class="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3">
            <div class="flex min-w-0 items-center gap-1.5">
              <span class="truncate text-sm font-semibold text-highlighted">
                {{ text('组织架构树', 'Department tree') }}
              </span>
              <span class="text-[11px] font-normal text-dimmed/80 tabular-nums">
                {{ props.context.departments.length }}
              </span>
            </div>
            <div class="flex shrink-0 items-center gap-0.5">
              <UTooltip :text="deptOnlyGranted ? text('显示全部部门', 'Show all departments') : text('仅看有授权或继承的部门', 'Show granted departments only')">
                <UButton
                  size="xs"
                  :color="deptOnlyGranted ? 'primary' : 'neutral'"
                  :variant="deptOnlyGranted ? 'soft' : 'ghost'"
                  square
                  icon="i-lucide-shield-check"
                  :aria-label="text('仅看已授权部门', 'Filter granted departments')"
                  @click="deptOnlyGranted = !deptOnlyGranted"
                />
              </UTooltip>
              <UTooltip :text="allDeptsExpanded ? text('全部收起', 'Collapse all') : text('全部展开', 'Expand all')">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  :icon="allDeptsExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
                  :aria-label="allDeptsExpanded ? text('全部收起', 'Collapse all') : text('全部展开', 'Expand all')"
                  @click="toggleExpandAllDepts"
                />
              </UTooltip>
            </div>
          </div>

          <div class="shrink-0 bg-default px-2.5 pt-2.5 pb-1.5">
            <div class="flex h-8 items-center gap-2 rounded-lg bg-muted/45 px-2.5 transition-colors focus-within:bg-muted/70 focus-within:ring-1 focus-within:ring-default dark:bg-white/[0.04] dark:focus-within:bg-white/[0.06] dark:focus-within:ring-white/[0.12]">
              <UIcon
                name="i-lucide-search"
                class="size-3.5 shrink-0 text-dimmed/80"
              />
              <input
                ref="deptTreeSearchInput"
                v-model="deptTreeSearch"
                type="text"
                class="h-full min-w-0 flex-1 bg-transparent text-xs text-highlighted outline-none placeholder:text-dimmed/80"
                :aria-label="text('搜索部门名称或编码', 'Filter departments')"
                :placeholder="text('搜索部门名称或编码...', 'Filter departments...')"
              >
              <button
                v-if="deptTreeSearch"
                type="button"
                class="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed transition-colors hover:text-highlighted"
                :aria-label="text('清空筛选', 'Clear filter')"
                @click="deptTreeSearch = ''"
              >
                <UIcon
                  name="i-lucide-x"
                  class="size-3"
                />
              </button>
              <kbd
                v-else
                class="shrink-0 rounded bg-default/80 px-1 py-0.5 font-mono text-[10px] leading-none text-dimmed/75 ring-1 ring-default/60 dark:bg-white/[0.05] dark:ring-white/[0.08]"
              >
                /
              </kbd>
            </div>
          </div>

          <ProScrollArea
            class="min-h-0 flex-1 bg-default"
            :enable-horizontal="false"
          >
            <nav
              class="space-y-0.5 px-2 pt-1 pb-3"
              :aria-label="text('部门授权树', 'Department authorization tree')"
            >
              <div
                v-for="dept in visibleDeptNodes"
                :key="dept.id"
                class="pe-2.5"
                :class="[railRowBaseClass, 'h-9 px-0', selectedDepartmentId === dept.id ? railRowActiveClass : railRowIdleClass]"
                :style="{ paddingInlineStart: `${dept.depth * 14 + 6}px` }"
              >
                <span
                  v-for="level in dept.depth"
                  :key="level"
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-y-0 w-px bg-border/45 dark:bg-white/[0.06]"
                  :style="{ insetInlineStart: `${(level - 1) * 14 + 14}px` }"
                />
                <button
                  v-if="dept.children.length && !deptTreeSearch.trim() && !deptOnlyGranted"
                  type="button"
                  class="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed/70 transition-colors hover:text-highlighted"
                  :aria-label="expandedDeptIds.includes(dept.id) ? text('收起子部门', 'Collapse children') : text('展开子部门', 'Expand children')"
                  @click.stop="toggleDeptExpand(dept.id)"
                >
                  <UIcon
                    :name="expandedDeptIds.includes(dept.id) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                    class="size-3"
                  />
                </button>
                <span
                  v-else
                  class="size-4 shrink-0"
                />
                <button
                  type="button"
                  class="flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left text-[13px] tracking-[-0.005em]"
                  @click="selectedDepartmentId = dept.id"
                >
                  <span
                    class="truncate"
                    :class="selectedDepartmentId === dept.id ? 'font-medium text-highlighted' : dept.depth === 0 ? 'font-medium text-highlighted/90' : ''"
                  >
                    <template
                      v-for="(part, idx) in splitDeptHighlight(dept.name)"
                      :key="idx"
                    >
                      <mark
                        v-if="part.match"
                        class="rounded-xs bg-warning/25 px-0.5 text-highlighted"
                      >{{ part.text }}</mark>
                      <template v-else>
                        {{ part.text }}
                      </template>
                    </template>
                  </span>
                  <span
                    v-if="deptMetaMap.get(dept.id)?.directTotal || deptMetaMap.get(dept.id)?.directMembers || deptMetaMap.get(dept.id)?.subtreeMembers"
                    class="flex shrink-0 items-center gap-1.5"
                  >
                    <UTooltip
                      v-if="deptMetaMap.get(dept.id)?.directTotal"
                      :text="directGrantTooltip(deptMetaMap.get(dept.id)!)"
                    >
                      <span class="inline-flex size-3 items-center justify-center">
                        <span class="size-1.5 rounded-full bg-primary/85" />
                      </span>
                    </UTooltip>
                    <UTooltip
                      v-if="!(deptMetaMap.get(dept.id)?.directMembers) && deptMetaMap.get(dept.id)?.subtreeMembers"
                      :text="text(`本部门 0 人 · 下属共 ${deptMetaMap.get(dept.id)?.subtreeMembers} 人`, `0 direct · ${deptMetaMap.get(dept.id)?.subtreeMembers} in subtree`)"
                    >
                      <span class="shrink-0 text-right text-[11px] text-dimmed/75 tabular-nums">
                        {{ deptMetaMap.get(dept.id)?.subtreeMembers }}
                      </span>
                    </UTooltip>
                    <span
                      v-else-if="deptMetaMap.get(dept.id)?.directMembers"
                      class="shrink-0 text-right text-[11px] text-dimmed/80 tabular-nums"
                    >
                      {{ deptMetaMap.get(dept.id)?.directMembers }}
                    </span>
                  </span>
                </button>
              </div>

              <div
                v-if="!visibleDeptNodes.length"
                class="py-8 text-center text-xs text-muted"
              >
                {{ text('无匹配部门', 'No matching departments') }}
              </div>
            </nav>
          </ProScrollArea>
        </div>

        <ProResourceList
          v-else
          ref="subjectListRef"
          v-model="activeSubjectId"
          :title="subjectListTitle"
          :source="subjectSource"
          :settings-key="`access-subjects:${activeTab}`"
          :search-fields="subjectSearchFields"
          :field-labels="subjectFieldLabels"
          :filter-choices="subjectFilterChoices"
          :default-page-size="15"
          :page-size-options="[10, 15, 30]"
          surface-class="bg-default"
          list-class="gap-0.5 px-2 pt-1 pb-3"
          hide-search
          hide-pagination-when-single-page
          icon-only-controls
          compact-pagination
          auto-select-first
          fill
        >
          <template #title>
            <div class="flex min-w-0 items-center gap-1.5">
              <span class="truncate text-sm font-semibold text-highlighted">
                {{ subjectListTitle }}
              </span>
              <span
                v-if="subjectTotal > 0"
                class="text-[11px] font-normal text-dimmed/80 tabular-nums"
              >
                {{ subjectTotal }}
              </span>
            </div>
          </template>

          <template #subheader>
            <div class="shrink-0 bg-default px-2.5 pt-2.5 pb-1.5">
              <div class="flex h-8 items-center gap-2 rounded-lg bg-muted/45 px-2.5 transition-colors focus-within:bg-muted/70 focus-within:ring-1 focus-within:ring-default dark:bg-white/[0.04] dark:focus-within:bg-white/[0.06] dark:focus-within:ring-white/[0.12]">
                <UIcon
                  name="i-lucide-search"
                  class="size-3.5 shrink-0 text-dimmed/80"
                />
                <input
                  ref="subjectSearchInput"
                  v-model="subjectSearch"
                  type="text"
                  class="h-full min-w-0 flex-1 bg-transparent text-xs text-highlighted outline-none placeholder:text-dimmed/80"
                  :aria-label="activeTab === 'role' ? text('搜索角色名称', 'Filter roles') : text('搜索成员姓名或账号', 'Filter members')"
                  :placeholder="activeTab === 'role' ? text('搜索角色名称...', 'Filter roles...') : text('搜索成员姓名或账号...', 'Filter members...')"
                >
                <button
                  v-if="subjectSearch"
                  type="button"
                  class="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed transition-colors hover:text-highlighted"
                  :aria-label="text('清空筛选', 'Clear filter')"
                  @click="subjectSearch = ''"
                >
                  <UIcon
                    name="i-lucide-x"
                    class="size-3"
                  />
                </button>
                <kbd
                  v-else
                  class="shrink-0 rounded bg-default/80 px-1 py-0.5 font-mono text-[10px] leading-none text-dimmed/75 ring-1 ring-default/60 dark:bg-white/[0.05] dark:ring-white/[0.08]"
                >
                  /
                </kbd>
              </div>
            </div>
          </template>

          <template #toolbar-actions>
            <UButton
              v-if="activeTab === 'role' && canManageRoles"
              size="xs"
              variant="ghost"
              color="primary"
              square
              icon="i-lucide-plus"
              :title="text('新建角色', 'New role')"
              :aria-label="text('新建角色', 'New role')"
              @click="emit('openRoleModal')"
            />
          </template>

          <template #card="{ item, active, select, onKeydown }">
            <div
              tabindex="0"
              :class="[
                railRowBaseClass,
                item.type === 'user' ? 'gap-2.5 py-2' : 'h-9',
                active ? railRowActiveClass : railRowIdleClass
              ]"
              @click="select"
              @keydown="onKeydown"
            >
              <template v-if="item.type === 'user'">
                <span
                  class="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08]"
                  :class="memberAvatarClass(item.id)"
                >
                  {{ item.label.slice(0, 1) }}
                </span>

                <div class="min-w-0 flex-1">
                  <div class="flex items-baseline justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-1.5">
                      <span
                        class="truncate text-[13px] leading-snug tracking-[-0.005em]"
                        :class="[
                          active ? 'font-medium text-highlighted' : 'text-highlighted/90',
                          item.status && item.status !== 'active' && 'line-through opacity-55'
                        ]"
                      >
                        {{ item.label }}
                      </span>
                      <UTooltip
                        v-if="item.canGrant === false"
                        :text="text('无该对象授权委派权', 'Read-only (outside delegation scope)')"
                      >
                        <UIcon
                          name="i-lucide-lock"
                          class="size-3 shrink-0 text-dimmed"
                        />
                      </UTooltip>
                    </div>
                    <span
                      v-if="item.description"
                      class="max-w-20 shrink-0 truncate text-[11px] text-dimmed/80"
                    >
                      {{ item.description }}
                    </span>
                  </div>
                  <span
                    v-if="item.subtitle"
                    class="block truncate font-mono text-[11px] leading-tight text-dimmed/70"
                  >
                    {{ item.subtitle }}
                  </span>
                </div>
              </template>

              <template v-else>
                <div class="flex min-w-0 flex-1 items-center gap-1.5">
                  <span
                    class="truncate text-[13px] tracking-[-0.005em]"
                    :class="[
                      active ? 'font-medium text-highlighted' : '',
                      item.status && item.status !== 'active' && 'line-through opacity-55'
                    ]"
                  >
                    {{ item.label }}
                  </span>
                  <UTooltip
                    v-if="item.canGrant === false"
                    :text="text('无该对象授权委派权', 'Read-only (outside delegation scope)')"
                  >
                    <UIcon
                      name="i-lucide-lock"
                      class="size-3 shrink-0 text-dimmed"
                    />
                  </UTooltip>
                </div>

                <div
                  v-if="Number(item.metaLabel ?? 0) > 0 || canManageRoles"
                  class="relative flex h-6 min-w-10 shrink-0 items-center justify-end"
                  @click.stop
                >
                  <span
                    v-if="Number(item.metaLabel ?? 0) > 0"
                    class="text-[11px] text-dimmed/80 tabular-nums transition-opacity duration-150"
                    :class="canManageRoles && 'group-hover:pointer-events-none group-hover:opacity-0 group-focus-within:pointer-events-none group-focus-within:opacity-0'"
                  >
                    {{ item.metaLabel }}
                  </span>

                  <div
                    v-if="canManageRoles"
                    class="pointer-events-none absolute inset-y-0 end-0 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
                  >
                    <UButton
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      square
                      icon="i-lucide-pencil"
                      :title="text('编辑角色', 'Edit role')"
                      :aria-label="text('编辑角色', 'Edit role')"
                      @click="emit('openRoleModal', { id: item.id, name: item.label, status: item.status ?? 'active', description: item.description })"
                    />
                    <UButton
                      v-if="item.id !== 1"
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      square
                      icon="i-lucide-trash-2"
                      class="transition-colors duration-150 hover:text-error"
                      :title="text('删除角色', 'Delete role')"
                      :aria-label="text('删除角色', 'Delete role')"
                      @click="emit('deleteRole', item.id)"
                    />
                  </div>
                </div>
              </template>
            </div>
          </template>
        </ProResourceList>
      </div>
    </DefineSubjectsPane>

    <DefineCompactSubjectBar>
      <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-3">
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="soft"
            square
            icon="i-lucide-panel-left"
            :aria-label="text('选择授权对象', 'Select subject')"
            @click="subjectsDrawerOpen = true"
          />
          <span class="truncate text-sm font-semibold text-highlighted">
            {{ activeTargetLabel || text('请选择授权对象', 'Select a subject') }}
          </span>
        </div>
      </div>
    </DefineCompactSubjectBar>

    <DefinePoliciesPane>
      <div
        class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default"
        :class="!isCompact && 'border-e border-default'"
      >
        <div
          v-if="detailLoading && !activeDetail"
          class="flex flex-1 items-center justify-center border-b border-default bg-default"
        >
          <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin text-muted" />
        </div>

        <div
          v-else-if="detailError && !activeDetail"
          class="flex flex-1 flex-col items-center justify-center gap-2.5 border-b border-default bg-default p-6 text-center"
          role="alert"
        >
          <UIcon name="i-lucide-circle-alert" class="size-6 text-error" />
          <p class="text-xs text-muted">
            {{ detailError }}
          </p>
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            :label="text('重试', 'Retry')"
            @click="loadDetail"
          />
        </div>

        <ProResourceList
          v-else-if="activeDetail"
          ref="policyListRef"
          :title="text('授权策略', 'Access policies')"
          :source="policyListSource"
          :settings-key="`access-subject-policies:${activeTab}`"
          :search-fields="['name', 'code', 'description']"
          :field-labels="policyFieldLabels"
          :filter-choices="policyFilterChoices"
          :selectable="false"
          :default-page-size="15"
          :page-size-options="[10, 15, 30]"
          hide-search
          icon-only-controls
          compact-pagination
          :empty-title="text('暂无匹配的权限策略', 'No matching policies')"
          :empty-description="text('可调整右上角筛选条件查看全部策略', 'Adjust filters above to view policies')"
          fill
        >
          <template #title>
            <div class="flex min-w-0 items-center gap-1.5">
              <span class="truncate text-sm font-semibold text-highlighted">
                {{ text('授权策略', 'Access policies') }}
              </span>
              <UTooltip
                v-if="!canGrantActiveSubject"
                :text="text('无该对象授权委派权（只读）', 'Read-only (outside delegation scope)')"
              >
                <UIcon name="i-lucide-lock" class="size-3.5 shrink-0 text-dimmed" />
              </UTooltip>
            </div>
          </template>

          <template #toolbar-actions>
            <UPopover
              v-if="activeTab !== 'role' && activeDetail"
              :content="{ align: 'end', sideOffset: 6 }"
            >
              <UButton
                size="xs"
                :variant="assignedRoleTotal > 0 ? 'soft' : 'ghost'"
                :color="assignedRoleTotal > 0 ? 'primary' : 'neutral'"
                icon="i-lucide-shield"
                :label="assignedRoleTotal > 0 ? text(`角色 ${assignedRoleTotal}`, `Roles ${assignedRoleTotal}`) : text('分配角色', 'Roles')"
              />
              <template #content>
                <div class="w-80 space-y-3 p-3 text-xs">
                  <div class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-highlighted">
                        {{ activeTab === 'department' ? text('部门共享角色', 'Department shared roles') : text('成员直绑角色', 'Member roles') }}
                      </span>
                      <USelectMenu
                        v-if="canGrantActiveSubject && addRoleSelectItems.length"
                        v-model="selectedAddRoleId"
                        v-model:search-term="addRoleSearch"
                        :items="addRoleSelectItems"
                        :loading="loadingAddRoles"
                        ignore-filter
                        value-key="value"
                        size="xs"
                        icon="i-lucide-plus"
                        class="w-32 shrink-0"
                        :placeholder="text('添加角色...', 'Add role...')"
                        @update:model-value="onPickAddRole"
                      />
                    </div>

                    <div
                      v-if="activeDetail.directRoles?.length"
                      class="space-y-1.5"
                    >
                      <div
                        v-for="role in activeDetail.directRoles"
                        :key="role.roleId"
                        class="flex items-center justify-between gap-1.5 rounded-md border border-default bg-default px-2 py-1"
                      >
                        <div class="inline-flex min-w-0 flex-1 items-center gap-1.5 font-medium text-highlighted">
                          <UIcon name="i-lucide-shield" class="size-3.5 shrink-0 text-primary" />
                          <span class="truncate">{{ role.roleName }}</span>
                        </div>

                        <div class="flex shrink-0 items-center gap-1">
                          <UTooltip
                            v-if="activeTab === 'department'"
                            :text="role.includeChildren ? text('已下发全部子部门，点击切换为仅本部门', 'Applied to sub-departments; click to toggle') : text('仅限本部门共享，点击下发子部门', 'Department only; click to cascade')"
                          >
                            <button
                              type="button"
                              :disabled="!canGrantActiveSubject || busy"
                              class="inline-flex h-5 cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                              :class="role.includeChildren ? 'bg-primary/10 text-primary hover:bg-primary/15' : 'text-muted hover:bg-muted/60 hover:text-highlighted'"
                              @click="toggleDepartmentRoleSubtree(role.roleId, !role.includeChildren)"
                            >
                              <UIcon
                                :name="role.includeChildren ? 'i-lucide-git-branch' : 'i-lucide-minus'"
                                class="size-3 shrink-0"
                              />
                              <span>{{ role.includeChildren ? text('含子部门', 'Sub-depts') : text('仅本部门', 'Dept only') }}</span>
                            </button>
                          </UTooltip>
                          <button
                            v-if="canGrantActiveSubject && context.assignableRoles.includes(role.roleId)"
                            type="button"
                            class="inline-flex size-5 cursor-pointer items-center justify-center rounded text-dimmed hover:bg-error/10 hover:text-error"
                            :disabled="busy"
                            :aria-label="text(`移除角色 ${role.roleName}`, `Remove ${role.roleName}`)"
                            @click="activeTab === 'member'
                              ? (activeSubjectId && emit('toggleUserRole', { userId: activeSubjectId, roleId: role.roleId, checked: false }))
                              : removeDepartmentRole(role.roleId)"
                          >
                            <UIcon name="i-lucide-x" class="size-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <p
                      v-else
                      class="text-[11px] text-dimmed"
                    >
                      {{ activeTab === 'department' ? text('暂未分配共享角色', 'No shared roles') : text('暂未分配直绑角色', 'No direct roles') }}
                    </p>
                  </div>

                  <div
                    v-if="activeDetail.inheritedRoles?.length"
                    class="space-y-1.5 border-t border-default pt-2.5"
                  >
                    <div class="font-semibold text-muted">
                      {{ activeTab === 'department' ? text('上级继承角色', 'Inherited from parent dept') : text('部门继承角色', 'Inherited via department') }}
                    </div>
                    <div class="space-y-1">
                      <div
                        v-for="ir in activeDetail.inheritedRoles"
                        :key="`${ir.sourceDeptId}-${ir.roleId}`"
                        class="flex items-center justify-between gap-1.5 rounded-md border border-dashed border-default bg-muted/20 px-2 py-1"
                      >
                        <div class="inline-flex min-w-0 flex-1 items-center gap-1.5 font-medium text-highlighted">
                          <UIcon name="i-lucide-shield" class="size-3.5 shrink-0 text-muted" />
                          <span class="truncate">{{ ir.roleName }}</span>
                        </div>
                        <span class="inline-flex shrink-0 items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 text-[11px] text-toned">
                          <UIcon name="i-lucide-building-2" class="size-3 shrink-0 text-info" />
                          <span>{{ ir.sourceDeptName }}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    v-if="activeTab === 'member' && memberDeptInfo"
                    class="space-y-1.5 border-t border-default pt-2.5"
                  >
                    <div class="font-semibold text-muted">
                      {{ text('所属部门', 'Department') }}
                    </div>
                    <div class="flex w-full items-center gap-2 rounded-md border border-default bg-muted/20 px-2.5 py-1.5 text-left">
                      <UIcon name="i-lucide-building-2" class="size-4 shrink-0 text-info" />
                      <div class="min-w-0">
                        <div class="truncate font-medium text-highlighted">
                          {{ memberDeptInfo.name }}
                        </div>
                        <div
                          v-if="memberDeptInfo.breadcrumb && memberDeptInfo.breadcrumb !== memberDeptInfo.name"
                          class="truncate text-[11px] text-dimmed"
                        >
                          {{ memberDeptInfo.breadcrumb }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </UPopover>

            <UTooltip
              v-if="(capabilities.policies.create || capabilities.policies.edit) && canGrantActiveSubject && activeSubjectId"
              :text="text('新建专属策略并自动授权给当前对象', 'Create a policy and assign to this subject')"
            >
              <UButton
                size="xs"
                variant="soft"
                color="primary"
                icon="i-lucide-plus"
                :label="text('新建策略', 'New policy')"
                @click="emit('createPolicyForSubject', { subjectType: currentSubjectType, subjectId: activeSubjectId, includeChildren: currentSubjectType === 'department' })"
              />
            </UTooltip>
          </template>

          <template #card="{ item }">
            <div
              :class="[
                cardBaseClass,
                canGrantActiveSubject && !busy && activeSubjectId && 'cursor-pointer',
                item.bindingStatus === 'direct'
                  ? cardSelectedClass
                  : item.bindingStatus === 'inherited'
                    ? cardInheritedClass
                    : cardIdleClass,
                selectedPreviewPolicyId === item.id && 'ring-1 ring-primary/50'
              ]"
              @click="onTogglePolicyCard(item)"
              @mouseenter="item.bindingStatus !== 'unbound' && (hoveredPolicyId = item.id)"
              @mouseleave="hoveredPolicyId === item.id && (hoveredPolicyId = null)"
            >
              <div class="flex min-h-6.5 items-center justify-between gap-2.5">
                <div class="flex min-w-0 flex-1 items-center gap-2.5">
                  <UTooltip
                    :text="
                      item.bindingStatus === 'direct'
                        ? text('已直接绑定，点击取消直授', 'Directly bound; click to unbind')
                        : item.bindingStatus === 'inherited'
                          ? text('已通过关联角色或上级部门间接生效，点击可追加直授', 'Effective via role or ancestor department; click to also bind directly')
                          : text('未绑定，点击直接授权', 'Not bound; click to bind directly')
                    "
                  >
                    <UIcon
                      :name="item.bindingStatus === 'unbound' ? 'i-lucide-circle' : 'i-lucide-check-circle-2'"
                      class="size-4 shrink-0 transition-colors duration-200 ease-out"
                      :class="item.bindingStatus === 'direct' ? 'text-primary' : item.bindingStatus === 'inherited' ? 'text-muted/65' : 'text-dimmed group-hover:text-muted'"
                    />
                  </UTooltip>
                  <span
                    v-if="item.bindingStatus !== 'unbound'"
                    class="size-1.5 shrink-0 rounded-full"
                    :class="accessPolicyDotClass(item.id)"
                  />
                  <span
                    class="truncate text-xs transition-colors duration-200 ease-out"
                    :class="item.bindingStatus === 'direct'
                      ? 'font-semibold text-highlighted'
                      : item.bindingStatus === 'inherited'
                        ? 'font-medium text-highlighted'
                        : 'font-normal text-toned'"
                  >{{ item.name }}</span>
                  <UBadge
                    v-if="!item.enabled"
                    :label="text('停用', 'Off')"
                    color="neutral"
                    variant="subtle"
                    size="xs"
                  />
                </div>

                <div
                  v-if="item.summaryTags.length || capabilities.preview.view || capabilities.policies.edit"
                  class="relative flex h-6 min-w-13 shrink-0 items-center justify-end"
                  @click.stop
                >
                  <div
                    v-if="item.summaryTags.length"
                    class="hidden items-center gap-1 transition-opacity duration-150 ease-out sm:flex"
                    :class="(capabilities.preview.view || capabilities.policies.edit) && 'group-hover:pointer-events-none group-hover:opacity-0 group-focus-within:pointer-events-none group-focus-within:opacity-0'"
                  >
                    <UBadge
                      v-for="tag in item.summaryTags"
                      :key="tag.label"
                      :label="tag.label"
                      :color="tag.color"
                      variant="subtle"
                      size="xs"
                    />
                  </div>

                  <div
                    v-if="capabilities.preview.view || capabilities.policies.edit"
                    class="pointer-events-none absolute inset-y-0 end-0 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 ease-out group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
                  >
                    <UButton
                      v-if="capabilities.preview.view"
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      square
                      icon="i-lucide-scan-eye"
                      :title="text('预览策略内容', 'Preview policy')"
                      :aria-label="text('预览策略内容', 'Preview policy')"
                      @click="emit('previewPolicy', item.policy)"
                    />
                    <UButton
                      v-if="capabilities.policies.edit"
                      size="xs"
                      variant="ghost"
                      color="neutral"
                      square
                      icon="i-lucide-sliders-horizontal"
                      :title="text('编辑策略内容', 'Edit policy')"
                      :aria-label="text('编辑策略内容', 'Edit policy')"
                      @click="emit('editPolicy', item.policy)"
                    />
                  </div>
                </div>
              </div>

              <div
                v-if="activeTab !== 'role' && item.entry && (item.entry.directBinding || (item.entry.viaUserRoles?.length ?? 0) + (item.entry.viaDeptRoles?.length ?? 0) + (item.entry.viaDeptDirect?.length ?? 0) + (item.entry.viaRoles?.length ?? 0) + (item.entry.viaAncestors?.length ?? 0) > 0)"
                class="mt-1.5 flex flex-wrap items-center justify-between gap-2 ps-6.5"
                @click.stop
              >
                <div class="flex min-w-0 flex-wrap items-center gap-1">
                  <span
                    v-if="item.entry.directBinding"
                    class="inline-flex h-5 items-center gap-1 rounded bg-primary/10 px-1.5 text-[11px] font-medium text-primary"
                  >
                    <UIcon name="i-lucide-check" class="size-3 shrink-0" />
                    <span>{{ activeTab === 'member' ? text('成员直授', 'Member direct') : text('部门直授', 'Dept direct') }}</span>
                  </span>
                  <span
                    v-for="tag in provenanceTags(item.entry)"
                    :key="tag.key"
                    class="inline-flex h-5 items-center gap-1 rounded bg-muted/75 px-1.5 text-[11px] font-medium text-toned"
                  >
                    <UIcon
                      v-if="tag.icon"
                      :name="tag.icon"
                      class="size-3 shrink-0 text-muted"
                    />
                    <span>{{ tag.label }}</span>
                  </span>
                </div>

                <UTooltip
                  v-if="activeTab === 'department' && item.entry.directBinding"
                  :text="item.entry.directBinding.includeChildren
                    ? text('已下发全部子部门，点击切换为仅本部门', 'Applied to sub-departments; click to restrict')
                    : text('仅作用于本部门，点击同步下发子部门', 'Current department only; click to cascade')"
                >
                  <button
                    type="button"
                    :disabled="!canGrantActiveSubject || busy"
                    class="inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    :class="item.entry.directBinding.includeChildren
                      ? 'bg-primary/10 text-primary hover:bg-primary/15'
                      : 'text-muted hover:bg-muted/70 hover:text-highlighted'"
                    @click="emit('setDepartmentPolicyIncludeChildren', { binding: item.entry.directBinding, includeChildren: !item.entry.directBinding.includeChildren })"
                  >
                    <UIcon
                      :name="item.entry.directBinding.includeChildren ? 'i-lucide-git-branch' : 'i-lucide-minus'"
                      class="size-3 shrink-0"
                    />
                    <span>{{ item.entry.directBinding.includeChildren ? text('含子部门', 'Sub-depts') : text('仅本部门', 'Dept only') }}</span>
                  </button>
                </UTooltip>
              </div>
            </div>
          </template>
        </ProResourceList>

        <div
          v-else
          class="flex flex-1 flex-col items-center justify-center gap-2 border-b border-default bg-default p-6 text-center text-xs text-muted"
        >
          <UIcon name="i-lucide-mouse-pointer-click" class="size-6 text-dimmed" />
          <span>{{ text('请选择左侧对象查看授权策略', 'Select a subject on the left to configure policies') }}</span>
        </div>
      </div>
    </DefinePoliciesPane>

    <DefinePreviewPane>
      <AccessPermissionPreview
        v-if="activeSubjectId"
        v-model:selected-policy-id="selectedPreviewPolicyId"
        :target-type="currentSubjectType"
        :target-id="activeSubjectId"
        :refresh-key="grantVersion"
        :highlighted-policy-id="hoveredPolicyId"
        :subject-detail="activeDetail"
        :context="context"
        :capabilities="capabilities"
        :action-label="actionLabel"
        :subject-name="subjectName"
        :fetch-preview="fetchPreview"
        :show-title="!isCompact"
        flush
        @edit-policy="policy => emit('editPolicy', policy)"
      />
      <div
        v-else
        class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default"
      >
        <div
          v-if="!isCompact"
          class="flex h-11 shrink-0 items-center border-b border-default bg-default px-3"
        >
          <span class="truncate text-sm font-semibold text-highlighted">
            {{ text('权限预览', 'Permission preview') }}
          </span>
        </div>
        <div class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted">
          <UIcon name="i-lucide-scan-eye" class="size-6 text-dimmed" />
          <span>{{ text('选择左侧对象查看有效权限', 'Select a subject on the left to inspect permissions') }}</span>
        </div>
      </div>
    </DefinePreviewPane>

    <template v-if="isCompact">
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
        <ReuseCompactSubjectBar />
        <div class="flex shrink-0 items-center justify-between gap-2 border-b border-default bg-default px-4 py-1.5">
          <UTabs
            v-model="compactPane"
            :items="[
              { label: text('策略绑定', 'Policies'), value: 'policies' },
              { label: text('权限预览', 'Preview'), value: 'preview' }
            ]"
            :content="false"
            color="neutral"
            size="xs"
            :ui="{
              list: 'rounded-md bg-elevated/80 p-0.5',
              indicator: 'inset-y-0.5 rounded-sm bg-default shadow-xs ring-1 ring-default/60',
              trigger: 'px-2.5 py-1 text-xs text-muted data-[state=active]:text-highlighted'
            }"
          />
        </div>
        <ReusePoliciesPane v-if="compactPane === 'policies'" />
        <ReusePreviewPane v-else />
      </div>

      <USlideover
        v-model:open="subjectsDrawerOpen"
        side="left"
        :title="text('选择授权对象', 'Select subject')"
        :ui="{ body: 'flex flex-1 flex-col overflow-hidden p-0 sm:p-0' }"
      >
        <template #body>
          <ReuseSubjectsPane />
        </template>
      </USlideover>
    </template>

    <USplitter
      v-else
      id="access-grants-split"
      ref="grantsSplitter"
      :items="grantSplitItems"
      :disabled="!splitterActive"
      :hit-area-margins="{ fine: 12, coarse: 20 }"
      class="min-h-0 flex-1"
      :ui="{
        panel: 'flex min-h-0 min-w-0 flex-col overflow-hidden',
        handle: 'w-0 z-30 outline-none focus-visible:outline-none after:absolute after:inset-y-0 after:-start-px after:w-px after:bg-accented after:opacity-0 hover:after:opacity-100 data-[state=drag]:after:opacity-100'
      }"
    >
      <template #resize-handle>
        <span
          class="absolute inset-y-0 -start-2 w-4 cursor-col-resize"
          :title="text('拖拽调整宽度，双击恢复默认', 'Drag to resize. Double-click to reset.')"
          @dblclick="resetGrantSplit"
        />
      </template>

      <template #subjects>
        <ReuseSubjectsPane />
      </template>

      <template #policies>
        <ReusePoliciesPane />
      </template>

      <template #preview>
        <ReusePreviewPane />
      </template>
    </USplitter>
  </div>
</template>
