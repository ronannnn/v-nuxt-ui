// GET /api/v1/flows/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const flow = getFlowById(id)
  if (!flow) {
    throw createError({ statusCode: 404, message: 'Flow not found' })
  }
  return { code: 0, showType: 0, success: true, data: flow }
})
