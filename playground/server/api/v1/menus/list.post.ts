// POST /api/v1/menus/list
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = queryMenus(body)
  return { code: 0, showType: 0, success: true, data: result }
})
