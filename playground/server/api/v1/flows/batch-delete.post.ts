// POST /api/v1/flows/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  deleteFlows(body.ids || [])
  return { code: 0, showType: 0, success: true, data: null }
})
