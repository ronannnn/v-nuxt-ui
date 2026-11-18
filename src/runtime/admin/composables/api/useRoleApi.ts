import { cloneJson } from '#v/utils/string'
import { createSharedComposable } from '@vueuse/core'
import { useApi } from '../../../composables/api/useApi'
import { useBizModel } from '../../../composables/api/useModel'
import type { ApiGroup, Role } from '#v/types/index'

export const useRoleApi = createSharedComposable((): ApiGroup<Role> => ({
  ...useApi<Role>('/roles'),
  prune: (model: Role): Role => {
    const cloned = cloneJson(model)
    cloned.menus = useBizModel().extractIds(cloned.menus)
    return cloned
  },
  copy: (model: Role): Role => ({
    id: 0,
    name: model.name,
    permission: model.permission,
    disabled: model.disabled,
    remark: model.remark,
    menus: model.menus
  })
}))
