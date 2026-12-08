<script setup lang="ts">
import FilterGroup from '#v/components/table/query/filter/FilterGroup.vue'
import FilterValue from '#v/components/table/query/filter/FilterValue.vue'
import { useTableAppearance } from '#v/composables/table/useTableAppearance'
import type { FieldMetadata, Filter, QueryMetadata } from '#v/infra/contracts'
import type { AccessCondition, AccessConditionValueExpr, AccessContext, AccessDepartment, AccessFieldSemantic } from '../../../shared/access'

type AccessTableField = AccessContext['catalogue']['tables'][number]['fields'][number]

const props = defineProps<{
  fields: AccessTableField[]
  tableKey?: string
  departments?: AccessDepartment[]
  users?: AccessContext['users']
  disabled?: boolean
}>()

const model = defineModel<AccessCondition[]>({ required: true })
const { text } = useLibraryLocale()
const tableAppearance = useTableAppearance()

const numericTypes = new Set(['integer', 'unsigned', 'number', 'decimal'])
const ctxListExprs = new Set<AccessConditionValueExpr>(['ctx.departmentTreeIds', 'ctx.managedDepartmentIds'])

const ctxExprOptions = computed<{ label: string, value: AccessConditionValueExpr }[]>(() => [
  { label: text('当前登录用户', 'Current user'), value: 'ctx.userId' },
  { label: text('当前用户名', 'Current username'), value: 'ctx.username' },
  { label: text('当前用户所属部门', 'Current user dept'), value: 'ctx.departmentId' },
  { label: text('当前用户所属部门及子部门', 'Current user dept & sub-depts'), value: 'ctx.departmentTreeIds' },
  { label: text('当前用户分管部门及子部门', 'Managed depts & sub-depts'), value: 'ctx.managedDepartmentIds' }
])

const usernameModeOptions = computed(() => [
  { label: text('固定值', 'Fixed'), value: 'literal' },
  { label: text('当前登录用户名', 'Current username'), value: 'ctx' }
])

const menuUi = {
  content: 'min-w-56'
}

function fieldSemanticOf(fieldKey: string): AccessFieldSemantic | undefined {
  const configured = props.fields.find(f => f.key === fieldKey)?.semantic
  if (configured) return configured
  if (fieldKey === 'departmentId' || fieldKey === 'parentId' || (props.tableKey === 'departments' && fieldKey === 'id')) return 'department'
  if (fieldKey === 'createdBy' || fieldKey === 'updatedBy' || fieldKey === 'leaderId' || fieldKey === 'ownerId' || (props.tableKey === 'users' && fieldKey === 'id')) return 'user'
  if (fieldKey === 'username' || fieldKey === 'actor') return 'username'
  if (fieldKey === 'roleId') return 'role'
  return undefined
}

const deptMap = computed(() => new Map((props.departments ?? []).map(d => [d.id, d])))

const deptChildrenMap = computed(() => {
  const map = new Map<number, AccessDepartment[]>()
  for (const dept of props.departments ?? []) {
    const pid = dept.parentId || 0
    map.set(pid, [...(map.get(pid) ?? []), dept])
  }
  for (const list of map.values()) {
    list.sort((a, b) => (a.sort - b.sort) || (a.id - b.id))
  }
  return map
})

const userOptions = computed(() =>
  (props.users ?? []).map(u => ({
    label: `${u.nickname} (${u.username})`,
    value: u.id
  }))
)

interface DeptTreeNode {
  id: number
  label: string
  children?: DeptTreeNode[]
}

const deptTree = computed<DeptTreeNode[]>(() => {
  const depts = props.departments ?? []
  if (!depts.length) return []
  const byId = deptMap.value
  const roots = depts
    .filter(d => !d.parentId || !byId.has(d.parentId))
    .sort((a, b) => (a.sort - b.sort) || (a.id - b.id))
  const visiting = new Set<number>()
  const build = (dept: AccessDepartment): DeptTreeNode | null => {
    if (visiting.has(dept.id)) return null
    visiting.add(dept.id)
    const children = (deptChildrenMap.value.get(dept.id) ?? [])
      .map(build)
      .filter((c): c is DeptTreeNode => c !== null)
    visiting.delete(dept.id)
    return {
      id: dept.id,
      label: dept.name,
      ...(children.length ? { children } : {})
    }
  }
  return roots.map(build).filter((n): n is DeptTreeNode => n !== null)
})

const deptExpanded = ref<number[]>([])

watch(deptTree, (nodes) => {
  const parentIds: number[] = []
  const walk = (list: DeptTreeNode[]) => {
    for (const n of list) {
      if (n.children?.length) {
        parentIds.push(n.id)
        walk(n.children)
      }
    }
  }
  walk(nodes)
  deptExpanded.value = parentIds
}, { immediate: true })

function toggleDeptExpand(id: number) {
  if (deptExpanded.value.includes(id)) {
    deptExpanded.value = deptExpanded.value.filter(x => x !== id)
  } else {
    deptExpanded.value = [...deptExpanded.value, id]
  }
}

function filterDeptTree(nodes: DeptTreeNode[], q: string): DeptTreeNode[] {
  const out: DeptTreeNode[] = []
  for (const node of nodes) {
    const selfMatch = node.label.toLowerCase().includes(q)
    const matchedChildren = node.children?.length ? filterDeptTree(node.children, q) : []
    if (selfMatch || matchedChildren.length) {
      out.push({
        ...node,
        children: matchedChildren.length ? matchedChildren : (selfMatch ? node.children : undefined)
      })
    }
  }
  return out
}

interface FlatDeptNode {
  node: DeptTreeNode
  depth: number
  hasChildren: boolean
}

function flatDeptTree(query: string): FlatDeptNode[] {
  const q = query.trim().toLowerCase()
  const source = q ? filterDeptTree(deptTree.value, q) : deptTree.value
  const out: FlatDeptNode[] = []
  const walk = (nodes: DeptTreeNode[], depth: number) => {
    for (const node of nodes) {
      const hasChildren = Boolean(node.children?.length)
      out.push({ node, depth, hasChildren })
      if (hasChildren && (q || deptExpanded.value.includes(node.id))) {
        walk(node.children!, depth + 1)
      }
    }
  }
  walk(source, 0)
  return out
}

function splitHighlight(label: string, query: string): { text: string, match: boolean }[] {
  const q = query.trim()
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

const deptSearch = ref('')
const userSearch = ref('')
const openPopoverKey = ref<string | null>(null)
const ruleIds = new WeakMap<Filter, number>()
let nextRuleUid = 0

function popoverKeyFor(rule: Filter, kind: 'dept' | 'user'): string {
  if (!ruleIds.has(rule)) ruleIds.set(rule, nextRuleUid++)
  return `${kind}-${ruleIds.get(rule)}`
}

function setPopoverOpen(key: string, open: boolean) {
  openPopoverKey.value = open ? key : (openPopoverKey.value === key ? null : openPopoverKey.value)
  if (!open) {
    deptSearch.value = ''
    userSearch.value = ''
  }
}

const metadata = computed<QueryMetadata>(() => ({
  fields: props.fields.map((f): FieldMetadata => ({
    key: f.key,
    type: f.type,
    ...(f.enum ? { enum: f.enum } : {}),
    nullable: true,
    operators: numericTypes.has(f.type)
      ? ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'is_null', 'is_not_null']
      : ['eq', 'ne', 'contains', 'starts_with', 'ends_with', 'in', 'not_in', 'is_null', 'is_not_null'],
    readable: true,
    filterable: true,
    sortable: true,
    aggregatable: false,
    groupable: false
  })),
  relations: [],
  paginationModes: ['offset'],
  maxPageSize: 100
}))

const fieldLabels = computed<Record<string, string>>(() =>
  Object.fromEntries(props.fields.map(f => [f.key, f.label]))
)

function toFilterOp(op: AccessCondition['operator']): string {
  if (op === 'like') return 'contains'
  if (op === 'start_like') return 'starts_with'
  if (op === 'end_like') return 'ends_with'
  return op
}

function toAccessOp(op: string): AccessCondition['operator'] {
  if (op === 'contains') return 'like'
  if (op === 'starts_with') return 'start_like'
  if (op === 'ends_with') return 'end_like'
  return op as AccessCondition['operator']
}

function isCtxExpr(val: unknown): val is AccessConditionValueExpr {
  return typeof val === 'string' && val.startsWith('ctx.')
}

function isCtxValue(rule: Filter): boolean {
  if (!('field' in rule)) return false
  if (isCtxExpr(rule.value)) return true
  return Array.isArray(rule.value) && rule.value.length === 1 && isCtxExpr(rule.value[0])
}

function ctxValueOf(rule: Filter): AccessConditionValueExpr {
  if (!('field' in rule)) return 'ctx.userId'
  if (isCtxExpr(rule.value)) return rule.value
  if (Array.isArray(rule.value) && isCtxExpr(rule.value[0])) return rule.value[0]
  return 'ctx.userId'
}

function conditionToFilter(c: AccessCondition): Filter {
  const op = toFilterOp(c.operator)
  if (op.startsWith('is_')) return { field: c.fieldKey, op: op as 'is_null' | 'is_not_null' }
  if (c.valueSource === 'ctx') {
    const expr = c.valueExpr ?? 'ctx.userId'
    if (op === 'in' || op === 'not_in') return { field: c.fieldKey, op, value: [expr] } as Filter
    return { field: c.fieldKey, op, value: expr } as Filter
  }
  const raw = c.valueLiteral ?? ''
  if (op === 'in' || op === 'not_in') {
    const parts = raw ? raw.split(',').map(v => v.trim()).filter(Boolean) : []
    return { field: c.fieldKey, op, value: parts } as Filter
  }
  const field = props.fields.find(f => f.key === c.fieldKey)
  if (field && numericTypes.has(field.type)) {
    const num = raw.trim() ? Number(raw) : null
    return { field: c.fieldKey, op, value: Number.isFinite(num) ? num : null } as Filter
  }
  return { field: c.fieldKey, op, value: raw } as Filter
}

function conditionsToState(list: AccessCondition[]): { filters: Filter[], logic: 'and' | 'or' } {
  const enabled = list.filter(c => c.enabled)
  if (!enabled.length) return { filters: [], logic: 'and' }
  const groups = new Map<number, AccessCondition[]>()
  for (const c of enabled) {
    const g = groups.get(c.groupNo) ?? []
    g.push(c)
    groups.set(c.groupNo, g)
  }
  const sorted = [...groups.entries()].sort((a, b) => a[0] - b[0])
  if (sorted.length === 1) {
    const [, items] = sorted[0]!
    return {
      filters: items.map(conditionToFilter),
      logic: items[0]?.joinType ?? 'and'
    }
  }
  return {
    filters: sorted.map(([, items]) => {
      const jt = items[0]?.joinType ?? 'and'
      const mapped = items.map(conditionToFilter)
      return jt === 'or' ? { or: mapped } : { and: mapped }
    }),
    logic: 'or'
  }
}

function filterLeafToCondition(rule: Filter, groupNo: number, joinType: 'and' | 'or'): AccessCondition | null {
  if (!('field' in rule)) return null
  const op = toAccessOp(rule.op)
  if (op.startsWith('is_')) {
    return {
      groupNo,
      joinType,
      fieldKey: rule.field,
      operator: op,
      valueSource: 'literal',
      valueLiteral: '',
      enabled: true
    }
  }
  if (isCtxValue(rule)) {
    return {
      groupNo,
      joinType,
      fieldKey: rule.field,
      operator: op,
      valueSource: 'ctx',
      valueExpr: ctxValueOf(rule),
      enabled: true
    }
  }
  const literal = Array.isArray(rule.value)
    ? rule.value.map(v => String(v)).join(',')
    : rule.value == null
      ? ''
      : String(rule.value)
  return {
    groupNo,
    joinType,
    fieldKey: rule.field,
    operator: op,
    valueSource: 'literal',
    valueLiteral: literal,
    enabled: true
  }
}

function stateToConditions(nextFilters: Filter[], nextLogic: 'and' | 'or'): AccessCondition[] {
  const out: AccessCondition[] = []
  let groupCursor = 1
  const flatLeaves: AccessCondition[] = []
  for (const item of nextFilters) {
    if ('field' in item) {
      const cond = filterLeafToCondition(item, 1, nextLogic)
      if (cond) flatLeaves.push(cond)
    } else if ('and' in item || 'or' in item) {
      const subJoin: 'and' | 'or' = 'or' in item ? 'or' : 'and'
      const subList = 'or' in item ? item.or : item.and
      groupCursor += 1
      for (const sub of subList) {
        const cond = filterLeafToCondition(sub, groupCursor, subJoin)
        if (cond) out.push(cond)
      }
    }
  }
  return [...flatLeaves, ...out]
}

const filters = shallowRef<Filter[]>([])
const logic = ref<'and' | 'or'>('and')
let internalUpdate = false

watch(
  () => model.value,
  (next) => {
    if (internalUpdate) return
    const state = conditionsToState(next)
    filters.value = state.filters
    logic.value = state.logic
  },
  { immediate: true, deep: true }
)

function commitToModel(nextFilters: Filter[], nextLogic: 'and' | 'or') {
  internalUpdate = true
  model.value = stateToConditions(nextFilters, nextLogic)
  nextTick(() => {
    internalUpdate = false
  })
}

watch(filters, (next) => {
  commitToModel(next, logic.value)
}, { deep: true })

watch(logic, (next) => {
  commitToModel(filters.value, next)
})

function detectDeptIds(rule: Filter): number[] {
  if (!('field' in rule) || isCtxValue(rule)) return []
  if (rule.op === 'in' || rule.op === 'not_in') {
    const rawList = Array.isArray(rule.value) ? rule.value : []
    return rawList.map(v => Number(v)).filter(n => Number.isFinite(n) && n > 0)
  }
  const num = Number(rule.value)
  return Number.isFinite(num) && num > 0 ? [num] : []
}

function isDeptSelected(rule: Filter, deptId: number): boolean {
  return detectDeptIds(rule).includes(deptId)
}

function userSelectionValue(rule: Filter): number | number[] | undefined {
  if (!('field' in rule)) return undefined
  if (rule.op === 'in' || rule.op === 'not_in') {
    const list = Array.isArray(rule.value) ? rule.value : []
    return list.map(v => Number(v)).filter(n => Number.isFinite(n) && n > 0)
  }
  const num = Number(rule.value)
  return Number.isFinite(num) && num > 0 ? num : undefined
}

function selectUsers(rule: Filter, val: unknown, update: (next: Filter) => void) {
  if (!('field' in rule)) return
  if (rule.op === 'in' || rule.op === 'not_in') {
    const list = Array.isArray(val) ? val.map(v => String(v)) : []
    update({ ...rule, value: list } as Filter)
  } else {
    const num = Number(val)
    update({ ...rule, value: Number.isFinite(num) ? num : null } as Filter)
  }
}

function setCtxExpr(rule: Filter, expr: AccessConditionValueExpr, update: (next: Filter) => void) {
  if (!('field' in rule)) return
  const needsList = ctxListExprs.has(expr)
  let nextOp = rule.op
  if (needsList) {
    if (nextOp === 'eq') nextOp = 'in'
    else if (nextOp === 'ne') nextOp = 'not_in'
  } else {
    if (nextOp === 'in') nextOp = 'eq'
    else if (nextOp === 'not_in') nextOp = 'ne'
  }
  update({ ...rule, op: nextOp, value: needsList ? [expr] : expr } as Filter)
}

function setUsernameSourceMode(rule: Filter, mode: 'literal' | 'ctx', update: (next: Filter) => void) {
  if (!('field' in rule)) return
  const currentlyCtx = isCtxValue(rule)
  if (mode === 'ctx' && !currentlyCtx) {
    setCtxExpr(rule, 'ctx.username', update)
  } else if (mode === 'literal' && currentlyCtx) {
    const isList = rule.op === 'in' || rule.op === 'not_in'
    update({ ...rule, value: isList ? [] : '' } as Filter)
  }
}

const dynamicDeptOptions = computed(() => {
  const list = ctxExprOptions.value.filter(o =>
    o.value === 'ctx.departmentId' || o.value === 'ctx.departmentTreeIds' || o.value === 'ctx.managedDepartmentIds'
  )
  const q = deptSearch.value.trim().toLowerCase()
  return q ? list.filter(o => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)) : list
})

const filteredFlatDepts = computed(() => flatDeptTree(deptSearch.value))

function deptTriggerLabel(rule: Filter): string | undefined {
  if (!('field' in rule)) return undefined
  if (isCtxValue(rule)) {
    const expr = ctxValueOf(rule)
    return ctxExprOptions.value.find(o => o.value === expr)?.label ?? expr
  }
  const ids = detectDeptIds(rule)
  if (!ids.length) return undefined
  const firstName = deptMap.value.get(ids[0]!)?.name
  if (!firstName) return undefined
  return ids.length === 1 ? firstName : text(`${firstName} 等 ${ids.length} 个部门`, `${firstName} +${ids.length - 1}`)
}

function selectDeptPopoverOption(key: string, rule: Filter, val: string, update: (next: Filter) => void) {
  if (!('field' in rule)) return
  if (val.startsWith('ctx.')) {
    setCtxExpr(rule, val as AccessConditionValueExpr, update)
    setPopoverOpen(key, false)
    return
  }
  if (val.startsWith('dept:')) {
    const id = Number(val.slice(5))
    if (!Number.isFinite(id) || id <= 0) return
    if (rule.op === 'in' || rule.op === 'not_in') {
      const current = detectDeptIds(rule)
      const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id]
      update({ ...rule, value: next.map(String) } as Filter)
    } else {
      update({ ...rule, value: id } as Filter)
      setPopoverOpen(key, false)
    }
  }
}

const dynamicUserOptions = computed(() => {
  const list = ctxExprOptions.value.filter(o => o.value === 'ctx.userId')
  const q = userSearch.value.trim().toLowerCase()
  return q ? list.filter(o => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)) : list
})

const filteredUserOptions = computed(() => {
  const q = userSearch.value.trim().toLowerCase()
  return q ? userOptions.value.filter(u => u.label.toLowerCase().includes(q)) : userOptions.value
})

function userTriggerLabel(rule: Filter): string | undefined {
  if (!('field' in rule)) return undefined
  if (isCtxValue(rule)) {
    const expr = ctxValueOf(rule)
    return ctxExprOptions.value.find(o => o.value === expr)?.label ?? expr
  }
  const val = userSelectionValue(rule)
  if (typeof val !== 'number') return undefined
  return userOptions.value.find(u => u.value === val)?.label
}

function selectUserPopoverOption(key: string, rule: Filter, val: string, update: (next: Filter) => void) {
  onSelectUserUnified(rule, val, update)
  setPopoverOpen(key, false)
}

function deptUnifiedValue(rule: Filter): string | undefined {
  if (!('field' in rule)) return undefined
  if (isCtxValue(rule)) return ctxValueOf(rule)
  const ids = detectDeptIds(rule)
  return ids.length === 1 ? `dept:${ids[0]}` : undefined
}

function userUnifiedValue(rule: Filter): string | undefined {
  if (!('field' in rule)) return undefined
  if (isCtxValue(rule)) return ctxValueOf(rule)
  const val = userSelectionValue(rule)
  return typeof val === 'number' ? `user:${val}` : undefined
}

function onSelectUserUnified(rule: Filter, val: unknown, update: (next: Filter) => void) {
  if (!('field' in rule)) return
  const str = String(val ?? '')
  if (!str) return
  if (str.startsWith('ctx.')) {
    setCtxExpr(rule, str as AccessConditionValueExpr, update)
    return
  }
  if (str.startsWith('user:')) {
    const id = Number(str.slice(5))
    if (Number.isFinite(id) && id > 0) {
      const nextOp = rule.op === 'not_in' ? 'ne' : rule.op === 'in' ? 'eq' : rule.op
      update({ ...rule, op: nextOp, value: id } as Filter)
    }
  }
}
</script>

<template>
  <div class="space-y-2">
    <FilterGroup
      v-model="filters"
      v-model:logic="logic"
      :metadata="metadata"
      :field-labels="fieldLabels"
      :disabled="disabled"
    >
      <template #value="{ rule, type, choices, update }">
        <template v-if="'field' in rule && fieldSemanticOf(rule.field) === 'department' && ['eq', 'ne', 'in', 'not_in'].includes(rule.op) && deptTree.length">
          <UPopover
            :open="openPopoverKey === popoverKeyFor(rule, 'dept')"
            :content="{ align: 'start', sideOffset: 4 }"
            :ui="{ content: 'min-w-64 p-0 overflow-hidden' }"
            @update:open="val => setPopoverOpen(popoverKeyFor(rule, 'dept'), val)"
          >
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              :size="tableAppearance.size"
              :disabled="disabled"
              class="min-w-0 flex-1 justify-between font-normal"
            >
              <span :class="deptTriggerLabel(rule) ? 'truncate text-highlighted' : 'truncate text-dimmed'">
                {{ deptTriggerLabel(rule) ?? text('选择部门或动态范围...', 'Select department or dynamic scope...') }}
              </span>
              <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 text-dimmed" />
            </UButton>

            <template #content>
              <div class="w-full">
                <UInput
                  v-model="deptSearch"
                  variant="none"
                  :size="tableAppearance.size"
                  class="w-full border-b border-default"
                  :ui="{ base: 'px-2.5 py-1.5' }"
                  :placeholder="text('搜索部门或动态范围...', 'Search...')"
                />
                <ProScrollArea
                  class="h-auto"
                  viewport-class="max-h-72"
                  :enable-horizontal="false"
                >
                  <div
                    v-if="!dynamicDeptOptions.length && !filteredFlatDepts.length"
                    class="p-2.5 text-center text-xs text-muted"
                  >
                    {{ text('无匹配结果', 'No matches') }}
                  </div>
                  <div
                    v-else
                    class="divide-y divide-default"
                  >
                    <div
                      v-if="dynamicDeptOptions.length"
                      class="isolate p-1"
                    >
                      <div class="p-1.5 text-xs font-semibold text-highlighted">
                        {{ text('动态 · 按当前登录人', 'Dynamic · Current user') }}
                      </div>
                      <button
                        v-for="opt in dynamicDeptOptions"
                        :key="opt.value"
                        type="button"
                        class="flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-md p-1.5 text-left text-xs text-default transition-colors hover:bg-elevated/50 hover:text-highlighted"
                        :class="deptUnifiedValue(rule) === opt.value ? 'bg-elevated/50 text-highlighted' : ''"
                        @click="selectDeptPopoverOption(popoverKeyFor(rule, 'dept'), rule, opt.value, update)"
                      >
                        <span class="truncate">{{ opt.label }}</span>
                        <UIcon
                          v-if="deptUnifiedValue(rule) === opt.value"
                          name="i-lucide-check"
                          class="size-4 shrink-0 text-highlighted"
                        />
                      </button>
                    </div>
                    <div
                      v-if="filteredFlatDepts.length"
                      class="isolate p-1"
                    >
                      <div class="p-1.5 text-xs font-semibold text-highlighted">
                        {{ text('固定 · 指定部门', 'Fixed · Department') }}
                      </div>
                      <button
                        v-for="item in filteredFlatDepts"
                        :key="item.node.id"
                        type="button"
                        class="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-1.5 text-left text-xs text-default transition-colors hover:bg-elevated/50 hover:text-highlighted"
                        :class="isDeptSelected(rule, item.node.id) ? 'bg-elevated/50 text-highlighted' : ''"
                        :style="{ paddingLeft: `${item.depth * 16 + 6}px` }"
                        @click="selectDeptPopoverOption(popoverKeyFor(rule, 'dept'), rule, `dept:${item.node.id}`, update)"
                      >
                        <span
                          v-if="item.hasChildren"
                          class="flex size-4 shrink-0 items-center justify-center rounded text-muted hover:bg-accented hover:text-highlighted"
                          @click.stop="toggleDeptExpand(item.node.id)"
                        >
                          <UIcon
                            :name="(deptSearch.trim() || deptExpanded.includes(item.node.id)) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                            class="size-3.5"
                          />
                        </span>
                        <span
                          v-else
                          class="w-4 shrink-0"
                        />
                        <UIcon name="i-lucide-building-2" class="size-4 shrink-0 text-dimmed" />
                        <span class="min-w-0 flex-1 truncate">
                          <template
                            v-for="(seg, sIdx) in splitHighlight(item.node.label, deptSearch)"
                            :key="sIdx"
                          >
                            <mark
                              v-if="seg.match"
                              class="rounded bg-primary/15 px-0.5 text-primary"
                            >{{ seg.text }}</mark>
                            <template v-else>{{ seg.text }}</template>
                          </template>
                        </span>
                        <UIcon
                          v-if="isDeptSelected(rule, item.node.id)"
                          name="i-lucide-check"
                          class="size-4 shrink-0 text-highlighted"
                        />
                      </button>
                    </div>
                  </div>
                </ProScrollArea>
              </div>
            </template>
          </UPopover>
        </template>
        <template v-else-if="'field' in rule && fieldSemanticOf(rule.field) === 'user' && ['eq', 'ne', 'in', 'not_in'].includes(rule.op) && userOptions.length">
          <USelectMenu
            v-if="!isCtxValue(rule) && (rule.op === 'in' || rule.op === 'not_in') && Array.isArray(userSelectionValue(rule)) && (userSelectionValue(rule) as number[]).length > 1"
            :model-value="(userSelectionValue(rule) as number[])"
            :items="userOptions"
            multiple
            value-key="value"
            label-key="label"
            :size="tableAppearance.size"
            :ui="menuUi"
            :disabled="disabled"
            :placeholder="text('选择成员...', 'Select members...')"
            class="min-w-0 flex-1"
            @update:model-value="val => selectUsers(rule, val, update)"
          />
          <UPopover
            v-else
            :open="openPopoverKey === popoverKeyFor(rule, 'user')"
            :content="{ align: 'start', sideOffset: 4 }"
            :ui="{ content: 'min-w-64 p-0 overflow-hidden' }"
            @update:open="val => setPopoverOpen(popoverKeyFor(rule, 'user'), val)"
          >
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              :size="tableAppearance.size"
              :disabled="disabled"
              class="min-w-0 flex-1 justify-between font-normal"
            >
              <span :class="userTriggerLabel(rule) ? 'truncate text-highlighted' : 'truncate text-dimmed'">
                {{ userTriggerLabel(rule) ?? text('选择成员或当前用户...', 'Select member or current user...') }}
              </span>
              <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 text-dimmed" />
            </UButton>

            <template #content>
              <div class="w-full">
                <UInput
                  v-model="userSearch"
                  variant="none"
                  :size="tableAppearance.size"
                  class="w-full border-b border-default"
                  :ui="{ base: 'px-2.5 py-1.5' }"
                  :placeholder="text('搜索成员或当前用户...', 'Search...')"
                />
                <ProScrollArea
                  class="h-auto"
                  viewport-class="max-h-72"
                  :enable-horizontal="false"
                >
                  <div
                    v-if="!dynamicUserOptions.length && !filteredUserOptions.length"
                    class="p-2.5 text-center text-xs text-muted"
                  >
                    {{ text('无匹配结果', 'No matches') }}
                  </div>
                  <div
                    v-else
                    class="divide-y divide-default"
                  >
                    <div
                      v-if="dynamicUserOptions.length"
                      class="isolate p-1"
                    >
                      <div class="p-1.5 text-xs font-semibold text-highlighted">
                        {{ text('动态 · 按当前登录人', 'Dynamic · Current user') }}
                      </div>
                      <button
                        v-for="opt in dynamicUserOptions"
                        :key="opt.value"
                        type="button"
                        class="flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-md p-1.5 text-left text-xs text-default transition-colors hover:bg-elevated/50 hover:text-highlighted"
                        :class="userUnifiedValue(rule) === opt.value ? 'bg-elevated/50 text-highlighted' : ''"
                        @click="selectUserPopoverOption(popoverKeyFor(rule, 'user'), rule, opt.value, update)"
                      >
                        <span class="truncate">{{ opt.label }}</span>
                        <UIcon
                          v-if="userUnifiedValue(rule) === opt.value"
                          name="i-lucide-check"
                          class="size-4 shrink-0 text-highlighted"
                        />
                      </button>
                    </div>
                    <div
                      v-if="filteredUserOptions.length"
                      class="isolate p-1"
                    >
                      <div class="p-1.5 text-xs font-semibold text-highlighted">
                        {{ text('固定 · 指定成员', 'Fixed · Member') }}
                      </div>
                      <button
                        v-for="u in filteredUserOptions"
                        :key="u.value"
                        type="button"
                        class="flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-md p-1.5 text-left text-xs text-default transition-colors hover:bg-elevated/50 hover:text-highlighted"
                        :class="userUnifiedValue(rule) === `user:${u.value}` ? 'bg-elevated/50 text-highlighted' : ''"
                        @click="selectUserPopoverOption(popoverKeyFor(rule, 'user'), rule, `user:${u.value}`, update)"
                      >
                        <span class="min-w-0 flex-1 truncate">
                          <template
                            v-for="(seg, sIdx) in splitHighlight(u.label, userSearch)"
                            :key="sIdx"
                          >
                            <mark
                              v-if="seg.match"
                              class="rounded bg-primary/15 px-0.5 text-primary"
                            >{{ seg.text }}</mark>
                            <template v-else>{{ seg.text }}</template>
                          </template>
                        </span>
                        <UIcon
                          v-if="userUnifiedValue(rule) === `user:${u.value}`"
                          name="i-lucide-check"
                          class="size-4 shrink-0 text-highlighted"
                        />
                      </button>
                    </div>
                  </div>
                </ProScrollArea>
              </div>
            </template>
          </UPopover>
        </template>
        <template v-else-if="'field' in rule && fieldSemanticOf(rule.field) === 'username' && ['eq', 'ne', 'in', 'not_in'].includes(rule.op)">
          <USelect
            :model-value="isCtxValue(rule) ? 'ctx' : 'literal'"
            :items="usernameModeOptions"
            value-key="value"
            :size="tableAppearance.size"
            :disabled="disabled"
            class="shrink-0"
            :class="isCtxValue(rule) ? 'min-w-0 flex-1' : 'w-28'"
            @update:model-value="val => setUsernameSourceMode(rule, val as 'literal' | 'ctx', update)"
          />
          <FilterValue
            v-if="!isCtxValue(rule)"
            :key="`${rule.field}:${rule.op}`"
            :model-value="(rule as any)"
            :type="type"
            :choices="choices"
            @update:model-value="update"
          />
        </template>
        <FilterValue
          v-else
          :key="`${'field' in rule ? rule.field : ''}:${'op' in rule ? rule.op : ''}`"
          :model-value="(rule as any)"
          :type="type"
          :choices="choices"
          @update:model-value="update"
        />
      </template>
    </FilterGroup>
  </div>
</template>
