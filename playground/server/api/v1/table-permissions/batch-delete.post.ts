// POST /api/v1/table-permissions/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { ids } = body
  deleteTablePermissions(ids)
  return { code: 0, showType: 0, success: true, data: null }
})
