import type { FailedResult, RequestResult, ShowType, SuccessResult } from '#v/types'
import type { UseFetchOptions } from 'nuxt/app'

export function showTypeHeader<T>(showType: ShowType): UseFetchOptions<T> {
  return { headers: { 'Show-Type': showType.toString() } }
}

export function handleRequestResult<T = any>(data: any, error: Error | null | undefined): RequestResult<T> {
  if (error) {
    const fail: FailedResult = { error, data: null }
    return fail
  }
  const success: SuccessResult<T> = { error: null, data }
  return success
}
