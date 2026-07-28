// POST /api/v1/flows
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const flow = createFlow(body)
  return { code: 0, showType: 0, success: true, data: flow }
})
