// DELETE /api/v1/tables/:id
export default defineEventHandler(async (event) => {
  const id = parseInt(getRouterParam(event, 'id') || '0')
  deleteTables([id])
  return { code: 0, showType: 0, success: true, data: null }
})
