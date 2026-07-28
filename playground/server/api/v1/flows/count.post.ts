// POST /api/v1/flows/count
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryFlows(body)
  return { code: 0, showType: 0, success: true, data: result.total }
})
