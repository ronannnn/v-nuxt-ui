import type {
  APIResource,
  APIPermission,
  APIPermissionsInput,
  APIPermissionsResult,
  AggregateRequest,
  ChangePasswordInput,
  ColumnOverridesInput,
  ComponentPermission,
  ComponentPermissionsInput,
  ComponentPermissionsResult,
  ComponentResource,
  CurrentUser,
  DelegationBoundary,
  DepartmentRoleInput,
  DepartmentRoleState,
  EffectivePermissionsInput,
  Envelope,
  EvaluateAPIInput,
  EvaluateColumnsInput,
  EvaluateComponentInput,
  EvaluateComponentsInput,
  EvaluateMenusInput,
  EvaluateRowsInput,
  EvaluateTableInput,
  ExportEvent,
  FailureEnvelope,
  InspectSubjectInput,
  LoginInput,
  LoginResult,
  MenuNode,
  MergedColumn,
  MutationReceipt,
  QueryMetadata,
  QueryRequest,
  QueryResult,
  QueryView,
  QueryViewDelete,
  QueryViewInput,
  QueryViewPage,
  QueryViewUpdate,
  ResourcePermission,
  RoleAssignmentInput,
  RoleAssignmentPermissions,
  RowHistoryEntry,
  RowHistoryInput,
  SubjectContext,
  TokenPair
} from './contracts'

export class InfraError extends Error {
  readonly status: number
  readonly failure: FailureEnvelope
  constructor(status: number, failure: FailureEnvelope) {
    super(failure.error.message)
    this.status = status
    this.failure = failure
    this.name = 'InfraError'
  }

  get reason() {
    return this.failure.error.reason
  }

  get fields() {
    return this.failure.error.fields ?? []
  }

  get requestId() {
    return this.failure.requestId
  }
}

export interface InfraClientOptions {
  baseURL?: string
  fetch?: typeof globalThis.fetch
  headers?: () => HeadersInit
  /** Supply a session store when authentication is needed. Replace the pair atomically. */
  session?: {
    get: () => TokenPair | null
    set: (pair: TokenPair | null) => void
    onInvalidate?: () => void
    /** Coordinate rotating refresh tokens across tabs, e.g. navigator.locks. */
    coordinate?: <T>(work: () => Promise<T>) => Promise<T>
  }
}

function isEnvelope(value: unknown): value is Envelope {
  if (!value || typeof value !== 'object' || !('success' in value))
    return false
  const record = value as Record<string, any>
  return (
    record.success === true
    || (record.success === false
      && typeof record.error?.reason === 'string'
      && typeof record.error?.message === 'string')
  )
}

export function createInfraClient(options: InfraClientOptions = {}) {
  const fetcher = options.fetch ?? globalThis.fetch
  let refreshing: Promise<void> | undefined
  const url = (path: string) =>
    `${(options.baseURL ?? '/api/v1').replace(/\/$/, '')}/${path.replace(/^\//, '')}`

  async function raw(
    path: string,
    method: string,
    body: unknown,
    signal?: AbortSignal,
    token = options.session?.get()?.accessToken
  ) {
    const headers = new Headers(options.headers?.())
    headers.set('Accept', 'application/json')
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return fetcher(url(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    })
  }

  async function decode<T>(response: Response): Promise<T> {
    if (response.status === 204 && response.ok) return undefined as T
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error(`Unexpected response (${response.status})`)
    const value: unknown = await response.json()
    if (!isEnvelope(value)) throw new Error('Invalid infra response')
    if (!value.success) throw new InfraError(response.status, value)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return value.data as T
  }

  async function refresh(failedToken: string) {
    const session = options.session!
    const work = async () => {
      const previous = session.get()
      // Another tab may already have rotated this token pair while we waited.
      if (!previous || previous.accessToken !== failedToken) return
      try {
        const pair = await decode<TokenPair>(
          await raw(
            '/auth/refresh',
            'POST',
            { refreshToken: previous.refreshToken },
            undefined,
            ''
          )
        )
        if (!pair?.accessToken || !pair.refreshToken)
          throw new Error('Invalid token pair')
        if (session.get()?.refreshToken === previous.refreshToken)
          session.set(pair)
      } catch (error) {
        if (
          error instanceof InfraError
          && error.reason === 'auth.refresh_token_invalid'
          && session.get()?.refreshToken === previous.refreshToken
        ) {
          session.set(null)
          session.onInvalidate?.()
        }
        throw error
      }
    }
    refreshing ??= (
      session.coordinate ? session.coordinate(work) : work()
    ).finally(() => {
      refreshing = undefined
    })
    return refreshing
  }

  async function executeWithAuthRetry<T>(
    path: string,
    work: (token: string | undefined) => Promise<T>
  ): Promise<T> {
    const token = options.session?.get()?.accessToken
    try {
      return await work(token)
    } catch (error) {
      if (
        error instanceof InfraError
        && error.status === 401
        && error.reason === 'auth.access_token_invalid'
        && token
        && options.session
        && !path.startsWith('/auth/')
      ) {
        await refresh(token)
        if (!options.session.get()) throw error
        return work(options.session.get()?.accessToken)
      }
      throw error
    }
  }

  async function request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    return executeWithAuthRetry(path, async token =>
      decode<T>(await raw(path, method, body, signal, token))
    )
  }

  function assertMutationReceipt(input: MutationReceipt, label: string) {
    if (
      !Number.isSafeInteger(input.id)
      || input.id <= 0
      || !Number.isSafeInteger(input.version)
      || input.version <= 0
    )
      throw new Error(`${label} requires a positive id and version`)
  }

  function resource<
    Row,
    Create extends object = Partial<Row>,
    Patch extends object = Partial<Create>
  >(basePath: string, permissionResource: string) {
    return {
      basePath,
      permissionResource,
      query: (query: QueryRequest, signal?: AbortSignal) =>
        request<QueryResult<Row>>(`${basePath}/query`, 'POST', query, signal),
      metadata: (signal?: AbortSignal) =>
        request<QueryMetadata>(
          `${basePath}/query-metadata`,
          'GET',
          undefined,
          signal
        ),
      aggregate: (query: AggregateRequest, signal?: AbortSignal) =>
        request<QueryResult<Record<string, unknown>>>(
          `${basePath}/aggregate`,
          'POST',
          query,
          signal
        ),
      permissions: (signal?: AbortSignal) =>
        request<ResourcePermission>(
          `/permissions/${encodeURIComponent(permissionResource)}`,
          'GET',
          undefined,
          signal
        ),
      detail: (id: number, signal?: AbortSignal) =>
        request<Row>(`${basePath}/${id}`, 'GET', undefined, signal),
      create: (input: Create) =>
        request<MutationReceipt>(basePath, 'POST', input),
      update: (input: Patch & MutationReceipt) => {
        assertMutationReceipt(input, 'Update')
        return request<MutationReceipt>(basePath, 'PUT', input)
      },
      delete: (id: number) => request<undefined>(`${basePath}/${id}`, 'DELETE'),
      batchDelete: (ids: number[]) =>
        request<undefined>(`${basePath}/batch-delete`, 'POST', { ids }),
      batchCreate: (items: Create[]) =>
        request<MutationReceipt[]>(`${basePath}/batch`, 'POST', { items }),
      batchUpdate: (items: (Patch & MutationReceipt)[]) => {
        for (const item of items) assertMutationReceipt(item, 'Batch update item')
        return request<MutationReceipt[]>(`${basePath}/batch`, 'PUT', { items })
      },
      exportPage: (query: QueryRequest, signal?: AbortSignal) =>
        request<QueryResult<Row>>(`${basePath}/export`, 'POST', query, signal),
      async exportAll(
        query: QueryRequest,
        onItem: (item: Row) => void,
        signal?: AbortSignal
      ) {
        const exportPath = `${basePath}/export/all`
        const response = await executeWithAuthRetry(exportPath, async (token) => {
          const res = await raw(exportPath, 'POST', query, signal, token)
          if (
            !res.ok
            || !res.headers.get('content-type')?.includes('application/x-ndjson')
          ) {
            await decode(res)
            throw new Error('Expected NDJSON export')
          }
          return res
        })
        return consumeInfraExport<Row>(response.body, onItem, signal)
      }
    }
  }

  function views() {
    return {
      list: (resourceName: string, options: { after?: number, size?: number } = {}, signal?: AbortSignal) => {
        const params = new URLSearchParams({ resource: resourceName })
        if (options.after !== undefined) params.set('after', String(options.after))
        if (options.size !== undefined) params.set('size', String(options.size))
        return request<QueryViewPage>(`/query-views/?${params.toString()}`, 'GET', undefined, signal)
      },
      detail: (id: number, resourceName: string, signal?: AbortSignal) =>
        request<QueryView>(
          `/query-views/${id}?resource=${encodeURIComponent(resourceName)}`,
          'GET',
          undefined,
          signal
        ),
      create: (input: QueryViewInput) =>
        request<MutationReceipt>('/query-views/', 'POST', input),
      update: (id: number, input: QueryViewUpdate) =>
        request<MutationReceipt>(`/query-views/${id}`, 'PUT', input),
      delete: (id: number, input: QueryViewDelete) =>
        request<undefined>(`/query-views/${id}`, 'DELETE', input),
      mergedColumns: (resourceName: string, signal?: AbortSignal) =>
        request<MergedColumn[]>(
          `/column-metas/merged?resource=${encodeURIComponent(resourceName)}`,
          'GET',
          undefined,
          signal
        ),
      saveColumnOverrides: (input: ColumnOverridesInput) =>
        request<undefined>('/column-metas/user-overrides', 'POST', input)
    }
  }

  function audit() {
    return {
      rowHistory: (input: RowHistoryInput, signal?: AbortSignal) =>
        request<QueryResult<RowHistoryEntry>>('/row-records/history', 'POST', input, signal)
    }
  }

  function permissions() {
    return {
      get: (resourceName: string, signal?: AbortSignal) =>
        request<ResourcePermission>(
          `/permissions/${encodeURIComponent(resourceName)}`,
          'GET',
          undefined,
          signal
        ),
      api: (key: string, signal?: AbortSignal) =>
        request<APIPermission>(
          `/api-permissions/${encodeURIComponent(key)}`,
          'GET',
          undefined,
          signal
        ),
      apis: (input: APIPermissionsInput, signal?: AbortSignal) =>
        request<APIPermissionsResult>('/api-permissions', 'POST', input, signal),
      queryApis: (query: QueryRequest, signal?: AbortSignal) =>
        request<QueryResult<APIResource>>('/apis/query', 'POST', query, signal),
      component: (key: string, signal?: AbortSignal) =>
        request<ComponentPermission>(
          `/component-permissions/${encodeURIComponent(key)}`,
          'GET',
          undefined,
          signal
        ),
      components: (input: ComponentPermissionsInput, signal?: AbortSignal) =>
        request<ComponentPermissionsResult>('/component-permissions', 'POST', input, signal),
      queryComponents: (query: QueryRequest, signal?: AbortSignal) =>
        request<QueryResult<ComponentResource>>('/components/query', 'POST', query, signal),
      roleAssignments: (input: RoleAssignmentInput, signal?: AbortSignal) =>
        request<RoleAssignmentPermissions>('/role-permissions', 'POST', input, signal),
      delegations: (signal?: AbortSignal) =>
        request<DelegationBoundary[]>('/delegations/current', 'GET', undefined, signal),
      evaluateApi: (input: EvaluateAPIInput, signal?: AbortSignal) =>
        request<{ allowed: boolean, trace?: unknown }>('/policies/evaluate/api', 'POST', input, signal),
      evaluateComponent: (input: EvaluateComponentInput, signal?: AbortSignal) =>
        request<{ allowed: boolean, trace?: unknown }>('/policies/evaluate/component', 'POST', input, signal),
      evaluateComponents: (input: EvaluateComponentsInput, signal?: AbortSignal) =>
        request<{ permissions: Record<string, boolean>, traces?: unknown }>('/policies/evaluate/components', 'POST', input, signal),
      inspectSubject: (input: InspectSubjectInput, signal?: AbortSignal) =>
        request<SubjectContext>('/policies/inspect-subject', 'POST', input, signal),
      evaluateMenus: (input: EvaluateMenusInput, signal?: AbortSignal) =>
        request<{ permissions: Record<string, boolean> }>('/policies/evaluate/menus', 'POST', input, signal),
      evaluateMenuTree: (input: InspectSubjectInput, signal?: AbortSignal) =>
        request<MenuNode[]>('/policies/evaluate/menu-tree', 'POST', input, signal),
      menuTree: (signal?: AbortSignal) =>
        request<MenuNode[]>('/menu-permissions/tree', 'GET', undefined, signal),
      menuCatalogTree: (signal?: AbortSignal) =>
        request<MenuNode[]>('/menu-resources/tree', 'GET', undefined, signal),
      effectiveTable: (input: EffectivePermissionsInput, signal?: AbortSignal) =>
        request<ResourcePermission>('/policies/effective', 'POST', input, signal),
      evaluateTable: (input: EvaluateTableInput, signal?: AbortSignal) =>
        request<{ allowed: boolean, trace?: unknown }>('/policies/evaluate/table', 'POST', input, signal),
      evaluateColumns: (input: EvaluateColumnsInput, signal?: AbortSignal) =>
        request<{ permissions: Record<string, boolean>, traces?: unknown }>('/policies/evaluate/columns', 'POST', input, signal),
      evaluateRows: (input: EvaluateRowsInput, signal?: AbortSignal) =>
        request<Record<string, unknown>>('/policies/evaluate/rows', 'POST', input, signal)
    }
  }

  function system() {
    return {
      login: (input: LoginInput) =>
        request<LoginResult>('/auth/login', 'POST', input),
      logout: () =>
        request<undefined>('/auth/logout', 'POST'),
      me: (signal?: AbortSignal) =>
        request<CurrentUser>('/auth/me', 'GET', undefined, signal),
      changePassword: (input: ChangePasswordInput) =>
        request<undefined>('/users/pwd/change', 'PUT', input),
      resetPassword: (id: number) =>
        request<undefined>(`/users/pwd/reset/${id}`, 'PUT'),
      departmentRoles: (departmentId: number, signal?: AbortSignal) =>
        request<DepartmentRoleState>(`/departments/${departmentId}/roles`, 'GET', undefined, signal),
      updateDepartmentRoles: (departmentId: number, roles: DepartmentRoleInput[]) =>
        request<DepartmentRoleState>(`/departments/${departmentId}/roles`, 'PUT', { roles })
    }
  }

  return {
    request,
    resource,
    views,
    audit,
    permissions,
    system
  }
}

/** UTF-8 and lines may cross arbitrary network chunks. EOF alone is never success. */
export async function consumeInfraExport<Row>(
  stream: ReadableStream<Uint8Array> | null,
  onItem: (item: Row) => void,
  signal?: AbortSignal
) {
  if (!stream) throw new Error('Missing export stream')
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let complete = false
  let count = 0
  const abort = () => {
    void reader.cancel(signal?.reason)
  }
  signal?.addEventListener('abort', abort, { once: true })
  function line(text: string) {
    if (!text.trim()) return
    if (complete) throw new Error('Unexpected event after export completion')
    const event = JSON.parse(text) as ExportEvent<Row>
    if (event.type === 'item') {
      onItem(event.data)
      count++
    } else if (event.type === 'error') throw new Error(event.message)
    else if (event.type === 'complete' && event.count === count)
      complete = true
    else throw new Error('Invalid export event')
  }
  try {
    while (true) {
      signal?.throwIfAborted()
      const chunk = await reader.read()
      pending += decoder.decode(chunk.value, { stream: !chunk.done })
      const lines = pending.split('\n')
      pending = lines.pop()!
      lines.forEach(line)
      if (chunk.done) break
    }
    signal?.throwIfAborted()
    if (pending) line(pending)
    if (!complete) throw new Error('Export ended before completion')
    return count
  } finally {
    signal?.removeEventListener('abort', abort)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
