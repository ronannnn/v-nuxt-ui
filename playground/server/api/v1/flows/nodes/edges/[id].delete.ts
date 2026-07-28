// DELETE /api/v1/flows/nodes/edges/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  deleteFlowEdges([id])
  return { code: 0, showType: 0, success: true, data: null }
})
