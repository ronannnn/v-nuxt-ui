import type { ApiRequestOptions } from '#v/types/request'
import type { Menu, Role, User, UsernamePasswordLoginPayload } from '#v/types'
import { StorageKey } from '#v/types/storage'
import { isEmptyString } from '#v/utils/string'
import { useLocalStorage, createSharedComposable } from '@vueuse/core'
import { useAuthApi } from '#v/admin/composables/api/useAuthApi'
import { useLoading } from '#v/composables/useBoolean'
import { useLoginApi } from '#v/admin/composables/api/useLoginApi'
import { useRouterPush } from '#v/composables/useRouterPush'
import type { RouteLocationNormalizedLoadedGeneric } from 'vue-router'
import { useToast } from '@nuxt/ui/composables'
import { computed, ref } from 'vue'

const _useAuth = () => {
  const { loading: loginLoading, startLoading: startLoginLoading, endLoading: endLoginLoading } = useLoading()
  const { toLogin, redirectFromLogin, toSecuritySettings } = useRouterPush()

  const acT = useLocalStorage(StorageKey.ACCESS_TOKEN, '')
  const rfT = useLocalStorage(StorageKey.REFRESH_TOKEN, '')
  let sessionGeneration = 0
  let refreshing: Promise<boolean> | undefined
  const loginUser = ref<User>()
  const loginUserRoles = ref<Role[]>([])
  const loginUserMenus = ref<Menu[]>([])

  // 判断是否登录状态
  const isLoggedIn = computed(() => !isEmptyString(acT.value) || !isEmptyString(rfT.value))
  const isUserInfoFetched = computed(() => loginUser.value && loginUser.value.id > 0)

  /**
   * logout
   *
   * 1. 删除所有auth相关的cookie
   * 2. 跳转至登录页
   */
  const logout = async (route: RouteLocationNormalizedLoadedGeneric) => {
    sessionGeneration++
    // 删除所有auth相关的localStorage
    acT.value = undefined
    rfT.value = undefined
    setUserInfo(undefined)
    // 跳转至登录页
    await toLogin(route)
  }

  const setUserInfo = (user: User | undefined) => {
    loginUser.value = user
    loginUserRoles.value = user?.roles ?? []
    loginUserMenus.value = user?.menus ?? []
  }

  const loginByUsernameAndPassword = async (route: RouteLocationNormalizedLoadedGeneric, payload: UsernamePasswordLoginPayload, redirect = true) => {
    const current = ++sessionGeneration
    setUserInfo(undefined)
    startLoginLoading()
    try {
      const { data } = await useLoginApi().loginByUsernameAndPassword(payload)
      if (current !== sessionGeneration) return
      if (data.value?.data) {
        acT.value = data.value.data.accessToken
        rfT.value = data.value.data.refreshToken
        setUserInfo(data.value.data.user)

        // redirect
        if (loginUser.value?.needChangePwd) {
          await toSecuritySettings()
        } else if (redirect) {
          await redirectFromLogin(route)
        }
      }
    } finally {
      endLoginLoading()
    }
  }

  const initUserInfo = async (): Promise<boolean> => {
    const current = sessionGeneration
    startLoginLoading()
    try {
      const { data } = await useAuthApi().getUserByAccessToken()
      if (current !== sessionGeneration) return false
      if (data.value?.data) {
        setUserInfo(data.value.data)
        return true
      }
      return false
    } finally {
      endLoginLoading()
    }
  }

  const refreshToken = async <T>(route: RouteLocationNormalizedLoadedGeneric, options: ApiRequestOptions<T>): Promise<ApiRequestOptions<T> | null> => {
    if (!refreshing) {
      const current = sessionGeneration
      refreshing = (async () => {
        const { data } = await useAuthApi().refreshToken({ refreshToken: rfT.value })
        if (current !== sessionGeneration) return false
        if (!data.value.data) {
          useToast().add({ title: '登录状态已过期，请重新登录', color: 'warning' })
          await logout(route)
          return false
        }
        acT.value = data.value.data.accessToken
        rfT.value = data.value.data.refreshToken
        if (data.value.data.user) setUserInfo(data.value.data.user)
        return true
      })().finally(() => {
        refreshing = undefined
      })
    }
    if (!await refreshing) return null
    const config = { ...options }
    const headers = new Headers(config.headers as HeadersInit | undefined)
    headers.set('Authorization', `Bearer ${acT.value}`)
    config.headers = headers
    return config
  }

  return {
    loginLoading,
    isLoggedIn,
    isUserInfoFetched,
    loginUser,
    setUserInfo,
    loginUserRoles,
    loginUserMenus,
    logout,
    loginByUsernameAndPassword,
    initUserInfo,
    refreshToken
  }
}

export const useAuth = createSharedComposable(_useAuth)
