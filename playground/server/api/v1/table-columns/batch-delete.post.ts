// POST /api/v1/table-columns/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { ids } = body
  deleteTableColumns(ids)
  return { code: 0, showType: 0, success: true, data: null }
})
