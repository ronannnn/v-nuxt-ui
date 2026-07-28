// POST /api/v1/table-columns/list
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryTableColumns(body)
  return { code: 0, showType: 0, success: true, data: result }
})
