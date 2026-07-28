// DELETE /api/v1/users/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  deleteUsers([id])
  return { code: 0, showType: 1, success: true, data: null }
})
