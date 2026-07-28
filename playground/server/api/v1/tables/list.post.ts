// POST /api/v1/tables/list
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryTables(body)
  return { code: 0, showType: 0, success: true, data: result }
})
