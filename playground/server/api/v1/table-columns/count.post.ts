// POST /api/v1/roles/count
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryTableColumns(body)
  return { code: 0, showType: 0, success: true, data: result.total }
})
