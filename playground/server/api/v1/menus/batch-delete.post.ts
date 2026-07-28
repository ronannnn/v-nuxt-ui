// POST /api/v1/menus/batch-delete
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  deleteMenus(body.ids || [])
  return { code: 0, showType: 0, success: true, data: null }
})
