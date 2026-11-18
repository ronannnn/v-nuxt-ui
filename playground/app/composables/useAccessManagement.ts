import { createInfraClient } from '#v/infra/client'
import type { AccessContext, AccessLayer, AccessPolicy, AccessPreview, AccessCondition } from '../../shared/access'

export function useAccessManagement() {
  const { text } = useLibraryLocale()
  const route = useRoute()
  const toast = useToast()
  const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
  const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
  const client = createInfraClient({ baseURL: '/api/access', headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': demoRole.value }) })
  const context = shallowRef<AccessContext>()
  const policies = shallowRef<AccessPolicy[]>([])
  const assignmentPolicies = shallowRef<AccessPolicy[]>([])
  let previewGeneration = 0
  let assignmentGeneration = 0
  const layer = ref<AccessLayer>('table')
  const section = ref(route.query.tab === 'bindings' ? 'bindings' : 'policies')
  const resourceId = ref(1)
  const subjectFilter = ref('all')
  const page = ref(1)
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')
  const editorOpen = ref(false)
  const editing = ref<AccessPolicy>()
  const deleting = ref<AccessPolicy>()
  const preview = shallowRef<AccessPreview>()
  const previewing = ref(false)
  const selectedUser = ref(Number(route.query.user) || 2)
  const selectedRoles = ref<number[]>([])
  const roleVersion = ref(0)
  const roleSearch = ref('')
  const newCondition = (): AccessCondition => ({ groupNo: 1, joinType: 'and', fieldKey: table.value?.fields[0]?.key ?? 'id', operator: 'eq', valueSource: 'literal', valueLiteral: '', enabled: true })
  const draft = reactive({ name: '', subjectType: 'role' as 'user' | 'role', subjectId: 2, resourceType: 'table' as AccessLayer, resourceId: 1, tableId: 1, action: 'view', effect: 'allow' as 'allow' | 'deny', priority: 100, enabled: true, description: '', conditions: [] as AccessCondition[] })
  const layers = computed(() => [
    { value: 'api', label: text('接口权限', 'API'), icon: 'i-lucide-plug' },
    { value: 'table', label: text('表权限', 'Table'), icon: 'i-lucide-table-2' },
    { value: 'column', label: text('列权限', 'Column'), icon: 'i-lucide-columns-3' },
    { value: 'row', label: text('行权限', 'Row'), icon: 'i-lucide-list-filter' }
  ])
  const table = computed(() => context.value?.catalogue.tables.find(t => t.id === resourceId.value))
  const draftTable = computed(() => context.value?.catalogue.tables.find(t => t.id === draft.tableId))
  const tableOptions = computed(() => context.value?.catalogue.tables.map(t => ({ label: t.label, value: t.id })) ?? [])
  const userOptions = computed(() => context.value?.users.map(u => ({ label: `${u.nickname} · ${u.username}`, value: u.id, disabled: u.status === 'inactive' && u.id !== 1 })) ?? [])
  const roleOptions = computed(() => context.value?.roles.map(r => ({ label: r.name, value: r.id, disabled: r.status !== 'active' })) ?? [])
  const subjects = computed(() => draft.subjectType === 'role' ? roleOptions.value : userOptions.value)
  const actions = computed(() => draft.resourceType === 'role' ? ['assign'] : draft.resourceType === 'api' ? ['invoke'] : draft.resourceType === 'column' ? ['view', 'create', 'edit', 'filter', 'sort', 'export'] : ['view', 'create', 'edit', 'delete', 'export'])
  const actionLabel = (action: string) => ({ assign: text('分配角色', 'Assign role'), invoke: text('调用', 'Invoke'), view: text('读取', 'Read'), create: text('创建', 'Create'), edit: text('编辑', 'Edit'), delete: text('删除', 'Delete'), export: text('导出', 'Export'), filter: text('筛选', 'Filter'), sort: text('排序', 'Sort') }[action] ?? action)
  const selectedBindingUser = computed(() => context.value?.users.find(u => u.id === selectedUser.value))
  const changedRoles = computed(() => JSON.stringify([...selectedRoles.value].sort()) !== JSON.stringify([...(selectedBindingUser.value?.roles ?? [])].sort()))
  function subjectName(p: Pick<AccessPolicy, 'subjectType' | 'subjectId'>) {
    return p.subjectType === 'role' ? context.value?.roles.find(r => r.id === p.subjectId)?.name ?? `#${p.subjectId}` : context.value?.users.find(u => u.id === p.subjectId)?.nickname ?? `#${p.subjectId}`
  }
  function resourceName(p: AccessPolicy) {
    if (p.resourceType === 'role') return context.value?.roles.find(role => role.id === p.resourceId)?.name ?? '—'
    if (p.resourceType === 'api') return context.value?.catalogue.apis.find(a => a.id === p.resourceId)?.key ?? '—'
    if (p.resourceType === 'column') return context.value?.catalogue.tables.flatMap(t => t.fields.map(f => ({ ...f, table: t.label }))).find(f => f.id === p.resourceId)?.label ?? '—'
    return context.value?.catalogue.tables.find(t => t.id === (p.tableId ?? p.resourceId))?.label ?? '—'
  }
  const filtered = computed(() => policies.value.filter(p => subjectFilter.value === 'all' || `${p.subjectType}:${p.subjectId}` === subjectFilter.value).sort((a, b) => b.priority - a.priority || a.id - b.id))
  const rows = computed(() => filtered.value.slice((page.value - 1) * 10, page.value * 10))
  const subjectOptions = computed(() => [{ label: text('全部授权对象', 'All subjects'), value: 'all' }, ...(context.value?.roles ?? []).map(r => ({ label: `${text('角色', 'Role')} · ${r.name}`, value: `role:${r.id}` })), ...(context.value?.users ?? []).map(u => ({ label: `${text('用户', 'User')} · ${u.nickname} #${u.id}`, value: `user:${u.id}` }))])
  const bindingRoles = computed(() => (context.value?.roles ?? []).filter(r => r.name.includes(roleSearch.value)))
  const directPolicies = computed(() => policies.value.filter(p => p.subjectType === 'user' && p.subjectId === selectedUser.value))
  let requestGeneration = 0
  async function loadPolicies() {
    if (!context.value) return
    const current = ++requestGeneration
    loading.value = true
    error.value = ''
    try {
      const data = await client.request<AccessPolicy[]>(`/policies?layer=${layer.value}&tableId=${resourceId.value}`)
      if (current === requestGeneration) policies.value = data
    } catch (cause) {
      if (current === requestGeneration) error.value = (cause as Error).message
    } finally {
      if (current === requestGeneration) loading.value = false
    }
  }
  async function load() {
    loading.value = true
    error.value = ''
    try {
      context.value = await client.request<AccessContext>('/context')
      syncRoles()
      await loadPolicies()
    } catch (cause) {
      error.value = (cause as Error).message
      loading.value = false
    }
  }
  function syncRoles() {
    selectedRoles.value = [...(selectedBindingUser.value?.roles ?? [])]
    roleVersion.value = selectedBindingUser.value?.version ?? 0
    previewGeneration++
    previewing.value = false
    preview.value = undefined
  }
  watch(selectedUser, syncRoles)
  watch([layer, resourceId, subjectFilter], () => {
    page.value = 1
  })
  watch([layer, resourceId], loadPolicies)
  watch(resourceId, () => {
    previewGeneration++
    previewing.value = false
    preview.value = undefined
  })
  onMounted(load)
  function setDraftTable(id: number) {
    draft.tableId = id
    draft.resourceId = draft.resourceType === 'column' ? context.value?.catalogue.tables.find(t => t.id === id)?.fields[0]?.id ?? 0 : draft.resourceType === 'api' ? context.value?.catalogue.apis.find(a => a.tableId === id)?.id ?? 0 : id
    draft.conditions = []
  }
  function edit(policy?: AccessPolicy) {
    error.value = ''
    editing.value = policy
    Object.assign(draft, policy ? JSON.parse(JSON.stringify(policy)) : { name: '', subjectType: 'role', subjectId: 2, resourceType: layer.value, resourceId: resourceId.value, tableId: resourceId.value, action: layer.value === 'api' ? 'invoke' : 'view', effect: 'allow', priority: 100, enabled: true, description: '', conditions: [] })
    if (!policy) setDraftTable(resourceId.value)
    if (draft.resourceType === 'row' && !draft.conditions.length) draft.conditions = [newCondition()]
    editorOpen.value = true
    if (draft.resourceType === 'role') void loadAssignments(draft.resourceId)
  }
  async function loadAssignments(roleId: number) {
    const current = ++assignmentGeneration
    assignmentPolicies.value = []
    try {
      const data = await client.request<AccessPolicy[]>(`/policies?layer=role&resourceId=${roleId}`)
      if (current === assignmentGeneration) assignmentPolicies.value = data
    } catch (cause) {
      if (current === assignmentGeneration) error.value = (cause as Error).message
    }
  }
  function editAssignment(roleId: number) {
    edit()
    Object.assign(draft, { resourceType: 'role', resourceId: roleId, action: 'assign', name: `${text('分配角色', 'Assign role')} · ${context.value?.roles.find(r => r.id === roleId)?.name ?? roleId}`, subjectId: 1, conditions: [] })
    void loadAssignments(roleId)
  }
  async function save() {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      const body = { name: draft.name, subjectType: draft.subjectType, subjectId: draft.subjectId, resourceType: draft.resourceType, ...(draft.resourceType !== 'row' ? { resourceId: draft.resourceId } : {}), ...(!['api', 'role'].includes(draft.resourceType) ? { tableId: draft.resourceType === 'table' ? draft.resourceId : draft.tableId } : {}), action: draft.action, effect: draft.effect, priority: draft.priority, enabled: draft.enabled, description: draft.description, conditions: draft.resourceType === 'row' ? draft.conditions : [], ...(editing.value ? { id: editing.value.id, version: editing.value.version } : {}) }
      await client.request('/policies', editing.value ? 'PUT' : 'POST', body)
      editorOpen.value = false
      await loadPolicies()
      context.value = await client.request<AccessContext>('/context')
      preview.value = undefined
      toast.add({ title: text('权限策略已保存', 'Policy saved'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }
  async function remove() {
    if (!deleting.value || busy.value) return
    busy.value = true
    try {
      await client.request(`/policies/${deleting.value.id}`, 'DELETE')
      deleting.value = undefined
      await loadPolicies()
      preview.value = undefined
      context.value = await client.request<AccessContext>('/context')
      if (draft.resourceType === 'role') await loadAssignments(draft.resourceId)
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }
  async function saveRoles() {
    if (busy.value || !changedRoles.value) return
    busy.value = true
    error.value = ''
    try {
      await client.request(`/users/${selectedUser.value}/roles`, 'PUT', { id: selectedUser.value, version: roleVersion.value, roles: selectedRoles.value.map(id => ({ id })) })
      await load()
      toast.add({ title: text('用户角色已更新', 'User roles updated'), color: 'success' })
    } catch (cause) {
      error.value = (cause as Error).message
    } finally {
      busy.value = false
    }
  }
  async function inspect() {
    const current = ++previewGeneration
    previewing.value = true
    error.value = ''
    try {
      const data = await client.request<AccessPreview>('/preview', 'POST', { userId: selectedUser.value, resource: table.value?.key ?? 'users' })
      if (current === previewGeneration) preview.value = data
    } catch (cause) {
      if (current === previewGeneration) error.value = (cause as Error).message
    } finally {
      if (current === previewGeneration) previewing.value = false
    }
  }
  async function impersonate() {
    demoUser.value = selectedUser.value
    demoRole.value = 'admin'
    await navigateTo(`/examples/manage/${table.value?.key ?? 'users'}`)
  }
  return { text, context, policies, assignmentPolicies, loadAssignments, layer, section, resourceId, subjectFilter, page, loading, busy, error, editorOpen, editing, deleting, preview, previewing, selectedUser, selectedRoles, changedRoles, roleSearch, draft, layers, table, draftTable, tableOptions, userOptions, roleOptions, subjects, actions, actionLabel, selectedBindingUser, subjectName, resourceName, filtered, rows, subjectOptions, bindingRoles, directPolicies, load, loadPolicies, setDraftTable, edit, editAssignment, save, remove, saveRoles, inspect, impersonate, newCondition }
}
