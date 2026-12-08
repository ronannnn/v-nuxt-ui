import { createInfraClient } from '#v/infra/client'
import type { Filter, QueryRequest, QueryResult, Sort } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import type {
  AccessCapabilities,
  AccessCondition,
  AccessContext,
  AccessDepartmentRole,
  AccessEffect,
  AccessLayer,
  AccessPaginatedResult,
  AccessPolicy,
  AccessPolicyBinding,
  AccessPolicyRowRule,
  AccessPolicyRule,
  AccessPreview,
  AccessPreviewTargetType,
  AccessRuleLayer,
  AccessSubjectAccessDetail,
  AccessSubjectQueryItem,
  AccessSubjectType
} from '../../shared/access'

export interface AccessRuleRow {
  id: number
  kind: 'rule' | 'row'
  rawId: number
  resourceType: AccessLayer
  resourceId?: number
  tableId?: number
  targetName: string
  action: string
  effect: AccessEffect
  priority: number | null
  scopeText: string
  enabled: boolean
  rawRule?: AccessPolicyRule
  rawRowRule?: AccessPolicyRowRule
}

const emptyCapabilities: AccessCapabilities = {
  policies: { view: false, create: false, edit: false, delete: false, export: false },
  bindings: { view: false, edit: false },
  preview: { view: false, impersonate: false }
}

function matchesLocalFilter(item: Record<string, any>, filter?: Filter): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matchesLocalFilter(item, f))
  if ('or' in filter) return filter.or.some(f => matchesLocalFilter(item, f))
  if ('not' in filter) return !matchesLocalFilter(item, filter.not)
  if (!('field' in filter)) return true
  const val = item[filter.field]
  const fv = 'value' in filter ? filter.value : undefined
  if (filter.op === 'eq') return val === fv
  if (filter.op === 'ne') return val !== fv
  if (filter.op === 'in') return Array.isArray(fv) && fv.includes(val)
  if (filter.op === 'not_in') return Array.isArray(fv) && !fv.includes(val)
  if (filter.op === 'contains') return String(val ?? '').toLowerCase().includes(String(fv ?? '').toLowerCase())
  if (filter.op === 'starts_with') return String(val ?? '').toLowerCase().startsWith(String(fv ?? '').toLowerCase())
  if (filter.op === 'ends_with') return String(val ?? '').toLowerCase().endsWith(String(fv ?? '').toLowerCase())
  if (filter.op === 'is_null') return val === null || val === undefined
  if (filter.op === 'is_not_null') return val !== null && val !== undefined
  return true
}

function applyLocalQuery<T extends Record<string, any>>(items: T[], req: QueryRequest): QueryResult<T> {
  const list = req.filter ? items.filter(item => matchesLocalFilter(item, req.filter)) : [...items]
  if (req.sort?.length) {
    list.sort((a, b) => {
      for (const s of req.sort!) {
        const av = a[s.field]
        const bv = b[s.field]
        if (av === bv) continue
        const cmp = av > bv ? 1 : -1
        return s.direction === 'desc' ? -cmp : cmp
      }
      return 0
    })
  }
  const number = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
  const size = req.page?.size ?? 20
  const start = (number - 1) * size
  const pageItems = list.slice(start, start + size)
  return {
    items: pageItems,
    total: req.includeTotal ? list.length : undefined,
    pageInfo: { hasMore: start + pageItems.length < list.length, size, number }
  }
}

export function useAccessManagement() {
  const { text } = useLibraryLocale()
  const route = useRoute()
  const toast = useToast()
  const workspace = useWorkspace()
  const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
  const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
  const menuVersion = useState<number>('v-demo-menu-version', () => 0)
  const client = createInfraClient({
    baseURL: '/api/access',
    headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': demoRole.value })
  })

  const context = shallowRef<AccessContext>()
  let previewGeneration = 0

  const initialTab = String(route.query.tab ?? 'policies')
  const section = ref<'catalog' | 'policies' | 'roles'>(
    initialTab === 'roles' || initialTab === 'bindings' || initialTab === 'grants' || initialTab === 'preview'
      ? 'roles'
      : initialTab === 'catalog'
        ? 'catalog'
        : 'policies'
  )
  const grantTab = ref<'role' | 'department' | 'member'>(
    route.query.user
      ? 'member'
      : route.query.department
        ? 'department'
        : route.query.role
          ? 'role'
          : initialTab === 'bindings' || initialTab === 'preview'
            ? 'member'
            : 'role'
  )
  const rolesSubMode = ref<'policy-bindings' | 'member-bindings'>(
    route.query.user || route.query.department || initialTab === 'bindings' ? 'member-bindings' : 'policy-bindings'
  )
  const selectedRoleId = ref<number>(Number(route.query.role) || 1)
  const selectedPolicyId = ref<number>(0)
  const policySearch = ref('')
  const policyStatusFilter = ref<'all' | 'enabled' | 'disabled'>('all')
  const policyTableFilter = ref(0)
  const layer = ref<'all' | AccessLayer>('all')
  const ruleTableFilter = ref(0)
  const resourceId = ref(1)
  const subjectFilter = ref('all')
  const policyFilter = ref(0)
  const roleFilter = ref<number>(Number(route.query.role) || 0)
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')

  const editorOpen = ref(false)
  const editing = ref<AccessPolicy>()
  const ruleEditorOpen = ref(false)
  const editingRule = ref<AccessRuleRow>()
  const bindingEditorOpen = ref(false)
  const bindingGrantMode = ref<'policy' | 'exception'>('policy')
  const editingBinding = ref<AccessPolicyBinding>()

  const canManageRoles = ref(false)
  const roleModalOpen = ref(false)
  const editingRole = ref<{ id: number, version?: number, name: string, description?: string, status: string }>()
  const roleBusy = ref(false)
  const roleDraft = reactive({
    name: '',
    description: '',
    status: 'active' as 'active' | 'inactive'
  })

  const preview = shallowRef<AccessPreview>()
  const previewing = ref(false)
  const selectedUser = ref(Number(route.query.user) || 2)
  const selectedDepartment = ref(Number(route.query.department) || 2)
  const bindingMode = ref<'member' | 'department'>(route.query.department ? 'department' : 'member')
  const selectedRoles = ref<number[]>([])
  const selectedDepartmentRoles = ref<Omit<AccessDepartmentRole, 'departmentId'>[]>([])
  const roleVersion = ref(0)
  const roleSearch = ref('')
  const ruleVersion = ref(0)
  const grantVersion = ref(0)
  const policyVersion = ref(0)

  const capabilities = computed<AccessCapabilities>(() => context.value?.capabilities ?? emptyCapabilities)
  const visibleSections = computed(() => ([
    { key: 'catalog' as const, label: text('规则库', 'Rule catalog'), icon: 'i-lucide-book-open', visible: capabilities.value.policies.view },
    { key: 'policies' as const, label: text('权限策略', 'Policies'), icon: 'i-lucide-shield-check', visible: capabilities.value.policies.view },
    { key: 'roles' as const, label: text('授权管理', 'Access grants'), icon: 'i-lucide-users', visible: capabilities.value.bindings.view || capabilities.value.policies.view || capabilities.value.preview.view }
  ].filter(item => item.visible)))

  watch(visibleSections, (items) => {
    if (items.length && !items.some(item => item.key === section.value)) {
      section.value = items[0]!.key
    }
  })

  const layers = computed(() => [
    { value: 'all', label: text('全部层级', 'All'), icon: 'i-lucide-layers' },
    { value: 'api', label: text('接口', 'API'), icon: 'i-lucide-plug' },
    { value: 'table', label: text('表', 'Table'), icon: 'i-lucide-table-2' },
    { value: 'column', label: text('列', 'Column'), icon: 'i-lucide-columns-3' },
    { value: 'row', label: text('行范围', 'Row'), icon: 'i-lucide-list-filter' },
    { value: 'menu', label: text('菜单树', 'Menu tree'), icon: 'i-lucide-folder-tree' },
    { value: 'component', label: text('组件', 'Component'), icon: 'i-lucide-mouse-pointer-click' },
    { value: 'role', label: text('角色委派', 'Role'), icon: 'i-lucide-shield' },
    { value: 'department', label: text('部门委派', 'Department'), icon: 'i-lucide-building-2' },
    { value: 'user', label: text('成员委派', 'Member'), icon: 'i-lucide-user-check' }
  ])

  const activeTable = computed(() => context.value?.catalogue.tables.find(t => t.id === resourceId.value) ?? context.value?.catalogue.tables[0])
  const newCondition = (fieldKey?: string): AccessCondition => ({
    groupNo: 1,
    joinType: 'and',
    fieldKey: fieldKey ?? activeTable.value?.fields[0]?.key ?? 'id',
    operator: 'eq',
    valueSource: 'literal',
    valueLiteral: '',
    enabled: true
  })

  const draft = reactive({
    code: '',
    name: '',
    description: '',
    enabled: true,
    rules: [] as AccessPolicyRule[],
    rowRules: [] as AccessPolicyRowRule[]
  })

  const ruleDraft = reactive({
    resourceType: 'table' as AccessLayer,
    tableId: 1,
    resourceId: 1,
    action: 'view',
    effect: 'allow' as AccessEffect,
    priority: 100,
    enabled: true,
    conditions: [] as AccessCondition[]
  })

  const bindingDraft = reactive({
    policyId: 1,
    subjectType: 'role' as AccessSubjectType,
    subjectId: 2,
    includeChildren: false,
    enabled: true,
    description: ''
  })

  const exceptionDraft = reactive({
    name: '',
    resourceType: 'column' as AccessRuleLayer,
    tableId: 1,
    resourceId: 1001,
    action: 'view',
    effect: 'deny' as AccessEffect,
    priority: 200
  })

  const selectedPolicy = computed(() => context.value?.policies.find(p => p.id === selectedPolicyId.value) ?? context.value?.policies[0])
  const filteredPolicies = computed(() => {
    const q = policySearch.value.trim().toLowerCase()
    const list = context.value?.policies ?? []
    if (!q) return list
    return list.filter(p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
  })

  const tableOptions = computed(() => context.value?.catalogue.tables.map(t => ({ label: t.label, value: t.id })) ?? [])
  const filterTableOptions = computed(() => [
    { label: text('全部资源表', 'All tables'), value: 0 },
    ...tableOptions.value
  ])
  const userOptions = computed(() => context.value?.users.map(u => ({
    label: `${u.nickname} · ${u.username}`,
    value: u.id,
    disabled: u.status === 'inactive' && u.id !== 1
  })) ?? [])
  const roleOptions = computed(() => context.value?.roles.map(r => ({
    label: r.name,
    value: r.id,
    disabled: r.status !== 'active'
  })) ?? [])
  const departmentOptions = computed(() => context.value?.departments.map(d => ({
    label: d.name,
    value: d.id,
    disabled: d.status !== 'active'
  })) ?? [])
  const policyOptions = computed(() => (context.value?.policies ?? []).map(p => ({
    label: `${p.name} (${p.code})`,
    value: p.id
  })))
  const filterPolicyOptions = computed(() => [
    { label: text('全部策略', 'All policies'), value: 0 },
    ...policyOptions.value
  ])
  const menuOptions = computed(() => context.value?.catalogue.menus.map(m => ({
    label: `${m.name} (${m.path})`,
    value: m.id
  })) ?? [])
  const componentOptions = computed(() => context.value?.catalogue.components.map(c => ({
    label: `${c.label} (${c.key})`,
    value: c.id
  })) ?? [])

  const bindingSubjects = computed(() => {
    if (bindingDraft.subjectType === 'role') return roleOptions.value
    if (bindingDraft.subjectType === 'department') return departmentOptions.value
    return userOptions.value
  })

  const actionLabel = (action: string) => ({
    assign: text('分配角色', 'Assign role'),
    grant: text('配置策略', 'Configure policies'),
    grant_tree: text('含下级配置策略', 'Configure subtree policies'),
    grant_all: text('全部范围授权', 'All scope grant'),
    grant_managed: text('所辖部门树授权', 'Managed subtree grant'),
    grant_own_tree: text('本部门树授权', 'Own subtree grant'),
    invoke: text('调用', 'Invoke'),
    view: text('读取', 'Read'),
    create: text('创建', 'Create'),
    edit: text('编辑', 'Edit'),
    delete: text('删除', 'Delete'),
    export: text('导出', 'Export'),
    filter: text('筛选', 'Filter'),
    sort: text('排序', 'Sort'),
    inspect_permissions: text('权限预览诊断', 'Inspect permissions')
  }[action] ?? action)

  const selectedBindingUser = computed(() => context.value?.users.find(u => u.id === selectedUser.value))
  const selectedBindingDepartment = computed(() => context.value?.departments.find(d => d.id === selectedDepartment.value))
  const changedRoles = computed(() => JSON.stringify([...selectedRoles.value].sort()) !== JSON.stringify([...(selectedBindingUser.value?.roles ?? [])].sort()))
  const currentDepartmentRoles = computed(() => (context.value?.departmentRoles ?? [])
    .filter(r => r.departmentId === selectedDepartment.value)
    .map(({ roleId, includeChildren }) => ({ roleId, includeChildren }))
    .sort((a, b) => a.roleId - b.roleId))
  const changedDepartmentRoles = computed(() => JSON.stringify([...selectedDepartmentRoles.value].sort((a, b) => a.roleId - b.roleId)) !== JSON.stringify(currentDepartmentRoles.value))
  const subjectOptions = computed(() => [
    { label: text('全部授权对象', 'All subjects'), value: 'all' },
    ...(context.value?.roles ?? []).map(r => ({ label: `${text('角色', 'Role')} · ${r.name}`, value: `role:${r.id}` })),
    ...(context.value?.departments ?? []).map(d => ({ label: `${text('部门', 'Dept')} · ${d.name}`, value: `department:${d.id}` })),
    ...(context.value?.users ?? []).map(u => ({ label: `${text('用户', 'User')} · ${u.nickname} #${u.id}`, value: `user:${u.id}` }))
  ])
  const bindingRoles = computed(() => (context.value?.roles ?? []).filter(r => r.name.toLowerCase().includes(roleSearch.value.trim().toLowerCase())))

  function subjectName(p: Pick<AccessPolicyBinding, 'subjectType' | 'subjectId'>) {
    if (p.subjectType === 'role') return context.value?.roles.find(r => r.id === p.subjectId)?.name ?? `#${p.subjectId}`
    if (p.subjectType === 'department') return context.value?.departments.find(d => d.id === p.subjectId)?.name ?? `#${p.subjectId}`
    return context.value?.users.find(u => u.id === p.subjectId)?.nickname ?? `#${p.subjectId}`
  }

  function policyName(policyId: number) {
    return context.value?.policies.find(p => p.id === policyId)?.name ?? `#${policyId}`
  }

  function policyBindingsFor(policyId: number) {
    return (context.value?.bindings ?? []).filter(b => b.policyId === policyId)
  }

  function ruleResourceName(rule: { resourceType: AccessRuleLayer, resourceId?: number, tableId?: number }) {
    if (rule.resourceType === 'role') {
      if (!rule.resourceId || rule.resourceId === 0) return text('全部角色', 'All roles')
      return context.value?.roles.find(r => r.id === rule.resourceId)?.name ?? `#${rule.resourceId}`
    }
    if (rule.resourceType === 'department') {
      if (!rule.resourceId || rule.resourceId === 0) return text('动态部门范围', 'Dynamic department scope')
      return context.value?.departments.find(d => d.id === rule.resourceId)?.name ?? `#${rule.resourceId}`
    }
    if (rule.resourceType === 'user') {
      if (!rule.resourceId || rule.resourceId === 0) return text('动态成员范围', 'Dynamic member scope')
      return context.value?.users.find(u => u.id === rule.resourceId)?.nickname ?? `#${rule.resourceId}`
    }
    if (rule.resourceType === 'api') return context.value?.catalogue.apis.find(a => a.id === rule.resourceId)?.key ?? `#${rule.resourceId}`
    if (rule.resourceType === 'menu') return context.value?.catalogue.menus.find(m => m.id === rule.resourceId)?.name ?? `#${rule.resourceId}`
    if (rule.resourceType === 'component') return context.value?.catalogue.components.find(c => c.id === rule.resourceId)?.label ?? `#${rule.resourceId}`
    if (rule.resourceType === 'table') return context.value?.catalogue.tables.find(t => t.id === (rule.resourceId ?? rule.tableId))?.label ?? `#${rule.resourceId}`
    const tbl = context.value?.catalogue.tables.find(t => t.id === rule.tableId)
    const field = tbl?.fields.find(f => f.id === rule.resourceId)
    return tbl && field ? `${tbl.label} · ${field.label}` : `#${rule.resourceId}`
  }

  function rowRuleTableName(tableId: number) {
    return context.value?.catalogue.tables.find(t => t.id === tableId)?.label ?? `#${tableId}`
  }

  function formatRowScope(rowRule: AccessPolicyRowRule): string {
    const enabled = rowRule.conditions.filter(c => c.enabled)
    if (!enabled.length) return '—'
    return enabled
      .map(c => `${c.fieldKey} ${c.operator} ${c.valueSource === 'ctx' ? (c.valueExpr ?? 'ctx') : (c.valueLiteral ?? '')}`)
      .join(' · ')
  }

  async function querySubjects(params: {
    subjectType: AccessSubjectType
    q?: string
    departmentId?: number
    filter?: Filter
    sort?: Sort[]
    page?: number
    pageSize?: number
  }): Promise<AccessPaginatedResult<AccessSubjectQueryItem>> {
    return client.request<AccessPaginatedResult<AccessSubjectQueryItem>>('/subjects/query', 'POST', params)
  }

  async function queryPolicies(params: {
    q?: string
    status?: 'all' | 'enabled' | 'disabled'
    tableId?: number
    excludeIds?: number[]
    page?: number
    pageSize?: number
  }): Promise<AccessPaginatedResult<AccessPolicy>> {
    return client.request<AccessPaginatedResult<AccessPolicy>>('/policies/query', 'POST', params)
  }

  async function fetchSubjectAccess(subjectType: AccessSubjectType, subjectId: number): Promise<AccessSubjectAccessDetail> {
    return client.request<AccessSubjectAccessDetail>('/subject-access', 'POST', { subjectType, subjectId })
  }

  async function fetchTargetPreview(targetType: AccessPreviewTargetType, targetId: number, resource: string): Promise<AccessPreview> {
    return client.request<AccessPreview>('/preview', 'POST', { targetType, targetId, resource })
  }

  const rawPolicies = workspace.resource('policies')
  const policiesSource = computed<QuerySource<AccessPolicy> & {
    delete: (id: number) => Promise<void>
    batchDelete: (ids: number[]) => Promise<void>
  }>(() => ({
    query: async (req) => {
      const items: AccessPolicy[] = []
      let page = 1
      let hasMore = true
      while (hasMore && page <= 10) {
        const res = await queryPolicies({
          q: policySearch.value.trim(),
          status: policyStatusFilter.value,
          tableId: policyTableFilter.value || undefined,
          page,
          pageSize: 100
        })
        items.push(...res.items)
        hasMore = res.hasMore
        page += 1
      }
      return applyLocalQuery(items, req)
    },
    metadata: signal => rawPolicies.metadata(signal),
    permissions: async (signal) => {
      const perm = await rawPolicies.permissions(signal)
      return { ...perm, actions: { ...perm.actions, ...capabilities.value.policies } }
    },
    delete: async (id: number) => {
      await client.request(`/policies/${id}`, 'DELETE')
      preview.value = undefined
      await refreshContext()
      policyVersion.value++
      grantVersion.value++
    },
    batchDelete: async (ids: number[]) => {
      await client.request('/policies/batch-delete', 'POST', { ids })
      preview.value = undefined
      await refreshContext()
      policyVersion.value++
      grantVersion.value++
    }
  }))

  const rawBindings = workspace.resource('policy-bindings')
  const grantsSource = computed<QuerySource<AccessPolicyBinding> & {
    delete: (id: number) => Promise<void>
    batchDelete: (ids: number[]) => Promise<void>
    exportAll: (query: QueryRequest, onItem: (item: AccessPolicyBinding) => void, signal?: AbortSignal) => Promise<number>
  }>(() => ({
    query: async (req) => {
      let items = [...(context.value?.bindings ?? [])]
      if (policyFilter.value > 0) items = items.filter(b => b.policyId === policyFilter.value)
      if (subjectFilter.value !== 'all') {
        const [type, rawId] = subjectFilter.value.split(':')
        const id = Number(rawId)
        if (type && Number.isFinite(id)) items = items.filter(b => b.subjectType === type && b.subjectId === id)
      }
      return applyLocalQuery(items, req)
    },
    metadata: signal => rawBindings.metadata(signal),
    permissions: async (signal) => {
      const perm = await rawBindings.permissions(signal)
      return { ...perm, actions: { ...perm.actions, ...capabilities.value.policies } }
    },
    delete: async (id: number) => {
      await client.request(`/bindings/${id}`, 'DELETE')
      preview.value = undefined
      await refreshContext()
      grantVersion.value++
    },
    batchDelete: async (ids: number[]) => {
      await client.request('/bindings/batch-delete', 'POST', { ids })
      preview.value = undefined
      await refreshContext()
      grantVersion.value++
    },
    exportAll: async (req, onItem) => {
      const res = await applyLocalQuery(context.value?.bindings ?? [], { ...req, page: { mode: 'offset', number: 1, size: 1000 } })
      res.items.forEach(onItem)
      return res.items.length
    }
  }))

  const rawUsers = workspace.resource('users')
  const usersSource = computed<QuerySource<Record<string, any>>>(() => ({
    query: async (req, signal) => {
      if (roleFilter.value > 0) {
        const all = await rawUsers.query({ ...req, page: { mode: 'offset', number: 1, size: 500 }, includeTotal: true }, signal)
        const matched = all.items.filter(u => Array.isArray(u.roles) && u.roles.includes(roleFilter.value))
        const number = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
        const size = req.page?.size ?? 10
        const start = (number - 1) * size
        const items = matched.slice(start, start + size)
        return { items, total: matched.length, pageInfo: { hasMore: start + items.length < matched.length, size, number } }
      }
      return rawUsers.query(req, signal)
    },
    metadata: signal => rawUsers.metadata(signal),
    permissions: async (signal) => {
      const perm = await rawUsers.permissions(signal)
      return {
        ...perm,
        actions: {
          view: capabilities.value.bindings.view && perm.actions.view === true,
          create: false,
          edit: false,
          delete: false,
          export: false
        }
      }
    }
  }))

  async function refreshContext() {
    const ctx = await client.request<AccessContext>('/context')
    context.value = ctx
    if (!selectedPolicyId.value || !ctx.policies.some(p => p.id === selectedPolicyId.value)) {
      selectedPolicyId.value = ctx.policies[0]?.id ?? 0
    }
    if (!ctx.roles.some(r => r.id === selectedRoleId.value)) {
      selectedRoleId.value = ctx.roles[0]?.id ?? 1
    }
    menuVersion.value++
    return ctx
  }

  async function load() {
    loading.value = true
    error.value = ''
    try {
      await refreshContext()
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      loading.value = false
    }
    try {
      const rolePerm = await workspace.resource('roles').permissions()
      canManageRoles.value = rolePerm.actions.create === true || rolePerm.actions.edit === true
    } catch {
      canManageRoles.value = false
    }
  }

  watch(selectedBindingUser, (user) => {
    selectedRoles.value = [...(user?.roles ?? [])]
    roleVersion.value = user?.version ?? 1
  }, { immediate: true })

  watch([selectedDepartment, () => context.value?.departmentRoles], ([deptId]) => {
    selectedDepartmentRoles.value = (context.value?.departmentRoles ?? [])
      .filter(r => r.departmentId === deptId)
      .map(({ roleId, includeChildren }) => ({ roleId, includeChildren }))
  }, { immediate: true })

  watch([demoUser, demoRole], () => {
    void load()
  })

  onMounted(load)

  function edit(policy?: AccessPolicy) {
    editing.value = policy
    error.value = ''
    if (policy) {
      Object.assign(draft, {
        code: policy.code,
        name: policy.name,
        description: policy.description,
        enabled: policy.enabled,
        rules: JSON.parse(JSON.stringify(policy.rules)),
        rowRules: JSON.parse(JSON.stringify(policy.rowRules))
      })
    } else {
      Object.assign(draft, {
        code: '',
        name: '',
        description: '',
        enabled: true,
        rules: [],
        rowRules: []
      })
    }
    editorOpen.value = true
  }

  async function persistPolicy(policy: AccessPolicy, nextRules: AccessPolicyRule[], nextRowRules: AccessPolicyRowRule[]) {
    const saved = await client.request<AccessPolicy>('/policies', 'PUT', {
      id: policy.id,
      version: policy.version,
      code: policy.code,
      name: policy.name,
      description: policy.description,
      enabled: policy.enabled,
      rules: nextRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest)),
      rowRules: nextRowRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest))
    })
    await refreshContext()
    selectedPolicyId.value = saved.id
    ruleVersion.value++
    policyVersion.value++
    preview.value = undefined
    return saved
  }

  async function save() {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      const base = editing.value
      const serializeRule = (rule: AccessPolicyRule) => {
        const { id, tableId, ...rest } = rule
        const cleanTableId = ['table', 'column'].includes(rule.resourceType)
          ? (rule.resourceType === 'table' ? rule.resourceId : tableId)
          : rule.resourceType === 'component'
            ? tableId
            : undefined
        return {
          ...(id > 0 ? { id } : {}),
          ...(cleanTableId ? { tableId: cleanTableId } : {}),
          ...rest
        }
      }
      const saved = await client.request<AccessPolicy>('/policies', base ? 'PUT' : 'POST', {
        ...(base ? { id: base.id, version: base.version } : {}),
        code: draft.code.trim(),
        name: draft.name.trim(),
        description: draft.description,
        enabled: draft.enabled,
        rules: draft.rules.map(serializeRule),
        rowRules: draft.rowRules.map(({ id, ...rest }) => (id > 0 ? { id, ...rest } : rest))
      })
      editorOpen.value = false
      await refreshContext()
      selectedPolicyId.value = saved.id
      ruleVersion.value++
      policyVersion.value++
      grantVersion.value++
      preview.value = undefined
      toast.add({ title: text('权限策略已保存', 'Policy saved'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function toggleEnabled(policy: AccessPolicy) {
    if (busy.value || !capabilities.value.policies.edit) return
    busy.value = true
    error.value = ''
    try {
      await client.request('/policies', 'PUT', {
        id: policy.id,
        version: policy.version,
        code: policy.code,
        name: policy.name,
        description: policy.description,
        enabled: !policy.enabled,
        rules: policy.rules,
        rowRules: policy.rowRules
      })
      await refreshContext()
      policyVersion.value++
      grantVersion.value++
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  function openRuleEditor(row?: AccessRuleRow, policyId?: number) {
    if (policyId) selectedPolicyId.value = policyId
    editingRule.value = row
    error.value = ''
    const defaultTableId = ruleTableFilter.value || tableOptions.value[0]?.value || 1
    if (row?.rawRowRule) {
      Object.assign(ruleDraft, {
        resourceType: 'row' as AccessLayer,
        tableId: row.rawRowRule.tableId,
        resourceId: row.rawRowRule.tableId,
        action: row.rawRowRule.action,
        effect: 'allow' as AccessEffect,
        priority: 100,
        enabled: row.rawRowRule.enabled,
        conditions: JSON.parse(JSON.stringify(row.rawRowRule.conditions))
      })
    } else if (row?.rawRule) {
      Object.assign(ruleDraft, {
        resourceType: row.rawRule.resourceType,
        tableId: row.rawRule.tableId ?? defaultTableId,
        resourceId: row.rawRule.resourceId ?? defaultTableId,
        action: row.rawRule.action,
        effect: row.rawRule.effect,
        priority: row.rawRule.priority,
        enabled: row.rawRule.enabled,
        conditions: []
      })
    } else {
      const targetLayer: AccessLayer = layer.value === 'all' ? 'table' : layer.value
      const defaultResourceId = targetLayer === 'api'
        ? (context.value?.catalogue.apis[0]?.id ?? 101)
        : targetLayer === 'menu'
          ? (context.value?.catalogue.menus[0]?.id ?? 1)
          : targetLayer === 'component'
            ? (context.value?.catalogue.components[0]?.id ?? 1)
            : targetLayer === 'role'
              ? (context.value?.roles[0]?.id ?? 1)
              : targetLayer === 'column'
                ? (context.value?.catalogue.tables.find(t => t.id === defaultTableId)?.fields[0]?.id ?? 1001)
                : defaultTableId
      Object.assign(ruleDraft, {
        resourceType: targetLayer,
        tableId: defaultTableId,
        resourceId: defaultResourceId,
        action: targetLayer === 'api' ? 'invoke' : targetLayer === 'role' ? 'assign' : 'view',
        effect: 'allow' as AccessEffect,
        priority: 100,
        enabled: true,
        conditions: targetLayer === 'row' ? [newCondition()] : []
      })
    }
    ruleEditorOpen.value = true
  }

  async function saveRule() {
    const policy = selectedPolicy.value
    if (busy.value || !policy) return
    busy.value = true
    error.value = ''
    try {
      const nextRules = [...policy.rules]
      const nextRowRules = [...policy.rowRules]
      if (ruleDraft.resourceType === 'row') {
        const nextRow: AccessPolicyRowRule = {
          id: editingRule.value?.kind === 'row' ? editingRule.value.rawId : 0,
          tableId: ruleDraft.tableId,
          action: ruleDraft.action,
          enabled: ruleDraft.enabled,
          conditions: ruleDraft.conditions
        }
        const idx = editingRule.value?.kind === 'row' ? nextRowRules.findIndex(r => r.id === editingRule.value!.rawId) : -1
        if (idx >= 0) nextRowRules.splice(idx, 1, nextRow)
        else nextRowRules.push(nextRow)
      } else {
        const rt = ruleDraft.resourceType as AccessRuleLayer
        const nextRule: AccessPolicyRule = {
          id: editingRule.value?.kind === 'rule' ? editingRule.value.rawId : 0,
          resourceType: rt,
          resourceId: ruleDraft.resourceId,
          ...(['table', 'column'].includes(rt) ? { tableId: rt === 'table' ? ruleDraft.resourceId : ruleDraft.tableId } : {}),
          action: ruleDraft.action,
          effect: ruleDraft.effect,
          priority: ruleDraft.priority,
          enabled: ruleDraft.enabled
        }
        const idx = editingRule.value?.kind === 'rule' ? nextRules.findIndex(r => r.id === editingRule.value!.rawId) : -1
        if (idx >= 0) nextRules.splice(idx, 1, nextRule)
        else nextRules.push(nextRule)
      }
      await persistPolicy(policy, nextRules, nextRowRules)
      ruleEditorOpen.value = false
      toast.add({ title: text('规则已保存', 'Rule saved'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function toggleRuleEnabled(row: AccessRuleRow, policyId?: number) {
    const policy = (policyId ? context.value?.policies.find(p => p.id === policyId) : undefined) ?? selectedPolicy.value
    if (busy.value || !policy || !capabilities.value.policies.edit) return
    busy.value = true
    error.value = ''
    try {
      const nextRules = policy.rules.map(r => (row.kind === 'rule' && r.id === row.rawId ? { ...r, enabled: !r.enabled } : r))
      const nextRowRules = policy.rowRules.map(r => (row.kind === 'row' && r.id === row.rawId ? { ...r, enabled: !r.enabled } : r))
      await persistPolicy(policy, nextRules, nextRowRules)
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function deleteRule(row: AccessRuleRow, policyId?: number) {
    const policy = (policyId ? context.value?.policies.find(p => p.id === policyId) : undefined) ?? selectedPolicy.value
    if (busy.value || !policy || !capabilities.value.policies.edit) return
    busy.value = true
    error.value = ''
    try {
      await persistPolicy(
        policy,
        row.kind === 'rule' ? policy.rules.filter(r => r.id !== row.rawId) : policy.rules,
        row.kind === 'row' ? policy.rowRules.filter(r => r.id !== row.rawId) : policy.rowRules
      )
      toast.add({ title: text('规则已删除', 'Rule deleted'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function setMenuRule(menuId: number, effect: AccessEffect | null, policyId?: number) {
    const policy = (policyId ? context.value?.policies.find(p => p.id === policyId) : undefined) ?? selectedPolicy.value
    if (busy.value || !policy || !capabilities.value.policies.edit) return
    busy.value = true
    error.value = ''
    try {
      const remaining = policy.rules.filter(r => !(r.resourceType === 'menu' && r.resourceId === menuId && r.action === 'view'))
      if (effect) {
        remaining.push({
          id: 0,
          resourceType: 'menu',
          resourceId: menuId,
          action: 'view',
          effect,
          priority: effect === 'deny' ? 200 : 100,
          enabled: true
        })
      }
      await persistPolicy(policy, remaining, policy.rowRules)
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  const canDelegateGrants = computed(() =>
    capabilities.value.policies.edit || capabilities.value.bindings.edit || Boolean(context.value?.canGrantAnySubject)
  )

  async function toggleSubjectPolicyBinding(
    subjectType: AccessSubjectType,
    subjectId: number,
    policyId: number,
    includeChildren = false
  ) {
    if (busy.value || !canDelegateGrants.value) return
    busy.value = true
    error.value = ''
    try {
      const existing = (context.value?.bindings ?? []).find(
        b => b.subjectType === subjectType && b.subjectId === subjectId && b.policyId === policyId
      )
      if (existing && existing.enabled) {
        await client.request(`/bindings/${existing.id}`, 'DELETE')
      } else if (existing) {
        await client.request('/bindings', 'PUT', {
          id: existing.id,
          version: existing.version,
          policyId: existing.policyId,
          subjectType: existing.subjectType,
          subjectId: existing.subjectId,
          ...(subjectType === 'department' ? { includeChildren: Boolean(existing.includeChildren) } : {}),
          enabled: true,
          description: existing.description
        })
      } else {
        await client.request('/bindings', 'POST', {
          policyId,
          subjectType,
          subjectId,
          ...(subjectType === 'department' ? { includeChildren } : {}),
          enabled: true,
          description: `${subjectType === 'role' ? text('角色授权绑定', 'Role binding') : subjectType === 'department' ? text('部门直绑', 'Dept binding') : text('成员直绑', 'User binding')} · ${subjectName({ subjectType, subjectId })}`
        })
      }
      await refreshContext()
      grantVersion.value++
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function setDepartmentPolicyIncludeChildren(binding: AccessPolicyBinding, includeChildren: boolean) {
    if (busy.value || !canDelegateGrants.value) return
    busy.value = true
    error.value = ''
    try {
      await client.request('/bindings', 'PUT', {
        id: binding.id,
        version: binding.version,
        policyId: binding.policyId,
        subjectType: binding.subjectType,
        subjectId: binding.subjectId,
        includeChildren,
        enabled: binding.enabled,
        description: binding.description
      })
      await refreshContext()
      grantVersion.value++
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function toggleUserDirectRole(userId: number, roleId: number, checked: boolean) {
    const user = context.value?.users.find(u => u.id === userId)
    if (busy.value || !user || !canDelegateGrants.value) return
    busy.value = true
    error.value = ''
    try {
      const nextRoleIds = checked
        ? [...new Set([...user.roles, roleId])]
        : user.roles.filter(id => id !== roleId)
      await client.request(`/users/${userId}/roles`, 'PUT', {
        id: userId,
        version: user.version ?? 1,
        roles: nextRoleIds.map(id => ({ id }))
      })
      await refreshContext()
      preview.value = undefined
      toast.add({ title: text('用户角色已更新', 'User roles updated'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function setDepartmentSharedRoles(departmentId: number, roles: { roleId: number, includeChildren: boolean }[]) {
    if (busy.value || !canDelegateGrants.value) return
    busy.value = true
    error.value = ''
    try {
      await client.request(`/departments/${departmentId}/roles`, 'PUT', { roles })
      await refreshContext()
      preview.value = undefined
      toast.add({ title: text('部门共享角色已更新', 'Department shared roles updated'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function toggleRolePolicyBinding(roleId: number, policyId: number) {
    return toggleSubjectPolicyBinding('role', roleId, policyId)
  }

  function editBinding(binding?: AccessPolicyBinding, presetPolicyId?: number) {
    editingBinding.value = binding
    bindingGrantMode.value = 'policy'
    error.value = ''
    if (binding) {
      Object.assign(bindingDraft, {
        policyId: binding.policyId,
        subjectType: binding.subjectType,
        subjectId: binding.subjectId,
        includeChildren: Boolean(binding.includeChildren),
        enabled: binding.enabled,
        description: binding.description
      })
    } else {
      Object.assign(bindingDraft, {
        policyId: presetPolicyId || selectedPolicy.value?.id || context.value?.policies[0]?.id || 1,
        subjectType: 'role' as AccessSubjectType,
        subjectId: context.value?.roles[0]?.id ?? 1,
        includeChildren: false,
        enabled: true,
        description: ''
      })
    }
    bindingEditorOpen.value = true
  }

  function defaultActionForLayer(resourceType: AccessRuleLayer) {
    if (resourceType === 'role') return 'assign'
    if (resourceType === 'api') return 'invoke'
    return 'view'
  }

  function openExceptionBinding(preset?: {
    subjectType?: AccessSubjectType
    subjectId?: number
    resourceType?: AccessRuleLayer
    tableId?: number
    resourceId?: number
  }) {
    editingBinding.value = undefined
    bindingGrantMode.value = 'exception'
    error.value = ''
    const defaultTableId = preset?.tableId || tableOptions.value[0]?.value || 1
    const firstFieldId = context.value?.catalogue.tables.find(t => t.id === defaultTableId)?.fields[0]?.id ?? 1001
    const rType = preset?.resourceType ?? 'column'
    Object.assign(bindingDraft, {
      policyId: selectedPolicy.value?.id || context.value?.policies[0]?.id || 1,
      subjectType: preset?.subjectType ?? 'role',
      subjectId: preset?.subjectId ?? (roleOptions.value[0]?.value ?? 1),
      includeChildren: false,
      enabled: true,
      description: ''
    })
    Object.assign(exceptionDraft, {
      name: '',
      resourceType: rType,
      tableId: defaultTableId,
      resourceId: preset?.resourceId ?? firstFieldId,
      action: defaultActionForLayer(rType),
      effect: 'deny' as AccessEffect,
      priority: 200
    })
    bindingEditorOpen.value = true
  }

  async function saveBinding() {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      if (!editingBinding.value && bindingGrantMode.value === 'exception') {
        const targetName = ruleResourceName({
          resourceType: exceptionDraft.resourceType,
          resourceId: exceptionDraft.resourceId,
          tableId: exceptionDraft.tableId
        })
        const sName = subjectName({ subjectType: bindingDraft.subjectType, subjectId: bindingDraft.subjectId })
        const effectText = exceptionDraft.effect === 'deny' ? text('拒绝', 'Deny') : text('允许', 'Allow')
        const autoName = exceptionDraft.name.trim() || `${text('例外', 'Exception')} · ${effectText} ${sName} · ${targetName} (${actionLabel(exceptionDraft.action)})`
        const created = await client.request<AccessPolicy>('/policies', 'POST', {
          code: `quick-${Date.now().toString(36).slice(-5)}`,
          name: autoName,
          description: `${text('额外授权创建', 'Created via exception assignment')} · ${sName}`,
          enabled: true,
          rules: [{
            resourceType: exceptionDraft.resourceType,
            resourceId: exceptionDraft.resourceId,
            ...(['table', 'column'].includes(exceptionDraft.resourceType)
              ? { tableId: exceptionDraft.resourceType === 'table' ? exceptionDraft.resourceId : exceptionDraft.tableId }
              : {}),
            action: exceptionDraft.action,
            effect: exceptionDraft.effect,
            priority: exceptionDraft.priority,
            enabled: true
          }],
          rowRules: []
        })
        await client.request('/bindings', 'POST', {
          policyId: created.id,
          subjectType: bindingDraft.subjectType,
          subjectId: bindingDraft.subjectId,
          ...(bindingDraft.subjectType === 'department' ? { includeChildren: Boolean(bindingDraft.includeChildren) } : {}),
          enabled: true,
          description: autoName
        })
        bindingEditorOpen.value = false
        await refreshContext()
        ruleVersion.value++
        policyVersion.value++
        grantVersion.value++
        preview.value = undefined
        toast.add({ title: text('额外授权已生效', 'Exception assignment applied'), color: 'success' })
        return
      }
      const body = {
        policyId: bindingDraft.policyId,
        subjectType: bindingDraft.subjectType,
        subjectId: bindingDraft.subjectId,
        ...(bindingDraft.subjectType === 'department' ? { includeChildren: Boolean(bindingDraft.includeChildren) } : {}),
        enabled: bindingDraft.enabled,
        description: bindingDraft.description,
        ...(editingBinding.value ? { id: editingBinding.value.id, version: editingBinding.value.version } : {})
      }
      await client.request('/bindings', editingBinding.value ? 'PUT' : 'POST', body)
      bindingEditorOpen.value = false
      await refreshContext()
      grantVersion.value++
      preview.value = undefined
      toast.add({ title: text('策略分配已保存', 'Policy binding saved'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function toggleBindingEnabled(binding: AccessPolicyBinding) {
    if (busy.value || !capabilities.value.policies.edit) return
    busy.value = true
    error.value = ''
    try {
      await client.request('/bindings', 'PUT', {
        id: binding.id,
        version: binding.version,
        policyId: binding.policyId,
        subjectType: binding.subjectType,
        subjectId: binding.subjectId,
        ...(binding.subjectType === 'department' ? { includeChildren: Boolean(binding.includeChildren) } : {}),
        enabled: !binding.enabled,
        description: binding.description
      })
      await refreshContext()
      grantVersion.value++
      preview.value = undefined
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function openRoleModal(role?: { id: number, name: string, status: string, description?: string }) {
    editingRole.value = role
    if (role) {
      Object.assign(roleDraft, {
        name: role.name,
        description: role.description ?? '',
        status: role.status === 'inactive' ? 'inactive' : 'active'
      })
      roleModalOpen.value = true
      try {
        const fresh = await workspace.resource('roles').detail(role.id)
        editingRole.value = { ...role, version: fresh.version, description: String(fresh.description ?? '') }
        roleDraft.description = String(fresh.description ?? '')
      } catch {
        // Keep snapshot if detail endpoint is restricted
      }
      return
    }
    Object.assign(roleDraft, {
      name: '',
      description: '',
      status: 'active'
    })
    roleModalOpen.value = true
  }

  async function saveRole() {
    if (roleBusy.value || !roleDraft.name.trim()) return
    roleBusy.value = true
    try {
      const rolesApi = workspace.resource('roles')
      const payload = {
        name: roleDraft.name.trim(),
        description: roleDraft.description.trim() || roleDraft.name.trim(),
        status: roleDraft.status
      }
      if (editingRole.value) {
        await rolesApi.update({
          id: editingRole.value.id,
          version: Number(editingRole.value.version ?? 1),
          ...payload
        })
        toast.add({ title: text('角色已更新', 'Role updated'), color: 'success' })
      } else {
        const created = await rolesApi.create(payload)
        selectedRoleId.value = Number(created.id)
        toast.add({ title: text('角色已创建', 'Role created'), color: 'success' })
      }
      roleModalOpen.value = false
      await refreshContext()
    } catch (err: any) {
      toast.add({ title: err?.message ?? text('保存失败', 'Save failed'), color: 'error' })
    } finally {
      roleBusy.value = false
    }
  }

  async function deleteRole(roleId: number) {
    if (roleBusy.value) return
    roleBusy.value = true
    try {
      await workspace.resource('roles').delete(roleId)
      await refreshContext()
      toast.add({ title: text('角色已删除', 'Role deleted'), color: 'success' })
    } catch (err: any) {
      toast.add({ title: err?.message ?? text('删除失败', 'Delete failed'), color: 'error' })
    } finally {
      roleBusy.value = false
    }
  }

  function jumpToGrants(subjectKey: string) {
    const [type, rawId] = subjectKey.split(':')
    const id = Number(rawId)
    section.value = 'roles'
    if (type === 'user' && Number.isFinite(id)) {
      grantTab.value = 'member'
      selectedUser.value = id
    } else if (type === 'department' && Number.isFinite(id)) {
      grantTab.value = 'department'
      selectedDepartment.value = id
    } else if (type === 'role' && Number.isFinite(id)) {
      grantTab.value = 'role'
      selectedRoleId.value = id
    }
  }

  async function jumpToPolicyGrants(policyId: number) {
    policyFilter.value = policyId
    subjectFilter.value = 'all'
    grantVersion.value++
    await navigateTo('/examples/manage/grants')
  }

  async function saveRoles() {
    if (busy.value || !changedRoles.value) return
    busy.value = true
    error.value = ''
    try {
      await client.request(`/users/${selectedUser.value}/roles`, 'PUT', {
        id: selectedUser.value,
        version: roleVersion.value,
        roles: selectedRoles.value.map(id => ({ id }))
      })
      await refreshContext()
      toast.add({ title: text('用户角色已更新', 'User roles updated'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function saveDepartmentRoles() {
    if (busy.value || !changedDepartmentRoles.value) return
    busy.value = true
    error.value = ''
    try {
      await client.request(`/departments/${selectedDepartment.value}/roles`, 'PUT', {
        roles: selectedDepartmentRoles.value
      })
      await refreshContext()
      toast.add({ title: text('部门共享角色已更新', 'Department shared roles updated'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }

  async function inspect() {
    if (!capabilities.value.preview.view) return
    const current = ++previewGeneration
    previewing.value = true
    error.value = ''
    try {
      const data = await client.request<AccessPreview>('/preview', 'POST', {
        userId: selectedUser.value,
        resource: activeTable.value?.key ?? 'users'
      })
      if (current === previewGeneration) preview.value = data
    } catch (cause) {
      if (current === previewGeneration) error.value = (cause as Error).message
    } finally {
      if (current === previewGeneration) previewing.value = false
    }
  }

  async function impersonate(payload?: { userId?: number, resourceKey?: string }) {
    demoUser.value = payload?.userId ?? selectedUser.value
    demoRole.value = 'admin'
    await navigateTo(`/examples/manage/${payload?.resourceKey ?? activeTable.value?.key ?? 'users'}`)
  }

  async function switchToAdmin() {
    demoRole.value = 'admin'
    demoUser.value = 1
    try {
      await client.request('/reset-demo', 'POST')
      await load()
      toast.add({ title: text('已恢复管理员视角与默认策略', 'Restored Admin view & default policies'), color: 'success' })
    } catch {
      // Ignore reset errors if already clean
    }
  }

  return {
    text,
    identity: workspace.identity,
    context,
    capabilities,
    visibleSections,
    section,
    grantTab,
    rolesSubMode,
    selectedRoleId,
    selectedPolicyId,
    selectedPolicy,
    policySearch,
    policyStatusFilter,
    policyTableFilter,
    filteredPolicies,
    layer,
    ruleTableFilter,
    resourceId,
    subjectFilter,
    policyFilter,
    roleFilter,
    loading,
    busy,
    error,
    editorOpen,
    editing,
    ruleEditorOpen,
    editingRule,
    bindingEditorOpen,
    bindingGrantMode,
    editingBinding,
    canManageRoles,
    roleModalOpen,
    editingRole,
    roleBusy,
    roleDraft,
    preview,
    previewing,
    selectedUser,
    selectedDepartment,
    bindingMode,
    selectedRoles,
    selectedDepartmentRoles,
    changedRoles,
    changedDepartmentRoles,
    roleSearch,
    ruleVersion,
    grantVersion,
    policyVersion,
    draft,
    ruleDraft,
    bindingDraft,
    exceptionDraft,
    layers,
    table: activeTable,
    tableOptions,
    filterTableOptions,
    userOptions,
    roleOptions,
    departmentOptions,
    policyOptions,
    filterPolicyOptions,
    menuOptions,
    componentOptions,
    bindingSubjects,
    actionLabel,
    selectedBindingUser,
    selectedBindingDepartment,
    subjectName,
    policyName,
    policyBindingsFor,
    ruleResourceName,
    rowRuleTableName,
    formatRowScope,
    subjectOptions,
    bindingRoles,
    policiesSource,
    grantsSource,
    usersSource,
    load,
    edit,
    save,
    toggleEnabled,
    openRuleEditor,
    saveRule,
    toggleRuleEnabled,
    deleteRule,
    setMenuRule,
    toggleSubjectPolicyBinding,
    setDepartmentPolicyIncludeChildren,
    toggleUserDirectRole,
    setDepartmentSharedRoles,
    toggleRolePolicyBinding,
    editBinding,
    openExceptionBinding,
    saveBinding,
    toggleBindingEnabled,
    openRoleModal,
    saveRole,
    deleteRole,
    jumpToGrants,
    jumpToPolicyGrants,
    saveRoles,
    saveDepartmentRoles,
    inspect,
    impersonate,
    querySubjects,
    queryPolicies,
    fetchSubjectAccess,
    fetchTargetPreview,
    switchToAdmin,
    newCondition
  }
}
