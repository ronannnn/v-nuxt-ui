// POST /api/v1/flows/nodes/edges
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const edge = createFlowEdge(body)
  return { code: 0, showType: 0, success: true, data: edge }
})
