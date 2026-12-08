import { createError } from 'h3'
import { adminResources, type DemoRow } from '../../shared/resources'
import { matchesFilter } from '../../../src/runtime/infra/local'
import type {
  Filter,
  JsonValue,
  QueryRequest,
  FieldMetadata,
  QueryMetadata,
  AggregateRequest,
  RowHistoryEntry
} from '../../../src/runtime/infra/contracts'

const now = '2026-11-08T09:30:00+08:00'
const names = [
  '陈若楠',
  '林知远',
  '周予安',
  '许清和',
  '苏晚晴',
  '沈亦辰',
  '陆星野',
  '江语棠',
  '顾南乔',
  '温以宁',
  '程书言',
  '唐悦然'
]
const customers = [
  '青禾科技',
  '云帆数字',
  '星河制造',
  '远山设计',
  '澄明医疗',
  '北辰物流',
  '森屿文化',
  '万象零售'
]
const base = (id: number) => ({
  id,
  version: 1,
  createdBy: ((id - 1) % 6) + 1,
  updatedBy: ((id - 1) % 6) + 1,
  createdAt: `2026-11-${String(8 - (id % 7)).padStart(2, '0')}T${String(9 + (id % 9)).padStart(2, '0')}:30:00+08:00`,
  updatedAt: now
})
const store: Record<string, DemoRow[]> = {
  'users': Array.from({ length: 48 }, (_, i) => ({
    ...base(i + 1),
    nickname: names[i % names.length],
    username: `member${String(i + 1).padStart(3, '0')}`,
    email: `member${i + 1}@example.com`,
    department: ['engineering', 'product', 'operations', 'finance'][i % 4],
    status: i % 9 === 0 ? 'inactive' : i % 7 === 0 ? 'pending' : 'active',
    description: 'Mock team member'
  })),
  'roles': [
    '系统管理员',
    '团队负责人',
    '产品经理',
    '研发工程师',
    '运营专员',
    '只读访客'
  ].map((name, i) => ({
    ...base(i + 1),
    name,
    description: [
      '管理系统配置与团队协作',
      '负责部门日常工作与审核',
      '维护业务数据和产品配置',
      '维护研发项目和技术数据',
      '负责业务运营与数据分析',
      '查看已授权的资源'
    ][i],
    status: 'active'
  })),
  'departments': [
    '企业总部',
    '研发中心',
    '产品设计',
    '运营中心',
    '财务中心',
    '平台研发',
    '应用研发',
    '用户体验'
  ].map((name, i) => ({
    ...base(i + 1),
    code: ['HQ', 'ENG', 'PRD', 'OPS', 'FIN', 'ENG-PLAT', 'ENG-APP', 'PRD-UX'][i],
    name,
    leaderId: i + 1,
    owner: names[i],
    parentId: i === 0 ? 0 : i > 4 ? (i === 7 ? 3 : 2) : 1,
    sort: i + 1,
    description: [
      '负责公司整体战略、组织治理与跨部门协同',
      '负责核心平台架构、研发工程与技术交付',
      '负责产品规划、交互设计与用户体验',
      '负责业务运营、客户成功与数据分析',
      '负责预算管理、财务核算与合规审计',
      '负责基础设施、组件库与基础中间件研发',
      '负责核心业务应用与客户交付',
      '负责设计系统与用户研究'
    ][i],
    status: 'active'
  })),
  'policies': ['团队数据读取', '用户资料维护', '订单导出', '角色目录只读'].map(
    (name, i) => ({
      ...base(i + 1),
      code: ['team-read', 'user-profile-edit', 'order-export', 'role-readonly'][i],
      name,
      enabled: true,
      description: 'Mock policy pack definition',
      rules: [
        {
          id: i + 1,
          resourceType: 'table',
          resourceId: [1, 1, 5, 2][i],
          action: ['view', 'edit', 'export', 'view'][i],
          effect: 'allow',
          priority: 10 + i,
          enabled: true
        }
      ],
      rowRules: []
    })
  ),
  'policy-bindings': [],
  'audit': Array.from({ length: 36 }, (_, i) => ({
    ...base(i + 1),
    actor: names[i % 12],
    action: ['query', 'create', 'edit', 'export', 'login'][i % 5],
    resource: ['users', 'roles', 'orders', 'departments'][i % 4],
    result: i % 11 === 0 ? 'denied' : 'success'
  })),
  'orders': Array.from({ length: 128 }, (_, i) => ({
    ...base(i + 1),
    title: `${['企业协作平台', '数据分析服务', '云资源订阅', '产品设计咨询'][i % 4]} · ${String(i + 1).padStart(3, '0')}`,
    customer: customers[i % 8],
    amount: 3200 + ((i * 7919) % 90000),
    quantity: 1 + (i % 12),
    region: ['east', 'south', 'north', 'west'][i % 4],
    status: i % 7 === 0 ? 'pending' : i % 11 === 0 ? 'inactive' : 'active',
    description:
      '用于展示表格交互的示例订单 / Illustrative order for table interactions'
  }))
}

const AUDIT_META_FIELDS = new Set(['id', 'version', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt'])
const rowHistoryStore: RowHistoryEntry[] = []
let nextRowHistoryId = 1

function resolveActorName(actorId?: number | null): string {
  if (!actorId) return '系统管理员'
  const user = store.users?.find(u => u.id === actorId)
  if (user && typeof user.nickname === 'string' && user.nickname) return user.nickname
  return actorId === 2 ? '团队负责人' : actorId === 48 ? '只读访客' : '系统管理员'
}

function toJsonValue(value: unknown): JsonValue {
  if (value === undefined || value === null) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  return JSON.parse(JSON.stringify(value)) as JsonValue
}

function buildSnapshotChanges(row: Record<string, any>, isDelete = false): Record<string, { before?: JsonValue, after?: JsonValue }> {
  const changes: Record<string, { before?: JsonValue, after?: JsonValue }> = {}
  for (const [key, val] of Object.entries(row)) {
    if (AUDIT_META_FIELDS.has(key)) continue
    if (val === undefined || val === null || val === '') continue
    changes[key] = isDelete
      ? { before: toJsonValue(val), after: null }
      : { before: null, after: toJsonValue(val) }
  }
  return changes
}

export function recordRowHistory(entry: {
  tableName: string
  rowId: number
  rowVersion: number
  operation: 'create' | 'update' | 'delete'
  actorId?: number | null
  createdAt?: string
  changes?: Record<string, { before?: JsonValue, after?: JsonValue }>
}) {
  const actorId = entry.actorId ?? 1
  rowHistoryStore.unshift({
    id: nextRowHistoryId++,
    tableName: entry.tableName,
    rowId: entry.rowId,
    rowVersion: entry.rowVersion,
    version: entry.rowVersion,
    operation: entry.operation,
    actorId,
    actorName: resolveActorName(actorId),
    createdAt: entry.createdAt ?? new Date().toISOString(),
    changes: entry.changes
  })
}

function seedRowHistory() {
  const push = (
    tableName: string,
    row: DemoRow,
    updates: Array<{ actorId: number, hoursAgo: number, changes: Record<string, { before?: JsonValue, after?: JsonValue }> }>
  ) => {
    const createHoursAgo = updates.length ? updates[0]!.hoursAgo + 36 : 48
    const createdAt = new Date(Date.parse('2026-12-08T10:00:00+08:00') - createHoursAgo * 3600 * 1000).toISOString()
    recordRowHistory({
      tableName,
      rowId: row.id,
      rowVersion: 1,
      operation: 'create',
      actorId: Number(row.createdBy ?? 1),
      createdAt,
      changes: buildSnapshotChanges(row)
    })
    let currentVersion = 1
    for (const step of updates) {
      currentVersion += 1
      recordRowHistory({
        tableName,
        rowId: row.id,
        rowVersion: currentVersion,
        operation: 'update',
        actorId: step.actorId,
        createdAt: new Date(Date.parse('2026-12-08T10:00:00+08:00') - step.hoursAgo * 3600 * 1000).toISOString(),
        changes: step.changes
      })
    }
    row.version = currentVersion
    if (updates.length) {
      row.updatedBy = updates[updates.length - 1]!.actorId
      row.updatedAt = new Date(Date.parse('2026-12-08T10:00:00+08:00') - updates[updates.length - 1]!.hoursAgo * 3600 * 1000).toISOString()
    }
  }

  const seededOrders = store.orders!.slice(0, 6)
  for (const [idx, row] of seededOrders.entries()) {
    const baseAmt = Number(row.amount) || 12000
    if (idx === 0) {
      push('orders', row, [
        {
          actorId: 3,
          hoursAgo: 210,
          changes: {
            customer: { before: '青禾科技（上海）', after: String(row.customer ?? '青禾科技') },
            region: { before: 'north', after: String(row.region ?? 'east') }
          }
        },
        {
          actorId: 2,
          hoursAgo: 184,
          changes: {
            quantity: { before: 1, after: 4 },
            amount: { before: 1200, after: 4800 }
          }
        },
        {
          actorId: 1,
          hoursAgo: 158,
          changes: {
            status: { before: 'inactive', after: 'active' }
          }
        },
        {
          actorId: 2,
          hoursAgo: 132,
          changes: {
            description: {
              before: '初始客户立项需求单，待补充部署节点与验收周期说明',
              after: '华东交付中心一期部署工单，需同步财务对账与合同归档'
            }
          }
        },
        {
          actorId: 3,
          hoursAgo: 108,
          changes: {
            quantity: { before: 4, after: 6 },
            amount: { before: 4800, after: 7200 }
          }
        },
        {
          actorId: 2,
          hoursAgo: 84,
          changes: {
            description: {
              before: '华东交付中心一期部署工单，需同步财务对账与合同归档',
              after: '已确认交付范围与接口清单，等待法务审核 SLA 补充条款'
            }
          }
        },
        {
          actorId: 1,
          hoursAgo: 64,
          changes: {
            amount: { before: 7200, after: 5600 },
            status: { before: 'active', after: 'pending' }
          }
        },
        {
          actorId: 3,
          hoursAgo: 46,
          changes: {
            quantity: { before: 6, after: 2 },
            amount: { before: 5600, after: 2400 }
          }
        },
        {
          actorId: 2,
          hoursAgo: 28,
          changes: {
            description: {
              before: '已确认交付范围与接口清单，等待法务审核 SLA 补充条款',
              after: '待大区主管复核订单金额与交付排期'
            }
          }
        },
        {
          actorId: 2,
          hoursAgo: 14,
          changes: {
            amount: { before: 2400, after: baseAmt },
            quantity: { before: 2, after: Number(row.quantity ?? 1) }
          }
        },
        {
          actorId: 1,
          hoursAgo: 5,
          changes: {
            status: { before: 'active', after: row.status },
            description: {
              before: '待大区主管复核订单金额与交付排期',
              after: String(row.description ?? '')
            }
          }
        }
      ])
    } else if (idx === 1) {
      push('orders', row, [
        {
          actorId: 3,
          hoursAgo: 140,
          changes: {
            region: { before: 'east', after: String(row.region ?? 'south') }
          }
        },
        {
          actorId: 2,
          hoursAgo: 102,
          changes: {
            quantity: { before: 1, after: 5 },
            amount: { before: 3200, after: Math.max(1000, baseAmt - 6400) }
          }
        },
        {
          actorId: 1,
          hoursAgo: 68,
          changes: {
            status: { before: 'pending', after: 'inactive' }
          }
        },
        {
          actorId: 2,
          hoursAgo: 36,
          changes: {
            amount: { before: Math.max(1000, baseAmt - 6400), after: Math.max(1000, baseAmt - 1800) },
            description: {
              before: '数据分析服务季度续签草案',
              after: '待大区主管复核订单金额与交付排期'
            }
          }
        },
        {
          actorId: 2,
          hoursAgo: 20,
          changes: {
            amount: { before: Math.max(1000, baseAmt - 1800), after: baseAmt },
            quantity: { before: 5, after: Number(row.quantity ?? 2) }
          }
        },
        {
          actorId: 1,
          hoursAgo: 7,
          changes: {
            status: { before: 'inactive', after: row.status },
            description: {
              before: '待大区主管复核订单金额与交付排期',
              after: String(row.description ?? '')
            }
          }
        }
      ])
    } else {
      push('orders', row, [
        {
          actorId: 2,
          hoursAgo: 28 - idx * 2,
          changes: {
            amount: { before: Math.max(1000, baseAmt - 4200), after: baseAmt },
            quantity: { before: Number(row.quantity ?? 1) === 1 ? 3 : Number(row.quantity) - 1, after: Number(row.quantity ?? 1) }
          }
        },
        {
          actorId: 1,
          hoursAgo: 8 - idx,
          changes: {
            status: { before: row.status === 'pending' ? 'active' : 'pending', after: row.status },
            description: {
              before: '待大区主管复核订单金额与交付排期',
              after: String(row.description ?? '')
            }
          }
        }
      ])
    }
  }

  for (const row of store.users!.slice(0, 5)) {
    push('users', row, [
      {
        actorId: 1,
        hoursAgo: 18,
        changes: {
          department: { before: row.department === 'operations' ? 'engineering' : 'operations', after: row.department },
          status: { before: row.status === 'pending' ? 'active' : 'pending', after: row.status }
        }
      }
    ])
  }

  for (const row of store.departments!.slice(0, 4)) {
    push('departments', row, [
      {
        actorId: 1,
        hoursAgo: 24,
        changes: {
          owner: { before: row.owner === '陈若楠' ? '林知远' : '陈若楠', after: row.owner }
        }
      }
    ])
  }

  for (const row of store.roles!.slice(0, 4)) {
    push('roles', row, [
      {
        actorId: 1,
        hoursAgo: 32,
        changes: {
          description: { before: '基础权限模板（待完善）', after: row.description }
        }
      }
    ])
  }
}

seedRowHistory()

export function queryRowHistory(
  tableName: string,
  rowId: number,
  options: {
    page?: { number?: number, size?: number }
    operation?: string
    field?: string
    search?: string
    allowedColumns?: Set<string>
  } = {}
) {
  const kw = options.search?.trim().toLowerCase()
  const filtered = rowHistoryStore
    .filter((entry) => {
      if (entry.tableName !== tableName || entry.rowId !== rowId) return false
      if (options.operation && entry.operation !== options.operation) return false
      if (options.field) {
        const hasField = Boolean(entry.changes && Object.hasOwn(entry.changes, options.field)) || entry.key === options.field
        if (!hasField) return false
      }
      if (kw) {
        const actor = (entry.actorName ?? '').toLowerCase()
        const keys = Object.keys(entry.changes ?? {}).join(' ').toLowerCase()
        const vals = JSON.stringify(entry.changes ?? {}).toLowerCase()
        if (!actor.includes(kw) && !keys.includes(kw) && !vals.includes(kw) && !`v${entry.rowVersion ?? ''}`.includes(kw)) {
          return false
        }
      }
      return true
    })
    .map((entry) => {
      if (!options.allowedColumns || !entry.changes) return entry
      const filteredChanges = Object.fromEntries(
        Object.entries(entry.changes).filter(([key]) => options.allowedColumns!.has(key))
      )
      return { ...entry, changes: filteredChanges }
    })

  const number = Math.max(1, options.page?.number || 1)
  const size = Math.min(100, Math.max(1, options.page?.size || 20))
  const offset = (number - 1) * size
  const items = filtered.slice(offset, offset + size)
  return {
    items,
    pageInfo: { hasMore: offset + size < filtered.length, number, size },
    total: filtered.length
  }
}
export function workspaceRows(resource: string) {
  if (!store[resource])
    workspaceFailure(404, 'resource.not_found', 'Resource not found')
  return store[resource]!
}
export function workspaceFailure(
  status: number,
  reason: string,
  message: string,
  fields?: any[]
): never {
  const kind
    = status === 403
      ? 'permission_denied'
      : status === 404
        ? 'not_found'
        : status === 409
          ? 'conflict'
          : status === 422
            ? 'validation_failed'
            : 'invalid_argument'
  throw createError({
    statusCode: status,
    data: {
      success: false,
      error: { kind, reason, message, ...(fields && { fields }) },
      requestId: crypto.randomUUID(),
      showType: 4
    }
  })
}
export const workspaceSuccess = (data?: unknown) => ({
  success: true as const,
  code: 0,
  showType: 0,
  data
})
export function workspaceMetadata(resource: string): QueryMetadata {
  const config = adminResources[resource]!
  const fields = [
    { key: 'id', type: 'number' },
    { key: 'version', type: 'number' },
    ...config.fields.map(f => ({
      key: f.key,
      type:
        f.type === 'number'
          ? 'number'
          : f.type === 'boolean'
            ? 'boolean'
            : f.type === 'select'
              ? 'enum'
              : 'string',
      enum: f.options?.map(o => o.value)
    })),
    { key: 'createdBy', type: 'number' },
    { key: 'updatedBy', type: 'number' },
    { key: 'createdAt', type: 'datetime' },
    { key: 'updatedAt', type: 'datetime' }
  ]
  return {
    fields: [...new Map(fields.map(f => [f.key, f])).values()].map(
      f =>
        ({
          ...f,
          nullable: false,
          operators: [
            'eq',
            'ne',
            'in',
            'not_in',
            'is_null',
            'is_not_null',
            ...(f.type === 'string'
              ? [
                  'contains',
                  'not_contains',
                  'starts_with',
                  'ends_with',
                  'is_empty',
                  'is_not_empty'
                ]
              : f.type === 'number' || f.type === 'datetime'
                ? ['gt', 'gte', 'lt', 'lte', 'between']
                : [])
          ],
          aggregates:
            f.type === 'number'
              ? ['count', 'sum', 'avg', 'min', 'max']
              : ['count', 'count_distinct'],
          readable: true,
          filterable: true,
          sortable: true,
          aggregatable: true,
          groupable: true
        }) as FieldMetadata
    ),
    relations: [],
    paginationModes: ['offset'],
    maxPageSize: 500
  }
}
export function matches(row: Record<string, any>, filter?: Filter): boolean {
  return matchesFilter(row, filter, {
    normalizeValue: (field, value) =>
      (field === 'createdAt' || field === 'updatedAt') && typeof value === 'string'
        ? Date.parse(value)
        : value,
    onUnsupportedRelation: () => workspaceFailure(400, 'query.invalid_filter', 'Relations are not enabled'),
    onUnsupportedOperator: () => workspaceFailure(400, 'query.invalid_operator', 'Unsupported filter operator')
  })
}
export function queryWorkspace(resource: string, request: QueryRequest) {
  const rows = workspaceRows(resource).filter(row =>
    matches(row, request.filter)
  )
  if (request.sort)
    rows.sort((a, b) => {
      for (const s of request.sort!) {
        if (a[s.field] !== b[s.field])
          return (
            (a[s.field] < b[s.field] ? -1 : 1)
            * (s.direction === 'desc' ? -1 : 1)
          )
      }
      return 0
    })
  const page = request.page
  if (page?.mode === 'cursor')
    workspaceFailure(
      400,
      'query.invalid_page',
      'Cursor pagination is not enabled'
    )
  const number = page?.number || 1
  const size = page?.size || 20
  if (size > 500 || size < 1 || number < 1)
    workspaceFailure(400, 'query.invalid_page', 'Invalid page')
  const offset = (number - 1) * size
  const items = rows
    .slice(offset, offset + size)
    .map(row =>
      request.fields
        ? Object.fromEntries(request.fields.map(f => [f, row[f]]))
        : { ...row }
    )
  return {
    items,
    pageInfo: { hasMore: offset + size < rows.length, number, size },
    ...(request.includeTotal && { total: rows.length })
  }
}
export function aggregateWorkspace(
  resource: string,
  request: AggregateRequest
) {
  const groups = new Map<string, DemoRow[]>()
  for (const row of workspaceRows(resource).filter(r =>
    matches(r, request.filter)
  )) {
    const key = JSON.stringify(request.groupBy?.map(f => row[f]) ?? [])
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  const items = [...groups.values()].map((rows) => {
    const result: Record<string, unknown> = Object.fromEntries(
      (request.groupBy ?? []).map(f => [f, rows[0]![f]])
    )
    for (const metric of request.metrics) {
      const values = metric.field
        ? rows.map(r => r[metric.field!]).filter(v => v != null)
        : rows
      result[metric.name]
        = metric.op === 'count'
          ? values.length
          : metric.op === 'count_distinct'
            ? new Set(values).size
            : !values.length
                ? null
                : metric.op === 'sum'
                  ? values.reduce((sum, v) => sum + Number(v), 0)
                  : metric.op === 'avg'
                    ? values.reduce((sum, v) => sum + Number(v), 0)
                    / values.length
                    : metric.op === 'min'
                      ? Math.min(...values.map(Number))
                      : Math.max(...values.map(Number))
    }
    return result
  })
  return { items, pageInfo: { hasMore: false, size: items.length, number: 1 } }
}
export function saveWorkspace(
  resource: string,
  input: Record<string, any>,
  update: boolean,
  actorId?: number
) {
  const config = adminResources[resource]!
  if (config.readOnly)
    workspaceFailure(403, 'permission.denied', 'Read-only resource')
  const rows = workspaceRows(resource)
  const old = update ? rows.find(row => row.id === input.id) : undefined
  if (update && !old)
    workspaceFailure(404, 'resource.not_found', 'Record no longer exists')
  if (old && (input.version <= 0 || input.version !== old.version))
    workspaceFailure(
      409,
      'resource.version_conflict',
      '数据已更新，请刷新后重试 / Record changed. Refresh and try again.'
    )
  const editable = new Set(
    config.fields.filter(f => !f.readOnly).map(f => f.key)
  )
  for (const key of Object.keys(input))
    if (!editable.has(key) && key !== 'id' && key !== 'version')
      workspaceFailure(
        400,
        'request.unknown_field',
        `Unknown write field: ${key}`
      )
  for (const field of config.fields) {
    if (Object.hasOwn(input, field.key) && input[field.key] === null)
      workspaceFailure(
        422,
        'request.null_not_allowed',
        `${field.label[1]} cannot be null`,
        [
          {
            field: field.key,
            rule: 'not_null',
            value: null,
            message: 'Null is not allowed',
            expected: 'Non-null value'
          }
        ]
      )
    if (
      field.type === 'number'
      && Object.hasOwn(input, field.key)
      && (typeof input[field.key] !== 'number'
        || !Number.isFinite(input[field.key]))
    )
      workspaceFailure(
        422,
        'validation.failed',
        `${field.label[1]} must be a number`
      )
    if (
      field.options
      && Object.hasOwn(input, field.key)
      && !field.options.some(option => option.value === input[field.key])
    )
      workspaceFailure(
        422,
        'validation.failed',
        `Invalid value for ${field.key}`
      )
  }
  const draft = { ...old, ...input }
  const issues = config.fields
    .filter(
      f =>
        f.required
        && (draft[f.key] == null || String(draft[f.key]).trim() === '')
    )
    .map(f => ({
      field: f.key,
      rule: 'required',
      value: null,
      message: `${f.label[0]}不能为空 / ${f.label[1]} is required`,
      expected: 'Non-empty value'
    }))
  if (
    config.fields.some(f => f.key === 'email')
    && draft.email
    && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)
  )
    issues.push({
      field: 'email',
      rule: 'email',
      value: null,
      message: '邮箱格式不正确 / Invalid email address',
      expected: 'Email address'
    })
  if (issues.length)
    workspaceFailure(
      422,
      'validation.failed',
      '请检查表单 / Please check the form',
      issues
    )
  const row = {
    ...base(old?.id ?? Math.max(0, ...rows.map(r => r.id)) + 1),
    ...old,
    ...input,
    createdBy: old ? old.createdBy : (actorId ?? 1),
    updatedBy: actorId ?? old?.updatedBy ?? 1,
    version: (old?.version ?? 0) + 1,
    updatedAt: new Date().toISOString()
  } as DemoRow
  if (old) {
    rows.splice(rows.indexOf(old), 1, row)
    const changes: Record<string, { before?: JsonValue, after?: JsonValue }> = {}
    for (const field of editable) {
      if (!Object.hasOwn(input, field)) continue
      const prev = old[field]
      const next = row[field]
      if (JSON.stringify(prev) !== JSON.stringify(next)) {
        changes[field] = { before: toJsonValue(prev), after: toJsonValue(next) }
      }
    }
    if (Object.keys(changes).length) {
      recordRowHistory({
        tableName: resource,
        rowId: row.id,
        rowVersion: row.version,
        operation: 'update',
        actorId: actorId ?? 1,
        createdAt: row.updatedAt,
        changes
      })
    }
  } else {
    rows.unshift(row)
    recordRowHistory({
      tableName: resource,
      rowId: row.id,
      rowVersion: row.version,
      operation: 'create',
      actorId: actorId ?? 1,
      createdAt: row.createdAt,
      changes: buildSnapshotChanges(row)
    })
  }
  auditWorkspace(update ? 'edit' : 'create', resource)
  return { id: row.id, version: row.version }
}
export function auditWorkspace(action: string, resource: string) {
  store.audit!.unshift({
    ...base(Math.max(0, ...store.audit!.map(r => r.id)) + 1),
    createdAt: new Date().toISOString(),
    actor: 'Demo Admin',
    action,
    resource,
    result: 'success'
  })
}

/** Roll back the whole batch, including its audit entries, if any item fails. */
export function batchWorkspace(
  resource: string,
  items: Record<string, any>[],
  update: boolean,
  actorId?: number
) {
  if (!Array.isArray(items) || !items.length || items.length > 100)
    workspaceFailure(400, 'request.invalid', 'Batch must contain 1–100 items')
  const before = structuredClone(workspaceRows(resource))
  const auditBefore = structuredClone(store.audit!)
  const historyBefore = structuredClone(rowHistoryStore)
  const historyIdBefore = nextRowHistoryId
  try {
    return items.map(input => saveWorkspace(resource, input, update, actorId))
  } catch (error) {
    store[resource] = before
    store.audit = auditBefore
    rowHistoryStore.splice(0, rowHistoryStore.length, ...historyBefore)
    nextRowHistoryId = historyIdBefore
    throw error
  }
}
