// DELETE /api/v1/flows/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  deleteFlows([id])
  return { code: 0, showType: 0, success: true, data: null }
})
