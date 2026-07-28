// POST /api/v1/table-permissions/list
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  // For list query, filter by tableId if provided
  let permissions = getTablePermissions()

  if (body.tableId) {
    permissions = permissions.filter(p => p.tableId === body.tableId)
  }

  return {
    code: 0, showType: 0, success: true,
    data: {
      list: permissions,
      total: permissions.length,
      pageNum: 1,
      pageSize: permissions.length
    }
  }
})
