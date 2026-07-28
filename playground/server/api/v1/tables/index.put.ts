// PUT /api/v1/tables
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const table = updateTable(body)
  if (!table) {
    throw createError({ statusCode: 404, message: 'Table not found' })
  }
  return { code: 0, showType: 0, success: true, data: table }
})
