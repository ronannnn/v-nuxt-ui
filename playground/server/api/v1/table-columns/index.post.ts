// POST /api/v1/table-columns
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const column = createTableColumn(body)
  return { code: 0, showType: 0, success: true, data: column }
})
