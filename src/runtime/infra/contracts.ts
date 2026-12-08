/**
 * Infra HTTP 协议参考，基线及端点启用情况见 README.md。
 * 仅类型声明，不是运行时验证器、生成 SDK 或业务表单 schema。
 * ID/version/total 的 JSON 形状为 number；超出 JS 安全整数时须另约 DTO。
 */
export type JsonValue
  = | null
    | boolean
    | number
    | string
    | JsonValue[]
    | { [key: string]: JsonValue }

export type ErrorKind
  = | 'invalid_argument'
    | 'unauthenticated'
    | 'permission_denied'
    | 'not_found'
    | 'method_not_allowed'
    | 'unsupported_media_type'
    | 'conflict'
    | 'validation_failed'
    | 'business_rule'
    | 'resource_exhausted'
    | 'rate_limited'
    | 'deadline_exceeded'
    | 'canceled'
    | 'unavailable'
    | 'internal'
    | 'not_implemented'
export interface FieldValidationIssue {
  field: string
  rule: string
  constraint?: string
  value: null | boolean | number | string
  redacted?: boolean
  message: string
  expected: string
}
export interface PublicFailure {
  kind: ErrorKind
  reason: string
  message: string
  fields?: FieldValidationIssue[]
}
export interface FailureEnvelope {
  success: false
  error: PublicFailure
  requestId: string
  showType: number
}
export interface SuccessEnvelope<T = unknown> {
  success: true
  code: 0
  showType: number
  data?: T | null
  message?: string
}
export type Envelope<T = unknown> = SuccessEnvelope<T> | FailureEnvelope

export interface MutationReceipt {
  id: number
  version: number
}

/** Patch 必须独立于详情 Row 定义，仅包含可编辑业务字段。 */
export type UpdateInput<Patch extends object> = Patch & MutationReceipt
export interface BatchSave<Input> {
  items: Input[]
}
export interface BatchDelete {
  ids: number[]
}

export interface Sort {
  field: string
  direction: 'asc' | 'desc'
}

export interface OffsetPage {
  mode?: 'offset'
  number?: number // 从 1 开始，省略/0 规范化为 1
  size?: number
  after?: never
}
export interface CursorPage {
  mode: 'cursor'
  size?: number
  after?: string // 原样回传 nextCursor
  number?: never
}
export type Page = OffsetPage | CursorPage

export interface PageInfo {
  hasMore: boolean
  size: number
  number?: number
  nextCursor?: string
}

export interface RangeBounds {
  start?: number | string
  end?: number | string
  includeStart?: boolean
  includeEnd?: boolean
}

export type UnaryOperator
  = | 'is_null'
    | 'is_not_null'
    | 'is_empty'
    | 'is_not_empty'
export type ValueOperator
  = | 'eq'
    | 'ne'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'contains'
    | 'not_contains'
    | 'starts_with'
    | 'ends_with'
    | 'in'
    | 'not_in'
    | 'contains_any'
    | 'contains_all'

/** 每个节点恰选一种形状；非空数组、算子/类型匹配仍需运行时检查。 */
export type Filter
  = | { and: Filter[] }
    | { or: Filter[] }
    | { not: Filter }
    | { field: string, op: UnaryOperator, value?: never }
    | { field: string, op: 'between', value: RangeBounds }
    | { field: string, op: ValueOperator, value: JsonValue }
    | { relation: string, some: Filter }
    | { relation: string, none: Filter }
    | { relation: string, exists: boolean }

export interface Expansion {
  fields?: string[]
  filter?: Filter
  sort?: Sort[]
  limit?: number
  expand?: Record<string, Expansion>
}

export interface QueryRequest {
  fields?: string[]
  filter?: Filter
  sort?: Sort[]
  page?: Page
  includeTotal?: boolean
  expand?: Record<string, Expansion>
  viewId?: number
}

export type FieldType
  = | 'string'
    | 'enum'
    | 'boolean'
    | 'integer'
    | 'unsigned'
    | 'number'
    | 'decimal'
    | 'date'
    | 'datetime'
    | 'string_array'
    | 'integer_array'
    | 'unsigned_array'
    | 'opaque'
    | 'binary'
    | 'json'

export interface FieldMetadata {
  key: string
  type: string // 普通字段通常为 FieldType；关系布局等可为空
  nullable: boolean
  operators: string[] | null // 聚合 schema/关系布局中可为 null
  aggregates?: string[]
  enum?: string[]
  readable: boolean
  filterable: boolean
  sortable: boolean
  aggregatable: boolean
  groupable: boolean
}

export interface RelationMetadata {
  name: string
  filterable: boolean
  expandable: boolean
  many: boolean
}

export interface QueryMetadata {
  fields: FieldMetadata[]
  relations: RelationMetadata[]
  paginationModes: string[]
  maxPageSize: number
}

/** items 是投影结果。业务方可使用 QueryResult<Partial<OrderRow>>。 */
export interface QueryResult<Row = Record<string, JsonValue>> {
  schema?: FieldMetadata[]
  items: Row[]
  pageInfo: PageInfo
  total?: number
}

export interface Metric {
  name: string
  op: 'count' | 'count_distinct' | 'sum' | 'avg' | 'min' | 'max'
  field?: string
}
export interface TimeBucket {
  name: string
  field: string
  unit: 'hour' | 'day' | 'week' | 'month' | 'year'
  timezone?: string
}
export interface AggregateRequest {
  viewId?: number
  filter?: Filter
  groupBy?: string[]
  buckets?: TimeBucket[]
  metrics: Metric[]
  having?: Filter
  sort?: Sort[]
  page?: OffsetPage
}

/** 全量导出是 NDJSON，不套 Envelope；只有 complete 代表完整成功。 */
export type ExportEvent<Row = Record<string, JsonValue>>
  = | { type: 'item', data: Row }
    | { type: 'complete', count: number }
    | { type: 'error', message: string, count: number }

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
  actions: Partial<Record<string, boolean>> // 缺失 action 按拒绝处理
  columns: Partial<Record<string, ColumnCapability>>
}

/** 以下为 modules/system/http 默认认证 DTO，example 直接使用；应用可定制。 */
export interface LoginInput {
  username: string
  password: string
}
export interface TokenPair {
  accessToken: string
  refreshToken: string
}
export interface LoginResult extends TokenPair {
  user: { id: number, username: string }
}
export interface RefreshInput {
  refreshToken: string
}

/** 以下可选模块需由后端主动挂载。 */
export interface ViewColumn {
  field: string
  label?: string
  labelI18nKey?: string
  width?: number
  fixed?: 'left' | 'right' | 'unfixed'
  visible?: boolean
}
export interface ViewLayout {
  columns?: ViewColumn[]
  groupBy?: string[]
}
export interface QueryViewInput {
  resource: string
  name: string
  definition: QueryRequest
  layout: ViewLayout
  sharedUsers?: number[]
  sharedRoles?: number[]
}
export type QueryViewUpdate = QueryViewInput & { version: number }
export interface QueryViewDelete {
  resource: string
  version: number
}
export interface QueryViewSummary extends MutationReceipt {
  ownerId: number
  resource: string
  name: string
}
export interface QueryViewPage {
  items: QueryViewSummary[]
  nextId?: number
}
export interface QueryView extends QueryViewSummary {
  definition: QueryRequest
  layout: ViewLayout
  grants?: { kind: 'user' | 'role', subjectId: number }[]
  // 其余 Base 审计字段参照实际 DTO；不属于写入输入。
}
export interface MergedColumn extends FieldMetadata {
  label?: string
  labelI18nKey?: string
  width?: number
  fixed?: 'left' | 'right' | 'unfixed'
  visible: boolean
}
export interface ColumnOverridesInput {
  resource: string
  configs: ViewColumn[]
}
export interface ChangePasswordInput {
  oldPassword: string
  newPassword: string
}
export interface RowHistoryInput {
  tableName: string
  rowId: number
  page: Page
  operation?: 'create' | 'update' | 'delete'
  field?: string
  search?: string
}

/** 接口目录为源码登记；前端只读，授权写入仍走 Policy CRUD。 */
export interface APIResource extends MutationReceipt {
  key: string
  method: string
  pattern: string
  enabled: boolean
}
export interface APIPermission {
  resource: string
  allowed: boolean
}
export interface APIPermissionsInput {
  keys: string[]
}
export interface APIPermissionsResult {
  permissions: Record<string, boolean>
}

/** /auth/me 专用 DTO，不等于完整 User 或写入对象。 */
export interface CurrentUser {
  id: number
  username: string | null
  nickname: string | null
  needChangePwd: boolean
  roleIds: number[]
}
/** /menu-permissions/tree 与 /menu-resources/tree 专用导航目录节点 DTO。 */
export interface MenuNode {
  id: number
  parentId?: number
  key: string
  type: 'catalog' | 'menu'
  name: string
  path: string
  icon?: string
  sort: number
  enabled: boolean
  allowed?: boolean
  children?: MenuNode[]
}
export interface UserRolePatch extends MutationReceipt {
  roles: { id: number }[]
}

export type PolicySubjectType = 'user' | 'role' | 'department'
export type PolicyResourceType = 'table' | 'column' | 'api' | 'role' | 'menu' | 'component'
export type PolicyEffect = 'allow' | 'deny'
export type ComponentKind = 'button' | 'link' | 'tab' | 'section'

export interface PolicyRule extends MutationReceipt {
  policyId?: number
  tableId?: number | null
  resourceType: PolicyResourceType
  resourceId: number
  action: string
  effect: PolicyEffect
  priority: number
  enabled: boolean
}

export interface PolicyRowCondition {
  field: string
  op: 'eq' | 'ne' | 'in' | 'not_in' | 'lt' | 'lte' | 'gt' | 'gte' | 'like' | 'is_null' | 'not_null'
  value?: JsonValue
  group?: string
}

export interface PolicyRowRule extends MutationReceipt {
  policyId?: number
  tableId: number
  action: string
  effect: PolicyEffect
  enabled: boolean
  conditions: PolicyRowCondition[]
}

export interface PolicyDocument extends MutationReceipt {
  code?: string
  name: string
  description?: string | null
  enabled: boolean
  expiresAt?: string | null
  rules: PolicyRule[]
  rowRules: PolicyRowRule[]
}

export interface PolicyBinding extends MutationReceipt {
  policyId: number
  subjectType: PolicySubjectType
  subjectId: number
  includeChildren?: boolean
  enabled: boolean
  expiresAt?: string | null
  description?: string | null
}

export interface ComponentResource extends MutationReceipt {
  key: string
  kind: ComponentKind
  label: string
  menuKey?: string | null
  enabled: boolean
}
export interface ComponentPermission {
  resource: string
  allowed: boolean
}
export interface ComponentPermissionsInput {
  keys: string[]
}
export interface ComponentPermissionsResult {
  permissions: Record<string, boolean>
}

export interface ResolvedRole {
  id: number
  code?: string
  name?: string
  source: 'user' | 'department'
  departmentId?: number
  viaAncestor?: boolean
}
export interface SubjectContext {
  userId: number
  departmentId?: number | null
  departmentIds: number[]
  departmentTreeIds: number[]
  managedDepartmentIds: number[]
  roles: ResolvedRole[]
  roleIds: number[]
}

export interface DepartmentRoleInput {
  roleId: number
  includeChildren: boolean
}
export interface DepartmentRoleBinding {
  roleId: number
  includeChildren: boolean
}
export interface DepartmentRoleState {
  departmentId: number
  roles: DepartmentRoleBinding[]
}

/** POST /role-permissions：只评估当前身份，缺失 ID 按拒绝。 */
export interface RoleAssignmentInput {
  roleIds: number[]
}
export interface RoleAssignmentPermissions {
  permissions: Record<string, boolean>
}

/** GET /delegations/current：当前身份的只读批准模板，不是边界写入 DTO。 */
export interface DelegationBoundary extends MutationReceipt {
  kind: 'policy' | 'binding'
  subjectType?: PolicySubjectType
  subjectId?: number
  resourceType?: PolicyResourceType
  definition: Record<string, JsonValue>
  expiresAt: string | null
}

/** 管理诊断需 inspect_permissions；不能用于普通用户能力加载。 */
export interface EvaluateAPIInput {
  userId: number
  key: string
}
export interface EvaluateComponentInput {
  userId: number
  key: string
}
export interface EvaluateComponentsInput {
  userId: number
  keys: string[]
}
export interface InspectSubjectInput {
  userId: number
}
export interface EvaluateMenusInput {
  userId: number
  menuIds: number[]
}
export interface EffectivePermissionsInput {
  userId: number
  tableName: string
}
export interface EvaluateTableInput extends EffectivePermissionsInput {
  action: string
}
export interface EvaluateColumnsInput extends EvaluateTableInput {
  columnKeys?: string[]
}
export type EvaluateRowsInput = EvaluateTableInput

export interface RowHistoryEntry {
  id: number
  tableName: string
  rowId: number
  rowVersion?: number
  key?: string
  oldValue?: string | null
  newValue?: string | null
  createdAt: string
  createdBy?: number | null
  updatedBy?: number | null
  // Optional enriched fields for custom adapters / grouped timelines:
  operation?: 'create' | 'update' | 'delete' | string
  actorId?: number | null
  actorName?: string | null
  version?: number
  changes?: Record<string, { before?: JsonValue, after?: JsonValue }>
}
