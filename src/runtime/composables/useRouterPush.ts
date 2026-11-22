import { navigateTo } from 'nuxt/app'
import type { RouteLocationNormalizedLoadedGeneric } from 'vue-router'
import { isSafeRelativeRedirect } from '#v/utils/redirect'

export { isSafeRelativeRedirect }

export function useRouterPush() {
  const toHome = async () => await navigateTo('/')

  const toSecuritySettings = async () => await navigateTo('/settings/security')

  const toLogin = async (
    route: RouteLocationNormalizedLoadedGeneric,
    redirectUrl?: string,
    loginPath = '/login/pwd'
  ) => {
    const candidate = redirectUrl || route.fullPath
    const redirect = isSafeRelativeRedirect(candidate) ? candidate : '/'
    await navigateTo({ path: loginPath, query: { redirect } })
  }

  const redirectFromLogin = async (route: RouteLocationNormalizedLoadedGeneric) => {
    const raw = route.query?.redirect
    const redirect = Array.isArray(raw) ? raw[0] : raw

    if (isSafeRelativeRedirect(redirect)) {
      await navigateTo(redirect)
    } else {
      await toHome()
    }
  }

  return {
    toLogin,
    toHome,
    toSecuritySettings,
    redirectFromLogin
  }
}
