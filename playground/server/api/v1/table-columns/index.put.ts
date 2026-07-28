// PUT /api/v1/table-columns
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const column = updateTableColumn(body)
  if (!column) {
    throw createError({ statusCode: 404, message: 'TableColumn not found' })
  }
  return { code: 0, showType: 0, success: true, data: column }
})
