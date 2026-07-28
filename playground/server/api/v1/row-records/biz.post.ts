export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryRowRecords(body.tableName, body.rowId)
  return {
    code: 0, showType: 0, success: true,
    data: result
  }
})
