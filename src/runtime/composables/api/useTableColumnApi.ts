import { createSharedComposable } from '@vueuse/core'
import { useApi } from './useApi'
import type { TableColumn } from '#v/types'

export const useTableColumnApi = createSharedComposable(() => useApi<TableColumn>('/table-columns'))
