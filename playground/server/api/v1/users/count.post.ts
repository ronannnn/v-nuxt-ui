// POST /api/v1/users/count
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryUsers(body)
  return { code: 0, showType: 0, success: true, data: result.total }
})
