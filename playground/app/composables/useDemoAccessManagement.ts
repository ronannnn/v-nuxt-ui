import { createAccessBffAdapter, useAccessManagement } from '#v/access'
import { createInfraClient } from '#v/infra/client'

export function useDemoAccessManagement() {
  const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
  const demoRole = useCookie<'admin' | 'viewer'>('v-demo-role', { default: () => 'admin', sameSite: 'lax' })
  const menuVersion = useState<number>('v-demo-menu-version', () => 0)

  const client = createInfraClient({
    baseURL: '/api/access',
    headers: () => ({ 'X-Demo-User': String(demoUser.value), 'X-Demo-Role': demoRole.value })
  })

  const manager = useAccessManagement(createAccessBffAdapter({
    client,
    onMutated: () => {
      menuVersion.value++
    }
  }))

  watch([demoUser, demoRole], () => {
    void manager.reload()
  })

  function switchToAdmin() {
    demoRole.value = 'admin'
    demoUser.value = 1
  }

  return {
    ...manager,
    switchToAdmin
  }
}
