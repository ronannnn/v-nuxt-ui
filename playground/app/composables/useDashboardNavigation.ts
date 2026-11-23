import { adminResources } from '../../shared/resources'

type DashboardLink = { label: string, icon: string, to?: string, exact?: boolean, defaultOpen?: boolean, children?: DashboardLink[] }

export function useDashboardNavigation() {
  const { text } = useLibraryLocale()
  const settingLinks = computed(() => [
    { label: text('常规', 'General'), icon: 'i-lucide-user-round', to: '/examples/settings/general' },
    { label: text('成员', 'Members'), icon: 'i-lucide-users', to: '/examples/settings/members' },
    { label: text('通知', 'Notifications'), icon: 'i-lucide-bell', to: '/examples/settings/notifications' },
    { label: text('安全', 'Security'), icon: 'i-lucide-shield', to: '/examples/settings/security' }
  ])
  const links = computed<DashboardLink[][]>(() => [
    [{ label: text('工作台', 'Overview'), icon: 'i-lucide-layout-dashboard', to: '/', exact: true }],
    [{ label: text('系统管理', 'Administration'), icon: 'i-lucide-panels-top-left', defaultOpen: true, children: Object.entries(adminResources).filter(([key]) => key !== 'orders').map(([key, config]) => ({ label: text(...config.label), icon: config.icon, to: `/examples/manage/${key}` })) }],
    [
      { label: text('订单管理', 'Orders'), icon: 'i-lucide-shopping-bag', to: '/examples/manage/orders' },
      { label: text('数据图表', 'Charts'), icon: 'i-lucide-chart-no-axes-combined', to: '/examples/chart' },
      { label: text('流程图编排', 'Flow editor'), icon: 'i-lucide-workflow', to: '/examples/flow' },
      { label: text('表单与组件', 'Forms & components'), icon: 'i-lucide-blocks', to: '/examples/components' }
    ],
    [{ label: text('系统设置', 'Settings'), icon: 'i-lucide-settings-2', defaultOpen: true, children: settingLinks.value }]
  ])
  const menus = computed(() => links.value.flat())
  function flatten(items: DashboardLink[]): DashboardLink[] {
    return items.flatMap(item => [item, ...flatten(item.children ?? [])])
  }
  const allLinks = computed(() => flatten(menus.value).filter(item => item.to))
  return { links, menus, allLinks, settingLinks }
}
