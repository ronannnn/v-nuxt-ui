import type {
  AggregateRequest,
  Envelope,
  ExportEvent,
  FailureEnvelope,
  MutationReceipt,
  QueryMetadata,
  QueryRequest,
  QueryResult,
  ResourcePermission,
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
  return { request, resource }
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
