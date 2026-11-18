import type { ApiRequestOptions } from '#v/types/request'
import type { FailedResult, RequestResult, ShowType, SuccessResult } from '#v/types'

export function showTypeHeader<T>(showType: ShowType): ApiRequestOptions<T> {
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
