// PUT /api/v1/table-permissions
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const permission = updateTablePermission(body)
  if (!permission) {
    throw createError({ statusCode: 404, message: 'TablePermission not found' })
  }
  return { code: 0, showType: 0, success: true, data: permission }
})
