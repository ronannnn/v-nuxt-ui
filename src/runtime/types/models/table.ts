import type { BaseModel } from './base'

export type PolicyAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'reset_password' | 'inspect_permissions'
export type PolicySubjectType = 'user' | 'role'
export type PolicyEffect = 'allow' | 'deny'
export type ColumnFixed = 'unfixed' | 'left' | 'right'

export interface Table extends BaseModel {
  name?: string
  label?: string
  labelI18nKey?: string
  remark?: string
  module?: string
  enabled?: boolean
  isSystem?: boolean
  permissionEnabled?: boolean
  rowFilterEnabled?: boolean
  metaEnabled?: boolean
  columns?: TableColumn[]
}
export interface TableColumn extends BaseModel {
  tableId?: number
  columnKey?: string
  label?: string
  labelI18nKey?: string
  dbColumn?: string
  dataType?: string
  enabled?: boolean
  sortable?: boolean
  filterable?: boolean
  exportable?: boolean
  orderNo?: number
  width?: number
  fixed?: ColumnFixed
  visible?: boolean
}
// Preferences cannot grant access and never contain a user ID supplied by UI.
export interface ColumnMetaOverride {
  columnId: number
  orderNo?: number
  width?: number
  fixed?: ColumnFixed
  visible?: boolean
}
export interface MergedTableColumn {
  columnId: number
  columnKey: string
  label: string
  i18nKey: string
  dataType: string
  order: number
  width: number
  fixed: ColumnFixed
  visible: boolean
  canView: boolean
  canEdit: boolean
}
export interface PolicyCondition extends BaseModel {
  policyId?: number
  conditionType: 'expr' | 'json'
  expr?: string
  payload?: { match: boolean }
  enabled?: boolean
}
export interface Policy extends BaseModel {
  tableId?: number
  name?: string
  groupKey?: string
  subjectType: PolicySubjectType
  subjectId: number
  resourceType: 'table' | 'column'
  resourceId: number
  action: PolicyAction
  effect: PolicyEffect
  priority?: number
  enabled?: boolean
  description?: string
  expiresAt?: string | null
  conditions?: PolicyCondition[]
}
export type RowPolicyOperator = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'like' | 'start_like' | 'end_like' | 'is_null' | 'is_not_null'
export interface RowPolicyCondition extends BaseModel {
  rowPolicyId?: number
  groupNo: number
  joinType: 'and' | 'or'
  fieldKey: string
  operator: RowPolicyOperator
  valueSource: 'literal' | 'ctx'
  valueLiteral?: string
  valueExpr?: string
  enabled: boolean
}
export interface RowPolicy extends BaseModel {
  name?: string
  groupKey?: string
  subjectType: PolicySubjectType
  subjectId: number
  tableId: number
  action: PolicyAction
  effect: PolicyEffect
  enabled: boolean
  priority?: number
  description?: string
  expiresAt?: string | null
  conditions: RowPolicyCondition[]
}
export interface ColumnCapability {
  view: boolean
  create: boolean
  edit: boolean
  export: boolean
  filter: boolean
  sort: boolean
}
export interface ResourcePermission {
  resource: string
  controlled: boolean
  rowControlled: boolean
  actions: Partial<Record<PolicyAction, boolean>>
  columns: Record<string, ColumnCapability>
}
