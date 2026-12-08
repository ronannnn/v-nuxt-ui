import { createInfraClient } from '#v/infra/client'
import type { AccessMenuTreeNode } from '../../shared/access'

type DashboardLink = { label: string, icon: string, to?: string, exact?: boolean, defaultOpen?: boolean, children?: DashboardLink[] }

function collectAllowedPaths(nodes: AccessMenuTreeNode[], out = new Set<string>()) {
  for (const node of nodes) {
    if (node.path) out.add(node.path)
    if (node.children?.length) collectAllowedPaths(node.children, out)
  }
  return out
}

export function useDashboardNavigation() {
  const { text } = useLibraryLocale()
  const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
  const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
  const menuVersion = useState<number>('v-demo-menu-version', () => 0)
  const allowedPaths = shallowRef<Set<string>>()

  const client = createInfraClient({
    baseURL: '/api/access',
    headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': demoRole.value })
  })

  async function refreshMenuTree() {
    try {
      const tree = await client.request<AccessMenuTreeNode[]>('/menu-permissions/tree')
      allowedPaths.value = collectAllowedPaths(tree)
    } catch {
      allowedPaths.value = undefined
    }
  }

  onMounted(refreshMenuTree)
  watch([demoUser, demoRole, menuVersion], refreshMenuTree)

  const settingLinks = computed(() => [
    { label: text('常规', 'General'), icon: 'i-lucide-user-round', to: '/examples/settings/general' },
    { label: text('成员', 'Members'), icon: 'i-lucide-users', to: '/examples/settings/members' },
    { label: text('通知', 'Notifications'), icon: 'i-lucide-bell', to: '/examples/settings/notifications' },
    { label: text('安全', 'Security'), icon: 'i-lucide-shield', to: '/examples/settings/security' }
  ])

  const rawLinks = computed<DashboardLink[][]>(() => [
    [{ label: text('工作台', 'Overview'), icon: 'i-lucide-layout-dashboard', to: '/', exact: true }],
    [{
      label: text('业务运营', 'Operations'),
      icon: 'i-lucide-briefcase',
      defaultOpen: true,
      children: [
        { label: text('订单管理', 'Orders'), icon: 'i-lucide-shopping-bag', to: '/examples/manage/orders' },
        { label: text('入库订单', 'Inbound orders'), icon: 'i-lucide-warehouse', to: '/examples/inbound' },
        { label: text('表单与组件', 'Forms & components'), icon: 'i-lucide-blocks', to: '/examples/components' },
        { label: text('异常状态页', 'Status pages'), icon: 'i-lucide-triangle-alert', to: '/examples/status' }
      ]
    }, {
      label: text('权限中心', 'Access control'),
      icon: 'i-lucide-shield-check',
      defaultOpen: true,
      children: [
        { label: text('规则库', 'Rule catalog'), icon: 'i-lucide-book-open', to: '/examples/manage/catalog' },
        { label: text('权限策略', 'Policies'), icon: 'i-lucide-shield-check', to: '/examples/manage/policies' },
        { label: text('授权管理', 'Access grants'), icon: 'i-lucide-users', to: '/examples/manage/grants' }
      ]
    }, {
      label: text('系统管理', 'Administration'),
      icon: 'i-lucide-panels-top-left',
      defaultOpen: true,
      children: [
        { label: text('组织与成员', 'Organization & members'), icon: 'i-lucide-building-2', to: '/examples/manage/organization' },
        { label: text('操作日志', 'Audit log'), icon: 'i-lucide-scroll-text', to: '/examples/manage/audit' }
      ]
    }],
    [{ label: text('系统设置', 'Settings'), icon: 'i-lucide-settings-2', defaultOpen: true, children: settingLinks.value }]
  ])

  function filterLinks(items: DashboardLink[]): DashboardLink[] {
    const allowed = allowedPaths.value
    if (!allowed) return items
    const out: DashboardLink[] = []
    for (const item of items) {
      if (item.children?.length) {
        const children = filterLinks(item.children)
        if (children.length) out.push({ ...item, children })
      } else if (!item.to || allowed.has(item.to)) {
        out.push(item)
      }
    }
    return out
  }

  const links = computed<DashboardLink[][]>(() => rawLinks.value.map(filterLinks).filter(group => group.length > 0))
  const menus = computed(() => links.value.flat())
  function flatten(items: DashboardLink[]): DashboardLink[] {
    return items.flatMap(item => [item, ...flatten(item.children ?? [])])
  }
  const allLinks = computed(() => flatten(menus.value).filter(item => item.to))
  return { links, menus, allLinks, settingLinks, refreshMenuTree }
}
