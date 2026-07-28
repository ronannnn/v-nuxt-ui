// POST /api/v1/table-permissions
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const permission = createTablePermission(body)
  return { code: 0, showType: 0, success: true, data: permission }
})
