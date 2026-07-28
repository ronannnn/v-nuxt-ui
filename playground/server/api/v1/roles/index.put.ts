// PUT /api/v1/roles - update role
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { tablePermissions, ...roleData } = body
  const role = updateRole(roleData)
  if (!role) {
    throw createError({ statusCode: 404, message: 'Role not found' })
  }
  if (tablePermissions !== undefined) {
    saveRoleTablePermissions(role.id, Array.isArray(tablePermissions) ? tablePermissions : [])
  }
  return { code: 0, showType: 0, success: true, data: enrichRoleWithTablePermissions(role) }
})
