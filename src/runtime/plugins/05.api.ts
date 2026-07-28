import { ErrorCode, type FormErrorField, noErrorMsgCodes, ShowType, StorageKey } from '#v/types'
import { handleRequestResult } from '#v/utils'
import { useAuth } from '#v/composables'
import { defineNuxtPlugin } from 'nuxt/app'
import { useLocalStorage } from '@vueuse/core'
import { useRoute } from 'vue-router'

export default defineNuxtPlugin((nuxtApp) => {
  // 如果消费项目已自行提供 $api，则跳过，避免 "Cannot redefine property" 冲突
  if ('$api' in nuxtApp) return

  const route = useRoute()
  const auth = useAuth()
  const token = useLocalStorage(StorageKey.ACCESS_TOKEN, '')

  const api = $fetch.create({
    baseURL: '/api/v1',

    onRequest({ options }) {
      if (token.value) {
        options.headers.set('Authorization', `Bearer ${token.value}`)
      }
    },

    onRequestError: async ({ error }) => {
      nuxtApp.$errorToast(error.message)
    },

    async onResponse({ response, options }) {
      const { status } = response

      if (status === 200 || status < 300 || status === 304) {
        // 处理 blob 响应
        if (options.responseType === 'blob') {
          response._data = response.blob()
          return
        }

        // 处理业务状态码（toast 提示）
        if (response._data.code === ErrorCode.FIELD_VALIDATION_ERROR_CODE) {
          const errors: FormErrorField[] = response._data.data
          nuxtApp.$errorToast('字段校验错误', errors.map(err => err.errorMsg).join('\n'))
        } else if (noErrorMsgCodes.includes(response._data.code)) {
          console.error(response._data.message)
        } else {
          switch (response._data.showType) {
            case ShowType.Silent:
              break
            case ShowType.SuccessMessage:
              nuxtApp.$successToast(response._data.message)
              break
            case ShowType.InfoMessage:
              nuxtApp.$primaryToast(response._data.message)
              break
            case ShowType.WarnMessage:
              nuxtApp.$warningToast(response._data.message)
              break
            case ShowType.ErrorMessage:
              nuxtApp.$errorToast(response._data.message)
              break
            case ShowType.SuccessNotification:
              nuxtApp.$successToast('成功', response._data.message)
              break
            case ShowType.InfoNotification:
              nuxtApp.$primaryToast('信息', response._data.message)
              break
            case ShowType.WarnNotification:
              nuxtApp.$warningToast('警告', response._data.message)
              break
            case ShowType.ErrorNotification:
              nuxtApp.$errorToast('错误', response._data.message)
              break
            default:
              nuxtApp.$defaultToast(response._data.message)
          }
        }

        // 业务成功
        if (response._data.success) {
          response._data = handleRequestResult(response._data.data, null)
          return
        }

        // access token 过期 → 刷新 token → 重试请求
        if (response._data.code === ErrorCode.ACCESS_TOKEN_ERROR_CODE) {
          const newOptions = await auth.refreshToken(route, options as any)
          if (newOptions) {
            const refetchedData = await $fetch(response.url, newOptions as any)
            response._data = refetchedData
            return
          }
        }

        // 其他业务错误
        response._data = handleRequestResult(null, new Error(response._data.message))
      } else if (status === 500) {
        nuxtApp.$errorToast('服务器不可用，请稍后重试')
        response._data = handleRequestResult(null, new Error(response.statusText))
      } else {
        nuxtApp.$errorToast(response.statusText)
        response._data = handleRequestResult(null, new Error(response.statusText))
      }
    }
  })

  return {
    provide: {
      api
    }
  }
})
