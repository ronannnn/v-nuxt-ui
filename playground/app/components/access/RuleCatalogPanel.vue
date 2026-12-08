<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import type { ContentNavigationItem } from '@nuxt/content'
import type { NavigationMenuItem, SplitterItem } from '@nuxt/ui'
import USplitter from '@nuxt/ui/components/Splitter.vue'
import {
  apiTouchesTable,
  type AccessComponent,
  type AccessContext,
  type AccessMenuTreeNode
} from '../../../shared/access'

type CatalogCategory = 'data' | 'menu' | 'role'
type BadgeColor = 'neutral' | 'primary' | 'success' | 'info' | 'warning' | 'error'

interface RuleRowProps {
  tag: string
  tagColor?: BadgeColor
  name: string
  identifier: string
  highlight?: string
  statusLabel?: string
  statusColor?: BadgeColor
  statusVariant?: 'outline' | 'subtle'
  actions?: string[]
  icon?: string
}

interface MenuTreeItem {
  node: AccessMenuTreeNode
  components: AccessComponent[]
  children: MenuTreeItem[]
}

const props = defineProps<{
  context: AccessContext
  actionLabel: (action: string) => string
}>()

const { text } = useLibraryLocale()
const [DefineHighlight, ReuseHighlight] = createReusableTemplate<{ value: string, query: string }>()
const [DefineRuleRow, ReuseRuleRow] = createReusableTemplate<RuleRowProps>()
const [DefineMenuTreeNode, ReuseMenuTreeNode] = createReusableTemplate<{ item: MenuTreeItem }>()
const [DefineDataDetail, ReuseDataDetail] = createReusableTemplate()

const catalogSplitItems: SplitterItem[] = [
  { id: 'catalog-tables', slot: 'tables', defaultSize: 22, minSize: 16, maxSize: 36 },
  { id: 'catalog-detail', slot: 'detail', defaultSize: 78, minSize: 64 }
]
const catalogSplitter = useTemplateRef<{ panelsRef: Array<{ resize: (size: number) => void }> }>('catalogSplitter')
const splitterActive = ref(true)

onActivated(() => {
  splitterActive.value = true
})

onDeactivated(() => {
  splitterActive.value = false
})

function resetCatalogSplit() {
  catalogSplitter.value?.panelsRef[0]?.resize(22)
}

function highlightParts(value: string, query: string): Array<{ text: string, match: boolean }> {
  const needle = query.trim()
  if (!needle || !value) return [{ text: value, match: false }]
  const lowerValue = value.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  const parts: Array<{ text: string, match: boolean }> = []
  let cursor = 0
  let idx = lowerValue.indexOf(lowerNeedle, cursor)
  while (idx !== -1) {
    if (idx > cursor) parts.push({ text: value.slice(cursor, idx), match: false })
    parts.push({ text: value.slice(idx, idx + needle.length), match: true })
    cursor = idx + needle.length
    idx = lowerValue.indexOf(lowerNeedle, cursor)
  }
  if (cursor < value.length) parts.push({ text: value.slice(cursor), match: false })
  return parts
}

const category = ref<CatalogCategory>('data')
const selectedTableId = ref<number>(props.context.catalogue.tables[0]?.id ?? 1)
const tableSearch = ref('')
const tableSearchInput = useTemplateRef('tableSearchInput')
const menuSearch = ref('')
const delegationSearch = ref('')

defineShortcuts({
  '/': {
    usingInput: false,
    handler: () => {
      if (category.value === 'data' && !document.querySelector('[role="dialog"]')) {
        tableSearchInput.value?.inputRef?.focus()
      }
    }
  }
})

function collectExpandableMenuIds(nodes: AccessMenuTreeNode[]): number[] {
  const ids: number[] = []
  const walk = (list: AccessMenuTreeNode[]) => {
    for (const node of list) {
      const hasSub = Boolean(node.children?.length)
        || props.context.catalogue.components.some(c => c.menuKey === node.path || c.menuKey === node.key)
      if (hasSub) ids.push(node.id)
      if (node.children?.length) walk(node.children)
    }
  }
  walk(nodes)
  return ids
}

const expandedMenuIds = ref<number[]>(collectExpandableMenuIds(props.context.catalogue.menuTree ?? []))

const categoryNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: text('数据资源', 'Data resources'),
    icon: 'i-lucide-database',
    active: category.value === 'data',
    onSelect: () => {
      category.value = 'data'
    }
  },
  {
    label: text('菜单与组件', 'Menus & components'),
    icon: 'i-lucide-folder-tree',
    active: category.value === 'menu',
    onSelect: () => {
      category.value = 'menu'
    }
  },
  {
    label: text('授权委派', 'Delegation'),
    icon: 'i-lucide-user-check',
    active: category.value === 'role',
    onSelect: () => {
      category.value = 'role'
    }
  }
])

const filteredTables = computed(() => {
  const q = tableSearch.value.trim().toLowerCase()
  if (!q) return props.context.catalogue.tables
  return props.context.catalogue.tables.filter(t => t.label.toLowerCase().includes(q) || t.key.toLowerCase().includes(q))
})

const systemTableKeys = new Set(['users', 'departments', 'roles', 'policies', 'policy-bindings'])

const tableGroups = computed(() => {
  const list = filteredTables.value
  return [
    {
      key: 'system',
      label: text('系统与组织', 'System & org'),
      items: list.filter(t => systemTableKeys.has(t.key))
    },
    {
      key: 'business',
      label: text('业务与审计', 'Business & audit'),
      items: list.filter(t => !systemTableKeys.has(t.key))
    }
  ].filter(g => g.items.length > 0)
})

const activeTable = computed(() =>
  selectedTableId.value > 0
    ? (props.context.catalogue.tables.find(t => t.id === selectedTableId.value) ?? props.context.catalogue.tables[0])
    : undefined
)

const specialApiGroups = computed(() => {
  const q = tableSearch.value.trim().toLowerCase()
  const items = [
    { id: -1, title: text('通用独立接口', 'Standalone APIs'), tableKey: 'standalone' },
    { id: -2, title: text('跨资源聚合接口', 'Multi-table APIs'), tableKey: 'multi-table' }
  ]
  if (!q) return items
  return items.filter(item => item.title.toLowerCase().includes(q) || item.tableKey.includes(q))
})

const tableContentNav = computed<ContentNavigationItem[]>(() => [
  ...tableGroups.value.map(group => ({
    title: group.label,
    path: `group-${group.key}`,
    defaultOpen: true,
    children: group.items.map(tbl => ({
      title: tbl.label,
      path: '',
      tableKey: tbl.key,
      active: selectedTableId.value === tbl.id,
      onClick: () => {
        selectedTableId.value = tbl.id
      }
    }))
  })),
  ...(specialApiGroups.value.length
    ? [{
        title: text('接口专项', 'API directory'),
        path: 'group-api-directory',
        defaultOpen: true,
        children: specialApiGroups.value.map(item => ({
          title: item.title,
          path: '',
          tableKey: item.tableKey,
          active: selectedTableId.value === item.id,
          onClick: () => {
            selectedTableId.value = item.id
          }
        }))
      }]
    : [])
])

const tableSelectItems = computed(() => [
  ...props.context.catalogue.tables.map(t => ({
    label: `${t.label} (${t.key})`,
    value: t.id
  })),
  { label: text('通用独立接口 (standalone)', 'Standalone APIs'), value: -1 },
  { label: text('跨资源聚合接口 (multi-table)', 'Multi-table APIs'), value: -2 }
])

const tableLabelById = computed(() => new Map(props.context.catalogue.tables.map(t => [t.id, t.label])))

const standaloneApis = computed(() =>
  props.context.catalogue.apis.filter(a => a.tableIds.length === 0)
)

const multiTableApis = computed(() =>
  props.context.catalogue.apis.filter(a => a.tableIds.length > 1)
)

const tableApis = computed(() => {
  const tid = activeTable.value?.id
  if (!tid) return []
  return props.context.catalogue.apis.filter(a => apiTouchesTable(a, tid))
})

const tableFields = computed(() => activeTable.value?.fields ?? [])

function componentsForMenu(node: AccessMenuTreeNode): AccessComponent[] {
  const q = menuSearch.value.trim().toLowerCase()
  return props.context.catalogue.components.filter((c) => {
    if (c.menuKey !== node.path && c.menuKey !== node.key) return false
    if (!q) return true
    return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.kind.toLowerCase().includes(q)
  })
}

const orphanComponents = computed(() => {
  const menuKeys = new Set(props.context.catalogue.menus.flatMap(m => [m.path, m.key]))
  const q = menuSearch.value.trim().toLowerCase()
  return props.context.catalogue.components.filter((c) => {
    if (c.menuKey && menuKeys.has(c.menuKey)) return false
    if (!q) return true
    return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q)
  })
})

const filteredRoles = computed(() => {
  const q = delegationSearch.value.trim().toLowerCase()
  return props.context.roles.filter(r => !q || r.name.toLowerCase().includes(q))
})

const filteredDepartments = computed(() => {
  const q = delegationSearch.value.trim().toLowerCase()
  return props.context.departments.filter(d => !q || d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
})

const isMenuSearching = computed(() => Boolean(menuSearch.value.trim()))

const menuExpandMeta = computed(() => {
  const expandedSet = new Set(expandedMenuIds.value)
  const allExpandableIds: number[] = []
  const leafComponentMenuIds = new Set<number>()
  const componentBranchSet = new Set<number>()
  let hasVisibleExpandedComponent = false
  let hasVisibleExpandedAny = false

  const walk = (list: AccessMenuTreeNode[], ancestors: number[], ancestorsExpanded: boolean) => {
    for (const node of list) {
      const hasChildren = Boolean(node.children?.length)
      const hasComponents = props.context.catalogue.components.some(c => c.menuKey === node.path || c.menuKey === node.key)
      const isExpandable = hasChildren || hasComponents
      const isExpanded = expandedSet.has(node.id)
      const nextAncestors = [...ancestors, node.id]

      if (isExpandable) {
        allExpandableIds.push(node.id)
        if (ancestorsExpanded && isExpanded) {
          hasVisibleExpandedAny = true
        }
      }

      if (hasComponents) {
        for (const id of nextAncestors) componentBranchSet.add(id)
        if (!hasChildren) {
          leafComponentMenuIds.add(node.id)
          if (ancestorsExpanded && isExpanded) {
            hasVisibleExpandedComponent = true
          }
        }
      }

      if (hasChildren) {
        walk(node.children!, nextAncestors, ancestorsExpanded && isExpanded)
      }
    }
  }

  walk(props.context.catalogue.menuTree ?? [], [], true)
  const componentBranchIds = [...componentBranchSet]
  return {
    allExpandableIds,
    leafComponentMenuIds,
    componentBranchIds,
    hasVisibleExpandedComponent,
    hasVisibleExpandedAny,
    allExpanded: allExpandableIds.length > 0 && allExpandableIds.every(id => expandedSet.has(id)),
    allComponentsExpanded: componentBranchIds.length > 0 && componentBranchIds.every(id => expandedSet.has(id))
  }
})

function toggleMenuExpand(id: number) {
  if (expandedMenuIds.value.includes(id)) expandedMenuIds.value = expandedMenuIds.value.filter(x => x !== id)
  else expandedMenuIds.value = [...expandedMenuIds.value, id]
}

function expandComponentsOnly() {
  expandedMenuIds.value = [...new Set([...expandedMenuIds.value, ...menuExpandMeta.value.componentBranchIds])]
}

function collapseComponentsOnly() {
  const leafIds = menuExpandMeta.value.leafComponentMenuIds
  expandedMenuIds.value = expandedMenuIds.value.filter(id => !leafIds.has(id))
}

function expandAllMenus() {
  expandedMenuIds.value = [...menuExpandMeta.value.allExpandableIds]
}

function collapseAllMenus() {
  expandedMenuIds.value = []
}

const filteredMenuTree = computed<MenuTreeItem[]>(() => {
  const q = menuSearch.value.trim().toLowerCase()
  const build = (nodes: AccessMenuTreeNode[]): MenuTreeItem[] => {
    const out: MenuTreeItem[] = []
    for (const node of nodes) {
      const children = build(node.children ?? [])
      const comps = componentsForMenu(node)
      const matchesSelf = !q
        || node.name.toLowerCase().includes(q)
        || node.path.toLowerCase().includes(q)
        || node.key.toLowerCase().includes(q)
      if (matchesSelf || children.length > 0 || comps.length > 0) {
        out.push({ node, components: comps, children })
      }
    }
    return out
  }
  return build(props.context.catalogue.menuTree ?? [])
})

function methodColor(method: string): BadgeColor {
  if (method === 'GET') return 'info'
  if (method === 'POST') return 'success'
  if (method === 'PUT' || method === 'PATCH') return 'warning'
  if (method === 'DELETE') return 'error'
  return 'neutral'
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <DefineHighlight v-slot="{ value, query }">
      <template v-for="(part, idx) in highlightParts(value, query)" :key="idx">
        <mark
          v-if="part.match"
          class="rounded-xs bg-warning/30 px-0.5 text-highlighted"
        >{{ part.text }}</mark>
        <template v-else>
          {{ part.text }}
        </template>
      </template>
    </DefineHighlight>

    <DefineRuleRow v-slot="{ tag, tagColor, name, identifier, highlight, statusLabel, statusColor, statusVariant, actions, icon }">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/20">
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <UBadge
            :label="tag"
            :color="tagColor ?? 'neutral'"
            variant="outline"
            size="sm"
            class="w-20 shrink-0 justify-center font-mono"
          />
          <UIcon
            v-if="icon"
            :name="icon"
            class="size-4 shrink-0 text-muted"
          />
          <div class="min-w-0">
            <div class="truncate text-sm font-medium text-highlighted">
              <ReuseHighlight :value="name" :query="highlight ?? ''" />
            </div>
            <div class="truncate font-mono text-xs text-dimmed">
              <ReuseHighlight :value="identifier" :query="highlight ?? ''" />
            </div>
          </div>
        </div>
        <div
          v-if="statusLabel || actions?.length"
          class="hidden shrink-0 flex-wrap items-center gap-1.5 md:flex"
        >
          <UBadge
            v-if="statusLabel"
            :label="statusLabel"
            :color="statusColor ?? 'neutral'"
            :variant="statusVariant ?? 'outline'"
            size="sm"
          />
          <UBadge
            v-for="act in actions"
            :key="act"
            :label="actionLabel(act)"
            color="neutral"
            variant="subtle"
            size="sm"
          />
        </div>
      </div>
    </DefineRuleRow>

    <DefineMenuTreeNode v-slot="{ item }">
      <div class="space-y-1">
        <div class="flex h-12 items-center justify-between gap-3 rounded-md px-2 hover:bg-muted/20">
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              v-if="item.children.length > 0 || item.components.length > 0"
              type="button"
              class="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:bg-elevated"
              @click="toggleMenuExpand(item.node.id)"
            >
              <UIcon
                :name="(isMenuSearching || expandedMenuIds.includes(item.node.id)) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
                class="size-3.5"
              />
            </button>
            <span
              v-else
              class="flex size-5 shrink-0 items-center justify-center"
            >
              <span class="size-1.5 rounded-full bg-accented" />
            </span>
            <UBadge
              :label="item.node.type === 'catalog' ? text('目录', 'CAT') : text('菜单', 'MENU')"
              :color="item.node.type === 'catalog' ? 'neutral' : 'primary'"
              variant="outline"
              size="sm"
              class="w-20 shrink-0 justify-center font-mono"
            />
            <UIcon
              v-if="item.node.icon"
              :name="item.node.icon"
              class="size-4 shrink-0 text-muted"
            />
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm leading-5 font-medium text-highlighted">
                <ReuseHighlight :value="item.node.name" :query="menuSearch" />
              </div>
              <div class="truncate font-mono text-xs leading-4 text-dimmed">
                <ReuseHighlight :value="item.node.path || item.node.key" :query="menuSearch" />
              </div>
            </div>
          </div>
          <div class="hidden shrink-0 items-center gap-1.5 md:flex">
            <UBadge
              :label="actionLabel('view')"
              color="neutral"
              variant="subtle"
              size="sm"
            />
          </div>
        </div>

        <div
          v-if="(isMenuSearching || expandedMenuIds.includes(item.node.id)) && (item.children.length > 0 || item.components.length > 0)"
          class="ms-3.5 space-y-1 border-s border-default ps-4"
        >
          <ReuseMenuTreeNode
            v-for="child in item.children"
            :key="child.node.id"
            :item="child"
          />
          <div
            v-for="comp in item.components"
            :key="`comp-${comp.id}`"
            class="flex h-12 items-center justify-between gap-3 rounded-md px-2 hover:bg-muted/20"
          >
            <div class="flex min-w-0 flex-1 items-center gap-2.5">
              <span class="flex size-5 shrink-0 items-center justify-center">
                <span class="size-1.5 rounded-full bg-accented" />
              </span>
              <UBadge
                :label="comp.kind"
                color="neutral"
                variant="outline"
                size="sm"
                class="w-20 shrink-0 justify-center font-mono"
              />
              <UIcon
                name="i-lucide-mouse-pointer-click"
                class="size-4 shrink-0 text-muted"
              />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm leading-5 font-medium text-highlighted">
                  <ReuseHighlight :value="comp.label" :query="menuSearch" />
                </div>
                <div class="truncate font-mono text-xs leading-4 text-dimmed">
                  <ReuseHighlight :value="comp.key" :query="menuSearch" />
                </div>
              </div>
            </div>
            <div class="hidden shrink-0 items-center gap-1.5 md:flex">
              <UBadge
                :label="actionLabel('view')"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>
    </DefineMenuTreeNode>

    <ProPageToolbar :items="categoryNavItems" padded="compact">
      <template v-if="$slots['header-start']" #leading>
        <slot name="header-start" />
      </template>
      <template v-if="$slots['header-end']" #right>
        <slot name="header-end" />
      </template>
    </ProPageToolbar>

    <DefineDataDetail>
      <ProScrollArea
        v-if="selectedTableId === -1"
        class="min-h-0 min-w-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="space-y-4 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-plug" class="size-3.5 text-muted" />
              <span>{{ text('通用独立接口（与数据表无关）', 'Standalone APIs (table-independent)') }} ({{ standaloneApis.length }})</span>
            </h4>
            <span class="text-[11px] text-dimmed">
              {{ text('会话、健康检查、附件上传与通用通知等系统级接口', 'Session, health, upload & system-wide endpoints') }}
            </span>
          </div>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <ReuseRuleRow
              v-for="api in standaloneApis"
              :key="api.id"
              :tag="api.method"
              :tag-color="methodColor(api.method)"
              :name="api.label"
              :identifier="`${api.key} · ${api.pattern}`"
              :status-label="text('通用接口', 'Standalone')"
              status-color="info"
              status-variant="subtle"
              :actions="['invoke']"
            />
          </div>
        </div>
      </ProScrollArea>

      <ProScrollArea
        v-else-if="selectedTableId === -2"
        class="min-h-0 min-w-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="space-y-4 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-git-fork" class="size-3.5 text-muted" />
              <span>{{ text('跨资源聚合接口（关联多张数据表）', 'Multi-table APIs (cross-resource)') }} ({{ multiTableApis.length }})</span>
            </h4>
            <span class="text-[11px] text-dimmed">
              {{ text('同时读取或聚合多张数据表的业务接口，将在所有关联表下同步展示', 'APIs spanning multiple tables appear under each linked table') }}
            </span>
          </div>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <div
              v-for="api in multiTableApis"
              :key="api.id"
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/20"
            >
              <div class="flex min-w-0 flex-1 items-center gap-3">
                <UBadge
                  :label="api.method"
                  :color="methodColor(api.method)"
                  variant="outline"
                  size="sm"
                  class="w-20 shrink-0 justify-center font-mono"
                />
                <div class="min-w-0">
                  <div class="truncate text-sm font-medium text-highlighted">
                    {{ api.label }}
                  </div>
                  <div class="truncate font-mono text-xs text-dimmed">
                    {{ api.key }} · {{ api.pattern }}
                  </div>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                <UButton
                  v-for="tid in api.tableIds"
                  :key="tid"
                  size="xs"
                  color="neutral"
                  variant="subtle"
                  :label="tableLabelById.get(tid) ?? `#${tid}`"
                  @click="selectedTableId = tid"
                />
                <UBadge
                  :label="actionLabel('invoke')"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                />
              </div>
            </div>
          </div>
        </div>
      </ProScrollArea>

      <ProScrollArea
        v-else-if="activeTable"
        class="min-h-0 min-w-0 flex-1"
        :enable-horizontal="false"
      >
        <div class="space-y-5 p-4 sm:p-5">
          <section class="space-y-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-table-2" class="size-3.5 text-muted" />
              <span>{{ text('表级权限', 'Table') }}</span>
            </h4>
            <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
              <ReuseRuleRow
                :tag="text('表', 'TABLE')"
                tag-color="primary"
                :name="activeTable.label"
                :identifier="activeTable.key"
                :actions="['view', 'create', 'edit', 'delete', 'export']"
              />
            </div>
          </section>

          <section class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
                <UIcon name="i-lucide-columns-3" class="size-3.5 text-muted" />
                <span>{{ text('数据列', 'Columns') }} ({{ tableFields.length }})</span>
              </h4>
              <span class="text-[11px] text-dimmed">
                {{ text('可查看含筛选、排序、导出', 'View covers filter, sort & export') }}
              </span>
            </div>
            <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
              <ReuseRuleRow
                v-for="field in tableFields"
                :key="field.id"
                :tag="field.type"
                :name="field.label"
                :identifier="`${activeTable.key}.${field.key}`"
                :actions="['edit', 'create', 'view']"
              />
            </div>
          </section>

          <section class="space-y-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-plug" class="size-3.5 text-muted" />
              <span>{{ text('关联接口', 'APIs') }} ({{ tableApis.length }})</span>
            </h4>
            <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
              <ReuseRuleRow
                v-for="api in tableApis"
                :key="api.id"
                :tag="api.method"
                :tag-color="methodColor(api.method)"
                :name="api.label"
                :identifier="`${api.key} · ${api.pattern}`"
                :status-label="api.tableIds.length > 1 ? `${text('跨表', 'Multi')} · ${api.tableIds.filter(id => id !== activeTable?.id).map(id => tableLabelById.get(id) ?? `#${id}`).join(' / ')}` : undefined"
                status-color="warning"
                status-variant="subtle"
                :actions="['invoke']"
              />
            </div>
          </section>
        </div>
      </ProScrollArea>
    </DefineDataDetail>

    <div
      v-if="category === 'data'"
      class="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div class="hidden min-h-0 flex-1 lg:flex">
        <USplitter
          id="rule-catalog-data-split"
          ref="catalogSplitter"
          :items="catalogSplitItems"
          :disabled="!splitterActive"
          :hit-area-margins="{ fine: 12, coarse: 20 }"
          class="size-full min-h-0 flex-1"
          :ui="{
            panel: 'flex min-h-0 min-w-0 flex-col overflow-hidden',
            handle: 'w-0 z-30 outline-none focus-visible:outline-none after:absolute after:inset-y-0 after:-start-px after:w-px after:bg-accented after:opacity-0 hover:after:opacity-100 data-[state=drag]:after:opacity-100'
          }"
        >
          <template #resize-handle>
            <span
              class="absolute inset-y-0 -start-2 w-4 cursor-col-resize"
              :title="text('拖拽调整宽度，双击恢复默认', 'Drag to resize. Double-click to reset.')"
              @dblclick="resetCatalogSplit"
            />
          </template>

          <template #tables>
            <aside class="flex min-h-0 flex-1 flex-col border-e border-default bg-default">
              <div class="px-4 pt-5 pb-4">
                <UInput
                  ref="tableSearchInput"
                  v-model="tableSearch"
                  variant="soft"
                  class="w-full"
                  :placeholder="text('筛选资源表...', 'Filter...')"
                >
                  <template #trailing>
                    <UButton
                      v-if="tableSearch"
                      color="neutral"
                      variant="link"
                      size="xs"
                      icon="i-lucide-x"
                      :aria-label="text('清空筛选', 'Clear filter')"
                      @click="tableSearch = ''"
                    />
                    <UKbd
                      v-else
                      value="/"
                      variant="subtle"
                      class="bg-transparent text-muted ring-muted"
                    />
                  </template>
                </UInput>
              </div>
              <ProScrollArea
                class="min-h-0 flex-1"
                :enable-horizontal="false"
              >
                <div class="px-4 pt-1 pb-5">
                  <UContentNavigation
                    v-if="tableContentNav.length"
                    :key="`catalog-nav-${tableSearch ? 'filtered' : 'all'}`"
                    :collapsible="false"
                    :navigation="tableContentNav"
                    highlight
                    :ui="{ link: 'cursor-pointer' }"
                  >
                    <template #link-trailing="{ link }">
                      <span
                        v-if="link.tableKey"
                        class="font-mono text-[11px] opacity-60"
                      >
                        {{ link.tableKey }}
                      </span>
                    </template>
                  </UContentNavigation>
                  <div
                    v-else
                    class="py-6 text-center text-xs text-muted"
                  >
                    {{ text('无匹配资源表', 'No matching tables') }}
                  </div>
                </div>
              </ProScrollArea>
            </aside>
          </template>

          <template #detail>
            <ReuseDataDetail />
          </template>
        </USplitter>
      </div>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
        <div class="border-b border-default bg-muted/10 px-4 py-2">
          <USelect
            v-model="selectedTableId"
            :items="tableSelectItems"
            value-key="value"
            size="sm"
            class="w-full"
          />
        </div>
        <ReuseDataDetail />
      </div>
    </div>

    <ProScrollArea
      v-else-if="category === 'menu'"
      class="min-h-0 flex-1"
      :enable-horizontal="false"
    >
      <div class="w-full space-y-4 p-4 sm:p-5">
        <div class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="text-xs font-semibold text-highlighted">
              {{ text('导航菜单与页面组件树', 'Navigation & component tree') }}
            </span>
            <UInput
              v-model="menuSearch"
              size="xs"
              variant="soft"
              icon="i-lucide-search"
              class="w-48 sm:w-56"
              :placeholder="text('搜索菜单或组件...', 'Search menus or components...')"
            >
              <template v-if="menuSearch" #trailing>
                <UButton
                  color="neutral"
                  variant="link"
                  size="xs"
                  icon="i-lucide-x"
                  :aria-label="text('清空搜索', 'Clear search')"
                  @click="menuSearch = ''"
                />
              </template>
            </UInput>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UFieldGroup size="xs">
              <UButton
                color="neutral"
                variant="outline"
                :icon="menuExpandMeta.hasVisibleExpandedComponent ? 'i-lucide-fold-vertical' : 'i-lucide-unfold-vertical'"
                :disabled="isMenuSearching || menuExpandMeta.componentBranchIds.length === 0"
                :label="menuExpandMeta.hasVisibleExpandedComponent ? text('收起组件', 'Collapse components') : text('展开组件', 'Expand components')"
                @click="menuExpandMeta.hasVisibleExpandedComponent ? collapseComponentsOnly() : expandComponentsOnly()"
              />
              <UButton
                color="neutral"
                variant="outline"
                :icon="menuExpandMeta.hasVisibleExpandedAny ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
                :disabled="isMenuSearching || menuExpandMeta.allExpandableIds.length === 0"
                :label="menuExpandMeta.hasVisibleExpandedAny ? text('收起全部', 'Collapse all') : text('展开全部', 'Expand all')"
                @click="menuExpandMeta.hasVisibleExpandedAny ? collapseAllMenus() : expandAllMenus()"
              />
            </UFieldGroup>
          </div>
        </div>

        <div class="mx-auto w-full max-w-5xl space-y-1 rounded-lg border border-default bg-default p-2">
          <ReuseMenuTreeNode
            v-for="item in filteredMenuTree"
            :key="item.node.id"
            :item="item"
          />
          <div
            v-if="!filteredMenuTree.length"
            class="py-8 text-center text-xs text-muted"
          >
            {{ text('无匹配的菜单或组件', 'No matching menus or components') }}
          </div>
        </div>

        <div
          v-if="orphanComponents.length"
          class="mx-auto w-full max-w-5xl space-y-2"
        >
          <h4 class="text-xs font-semibold text-muted">
            {{ text('全局组件', 'Global components') }}
          </h4>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <ReuseRuleRow
              v-for="comp in orphanComponents"
              :key="comp.id"
              :tag="comp.kind"
              :name="comp.label"
              :identifier="comp.key"
              :highlight="menuSearch"
              :actions="['view']"
              icon="i-lucide-mouse-pointer-click"
            />
          </div>
        </div>
      </div>
    </ProScrollArea>

    <ProScrollArea
      v-else
      class="min-h-0 flex-1"
      :enable-horizontal="false"
    >
      <div class="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <UInput
            v-model="delegationSearch"
            size="xs"
            variant="soft"
            icon="i-lucide-search"
            class="w-56"
            :placeholder="text('搜索角色或部门...', 'Search roles or departments...')"
          >
            <template v-if="delegationSearch" #trailing>
              <UButton
                color="neutral"
                variant="link"
                size="xs"
                icon="i-lucide-x"
                :aria-label="text('清空搜索', 'Clear search')"
                @click="delegationSearch = ''"
              />
            </template>
          </UInput>
        </div>

        <section class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-shield" class="size-3.5 text-muted" />
              <span>{{ text('角色委派（分配角色 / 配置角色策略）', 'Role delegation (assign / configure)') }} ({{ filteredRoles.length + 1 }})</span>
            </h4>
            <span class="text-[11px] text-dimmed">
              {{ text('控制能否给部门或成员分配对应角色，或直接修改该角色的策略绑定', 'Controls assigning roles to subjects or editing role policy bindings') }}
            </span>
          </div>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <ReuseRuleRow
              :tag="text('通配', 'ALL')"
              tag-color="primary"
              :name="text('全部角色', 'All roles')"
              identifier="role:* (#0)"
              :actions="['assign', 'grant']"
            />
            <ReuseRuleRow
              v-for="role in filteredRoles"
              :key="role.id"
              :tag="text('角色', 'ROLE')"
              tag-color="neutral"
              :name="role.name"
              :identifier="`${context.users.filter(u => u.roles.includes(role.id)).length} ${text('位成员', 'members')} · #${role.id}`"
              :highlight="delegationSearch"
              :status-label="role.status === 'active' ? text('启用', 'Active') : text('停用', 'Off')"
              :status-color="role.status === 'active' ? 'success' : 'neutral'"
              status-variant="subtle"
              :actions="['assign', 'grant']"
            />
          </div>
        </section>

        <section class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-building-2" class="size-3.5 text-muted" />
              <span>{{ text('部门授权委派（给部门配置策略与共享角色）', 'Department grant delegation') }}</span>
            </h4>
            <span class="text-[11px] text-dimmed">
              {{ text('支持按动态组织上下文或指定部门树授予管理权限', 'Supports dynamic org scopes or specific department subtrees') }}
            </span>
          </div>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <ReuseRuleRow
              :tag="text('动态', 'CTX')"
              tag-color="info"
              :name="text('动态部门范围', 'Dynamic department scopes')"
              identifier="department:0 (grant_all / grant_managed / grant_own_tree)"
              :actions="['grant_all', 'grant_managed', 'grant_own_tree']"
            />
            <ReuseRuleRow
              v-for="dept in filteredDepartments"
              :key="dept.id"
              :tag="text('部门', 'DEPT')"
              tag-color="neutral"
              :name="dept.name"
              :identifier="`${dept.code} · #${dept.id}`"
              :highlight="delegationSearch"
              :actions="['grant', 'grant_tree']"
            />
          </div>
        </section>

        <section class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="flex items-center gap-1.5 text-xs font-semibold text-highlighted">
              <UIcon name="i-lucide-user-check" class="size-3.5 text-muted" />
              <span>{{ text('成员授权委派（给成员直绑策略或调整角色）', 'Member grant delegation') }}</span>
            </h4>
            <span class="text-[11px] text-dimmed">
              {{ text('支持按所辖部门树动态放行或指定具体成员', 'Supports dynamic subtree scopes or specific member overrides') }}
            </span>
          </div>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default">
            <ReuseRuleRow
              :tag="text('动态', 'CTX')"
              tag-color="info"
              :name="text('动态成员范围', 'Dynamic member scopes')"
              identifier="user:0 (grant_all / grant_managed / grant_own_tree)"
              :actions="['grant_all', 'grant_managed', 'grant_own_tree']"
            />
            <ReuseRuleRow
              :tag="text('成员', 'USER')"
              tag-color="neutral"
              :name="text('指定成员直授', 'Specific member target')"
              identifier="user:{id} (grant)"
              :actions="['grant']"
            />
          </div>
        </section>
      </div>
    </ProScrollArea>
  </div>
</template>
