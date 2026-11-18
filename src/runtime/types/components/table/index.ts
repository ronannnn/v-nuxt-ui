import type { ApiRequestOptions } from '#v/types/request'
import type { Ref, VNode } from 'vue'
import type { BatchOprCommand, BatchSaveCommand, PageResult, RequestResult, MutationReceipt } from '../../request'
import type { QueryTemplate, WhereQuery } from '../../query'
import type { VColumn } from './column'
import type { TableHeaderProps } from './header'
import type { OrderQueryOption, WhereQueryOption } from './query'
import type { ButtonProps, DropdownMenuItem } from '@nuxt/ui'

export * from './header'
export * from './pagination'
export * from './query/index'
export * from './column'

export type CountApi<T> = (payload: Omit<QueryTemplate<T>, 'selectQuery'>, customOptions?: ApiRequestOptions<number>) => Promise<{ data: Ref<RequestResult<number>> }>
export type ListApi<T> = (payload: Omit<QueryTemplate<T>, 'selectQuery'>, customOptions?: ApiRequestOptions<PageResult<T>>) => Promise<{ data: Ref<RequestResult<PageResult<T>>> }>
export type ApiGroup<T> = {
  resource: string
  listAll: (payload?: Omit<QueryTemplate<T>, 'pagination'>, maxRows?: number) => Promise<{ data: Ref<RequestResult<PageResult<T>>> }>
  export: ListApi<T>
  create: (model: T, customOptions?: ApiRequestOptions<MutationReceipt>) => Promise<{ data: Ref<RequestResult<MutationReceipt>> }>
  batchCreate: (cmd: BatchSaveCommand<T>, customOptions?: ApiRequestOptions<MutationReceipt[]>) => Promise<{ data: Ref<RequestResult<MutationReceipt[]>> }>
  update: (model: T, customOptions?: ApiRequestOptions<MutationReceipt>) => Promise<{ data: Ref<RequestResult<MutationReceipt>> }>
  batchUpdate: (cmd: BatchSaveCommand<T>, customOptions?: ApiRequestOptions<MutationReceipt[]>) => Promise<{ data: Ref<RequestResult<MutationReceipt[]>> }>
  getById: (id: number, customOptions?: ApiRequestOptions<T>) => Promise<{ data: Ref<RequestResult<T>> }>
  deleteById: (id: number, customOptions?: ApiRequestOptions<void>) => Promise<{ data: Ref<RequestResult<void>> }>
  batchDelete: (delReq: BatchOprCommand, customOptions?: ApiRequestOptions<void>) => Promise<{ data: Ref<RequestResult<void>> }>
  count: CountApi<T>
  list: ListApi<T>
  countAndList: ListApi<T>
  prune: (model: T) => T
  copy?: (model: T) => T
  copyAsParent?: (model: T) => T
}

export type RowActionProps<T> = {
  label?: string
  icon?: string
  type?: DropdownMenuItem['type']
  color?: ButtonProps['color']
  fn?: (model: T) => void
  refetchAfterFn?: boolean
  fnWithModal?: (model: T) => Promise<boolean>
  asyncFn?: (model: T) => Promise<void>
  children?: RowActionProps<T>[]
}

export type VTableExportExcelProps<T> = {
  filename: string
  filenameWithDateTime?: boolean
  permissionKey?: string
  extraWhereQueryInitValues?: WhereQuery<T>
}

export type VTableProps<T> = {
  name: string
  /** Backend resource name; defaults to the API group's resource. */
  resource?: string
  /** Namespace for local display/query preferences. */
  settingsKey?: string
  cnName: string
  paginationSize?: import('../../index').Size
  iconSize?: number
  expandIconSize?: number
  /** Mount table actions in an existing toolbar, for example beside a tab list. */
  toolbarPortal?: string
  /** Hide portalled actions while a cached table is inactive. */
  toolbarVisible?: boolean
  disableCreation?: boolean
  disableRefresh?: boolean
  disableBatchDeletion?: boolean
  disableSettings?: boolean
  disablePagination?: boolean
  disableFetchOnMounted?: boolean
  useApiGroup?: () => ApiGroup<T>
  apiListFn?: ListApi<T>
  fetchAll?: boolean
  onEditRowFromModal?: (row: T) => Promise<boolean>
  singleColumn?: boolean
  hideLastRowBorder?: boolean
  singleRow?: boolean
  exportExcel?: VTableExportExcelProps<T>
  extraButtons?: TableHeaderProps<T>['extraButtons']
  onNew?: TableHeaderProps<T>['onNew']
  disableWhereQuery?: TableHeaderProps<T>['disableWhereQuery']
  whereQueryMode?: 'inline' | 'popover'
  whereQueryPopoverWidth?: string | number
  whereQueryOpen?: boolean
  onUpdateWhereQueryOpen?: (open: boolean) => void
  extraWhereQueryOptions?: WhereQueryOption<T>[]
  extraWhereQueryInitValues?: WhereQuery<T>
  disableOrderQuery?: TableHeaderProps<T>['disableOrderQuery']
  extraOrderQueryOptions?: OrderQueryOption<T>[]
  bizColumns: VColumn<T>[]
  extraRowActions?: RowActionProps<T>[]
  treeifyColName?: keyof T
  commonColumnProps?: VColumn<T>
  rowKey?: keyof T
  disableRowActions?: boolean
  disableRowUpdate?: boolean
  disableRowCopy?: boolean
  disableRowDeletion?: boolean
  disableRowSelection?: boolean
  disableRowDiff?: boolean
  expandable?: boolean
  expandVNode?: (row: T) => VNode
  rowSpanColumns?: (keyof T)[]
  customRowCopyFn?: (model: T) => T
  displayFnInDeleteModal?: (model: T) => string | undefined
}
