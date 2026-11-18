import type { ApiRequestOptions } from '#v/types/request'
import { cloneJson } from '#v/utils/string'
import { createSharedComposable } from '@vueuse/core'
import { useApi, usePutFetch } from '../../../composables/api/useApi'
import { useBizModel } from '../../../composables/api/useModel'
import type { ApiGroup, ChangePwdPayload, RequestResult, User } from '#v/types/index'
import type { Ref } from 'vue'

type UserApiGroup = ApiGroup<User> & {
  changePwd: (payload: ChangePwdPayload, customOptions?: ApiRequestOptions<unknown>) => Promise<{ data: Ref<RequestResult<unknown>> }>
  resetPwd: (userId: number, customOptions?: ApiRequestOptions<unknown>) => Promise<{ data: Ref<RequestResult<unknown>> }>
}

export const useUserApi = createSharedComposable((): UserApiGroup => ({
  ...useApi<User>('/users'),
  prune: (model: User): User => {
    const cloned = cloneJson(model)
    delete cloned.jobTitle
    delete cloned.jobGrade
    delete cloned.department
    delete cloned.supervisor

    const bizModel = useBizModel()
    cloned.roles = bizModel.extractIds(cloned.roles)
    cloned.menus = bizModel.extractIds(cloned.menus)
    return cloned
  },
  copy: (model: User): User => ({
    id: 0,

    jobTitleId: model.jobTitleId,
    jobTitle: model.jobTitle,
    jobGradeId: model.jobGradeId,
    jobGrade: model.jobGrade,
    departmentId: model.departmentId,
    department: model.department,
    supervisorId: model.supervisorId,
    supervisor: model.supervisor,
    entryDate: model.entryDate,
    resignDate: model.resignDate,
    gender: model.gender,

    loginType: model.loginType
  }),
  changePwd: (payload: ChangePwdPayload, customOptions: ApiRequestOptions<unknown> = {}) => {
    return usePutFetch(`/users/pwd/change`, payload, customOptions)
  },
  resetPwd: (userId: number, customOptions: ApiRequestOptions<unknown> = {}) => {
    return usePutFetch(`/users/pwd/reset/${userId}`, null, customOptions)
  }
}))
