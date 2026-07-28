// POST /api/v1/roles/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  deleteRoles(body.ids || [])
  return { code: 0, showType: 0, success: true, data: null }
})
