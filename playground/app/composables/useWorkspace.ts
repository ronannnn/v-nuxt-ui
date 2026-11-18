import { createInfraClient } from '#v/infra/client'
import type { DemoRow } from '../../shared/resources'

export function useWorkspace() {
  const { locale } = useI18n()
  const role = useCookie<'admin' | 'viewer'>('v-demo-role', {
    default: () => 'admin',
    sameSite: 'lax'
  })
  const demoUser = useCookie<number>('v-demo-user', { default: () => 1, sameSite: 'lax' })
  const client = createInfraClient({
    baseURL: '/api/workspace',
    headers: () => ({
      'Accept-Language': locale.value,
      'X-Demo-Role': role.value,
      'X-Demo-User': String(demoUser.value)
    })
  })
  return {
    identity: computed(() => role.value === 'viewer' ? 'user:48' : `user:${demoUser.value}`),
    client,
    resource: (name: string) => client.resource<DemoRow>(`/${name}`, name)
  }
}
