<script setup lang="ts">
import type { NavigationMenuItem, TableColumn } from '@nuxt/ui'
import type { Filter, QueryMetadata, QueryRequest, ResourcePermission } from '#v/infra/contracts'
import type { QuerySource } from '#v/infra/useResourceQuery'
import ProResourceTable from '#v/components/table/ResourceTable.vue'
import type {
  AccessContext,
  AccessLayer,
  AccessMenuTreeNode,
  AccessPolicy,
  AccessPolicyRowRule,
  AccessRuleLayer
} from '../../../shared/access'
import type { AccessRuleRow } from '../../composables/useAccessManagement'

const props = defineProps<{
  policy: AccessPolicy
  context: AccessContext
  canEdit: boolean
  busy: boolean
  actionLabel: (action: string) => string
  ruleResourceName: (r: { resourceType: AccessRuleLayer, resourceId?: number, tableId?: number }) => string
  rowRuleTableName: (tableId: number) => string
  formatRowScope: (rowRule: AccessPolicyRowRule) => string
}>()

const emit = defineEmits<{
  addRule: [policyId: number]
  editRule: [payload: { policyId: number, row: AccessRuleRow }]
  toggleRule: [payload: { policyId: number, row: AccessRuleRow }]
  deleteRule: [payload: { policyId: number, row: AccessRuleRow }]
  setMenuRule: [payload: { policyId: number, menuId: number, effect: 'allow' | 'deny' | null }]
}>()

const { text } = useLibraryLocale()

const layer = ref<'all' | AccessLayer>('all')
const tableFilter = ref(0)
const expandedMenuIds = ref<number[]>([2, 6, 11])

const allRows = computed<AccessRuleRow[]>(() => {
  const capRows: AccessRuleRow[] = props.policy.rules.map(r => ({
    id: r.id,
    kind: 'rule',
    rawId: r.id,
    resourceType: r.resourceType,
    resourceId: r.resourceId,
    tableId: r.tableId,
    targetName: props.ruleResourceName(r),
    action: r.action,
    effect: r.effect,
    priority: r.priority,
    scopeText: '—',
    enabled: r.enabled,
    rawRule: r
  }))
  const rowRows: AccessRuleRow[] = props.policy.rowRules.map(rr => ({
    id: 100000 + rr.id,
    kind: 'row',
    rawId: rr.id,
    resourceType: 'row',
    tableId: rr.tableId,
    targetName: props.rowRuleTableName(rr.tableId),
    action: rr.action,
    effect: 'allow',
    priority: null,
    scopeText: props.formatRowScope(rr),
    enabled: rr.enabled,
    rawRowRule: rr
  }))
  return [...capRows, ...rowRows]
})

const layerTabs = computed(() => {
  const counts: Record<string, number> = {}
  for (const r of allRows.value) {
    counts[r.resourceType] = (counts[r.resourceType] ?? 0) + 1
  }
  return [
    { value: 'all' as const, label: text('全部', 'All'), icon: 'i-lucide-layers', count: allRows.value.length },
    { value: 'api' as const, label: text('接口', 'API'), icon: 'i-lucide-plug', count: counts.api ?? 0 },
    { value: 'table' as const, label: text('表', 'Table'), icon: 'i-lucide-table-2', count: counts.table ?? 0 },
    { value: 'column' as const, label: text('列', 'Column'), icon: 'i-lucide-columns-3', count: counts.column ?? 0 },
    { value: 'row' as const, label: text('行范围', 'Row'), icon: 'i-lucide-list-filter', count: counts.row ?? 0 },
    { value: 'menu' as const, label: text('菜单树', 'Menu'), icon: 'i-lucide-folder-tree', count: counts.menu ?? 0 },
    { value: 'component' as const, label: text('组件', 'Component'), icon: 'i-lucide-mouse-pointer-click', count: counts.component ?? 0 },
    { value: 'role' as const, label: text('角色委派', 'Role'), icon: 'i-lucide-shield', count: counts.role ?? 0 },
    { value: 'department' as const, label: text('部门委派', 'Dept'), icon: 'i-lucide-building-2', count: counts.department ?? 0 },
    { value: 'user' as const, label: text('成员委派', 'Member'), icon: 'i-lucide-user-check', count: counts.user ?? 0 }
  ]
})

const layerNavItems = computed<NavigationMenuItem[]>(() => layerTabs.value.map(tab => ({
  label: tab.count > 0 ? `${tab.label} (${tab.count})` : tab.label,
  icon: tab.icon,
  active: layer.value === tab.value,
  onSelect: () => {
    layer.value = tab.value
  }
})))

const activeLayerTab = computed(() =>
  layerTabs.value.find(tab => tab.value === layer.value) ?? layerTabs.value[0]!
)

const tableOptions = computed(() => [
  { label: text('全部资源表', 'All tables'), value: 0 },
  ...props.context.catalogue.tables.map(t => ({ label: t.label, value: t.id }))
])

const filteredRows = computed(() =>
  allRows.value.filter((r) => {
    if (layer.value !== 'all' && r.resourceType !== layer.value) return false
    if (tableFilter.value > 0 && r.tableId !== tableFilter.value) return false
    return true
  })
)

function layerLabel(type: AccessLayer) {
  return {
    api: text('接口', 'API'),
    table: text('表', 'Table'),
    column: text('列', 'Column'),
    row: text('行', 'Row'),
    menu: text('菜单', 'Menu'),
    component: text('组件', 'Component'),
    role: text('角色委派', 'Role'),
    department: text('部门委派', 'Dept'),
    user: text('成员委派', 'Member')
  }[type]
}

function toggleMenuExpand(id: number) {
  if (expandedMenuIds.value.includes(id)) expandedMenuIds.value = expandedMenuIds.value.filter(x => x !== id)
  else expandedMenuIds.value = [...expandedMenuIds.value, id]
}

interface FlatMenuRow {
  node: AccessMenuTreeNode
  depth: number
  hasChildren: boolean
}

const flatMenuTree = computed<FlatMenuRow[]>(() => {
  const out: FlatMenuRow[] = []
  const walk = (nodes: AccessMenuTreeNode[], depth: number) => {
    for (const node of nodes) {
      const hasChildren = Boolean(node.children?.length)
      out.push({ node, depth, hasChildren })
      if (hasChildren && expandedMenuIds.value.includes(node.id)) {
        walk(node.children!, depth + 1)
      }
    }
  }
  walk(props.context.catalogue.menuTree ?? [], 0)
  return out
})

function menuRuleFor(menuId: number) {
  return props.policy.rules.find(r => r.resourceType === 'menu' && r.resourceId === menuId && r.action === 'view' && r.enabled)
}

function matchesLocalFilter(row: Record<string, any>, filter?: Filter): boolean {
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matchesLocalFilter(row, f))
  if ('or' in filter) return filter.or.some(f => matchesLocalFilter(row, f))
  if ('not' in filter) return !matchesLocalFilter(row, filter.not)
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
  if (filter.op === 'ends_with') return String(val ?? '').toLowerCase().endsWith(String(fv ?? '').toLowerCase())
  return true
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

const ruleFilterChoices = computed(() => ({
  resourceType: [
    { label: text('接口', 'API'), value: 'api' },
    { label: text('表', 'Table'), value: 'table' },
    { label: text('列', 'Column'), value: 'column' },
    { label: text('行范围', 'Row'), value: 'row' },
    { label: text('菜单', 'Menu'), value: 'menu' },
    { label: text('组件', 'Component'), value: 'component' },
    { label: text('角色委派', 'Role'), value: 'role' },
    { label: text('部门委派', 'Dept'), value: 'department' },
    { label: text('成员委派', 'Member'), value: 'user' }
  ],
  effect: [
    { label: text('允许', 'Allow'), value: 'allow' },
    { label: text('拒绝', 'Deny'), value: 'deny' }
  ],
  enabled: [
    { label: text('启用', 'Enabled'), value: true },
    { label: text('停用', 'Disabled'), value: false }
  ]
}))

const ruleColumns = computed<TableColumn<AccessRuleRow>[]>(() => {
  const cols: TableColumn<AccessRuleRow>[] = [
    { accessorKey: 'resourceType', header: text('层级', 'Layer'), size: 96 },
    { accessorKey: 'targetName', header: text('目标资源', 'Resource'), size: 220 },
    { accessorKey: 'action', header: text('动作', 'Action'), size: 100 },
    { accessorKey: 'effect', header: text('效果', 'Effect'), size: 88 },
    { accessorKey: 'priority', header: text('优先级', 'Priority'), size: 88, meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } },
    { accessorKey: 'scopeText', header: text('行条件 / 范围', 'Row scope'), size: 200 },
    { accessorKey: 'enabled', header: text('状态', 'Status'), size: 88 }
  ]
  if (props.canEdit) {
    cols.push({
      id: 'rowActions',
      header: text('操作', 'Action'),
      size: 96,
      enableSorting: false,
      meta: { class: { th: 'text-end', td: 'text-end' } }
    })
  }
  return cols
})

const rulesSource: QuerySource<AccessRuleRow> = {
  query: async (req: QueryRequest) => {
    const base = filteredRows.value
    const list = req.filter ? base.filter(r => matchesLocalFilter(r, req.filter)) : [...base]
    if (req.sort?.length) {
      list.sort((a, b) => {
        for (const s of req.sort!) {
          const av = (a as Record<string, any>)[s.field] ?? ''
          const bv = (b as Record<string, any>)[s.field] ?? ''
          if (av === bv) continue
          const cmp = av > bv ? 1 : -1
          return s.direction === 'desc' ? -cmp : cmp
        }
        return 0
      })
    }
    const size = req.page?.size ?? 10
    const rawPage = req.page?.mode === 'cursor' ? 1 : (req.page?.number ?? 1)
    const maxPage = Math.max(1, Math.ceil(list.length / size))
    const page = Math.min(Math.max(1, rawPage), maxPage)
    const start = (page - 1) * size
    const items = list.slice(start, start + size)
    return {
      items,
      total: req.includeTotal ? list.length : undefined,
      pageInfo: { hasMore: start + items.length < list.length, size, number: page }
    }
  },
  metadata: async () => ({
    fields: [
      makeField('resourceType', 'string', ['eq', 'ne', 'in']),
      makeField('targetName', 'string', ['contains', 'eq', 'ne', 'starts_with']),
      makeField('action', 'string', ['contains', 'eq', 'ne']),
      makeField('effect', 'string', ['eq', 'ne']),
      makeField('priority', 'integer', ['eq', 'gt', 'gte', 'lt', 'lte']),
      makeField('scopeText', 'string', ['contains'], false),
      makeField('enabled', 'boolean', ['eq'])
    ],
    relations: [],
    paginationModes: ['offset'],
    maxPageSize: 100
  }),
  permissions: async (): Promise<ResourcePermission> => {
    const colGrant = { view: true, create: false, edit: false, filter: true, sort: true, export: true }
    return {
      resource: 'policy-rules',
      controlled: false,
      rowControlled: false,
      actions: { view: true, create: props.canEdit },
      columns: {
        resourceType: colGrant,
        targetName: colGrant,
        action: colGrant,
        effect: colGrant,
        priority: colGrant,
        scopeText: { ...colGrant, sort: false },
        enabled: colGrant
      }
    }
  }
}

const rulesTableRef = useTemplateRef<{
  refresh: (force?: boolean) => Promise<void>
  state: { page: { value: number } }
}>('rulesTableRef')

watch([layer, tableFilter], () => {
  if (rulesTableRef.value?.state) {
    rulesTableRef.value.state.page.value = 1
  }
  void rulesTableRef.value?.refresh()
})

watch([() => props.policy.rules, () => props.policy.rowRules, () => props.canEdit], () => {
  void rulesTableRef.value?.refresh()
})
</script>

<template>
  <div class="@container min-w-0 overflow-hidden">
    <div class="flex min-w-0 items-center rounded-md border border-default bg-muted px-2 in-[[data-resource-card]]:bg-muted/40">
      <UNavigationMenu
        :items="layerNavItems"
        variant="pill"
        highlight
        class="-mb-px min-w-0 overflow-x-auto"
        :ui="{ root: 'py-1', item: 'py-0', list: 'gap-0', link: 'h-7 gap-1 px-2 py-1 text-xs after:-bottom-1', linkLeadingIcon: 'size-3.5' }"
      />
    </div>

    <div class="pt-3">
      <section
        v-if="layer === 'menu'"
        class="min-w-0 overflow-hidden rounded-(--ui-radius) border border-default bg-default"
      >
        <header class="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2">
          <div class="flex min-w-0 items-center gap-2">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-(--ui-radius) bg-primary/10 text-primary">
              <UIcon :name="activeLayerTab.icon" class="size-4" />
            </span>
            <h3 class="truncate text-xs font-semibold text-highlighted">
              {{ activeLayerTab.label }}
              <span class="font-normal text-muted tabular-nums">({{ flatMenuTree.length }})</span>
            </h3>
          </div>
        </header>

        <ProScrollArea viewport-class="max-h-96">
          <table class="w-full text-xs">
            <thead class="sticky top-0 z-10 border-b border-default bg-default text-muted">
              <tr>
                <th class="px-3 py-2 text-left font-medium">
                  {{ text('菜单名称', 'Menu') }}
                </th>
                <th class="px-3 py-2 text-left font-medium">
                  {{ text('路由路径', 'Path') }}
                </th>
                <th class="px-3 py-2 text-left font-medium">
                  {{ text('当前策略授权', 'Policy grant') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="item in flatMenuTree"
                :key="item.node.id"
                class="hover:bg-muted/20"
              >
                <td class="px-3 py-2">
                  <div
                    class="flex items-center gap-1.5"
                    :style="{ paddingLeft: `${item.depth * 18}px` }"
                  >
                    <button
                      v-if="item.hasChildren"
                      type="button"
                      class="flex size-5 items-center justify-center rounded text-muted hover:bg-elevated"
                      @click="toggleMenuExpand(item.node.id)"
                    >
                      <UIcon
                        :name="expandedMenuIds.includes(item.node.id) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                        class="size-3.5"
                      />
                    </button>
                    <span v-else class="size-5" />
                    <UIcon
                      v-if="item.node.icon"
                      :name="item.node.icon"
                      class="size-3.5 text-muted"
                    />
                    <span class="font-medium text-highlighted">{{ item.node.name }}</span>
                  </div>
                </td>
                <td class="px-3 py-2 font-mono text-muted">
                  {{ item.node.path || item.node.key }}
                </td>
                <td class="px-3 py-2">
                  <UBadge
                    v-if="menuRuleFor(item.node.id)"
                    :label="menuRuleFor(item.node.id)?.effect === 'deny' ? text('拒绝', 'Deny') : text('允许', 'Allow')"
                    :color="menuRuleFor(item.node.id)?.effect === 'deny' ? 'error' : 'success'"
                    variant="outline"
                    size="xs"
                  />
                  <span v-else class="text-dimmed">{{ text('未配置', 'Unset') }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </ProScrollArea>
      </section>

      <section
        v-else
        class="min-w-0 overflow-hidden rounded-(--ui-radius) border border-default bg-default"
      >
        <ProResourceTable
          ref="rulesTableRef"
          :source="rulesSource"
          :columns="ruleColumns"
          :settings-key="`policy-rules-expansion:${policy.id}`"
          :search-fields="['targetName', 'scopeText', 'action']"
          :filter-choices="ruleFilterChoices"
          :selectable="false"
          :read-only="!canEdit"
          hide-actions
          :default-page-size="10"
          :page-size-options="[10, 20, 50]"
          :ui="{ th: 'text-xs font-medium text-muted' }"
          @create="emit('addRule', policy.id)"
        >
          <template #toolbar-start>
            <div class="flex min-w-0 flex-wrap items-center gap-2">
              <span class="flex size-6 shrink-0 items-center justify-center rounded-(--ui-radius) bg-primary/10 text-primary">
                <UIcon :name="activeLayerTab.icon" class="size-4" />
              </span>
              <h3 class="truncate text-xs font-semibold text-highlighted">
                {{ activeLayerTab.label }}
                <span class="font-normal text-muted tabular-nums">({{ filteredRows.length }})</span>
              </h3>
              <USelect
                v-if="!['menu', 'role', 'department', 'user'].includes(layer)"
                v-model="tableFilter"
                :items="tableOptions"
                value-key="value"
                size="xs"
                class="w-36"
              />
            </div>
          </template>

          <template #resourceType-cell="{ row }">
            <UBadge
              :label="layerLabel(row.original.resourceType)"
              color="neutral"
              variant="outline"
              size="xs"
            />
          </template>

          <template #targetName-cell="{ row }">
            <span
              class="text-xs font-medium text-highlighted"
              :class="['api', 'component'].includes(row.original.resourceType) && 'font-mono'"
            >
              {{ row.original.targetName }}
            </span>
          </template>

          <template #action-cell="{ row }">
            <span class="text-xs text-toned">{{ actionLabel(row.original.action) }}</span>
          </template>

          <template #effect-cell="{ row }">
            <UBadge
              :label="row.original.effect === 'allow' ? text('允许', 'Allow') : text('拒绝', 'Deny')"
              :color="row.original.effect === 'allow' ? 'success' : 'error'"
              variant="outline"
              size="xs"
            />
          </template>

          <template #priority-cell="{ row }">
            <span class="text-xs text-muted tabular-nums">{{ row.original.priority ?? '—' }}</span>
          </template>

          <template #scopeText-cell="{ row }">
            <span class="font-mono text-xs text-muted">{{ row.original.scopeText }}</span>
          </template>

          <template #enabled-cell="{ row }">
            <UBadge
              :label="row.original.enabled ? text('启用', 'Enabled') : text('停用', 'Disabled')"
              :color="row.original.enabled ? 'success' : 'neutral'"
              variant="outline"
              size="xs"
            />
          </template>

          <template
            v-if="canEdit"
            #rowActions-cell="{ row }"
          >
            <div class="inline-flex items-center justify-end gap-1">
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                square
                icon="i-lucide-pencil"
                :aria-label="text('编辑规则', 'Edit rule')"
                @click="emit('editRule', { policyId: policy.id, row: row.original })"
              />
              <UButton
                size="xs"
                variant="ghost"
                color="error"
                square
                icon="i-lucide-trash-2"
                :aria-label="text('删除规则', 'Delete rule')"
                @click="emit('deleteRule', { policyId: policy.id, row: row.original })"
              />
            </div>
          </template>
        </ProResourceTable>
      </section>
    </div>
  </div>
</template>
