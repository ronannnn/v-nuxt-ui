import { createError } from 'h3'
import { adminResources, type DemoRow } from '../../shared/resources'
import type {
  Filter,
  QueryRequest,
  FieldMetadata,
  QueryMetadata,
  AggregateRequest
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
  createdAt: `2026-11-${String(8 - (id % 7)).padStart(2, '0')}T${String(9 + (id % 9)).padStart(2, '0')}:30:00+08:00`,
  updatedAt: now
})
const store: Record<string, DemoRow[]> = {
  users: Array.from({ length: 48 }, (_, i) => ({
    ...base(i + 1),
    nickname: names[i % names.length],
    username: `member${String(i + 1).padStart(3, '0')}`,
    email: `member${i + 1}@example.com`,
    department: ['engineering', 'product', 'operations', 'finance'][i % 4],
    status: i % 9 === 0 ? 'inactive' : i % 7 === 0 ? 'pending' : 'active',
    description: 'Mock team member'
  })),
  roles: [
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
  departments: [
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
    name,
    owner: names[i],
    parentId: i === 0 ? 0 : i > 4 ? (i === 7 ? 3 : 2) : 1,
    description: 'Mock organization',
    status: 'active'
  })),
  menus: [
    { name: '工作台', path: '/', parentId: 0, icon: 'i-lucide-layout-dashboard' },
    { name: '系统管理', path: '/examples/manage', parentId: 0, icon: 'i-lucide-panels-top-left' },
    ...['users', 'roles', 'departments', 'menus', 'policies', 'audit'].map((key, i) => ({ name: ['用户管理', '角色管理', '组织管理', '菜单管理', '权限策略', '操作日志'][i], path: `/examples/manage/${key}`, parentId: 2, icon: 'i-lucide-folder' })),
    { name: '系统设置', path: '/examples/settings', parentId: 0, icon: 'i-lucide-settings-2' },
    ...['general', 'members', 'notifications', 'security'].map((key, i) => ({ name: ['常规', '成员', '通知', '安全'][i], path: `/examples/settings/${key}`, parentId: 9, icon: 'i-lucide-settings-2' }))
  ].map((menu, i) => ({ ...base(i + 1), ...menu, sort: i + 1, status: 'active' })),
  policies: ['团队数据读取', '用户资料维护', '订单导出', '角色目录只读'].map(
    (name, i) => ({
      ...base(i + 1),
      name,
      resource: ['users', 'users', 'orders', 'roles'][i],
      action: ['view', 'edit', 'export', 'view'][i],
      effect: 'allow',
      priority: 10 + i,
      description: 'Mock policy definition'
    })
  ),
  audit: Array.from({ length: 36 }, (_, i) => ({
    ...base(i + 1),
    actor: names[i % 12],
    action: ['query', 'create', 'edit', 'export', 'login'][i % 5],
    resource: ['users', 'roles', 'orders', 'departments'][i % 4],
    result: i % 11 === 0 ? 'denied' : 'success'
  })),
  orders: Array.from({ length: 128 }, (_, i) => ({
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
  if (!filter) return true
  if ('and' in filter) return filter.and.every(f => matches(row, f))
  if ('or' in filter) return filter.or.some(f => matches(row, f))
  if ('not' in filter) return !matches(row, filter.not)
  if (!('field' in filter))
    workspaceFailure(400, 'query.invalid_filter', 'Relations are not enabled')
  const isTimestamp = filter.field === 'createdAt' || filter.field === 'updatedAt'
  const normalize = <T>(value: T) => isTimestamp && typeof value === 'string' ? Date.parse(value) : value
  const actual = normalize(row[filter.field])
  const value = 'value' in filter ? normalize(filter.value) : undefined
  switch (filter.op) {
    case 'eq':
      return actual === value
    case 'ne':
      return actual !== value
    case 'contains':
      return String(actual ?? '')
        .toLowerCase()
        .includes(String(value).toLowerCase())
    case 'not_contains':
      return !String(actual ?? '')
        .toLowerCase()
        .includes(String(value).toLowerCase())
    case 'starts_with':
      return String(actual ?? '').startsWith(String(value))
    case 'ends_with':
      return String(actual ?? '').endsWith(String(value))
    case 'in':
      return Array.isArray(value) && value.some(item => normalize(item) === actual)
    case 'not_in':
      return Array.isArray(value) && !value.some(item => normalize(item) === actual)
    case 'gt':
      return actual > value!
    case 'gte':
      return actual >= value!
    case 'lt':
      return actual < value!
    case 'lte':
      return actual <= value!
    case 'is_null':
      return actual == null
    case 'is_not_null':
      return actual != null
    case 'is_empty':
      return actual === '' || (Array.isArray(actual) && !actual.length)
    case 'is_not_empty':
      return (
        actual !== ''
        && actual != null
        && (!Array.isArray(actual) || actual.length > 0)
      )
    case 'between':
      return (
        (filter.value.start === undefined
          || (filter.value.includeStart === false
            ? actual > normalize(filter.value.start)
            : actual >= normalize(filter.value.start)))
          && (filter.value.end === undefined
            || (filter.value.includeEnd === false
              ? actual < normalize(filter.value.end)
              : actual <= normalize(filter.value.end)))
      )
    default:
      workspaceFailure(
        400,
        'query.invalid_operator',
        'Unsupported filter operator'
      )
  }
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
  update: boolean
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
    version: (old?.version ?? 0) + 1,
    updatedAt: new Date().toISOString()
  } as DemoRow
  if (old) rows.splice(rows.indexOf(old), 1, row)
  else rows.unshift(row)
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
  update: boolean
) {
  if (!Array.isArray(items) || !items.length || items.length > 100)
    workspaceFailure(400, 'request.invalid', 'Batch must contain 1–100 items')
  const before = structuredClone(workspaceRows(resource))
  const auditBefore = structuredClone(store.audit!)
  try {
    return items.map(input => saveWorkspace(resource, input, update))
  } catch (error) {
    store[resource] = before
    store.audit = auditBefore
    throw error
  }
}
