// POST /api/v1/tables
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const table = createTable(body)
  return { code: 0, showType: 0, success: true, data: table }
})
