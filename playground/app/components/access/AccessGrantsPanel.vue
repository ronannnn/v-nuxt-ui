<script setup lang="ts">
import { createReusableTemplate, refDebounced } from '@vueuse/core'
import type { NavigationMenuItem, SplitterItem } from '@nuxt/ui'
import { accessPolicyDotClass } from '../../utils/accessPolicyColor'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import ProResourceList from '#v/components/table/ResourceList.vue'
import type { Filter, QueryMetadata, QueryRequest, ResourcePermission, Sort } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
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
} from '../../../shared/access'
import AccessPermissionPreview from './AccessPermissionPreview.vue'

interface DeptTreeNode extends AccessDepartment {
  children: DeptTreeNode[]
  depth: number
}

interface ReturnContext {
  tab: GrantTab
  id: number
  typeLabel: string
  label: string
}

type GrantTab = 'role' | 'department' | 'member'
type DeptPolicyFilter = 'all' | 'effective' | 'direct' | 'inherited' | 'unbound'
type MemberPolicyFilter = 'all' | 'effective' | 'role' | 'department' | 'direct' | 'unbound'

const outerSplitItems: SplitterItem[] = [
  { id: 'access-subjects', slot: 'subjects', defaultSize: 23, minSize: 17, maxSize: 35 },
  { id: 'access-workspace', slot: 'workspace', defaultSize: 77, minSize: 65 }
]
const workspaceSplitItems: SplitterItem[] = [
  { id: 'access-policies', slot: 'policies', defaultSize: 40, minSize: 28, maxSize: 56 },
  { id: 'access-preview', slot: 'preview', defaultSize: 60, minSize: 44 }
]

interface AccessSubjectPolicyRow {
  id: number
  name: string
  code: string
  description: string
  enabled: boolean
  bindingStatus: 'direct' | 'inherited' | 'unbound'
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
  openException: [preset: { subjectType: AccessSubjectType, subjectId: number, resourceType?: AccessRuleLayer }]
  impersonate: [payload: { userId: number, resourceKey: string }]
}>()

const activeTab = defineModel<GrantTab>('activeTab', { required: true })
const selectedRoleId = defineModel<number>('selectedRoleId', { required: true })
const selectedDepartmentId = defineModel<number>('selectedDepartmentId', { required: true })
const selectedUserId = defineModel<number>('selectedUserId', { required: true })

const cardBaseClass = 'group min-h-11 rounded-lg border px-3 py-2 transition-[background-color,border-color,color] duration-200 ease-out'
const cardSelectedClass = 'border-primary/45 bg-primary/[0.06] text-highlighted'
const cardInheritedClass = 'border-info/40 bg-info/[0.05] text-highlighted'
const cardIdleClass = 'border-default/80 bg-default text-toned'

const { text } = useLibraryLocale()

const outerSplitter = useTemplateRef<{ panelsRef: Array<{ resize: (size: number) => void }> }>('outerSplitter')
const bodySplitter = useTemplateRef<{ panelsRef: Array<{ resize: (size: number) => void }> }>('bodySplitter')
const subjectListRef = useTemplateRef<{ refresh: (reload?: boolean) => Promise<void> }>('subjectListRef')
const policyListRef = useTemplateRef<{ refresh: (reload?: boolean) => Promise<void> }>('policyListRef')
const splitterActive = ref(true)

onActivated(() => {
  splitterActive.value = true
})

onDeactivated(() => {
  splitterActive.value = false
})

function resetOuterSplit() {
  outerSplitter.value?.panelsRef[0]?.resize(22)
}

function resetBodySplit() {
  bodySplitter.value?.panelsRef[0]?.resize(40)
}

const subjectDetail = shallowRef<AccessSubjectAccessDetail>()
const detailLoading = ref(false)
const detailError = ref('')
let detailGen = 0

const deptPolicyFilter = ref<DeptPolicyFilter>('all')
const memberPolicyFilter = ref<MemberPolicyFilter>('all')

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
      returnContext.value = null
      activeTab.value = 'role'
    }
  },
  {
    label: text('按部门授权', 'By department'),
    icon: 'i-lucide-building-2',
    active: activeTab.value === 'department',
    onSelect: () => {
      returnContext.value = null
      activeTab.value = 'department'
    }
  },
  {
    label: text('按成员授权', 'By member'),
    icon: 'i-lucide-user',
    active: activeTab.value === 'member',
    onSelect: () => {
      returnContext.value = null
      activeTab.value = 'member'
    }
  }
])

const returnContext = ref<ReturnContext | null>(null)
const deptTreeSearch = ref('')
const expandedDeptIds = ref<number[]>([])
const hoveredPolicyId = ref<number | null>(null)
const selectedPreviewPolicyId = ref<number | null>(null)

const deptParentMap = computed(() => {
  const map = new Map<number, number>()
  for (const d of props.context.departments) {
    if (d.parentId) map.set(d.id, d.parentId)
  }
  return map
})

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

function filterDeptTree(nodes: DeptTreeNode[], q: string): DeptTreeNode[] {
  const out: DeptTreeNode[] = []
  for (const node of nodes) {
    const selfMatch = node.name.toLowerCase().includes(q) || node.code.toLowerCase().includes(q)
    const matchedChildren = node.children.length ? filterDeptTree(node.children, q) : []
    if (selfMatch || matchedChildren.length) {
      out.push({
        ...node,
        children: matchedChildren.length ? matchedChildren : (selfMatch ? node.children : [])
      })
    }
  }
  return out
}

const visibleDeptNodes = computed(() => {
  const q = deptTreeSearch.value.trim().toLowerCase()
  const source = q ? filterDeptTree(deptTree.value, q) : deptTree.value
  const out: DeptTreeNode[] = []
  const walk = (nodes: DeptTreeNode[]) => {
    for (const n of nodes) {
      out.push(n)
      if (n.children.length && (q || expandedDeptIds.value.includes(n.id))) {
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

function toggleDeptExpand(id: number) {
  if (expandedDeptIds.value.includes(id)) {
    expandedDeptIds.value = expandedDeptIds.value.filter(x => x !== id)
  } else {
    expandedDeptIds.value = [...expandedDeptIds.value, id]
  }
}

watch([activeTab, () => activeSubjectId], () => {
  hoveredPolicyId.value = null
  selectedPreviewPolicyId.value = null
})

function expandDeptAncestors(deptId: number) {
  const toExpand = new Set(expandedDeptIds.value)
  let current = deptParentMap.value.get(deptId)
  const visited = new Set<number>()
  while (current && !visited.has(current)) {
    visited.add(current)
    toExpand.add(current)
    current = deptParentMap.value.get(current)
  }
  expandedDeptIds.value = [...toExpand]
}

const memberCountByDept = computed(() => {
  const counts = new Map<number, number>()
  for (const u of props.context.users) {
    if (u.departmentId) counts.set(u.departmentId, (counts.get(u.departmentId) ?? 0) + 1)
  }
  return counts
})

const directGrantedDeptIds = computed(() => {
  const set = new Set<number>()
  for (const b of props.context.bindings) {
    if (b.subjectType === 'department' && b.enabled) set.add(b.subjectId)
  }
  for (const dr of props.context.departmentRoles) {
    set.add(dr.departmentId)
  }
  return set
})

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

const memberSourceCounts = computed(() => {
  const policies = activeDetail.value?.policies ?? []
  let role = 0
  let department = 0
  let direct = 0
  for (const entry of policies) {
    if (entry.viaUserRoles?.length) role += 1
    if (entry.viaDeptRoles?.length || entry.viaDeptDirect?.length) department += 1
    if (entry.directBinding) direct += 1
  }
  return {
    all: props.context.policies.length,
    effective: policies.length,
    role,
    department,
    direct,
    unbound: Math.max(0, props.context.policies.length - policies.length)
  }
})

const deptSourceCounts = computed(() => {
  const policies = activeDetail.value?.policies ?? []
  let direct = 0
  let inherited = 0
  for (const entry of policies) {
    if (entry.directBinding) direct += 1
    if (entry.viaRoles?.length || entry.viaAncestors?.length) inherited += 1
  }
  return {
    all: props.context.policies.length,
    effective: policies.length,
    direct,
    inherited,
    unbound: Math.max(0, props.context.policies.length - policies.length)
  }
})

const memberFilterTabs = computed(() => [
  { value: 'all' as const, label: text('全部', 'All'), count: memberSourceCounts.value.all },
  { value: 'role' as const, label: text('来自角色', 'From roles'), count: memberSourceCounts.value.role },
  { value: 'department' as const, label: text('来自部门', 'From dept'), count: memberSourceCounts.value.department },
  { value: 'direct' as const, label: text('成员直授', 'Direct'), count: memberSourceCounts.value.direct },
  { value: 'unbound' as const, label: text('未绑定', 'Unbound'), count: memberSourceCounts.value.unbound }
])

const deptFilterTabs = computed(() => [
  { value: 'all' as const, label: text('全部', 'All'), count: deptSourceCounts.value.all },
  { value: 'direct' as const, label: text('本部门直授', 'Direct'), count: deptSourceCounts.value.direct },
  { value: 'inherited' as const, label: text('继承生效', 'Inherited'), count: deptSourceCounts.value.inherited },
  { value: 'unbound' as const, label: text('未绑定', 'Unbound'), count: deptSourceCounts.value.unbound }
])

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

const emptyPermission: ResourcePermission = {
  resource: 'subjects',
  controlled: false,
  rowControlled: false,
  actions: { view: true },
  columns: {}
}

function makeField(key: string, type: QueryMetadata['fields'][number]['type'], operators: string[], sortable = true): QueryMetadata['fields'][number] {
  return {
    key,
    type,
    nullable: false,
    operators,
    aggregates: [],
    readable: true,
    filterable: true,
    sortable,
    aggregatable: false,
    groupable: false
  }
}

function makeMetadata(fields: QueryMetadata['fields']): QueryMetadata {
  return {
    fields,
    relations: [],
    paginationModes: ['offset'],
    maxPageSize: 100
  }
}

const subjectSource = computed<QuerySource<AccessSubjectQueryItem>>(() => {
  const type = currentSubjectType.value
  return {
    query: async (req: QueryRequest) => {
      const page = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
      const pageSize = req.page?.size ?? 15
      const res = await props.querySubjects({
        subjectType: type,
        filter: req.filter,
        sort: req.sort,
        page,
        pageSize
      })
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

watch(activeTab, () => {
  addRoleSearch.value = ''
  selectedAddRoleId.value = undefined
  deptPolicyFilter.value = 'all'
  memberPolicyFilter.value = 'all'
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
  enabled: [
    { label: text('启用', 'Enabled'), value: true },
    { label: text('停用', 'Disabled'), value: false }
  ]
}))

const policyListSource: QuerySource<AccessSubjectPolicyRow> = {
  query: async (req) => {
    const detail = activeDetail.value
    const tab = activeTab.value
    const dFilter = deptPolicyFilter.value
    const mFilter = memberPolicyFilter.value
    const detailByPolicyId = new Map((detail?.policies ?? []).map(entry => [entry.policy.id, entry]))

    const rows: AccessSubjectPolicyRow[] = props.context.policies
      .map((policy) => {
        const entry = detailByPolicyId.get(policy.id)
        const bindingStatus: AccessSubjectPolicyRow['bindingStatus'] = entry?.directBinding
          ? 'direct'
          : entry
            ? 'inherited'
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
          ruleCount: policy.rules.length + policy.rowRules.length,
          summaryTags,
          policy,
          entry
        }
      })
      .filter((row) => {
        if (tab === 'department') {
          if (dFilter === 'effective') return Boolean(row.entry)
          if (dFilter === 'direct') return row.bindingStatus === 'direct'
          if (dFilter === 'inherited') return Boolean(row.entry?.viaRoles?.length || row.entry?.viaAncestors?.length)
          if (dFilter === 'unbound') return row.bindingStatus === 'unbound'
        } else if (tab === 'member') {
          if (mFilter === 'effective') return Boolean(row.entry)
          if (mFilter === 'direct') return row.bindingStatus === 'direct'
          if (mFilter === 'role') return Boolean(row.entry?.viaUserRoles?.length)
          if (mFilter === 'department') return Boolean(row.entry?.viaDeptRoles?.length || row.entry?.viaDeptDirect?.length)
          if (mFilter === 'unbound') return row.bindingStatus === 'unbound'
        }
        return true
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
    makeField('description', 'string', ['contains'], false),
    makeField('enabled', 'boolean', ['eq']),
    makeField('ruleCount', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte'])
  ]),
  permissions: async () => emptyPermission
}

watch([activeDetail, () => props.context.policies, deptPolicyFilter, memberPolicyFilter], () => {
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

function captureReturnContext() {
  if (!activeSubjectId.value || !activeTargetLabel.value) return
  returnContext.value = {
    tab: activeTab.value,
    id: activeSubjectId.value,
    typeLabel: activeTab.value === 'member'
      ? text('成员', 'Member')
      : activeTab.value === 'department'
        ? text('部门', 'Dept')
        : text('角色', 'Role'),
    label: activeTargetLabel.value
  }
}

function returnToOrigin() {
  const ctx = returnContext.value
  if (!ctx) return
  returnContext.value = null
  if (ctx.tab === 'member') selectedUserId.value = ctx.id
  else if (ctx.tab === 'department') {
    expandDeptAncestors(ctx.id)
    selectedDepartmentId.value = ctx.id
  } else {
    selectedRoleId.value = ctx.id
  }
  activeTab.value = ctx.tab
}

function jumpToRole(roleId: number) {
  if (activeTab.value !== 'role') captureReturnContext()
  selectedRoleId.value = roleId
  activeTab.value = 'role'
}

function jumpToDepartment(deptId: number) {
  if (activeTab.value !== 'department') captureReturnContext()
  expandDeptAncestors(deptId)
  selectedDepartmentId.value = deptId
  activeTab.value = 'department'
}
const [DefineSubjectsPane, ReuseSubjectsPane] = createReusableTemplate()
const [DefineWorkspaceHeader, ReuseWorkspaceHeader] = createReusableTemplate()
const [DefinePoliciesPane, ReusePoliciesPane] = createReusableTemplate()
const [DefinePreviewPane, ReusePreviewPane] = createReusableTemplate()

const app = useApp()
const isCompact = computed(() => app.isSidebarMobile.value)
const subjectsDrawerOpen = ref(false)
const compactPane = ref<'policies' | 'preview'>('policies')

watch(activeSubjectId, () => {
  subjectsDrawerOpen.value = false
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <ProPageToolbar :items="subjectNavItems" padded="compact">
      <template v-if="returnContext" #right>
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          icon="i-lucide-arrow-left"
          :label="text(`返回${returnContext.typeLabel}「${returnContext.label}」`, `Back to ${returnContext.label}`)"
          @click="returnToOrigin"
        />
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          square
          icon="i-lucide-x"
          :aria-label="text('关闭返回提示', 'Dismiss')"
          @click="returnContext = null"
        />
      </template>
    </ProPageToolbar>

    <DefineSubjectsPane>
      <div
        class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default"
        :class="!isCompact && 'border-e border-default'"
      >
        <div
          v-if="activeTab === 'department'"
          class="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-default px-3">
            <span class="truncate text-xs font-medium text-muted">
              {{ text('组织架构树', 'Department tree') }}
            </span>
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

          <div class="shrink-0 px-3 pt-2.5 pb-1.5">
            <UInput
              v-model="deptTreeSearch"
              size="xs"
              variant="soft"
              icon="i-lucide-search"
              class="w-full"
              :placeholder="text('搜索部门名称或编码...', 'Search departments...')"
            >
              <template
                v-if="deptTreeSearch"
                #trailing
              >
                <UButton
                  color="neutral"
                  variant="link"
                  size="xs"
                  icon="i-lucide-x"
                  :aria-label="text('清空筛选', 'Clear filter')"
                  @click="deptTreeSearch = ''"
                />
              </template>
            </UInput>
          </div>

          <ProScrollArea
            class="min-h-0 flex-1"
            :enable-horizontal="false"
          >
            <nav
              class="space-y-0.5 px-2 pb-3"
              :aria-label="text('部门授权树', 'Department authorization tree')"
            >
              <div
                v-for="dept in visibleDeptNodes"
                :key="dept.id"
                class="group flex h-8 items-center rounded-md pe-2 transition-colors"
                :class="selectedDepartmentId === dept.id ? 'bg-primary/10 font-medium text-primary' : 'text-toned hover:bg-elevated/70'"
                :style="{ paddingInlineStart: `${dept.depth * 14 + 6}px` }"
              >
                <button
                  v-if="dept.children.length && !deptTreeSearch.trim()"
                  type="button"
                  class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-dimmed hover:text-highlighted"
                  :aria-label="expandedDeptIds.includes(dept.id) ? text('收起子部门', 'Collapse children') : text('展开子部门', 'Expand children')"
                  @click.stop="toggleDeptExpand(dept.id)"
                >
                  <UIcon
                    :name="expandedDeptIds.includes(dept.id) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                    class="size-3.5"
                  />
                </button>
                <span
                  v-else
                  class="size-5 shrink-0"
                />
                <button
                  type="button"
                  class="flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 text-left text-xs"
                  @click="selectedDepartmentId = dept.id"
                >
                  <span class="flex min-w-0 items-center gap-1.5">
                    <UIcon
                      name="i-lucide-building-2"
                      class="size-3.5 shrink-0"
                      :class="selectedDepartmentId === dept.id ? 'text-primary' : 'text-dimmed'"
                    />
                    <span class="truncate">
                      <template
                        v-for="(part, idx) in splitDeptHighlight(dept.name)"
                        :key="idx"
                      >
                        <mark
                          v-if="part.match"
                          class="rounded-xs bg-warning/30 px-0.5 text-highlighted"
                        >{{ part.text }}</mark>
                        <template v-else>
                          {{ part.text }}
                        </template>
                      </template>
                    </span>
                  </span>
                  <span class="flex shrink-0 items-center gap-1.5">
                    <span
                      v-if="directGrantedDeptIds.has(dept.id)"
                      class="size-1.5 rounded-full bg-info"
                      :title="text('已配置部门权限', 'Has department grants')"
                    />
                    <span class="text-[11px] text-dimmed tabular-nums">
                      {{ memberCountByDept.get(dept.id) ?? 0 }} {{ text('人', '') }}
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
          hide-search
          icon-only-controls
          compact-pagination
          auto-select-first
          fill
        >
          <template #title>
            <span class="truncate text-xs font-medium text-muted">
              {{ subjectListTitle }}
            </span>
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
              class="flex cursor-pointer items-center justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-primary"
              :class="[cardBaseClass, active ? cardSelectedClass : cardIdleClass]"
              @click="select"
              @keydown="onKeydown"
            >
              <div class="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  v-if="item.type === 'user'"
                  class="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors duration-200 ease-out"
                  :class="active ? 'bg-primary text-inverted' : 'bg-muted/70 text-muted group-hover:bg-elevated'"
                >
                  {{ item.label.slice(0, 1) }}
                </span>
                <span
                  v-else
                  class="inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors duration-200 ease-out"
                  :class="active ? 'bg-primary/15 text-primary' : 'bg-muted/60 text-muted group-hover:bg-elevated'"
                >
                  <UIcon
                    :name="item.type === 'role' ? 'i-lucide-shield' : 'i-lucide-building-2'"
                    class="size-3.5"
                  />
                </span>
                <span
                  class="truncate text-xs transition-colors duration-200 ease-out"
                  :class="active ? 'font-semibold text-highlighted' : 'font-medium text-highlighted'"
                >
                  {{ item.label }}
                </span>
                <UBadge
                  v-if="item.status && item.status !== 'active'"
                  :label="text('停用', 'Off')"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                />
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
                class="relative flex h-6 min-w-12 shrink-0 items-center justify-end"
                @click.stop
              >
                <span
                  v-if="item.type === 'role'"
                  class="text-[11px] text-muted tabular-nums transition-opacity duration-150 ease-out"
                  :class="canManageRoles && 'group-hover:pointer-events-none group-hover:opacity-0 group-focus-within:pointer-events-none group-focus-within:opacity-0'"
                >
                  {{ item.metaLabel ?? '0' }} {{ text('人', '') }}
                </span>
                <span
                  v-else-if="item.type === 'department'"
                  class="text-[11px] text-muted tabular-nums"
                >
                  {{ item.memberCount ?? 0 }} {{ text('人', '') }}
                </span>
                <span
                  v-else
                  class="max-w-20 truncate text-[11px] text-muted transition-opacity duration-150 ease-out"
                  :class="capabilities.preview.impersonate && 'group-hover:pointer-events-none group-hover:opacity-0 group-focus-within:pointer-events-none group-focus-within:opacity-0'"
                >
                  {{ item.description || item.subtitle }}
                </span>

                <div
                  v-if="item.type === 'role' && canManageRoles"
                  class="pointer-events-none absolute inset-y-0 end-0 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 ease-out group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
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
                    class="transition-colors duration-200 ease-out hover:text-error"
                    :title="text('删除角色', 'Delete role')"
                    :aria-label="text('删除角色', 'Delete role')"
                    @click="emit('deleteRole', item.id)"
                  />
                </div>
                <UButton
                  v-else-if="item.type === 'user' && capabilities.preview.impersonate"
                  size="xs"
                  variant="ghost"
                  color="primary"
                  square
                  icon="i-lucide-user-round-check"
                  class="pointer-events-none absolute inset-y-0 end-0 opacity-0 transition-opacity duration-150 ease-out group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
                  :title="text('以此视角体验', 'Impersonate')"
                  :aria-label="text('以此视角体验', 'Impersonate')"
                  @click="emit('impersonate', { userId: item.id, resourceKey: context.catalogue.tables[0]?.key ?? 'users' })"
                />
              </div>
            </div>
          </template>
        </ProResourceList>
      </div>
    </DefineSubjectsPane>

    <DefineWorkspaceHeader>
      <!-- Subject Hero Banner (Parent of both Policies & Live Preview) -->
      <div class="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-default bg-default px-4">
        <div class="flex min-w-0 flex-1 items-center gap-2.5">
          <UButton
            v-if="isCompact"
            size="xs"
            color="neutral"
            variant="soft"
            square
            icon="i-lucide-panel-left"
            :aria-label="text('选择授权对象', 'Select subject')"
            @click="subjectsDrawerOpen = true"
          />
          <div
            v-if="activeDetail"
            class="flex min-w-0 flex-1 items-center gap-2.5"
          >
            <span
              v-if="activeTab === 'member' && activeDetail.user"
              class="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
            >
              {{ activeDetail.user.nickname.slice(0, 1) }}
            </span>
            <UIcon
              v-else
              :name="activeTab === 'role' ? 'i-lucide-shield' : 'i-lucide-building-2'"
              class="size-4 shrink-0 text-primary"
            />
            <span class="truncate text-sm font-semibold text-highlighted">
              {{ activeTargetLabel }}
            </span>
            <button
              v-if="activeTab === 'member' && activeDetail.user?.breadcrumb && activeDetail.user.departmentId"
              type="button"
              class="hidden min-w-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted transition-colors hover:bg-elevated hover:text-highlighted sm:inline-flex"
              :title="text('点击调整该部门权限', 'Click to edit department permissions')"
              @click="jumpToDepartment(activeDetail.user.departmentId)"
            >
              <UIcon name="i-lucide-building-2" class="size-3.5 shrink-0 text-info" />
              <span class="truncate">{{ activeDetail.user.breadcrumb }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 text-dimmed" />
            </button>
            <UBadge
              v-if="activeTab === 'role' && activeDetail.role && activeDetail.role.status !== 'active'"
              :label="text('停用', 'Inactive')"
              color="neutral"
              variant="subtle"
              size="xs"
            />
            <UBadge
              v-else-if="activeTab === 'member' && activeDetail.user && activeDetail.user.status !== 'active'"
              :label="text('停用', 'Inactive')"
              color="neutral"
              variant="subtle"
              size="xs"
            />
          </div>
          <div
            v-else
            class="text-xs text-muted"
          >
            {{ text('请选择左侧对象', 'Select a subject') }}
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <UBadge
            v-if="activeDetail && !canGrantActiveSubject"
            :label="text('只读视角', 'Read-only')"
            color="neutral"
            variant="subtle"
            size="xs"
            icon="i-lucide-lock"
          />
          <UButton
            v-if="activeTab === 'member' && capabilities.preview.impersonate && activeSubjectId"
            size="xs"
            variant="ghost"
            color="primary"
            icon="i-lucide-user-round-check"
            :label="text('以此视角体验', 'Impersonate')"
            @click="emit('impersonate', { userId: activeSubjectId, resourceKey: context.catalogue.tables[0]?.key ?? 'users' })"
          />
          <UButton
            v-if="capabilities.policies.edit && canGrantActiveSubject && activeSubjectId"
            size="xs"
            variant="soft"
            color="primary"
            icon="i-lucide-plus"
            :label="text('例外授权', 'Exception')"
            @click="emit('openException', { subjectType: currentSubjectType, subjectId: activeSubjectId })"
          />
        </div>
      </div>

      <!-- Member 3-Source Provenance Breakdown -->
      <div
        v-if="activeDetail && activeTab === 'member'"
        class="grid shrink-0 grid-cols-1 divide-y divide-default border-b border-default bg-muted/15 md:grid-cols-3 md:divide-x md:divide-y-0"
      >
        <!-- Source 1: Roles -->
        <div class="flex min-w-0 flex-col gap-1.5 px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-highlighted hover:text-primary"
              @click="memberPolicyFilter = memberPolicyFilter === 'role' ? 'all' : 'role'"
            >
              <UIcon name="i-lucide-shield" class="size-3.5 text-primary" />
              <span>{{ text('来自角色', 'From roles') }}</span>
              <UBadge
                :label="String(memberSourceCounts.role)"
                :color="memberPolicyFilter === 'role' ? 'primary' : 'neutral'"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              />
            </button>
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
              class="w-28 shrink-0"
              :placeholder="text('添加角色', 'Add role')"
              @update:model-value="onPickAddRole"
            />
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <div
              v-for="role in (activeDetail.directRoles ?? [])"
              :key="role.roleId"
              class="inline-flex items-center gap-1 rounded border border-primary/30 bg-default px-1.5 py-0.5 text-xs"
            >
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1 font-medium text-highlighted hover:text-primary"
                :title="text('跳转修改该角色权限', 'Edit role permissions')"
                @click="jumpToRole(role.roleId)"
              >
                <span>{{ role.roleName }}</span>
                <UIcon name="i-lucide-arrow-up-right" class="size-3 text-dimmed" />
              </button>
              <button
                v-if="canGrantActiveSubject && context.assignableRoles.includes(role.roleId)"
                type="button"
                class="inline-flex cursor-pointer items-center text-muted hover:text-error"
                :disabled="busy"
                :aria-label="text(`移除角色 ${role.roleName}`, `Remove ${role.roleName}`)"
                @click="activeSubjectId && emit('toggleUserRole', { userId: activeSubjectId, roleId: role.roleId, checked: false })"
              >
                <UIcon name="i-lucide-x" class="size-3" />
              </button>
            </div>
            <span
              v-if="!activeDetail.directRoles?.length"
              class="text-[11px] text-dimmed"
            >
              {{ text('未分配直绑角色', 'No direct roles') }}
            </span>
          </div>
        </div>

        <!-- Source 2: Department & Inherited Dept Roles -->
        <div class="flex min-w-0 flex-col gap-1.5 px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-highlighted hover:text-info"
              @click="memberPolicyFilter = memberPolicyFilter === 'department' ? 'all' : 'department'"
            >
              <UIcon name="i-lucide-building-2" class="size-3.5 text-info" />
              <span>{{ text('来自部门', 'From dept') }}</span>
              <UBadge
                :label="String(memberSourceCounts.department)"
                :color="memberPolicyFilter === 'department' ? 'info' : 'neutral'"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              />
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <UButton
              v-if="activeDetail.user?.departmentId"
              size="xs"
              color="info"
              variant="outline"
              icon="i-lucide-building-2"
              trailing-icon="i-lucide-arrow-up-right"
              :label="activeDetail.user.department || activeDetail.user.breadcrumb"
              @click="jumpToDepartment(activeDetail.user.departmentId)"
            />
            <UButton
              v-for="ir in (activeDetail.inheritedRoles ?? [])"
              :key="`${ir.sourceDeptId}-${ir.roleId}`"
              size="xs"
              color="info"
              variant="subtle"
              icon="i-lucide-shield"
              trailing-icon="i-lucide-arrow-up-right"
              :label="`${ir.sourceDeptName} → ${ir.roleName}`"
              @click="jumpToDepartment(ir.sourceDeptId)"
            />
            <span
              v-if="!activeDetail.user?.departmentId && !activeDetail.inheritedRoles?.length"
              class="text-[11px] text-dimmed"
            >
              {{ text('无所属部门继承', 'No department inheritance') }}
            </span>
          </div>
        </div>

        <!-- Source 3: Direct Member Policies -->
        <div class="flex min-w-0 flex-col gap-1.5 px-3.5 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-highlighted hover:text-success"
              @click="memberPolicyFilter = memberPolicyFilter === 'direct' ? 'all' : 'direct'"
            >
              <UIcon name="i-lucide-user-check" class="size-3.5 text-success" />
              <span>{{ text('成员直授', 'Direct grants') }}</span>
              <UBadge
                :label="String(memberSourceCounts.direct)"
                :color="memberPolicyFilter === 'direct' ? 'success' : 'neutral'"
                variant="subtle"
                size="xs"
                class="tabular-nums"
              />
            </button>
            <UButton
              v-if="capabilities.policies.edit && canGrantActiveSubject && activeSubjectId"
              size="xs"
              variant="ghost"
              color="primary"
              icon="i-lucide-plus"
              :label="text('例外规则', 'Exception')"
              @click="emit('openException', { subjectType: currentSubjectType, subjectId: activeSubjectId })"
            />
          </div>
          <p class="text-[11px] leading-4 text-muted">
            {{ text('下方勾选仅作用于当前成员；角色或部门标签可点击直达修改源。', 'Check policies below for member-only overrides; click source tags to edit roles/depts.') }}
          </p>
        </div>
      </div>

      <!-- Department Role Strip -->
      <div
        v-else-if="activeDetail && activeTab === 'department'"
        class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/15 px-4 py-2"
      >
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span class="text-[11px] font-medium text-muted">
            {{ text('部门共享角色', 'Dept roles') }}:
          </span>
          <div
            v-for="role in (activeDetail.directRoles ?? [])"
            :key="role.roleId"
            class="inline-flex items-center gap-1.5 rounded-md border border-primary/35 bg-default px-2 py-0.5 text-xs"
          >
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1 font-medium text-highlighted hover:text-primary"
              @click="jumpToRole(role.roleId)"
            >
              <span>{{ role.roleName }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3 text-dimmed" />
            </button>
            <span class="text-default">|</span>
            <span class="text-[11px] text-muted">{{ text('含子部门', 'Sub') }}</span>
            <USwitch
              :model-value="Boolean(role.includeChildren)"
              size="xs"
              :disabled="!canGrantActiveSubject || busy"
              @update:model-value="val => toggleDepartmentRoleSubtree(role.roleId, Boolean(val))"
            />
            <button
              v-if="canGrantActiveSubject && context.assignableRoles.includes(role.roleId)"
              type="button"
              class="inline-flex cursor-pointer items-center text-muted hover:text-error"
              :disabled="busy"
              @click="removeDepartmentRole(role.roleId)"
            >
              <UIcon name="i-lucide-x" class="size-3" />
            </button>
          </div>
          <UButton
            v-for="ir in (activeDetail.inheritedRoles ?? [])"
            :key="`${ir.sourceDeptId}-${ir.roleId}`"
            size="xs"
            color="info"
            variant="subtle"
            icon="i-lucide-building-2"
            trailing-icon="i-lucide-arrow-up-right"
            :label="`${ir.roleName} · ${ir.sourceDeptName}${ir.viaAncestor ? ` (${text('上级', 'Parent')})` : ''}`"
            @click="jumpToDepartment(ir.sourceDeptId)"
          />
          <span
            v-if="!activeDetail.directRoles?.length && !activeDetail.inheritedRoles?.length"
            class="text-[11px] text-dimmed"
          >
            {{ text('暂未分配角色', 'No roles') }}
          </span>
        </div>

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
          class="w-36 shrink-0"
          :placeholder="text('添加角色...', 'Add role...')"
          @update:model-value="onPickAddRole"
        />
      </div>
    </DefineWorkspaceHeader>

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

        <template v-else-if="activeDetail">
          <div
            v-if="activeTab !== 'role'"
            class="flex shrink-0 flex-wrap items-center gap-1 border-b border-default bg-default px-3 py-1.5"
          >
            <template v-if="activeTab === 'member'">
              <UButton
                v-for="opt in memberFilterTabs"
                :key="opt.value"
                size="xs"
                :color="memberPolicyFilter === opt.value ? 'primary' : 'neutral'"
                :variant="memberPolicyFilter === opt.value ? 'soft' : 'ghost'"
                :label="`${opt.label} (${opt.count})`"
                class="tabular-nums"
                @click="memberPolicyFilter = opt.value"
              />
            </template>
            <template v-else>
              <UButton
                v-for="opt in deptFilterTabs"
                :key="opt.value"
                size="xs"
                :color="deptPolicyFilter === opt.value ? 'primary' : 'neutral'"
                :variant="deptPolicyFilter === opt.value ? 'soft' : 'ghost'"
                :label="`${opt.label} (${opt.count})`"
                class="tabular-nums"
                @click="deptPolicyFilter = opt.value"
              />
            </template>
          </div>

          <ProResourceList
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
              <span class="shrink-0 text-xs font-semibold text-highlighted">
                {{ text('授权策略', 'Access policies') }}
              </span>
            </template>

            <template #toolbar-actions>
              <UButton
                v-if="capabilities.policies.edit && canGrantActiveSubject && activeSubjectId"
                size="xs"
                variant="ghost"
                color="primary"
                square
                icon="i-lucide-plus"
                :title="text('新增例外授权', 'Add exception')"
                :aria-label="text('新增例外授权', 'Add exception')"
                @click="emit('openException', { subjectType: currentSubjectType, subjectId: activeSubjectId })"
              />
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
                    <UIcon
                      :name="item.bindingStatus === 'direct' ? 'i-lucide-check-circle-2' : item.bindingStatus === 'inherited' ? 'i-lucide-shield-check' : 'i-lucide-circle'"
                      class="size-4 shrink-0 transition-colors duration-200 ease-out"
                      :class="item.bindingStatus === 'direct' ? 'text-primary' : item.bindingStatus === 'inherited' ? 'text-info' : 'text-dimmed group-hover:text-muted'"
                    />
                    <span
                      v-if="item.bindingStatus !== 'unbound'"
                      class="size-1.5 shrink-0 rounded-full"
                      :class="accessPolicyDotClass(item.id)"
                    />
                    <span class="truncate text-xs font-medium text-highlighted transition-colors duration-200 ease-out">{{ item.name }}</span>
                    <UBadge
                      v-if="!item.enabled"
                      :label="text('停用', 'Off')"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                    />
                  </div>

                  <div
                    class="flex h-6 shrink-0 items-center gap-1.5"
                    @click.stop
                  >
                    <div
                      v-if="activeTab === 'department' && item.entry?.directBinding"
                      class="flex items-center gap-1 rounded-md border border-default bg-default px-1.5 py-0.5 transition-colors duration-200 ease-out"
                    >
                      <span class="text-[11px] text-muted">{{ text('含子部门', 'Sub') }}</span>
                      <USwitch
                        :model-value="Boolean(item.entry.directBinding.includeChildren)"
                        size="xs"
                        :disabled="!canGrantActiveSubject || busy"
                        @update:model-value="val => emit('setDepartmentPolicyIncludeChildren', { binding: item.entry!.directBinding!, includeChildren: Boolean(val) })"
                      />
                    </div>

                    <div
                      v-if="item.summaryTags.length || capabilities.preview.view || capabilities.policies.edit"
                      class="relative flex h-6 min-w-13 items-center justify-end"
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
                </div>

                <div
                  v-if="activeTab !== 'role' && item.entry && (item.entry.directBinding || (item.entry.viaUserRoles?.length ?? 0) + (item.entry.viaDeptRoles?.length ?? 0) + (item.entry.viaDeptDirect?.length ?? 0) + (item.entry.viaRoles?.length ?? 0) + (item.entry.viaAncestors?.length ?? 0) > 0)"
                  class="flex flex-wrap items-center gap-1 ps-6.5 pt-1.5"
                  @click.stop
                >
                  <UBadge
                    v-if="item.entry.directBinding"
                    :label="activeTab === 'member' ? text('成员直授', 'Member direct') : text('部门直授', 'Dept direct')"
                    color="success"
                    variant="subtle"
                    size="xs"
                    icon="i-lucide-user-check"
                  />
                  <UButton
                    v-for="ur in (item.entry.viaUserRoles ?? [])"
                    :key="`ur-${ur.roleId}`"
                    size="xs"
                    color="primary"
                    variant="outline"
                    icon="i-lucide-shield"
                    :label="`${text('角色', 'Role')} · ${ur.roleName}`"
                    @click="jumpToRole(ur.roleId)"
                  />
                  <UButton
                    v-for="dr in (item.entry.viaDeptRoles ?? [])"
                    :key="`dr-${dr.roleId}-${dr.deptId}`"
                    size="xs"
                    color="info"
                    variant="outline"
                    icon="i-lucide-building-2"
                    :label="`${dr.deptName} → ${dr.roleName}`"
                    @click="jumpToDepartment(dr.deptId)"
                  />
                  <UButton
                    v-for="dd in (item.entry.viaDeptDirect ?? [])"
                    :key="`dd-${dd.deptId}`"
                    size="xs"
                    color="info"
                    variant="subtle"
                    icon="i-lucide-building-2"
                    :label="`${text('部门', 'Dept')} · ${dd.deptName}`"
                    @click="jumpToDepartment(dd.deptId)"
                  />
                  <UButton
                    v-for="vr in (item.entry.viaRoles ?? [])"
                    :key="`vr-${vr.roleId}-${vr.viaDeptId ?? 0}`"
                    size="xs"
                    color="info"
                    variant="outline"
                    :label="vr.viaDeptName ? `${vr.viaDeptName} → ${vr.roleName}` : vr.roleName"
                    @click="vr.viaDeptId ? jumpToDepartment(vr.viaDeptId) : jumpToRole(vr.roleId)"
                  />
                  <UButton
                    v-for="va in (item.entry.viaAncestors ?? [])"
                    :key="`va-${va.deptId}`"
                    size="xs"
                    color="info"
                    variant="subtle"
                    :label="va.deptName"
                    @click="jumpToDepartment(va.deptId)"
                  />
                </div>
              </div>
            </template>
          </ProResourceList>
        </template>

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
        :context="context"
        :capabilities="capabilities"
        :action-label="actionLabel"
        :subject-name="subjectName"
        :fetch-preview="fetchPreview"
        flush
        @impersonate="payload => emit('impersonate', payload)"
        @edit-policy="policy => emit('editPolicy', policy)"
      />
      <div
        v-else
        class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted"
      >
        <UIcon name="i-lucide-scan-eye" class="size-6 text-dimmed" />
        <span>{{ text('选择左侧对象查看有效权限', 'Select a subject on the left to inspect permissions') }}</span>
      </div>
    </DefinePreviewPane>

    <template v-if="isCompact">
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
        <ReuseWorkspaceHeader />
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
      id="access-grants-outer-split"
      ref="outerSplitter"
      :items="outerSplitItems"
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
          @dblclick="resetOuterSplit"
        />
      </template>

      <template #subjects>
        <ReuseSubjectsPane />
      </template>

      <template #workspace>
        <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
          <ReuseWorkspaceHeader />

          <USplitter
            id="access-grants-body-split"
            ref="bodySplitter"
            :items="workspaceSplitItems"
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
                @dblclick="resetBodySplit"
              />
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
    </USplitter>
  </div>
</template>
