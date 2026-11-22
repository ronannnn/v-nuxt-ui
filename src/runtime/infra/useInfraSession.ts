import { computed, readonly, ref, watch } from 'vue'
import { StorageSerializers, useLocalStorage } from '@vueuse/core'
import { createInfraClient, type InfraClientOptions } from './client'
import type {
  CurrentUser,
  LoginInput,
  LoginResult,
  TokenPair
} from './contracts'

interface BrowserSession {
  id: string
  tokens: TokenPair
  user?: CurrentUser
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** Create one shared instance per Nuxt app/backend. This is a browser-session adapter. */
export function useInfraSession(
  options: Omit<InfraClientOptions, 'session'> & { storageKey: string }
) {
  const session = useLocalStorage<BrowserSession | null>(
    options.storageKey,
    null,
    { serializer: StorageSerializers.object }
  )
  const epoch = ref(0)
  const pending = ref(false)
  let generation = 0
  let loginAttempt = 0
  watch(
    () => `${session.value?.id ?? ''}:${session.value?.user?.id ?? ''}`,
    () => {
      generation++
      epoch.value++
    },
    { flush: 'sync' }
  )
  const clear = () => {
    generation++
    epoch.value++
    session.value = null
  }
  const client = createInfraClient({
    ...options,
    session: {
      get: () => session.value?.tokens ?? null,
      set: (tokens) => {
        if (!tokens) session.value = null
        else if (session.value) session.value = { ...session.value, tokens }
      },
      onInvalidate: clear,
      coordinate: async work =>
        typeof navigator !== 'undefined' && navigator.locks
          ? await navigator.locks.request(
              `infra-refresh:${options.storageKey}`,
              work
            )
          : await work()
    }
  })
  async function loadIdentity() {
    const current = generation
    const identity = await client.request<CurrentUser>('/auth/me')
    if (current === generation && session.value)
      session.value = { ...session.value, user: identity }
    return identity
  }
  async function login(input: LoginInput) {
    const attempt = ++loginAttempt
    clear()
    const current = generation
    pending.value = true
    try {
      const result = await client.request<LoginResult>(
        '/auth/login',
        'POST',
        input
      )
      if (current !== generation) return
      session.value = {
        id: createSessionId(),
        tokens: {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken
        }
      }
      await loadIdentity()
    } finally {
      if (attempt === loginAttempt) pending.value = false
    }
  }
  async function logout() {
    const request = session.value
      ? client.request<undefined>('/auth/logout', 'POST').catch(() => undefined)
      : Promise.resolve()
    ++loginAttempt
    clear()
    pending.value = false
    await request
  }
  return {
    client,
    user: computed(() => session.value?.user),
    pending: readonly(pending),
    epoch: readonly(epoch),
    authenticated: computed(() => !!session.value),
    identityKey: computed(
      () =>
        `${options.storageKey}:${session.value?.id ?? 'anonymous'}:${session.value?.user?.id ?? ''}:${epoch.value}`
    ),
    login,
    logout,
    loadIdentity,
    clear
  }
}
