import type { ResourcePermission } from '#v/types'
// This endpoint is an explicitly public, permissive playground fixture.
// Do not copy it into applications: go-infra computes authenticated grants.
export default defineEventHandler((event) => {
  const resource = getRouterParam(event, 'resource') || ''
  const data: ResourcePermission = { resource, controlled: false, rowControlled: false, actions: { view: true, create: true, edit: true, delete: true, export: true, reset_password: true }, columns: Object.fromEntries(getTableColumns().map(column => [column.columnKey, { view: true, create: true, edit: true, export: true, filter: true, sort: true }])) }
  return { code: 0, showType: 0, success: true, data }
})
