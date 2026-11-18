import type { ApiRequestOptions } from '#v/types/request'
import { createSharedComposable } from '@vueuse/core'
import type { PageResult, Calendar, CalendarsSavePayload, ApiGroup, RequestResult } from '#v/types/index'
import { useApi, usePostFetch } from '../../../composables/api/useApi'
import type { Ref } from 'vue'

type CalendarApi = {
  batchSave: (payload: CalendarsSavePayload, customOptions?: ApiRequestOptions<PageResult<Calendar>>) => Promise<{ data: Ref<RequestResult<PageResult<Calendar>>> }>
} & ApiGroup<Calendar>

export const useCalendarApi = createSharedComposable((): CalendarApi => ({
  ...useApi<Calendar>('/calendars'),
  batchSave: (payload: CalendarsSavePayload, customOptions: ApiRequestOptions<PageResult<Calendar>> = {}) => {
    return usePostFetch<PageResult<Calendar>>(`/calendars/batch-save`, payload, customOptions)
  }
}))
