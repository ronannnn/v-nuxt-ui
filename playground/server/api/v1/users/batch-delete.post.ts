// POST /api/v1/users/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  deleteUsers(body.ids || [])
  return { code: 0, showType: 1, success: true, data: null, message: '删除成功' }
})
