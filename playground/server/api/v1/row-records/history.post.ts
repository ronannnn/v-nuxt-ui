export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryRowRecords(body.tableName, body.rowId)
  const pageNum = Math.max(1, Number(body.pagination?.pageNum) || 1)
  const pageSize = Math.min(500, Math.max(1, Number(body.pagination?.pageSize) || 20))
  return { code: 0, showType: 0, success: true, data: { ...result, list: result.list.slice((pageNum - 1) * pageSize, pageNum * pageSize), pageNum, pageSize } }
})
