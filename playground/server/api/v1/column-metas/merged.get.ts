import type { MergedTableColumn } from '#v/types'
// Playground contract mock. Production authorization lives in go-infra.
export default defineEventHandler((event) => {
  const table = getTables().find(table => table.name === getQuery(event).tblName)
  if (!table) throw createError({ statusCode: 404, message: 'Table not found' })
  const overrides = getUserTableColumnsByUserId(1)
  const data: MergedTableColumn[] = getTableColumnsByTableId(table.id).map((column) => {
    const override = overrides.find(item => item.columnId === column.id)
    return { columnId: column.id, columnKey: column.columnKey, label: column.label, i18nKey: column.labelI18nKey || '',
      dataType: column.dataType || 'string', order: override?.orderNo ?? column.orderNo, width: override?.width ?? column.width,
      fixed: override?.fixed ?? column.fixed, visible: override?.visible ?? column.visible, canView: true, canEdit: true }
  })
  return { code: 0, showType: 0, success: true, data }
})
