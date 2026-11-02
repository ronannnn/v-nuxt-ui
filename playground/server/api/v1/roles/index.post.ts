export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const result = createRole(body)
  if (!result) throw createError({ statusCode: 404, message: 'role not found' })
  return { code: 0, showType: 0, success: true, data: { id: result.id, version: result.version } }
})
