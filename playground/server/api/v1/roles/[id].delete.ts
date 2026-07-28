// DELETE /api/v1/roles/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  deleteRoles([id])
  return { code: 0, showType: 0, success: true, data: null }
})
