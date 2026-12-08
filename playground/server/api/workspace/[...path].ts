import { requestAccessActor, resourceAccess, scopedMetadata, authorizeRead, authorizeWrite, scopedQuery, accessTable, accessPolicies, accessBindings, apiAllowed, requireAccess } from '../../utils/access'
import { accessRowFilter } from '../../../shared/access'
import { adminResources } from '../../../shared/resources'
import { validateQuery } from '../../../../src/runtime/infra/query'

import {
  workspaceRows,
  workspaceSuccess,
  workspaceFailure,
  auditWorkspace,
  queryWorkspace,
  aggregateWorkspace,
  saveWorkspace,
  batchWorkspace,
  workspaceMetadata,
  matches,
  recordRowHistory,
  queryRowHistory
} from '../../utils/workspace'

export default defineEventHandler(async (event) => {
  const [resource, ...segments] = (getRouterParam(event, 'path') ?? '').split(
    '/'
  )
  const action = segments.join('/')
  const method = event.method

  try {
    const actor = requestAccessActor(event)
    if (resource === 'row-records' && action === 'history' && method === 'POST') {
      const body = (await readBody(event)) ?? {}
      const tableName = typeof body.tableName === 'string' ? body.tableName : ''
      const rowId = Number(body.rowId)
      if (!tableName || !adminResources[tableName]) {
        workspaceFailure(404, 'resource.not_found', 'Unknown resource')
      }
      if (!Number.isSafeInteger(rowId) || rowId <= 0) {
        workspaceFailure(400, 'request.invalid', 'Invalid rowId')
      }
      authorizeRead(actor, tableName, 'get')
      const existing = workspaceRows(tableName).find(r => r.id === rowId)
      if (existing) {
        const scope = accessRowFilter(accessPolicies, accessBindings, actor, accessTable(tableName), 'view')
        requireAccess(!scope || matches(existing, scope), '该记录不在可见行范围内')
      }
      const cols = resourceAccess(actor, tableName).columns
      const allowedColumns = new Set(Object.entries(cols).filter(([, cap]) => cap?.view === true).map(([key]) => key))
      return workspaceSuccess(queryRowHistory(tableName, rowId, {
        page: body.page,
        operation: typeof body.operation === 'string' ? body.operation : undefined,
        field: typeof body.field === 'string' ? body.field : undefined,
        search: typeof body.search === 'string' ? body.search : undefined,
        allowedColumns
      }))
    }
    if (resource === 'permissions') {
      const config = adminResources[action]
      if (!config)
        workspaceFailure(404, 'resource.not_found', 'Unknown resource')
      requireAccess(apiAllowed(actor, `${action}.permissions`), '能力自查接口权限拒绝')
      return workspaceSuccess(resourceAccess(actor, action))
    }
    if (!resource || !adminResources[resource])
      workspaceFailure(404, 'resource.not_found', 'Unknown resource')
    if (resource === 'policies' && !['GET'].includes(method) && !['query', 'export', 'export/all', 'aggregate'].includes(action)) workspaceFailure(405, 'request.method_not_allowed', '请通过权限中心管理策略')
    if (action === 'query-metadata' && method === 'GET') {
      authorizeRead(actor, resource, 'metadata')
      return workspaceSuccess(scopedMetadata(actor, resource))
    }
    if (
      ['query', 'export', 'export/all'].includes(action)
      && method === 'POST'
    ) {
      authorizeRead(actor, resource, action === 'query' ? 'query' : action === 'export' ? 'export-page' : 'export')
      const rawBody = (await readBody(event)) ?? {}
      const body = scopedQuery(actor, resource, rawBody, 'view')
      try {
        validateQuery(rawBody, workspaceMetadata(resource))
      } catch (error) {
        workspaceFailure(400, 'query.invalid', (error as Error).message)
      }
      if (action === 'export/all') {
        const result = queryWorkspace(resource, {
          ...body,
          page: { size: 500 },
          includeTotal: true
        })
        if ((result.total ?? 0) > 10000)
          workspaceFailure(
            413,
            'query.result_limit',
            'Export exceeds the demo row limit'
          )
        for (let number = 2; result.pageInfo.hasMore; number++) {
          const next = queryWorkspace(resource, {
            ...body,
            page: { number, size: 500 }
          })
          result.items.push(...next.items)
          result.pageInfo = next.pageInfo
        }
        auditWorkspace('export', resource)
        setHeader(event, 'content-type', 'application/x-ndjson; charset=utf-8')
        return (
          [
            ...result.items.map(data =>
              JSON.stringify({ type: 'item', data })
            ),
            JSON.stringify({ type: 'complete', count: result.items.length })
          ].join('\n') + '\n'
        )
      }
      return workspaceSuccess(queryWorkspace(resource, body))
    }
    if (action === 'aggregate' && method === 'POST') {
      authorizeRead(actor, resource, 'aggregate')
      const body = await readBody(event)
      for (const field of [...(body.groupBy ?? []), ...(body.metrics ?? []).map((m: any) => m.field).filter(Boolean)]) requireAccess(resourceAccess(actor, resource).columns[field]?.view === true, '统计字段权限拒绝')
      return workspaceSuccess(aggregateWorkspace(resource, { ...body, filter: scopedQuery(actor, resource, { filter: body.filter }).filter }))
    }
    if (action === 'batch' && (method === 'POST' || method === 'PUT')) {
      const input = await readBody(event)
      if (!Array.isArray(input.items)) workspaceFailure(400, 'request.invalid', 'Invalid batch')
      for (const item of input.items) authorizeWrite(actor, resource, item, method === 'PUT' ? 'edit' : 'create', method === 'PUT' ? 'batch-edit' : 'batch-create')
      return workspaceSuccess(batchWorkspace(resource, input.items, method === 'PUT', actor.id))
    }
    if (action === '' && (method === 'POST' || method === 'PUT')) {
      const input = await readBody(event)
      authorizeWrite(actor, resource, input, method === 'PUT' ? 'edit' : 'create')
      return workspaceSuccess(saveWorkspace(resource, input, method === 'PUT', actor.id))
    }
    if (
      (action === 'batch-delete' && method === 'POST')
      || (/^\d+$/.test(action) && method === 'DELETE')
    ) {
      if (adminResources[resource]!.readOnly)
        workspaceFailure(403, 'permission.denied', 'Read-only resource')
      const ids
        = method === 'DELETE' ? [Number(action)] : (await readBody(event)).ids
      if (
        !Array.isArray(ids)
        || ids.some(id => !Number.isSafeInteger(id) || id <= 0)
      )
        workspaceFailure(400, 'request.invalid', 'Invalid IDs')
      for (const id of ids) authorizeWrite(actor, resource, { id }, 'delete', method === 'DELETE' ? 'delete' : 'batch-delete')
      const rows = workspaceRows(resource)
      for (let i = rows.length - 1; i >= 0; i--) {
        const removed = rows[i]!
        if (ids.includes(removed.id)) {
          recordRowHistory({
            tableName: resource,
            rowId: removed.id,
            rowVersion: Number(removed.version ?? 1) + 1,
            operation: 'delete',
            actorId: actor.id,
            changes: Object.fromEntries(
              Object.entries(removed)
                .filter(([k, v]) => !['id', 'version', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt'].includes(k) && v != null && v !== '')
                .map(([k, v]) => [k, { before: v, after: null }])
            )
          })
          rows.splice(i, 1)
        }
      }
      auditWorkspace('delete', resource)
      return workspaceSuccess()
    }
    if (/^\d+$/.test(action) && method === 'GET') {
      authorizeRead(actor, resource, 'get')
      const row = workspaceRows(resource).find(r => r.id === Number(action))
      if (!row)
        workspaceFailure(404, 'resource.not_found', 'Record no longer exists')
      const scope = accessRowFilter(accessPolicies, accessBindings, actor, accessTable(resource), 'view')
      requireAccess(!scope || matches(row!, scope), '该记录不在可见行范围内')
      const columns = resourceAccess(actor, resource).columns
      return workspaceSuccess(Object.fromEntries(Object.entries(row!).filter(([key]) => columns[key]?.view === true)))
    }
    workspaceFailure(
      405,
      'request.method_not_allowed',
      'Method not enabled in this demo'
    )
  } catch (error: any) {
    if (error?.data?.success === false) {
      setResponseStatus(event, error.statusCode)
      return error.data
    }
    throw error
  }
})
