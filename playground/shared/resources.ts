export interface AdminField {
  key: string
  label: [string, string]
  type?: 'text' | 'email' | 'number' | 'boolean' | 'select' | 'textarea'
  options?: { value: string, label: [string, string] }[]
  required?: boolean
  readOnly?: boolean
}
export interface AdminResource {
  label: [string, string]
  description: [string, string]
  icon: string
  search: string[]
  fields: AdminField[]
  readOnly?: boolean
}
const status: AdminField = {
  key: 'status',
  label: ['状态', 'Status'],
  type: 'select',
  options: [
    { value: 'active', label: ['正常', 'Active'] },
    { value: 'inactive', label: ['停用', 'Inactive'] },
    { value: 'pending', label: ['待处理', 'Pending'] }
  ]
}
export const adminResources: Record<string, AdminResource> = {
  'users': {
    label: ['用户管理', 'Users'],
    description: [
      '管理团队成员、账户资料与访问状态。',
      'Manage team members, account details and access status.'
    ],
    icon: 'i-lucide-users',
    search: ['nickname', 'username', 'email'],
    fields: [
      { key: 'nickname', label: ['姓名', 'Name'], required: true },
      { key: 'username', label: ['用户名', 'Username'], required: true },
      { key: 'email', label: ['邮箱', 'Email'], type: 'email', required: true },
      {
        key: 'department',
        label: ['部门', 'Department'],
        type: 'select',
        options: [
          { value: 'engineering', label: ['研发中心', 'Engineering'] },
          { value: 'product', label: ['产品设计', 'Product & Design'] },
          { value: 'operations', label: ['运营中心', 'Operations'] },
          { value: 'finance', label: ['财务中心', 'Finance'] }
        ]
      },
      { key: 'departmentId', label: ['所属部门 ID', 'Department ID'], type: 'number' },
      status,
      { key: 'description', label: ['备注', 'Notes'], type: 'textarea' }
    ]
  },
  'roles': {
    label: ['角色管理', 'Roles'],
    description: [
      '维护角色目录与职责；权限策略通过独立策略资源管理。',
      'Maintain the role directory. Manage authorization through separate policy resources.'
    ],
    icon: 'i-lucide-shield-check',
    search: ['name', 'description'],
    fields: [
      { key: 'name', label: ['角色名称', 'Role name'], required: true },
      {
        key: 'description',
        label: ['职责说明', 'Description'],
        type: 'textarea'
      },
      status
    ]
  },
  'departments': {
    label: ['组织管理', 'Organization'],
    description: [
      '管理组织结构、负责人和部门信息。',
      'Manage your organization, department owners and structure.'
    ],
    icon: 'i-lucide-building-2',
    search: ['name', 'code', 'owner'],
    fields: [
      { key: 'name', label: ['部门名称', 'Department name'], required: true },
      { key: 'code', label: ['部门编码', 'Department code'], required: true },
      { key: 'leaderId', label: ['负责人 ID', 'Leader ID'], type: 'number' },
      { key: 'owner', label: ['负责人', 'Owner'], required: true },
      {
        key: 'parentId',
        label: ['上级部门', 'Parent department'],
        type: 'number'
      },
      { key: 'sort', label: ['排序', 'Sort'], type: 'number' },
      { key: 'description', label: ['部门职责', 'Description'], type: 'textarea' },
      status
    ]
  },
  'policies': {
    label: ['权限策略', 'Policies'],
    description: ['维护纯权限策略（不含授权主体），内含能力规则与行规则。', 'Manage pure policies (without subjects) containing capability rules and row rules.'],
    icon: 'i-lucide-key-round',
    search: ['code', 'name', 'description'],
    fields: [
      { key: 'code', label: ['策略编码', 'Policy code'], required: true },
      { key: 'name', label: ['策略名称', 'Policy name'], required: true },
      { key: 'enabled', label: ['启用', 'Enabled'], type: 'boolean' },
      { key: 'description', label: ['说明', 'Description'], type: 'textarea' },
      { key: 'rules', label: ['能力规则', 'Capability rules'], type: 'textarea' },
      { key: 'rowRules', label: ['行范围规则', 'Row rules'], type: 'textarea' }
    ]
  },
  'policy-bindings': {
    label: ['策略分配', 'Policy bindings'],
    description: ['将权限策略包绑定到角色、部门或用户，部门支持向下继承。', 'Bind policy packs to roles, departments, or users with optional department inheritance.'],
    icon: 'i-lucide-link',
    search: ['subjectType', 'description'],
    fields: [
      { key: 'policyId', label: ['策略包 ID', 'Policy ID'], type: 'number', required: true },
      { key: 'subjectType', label: ['授权对象类型', 'Subject type'], type: 'select', options: ['user', 'role', 'department'].map(value => ({ value, label: [value, value] })), required: true },
      { key: 'subjectId', label: ['授权对象 ID', 'Subject ID'], type: 'number', required: true },
      { key: 'includeChildren', label: ['包含子部门', 'Include children'], type: 'boolean' },
      { key: 'enabled', label: ['启用', 'Enabled'], type: 'boolean' },
      { key: 'description', label: ['说明', 'Description'], type: 'textarea' }
    ]
  },
  'audit': {
    label: ['操作日志', 'Audit log'],
    description: [
      '查看 Mock 环境中的操作、结果与时间；日志只读。',
      'Inspect actions, outcomes and timestamps in the Mock environment. Logs are read-only.'
    ],
    icon: 'i-lucide-history',
    search: ['actor', 'action', 'resource'],
    readOnly: true,
    fields: [
      { key: 'actor', label: ['操作人', 'Actor'] },
      { key: 'action', label: ['动作', 'Action'] },
      { key: 'resource', label: ['资源', 'Resource'] },
      { key: 'result', label: ['结果', 'Result'] },
      { key: 'createdAt', label: ['操作时间', 'Time'], readOnly: true }
    ]
  },
  'orders': {
    label: ['业务订单', 'Orders'],
    description: [
      '完整 CRUD、组合筛选、详情、导出及列配置。',
      'Complete CRUD, advanced filtering, detail views, export and column preferences.'
    ],
    icon: 'i-lucide-shopping-bag',
    search: ['title', 'customer'],
    fields: [
      { key: 'title', label: ['订单名称', 'Order name'], required: true },
      { key: 'customer', label: ['客户', 'Customer'], required: true },
      {
        key: 'amount',
        label: ['金额', 'Amount'],
        type: 'number',
        required: true
      },
      { key: 'quantity', label: ['数量', 'Quantity'], type: 'number' },
      {
        key: 'region',
        label: ['区域', 'Region'],
        type: 'select',
        options: [
          { value: 'east', label: ['华东', 'East'] },
          { value: 'south', label: ['华南', 'South'] },
          { value: 'north', label: ['华北', 'North'] },
          { value: 'west', label: ['西部', 'West'] }
        ]
      },
      status,
      { key: 'description', label: ['备注', 'Notes'], type: 'textarea' }
    ]
  }
}
export type DemoRow = Record<string, any> & { id: number, version: number }
