import type { VColumn } from '#v/types'
import { triggerFileDownload } from './download/tagA'

function resolveCellPath(item: unknown, path?: string): unknown {
  if (!path || item == null || typeof item !== 'object') return undefined
  let current: unknown = item
  for (const segment of path.split('.')) {
    if (current == null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

export function sanitizeExcelCell(value: unknown): import('exceljs').CellValue {
  if (value == null) return ''
  if (typeof value === 'number' || typeof value === 'boolean') return value
  const text = Array.isArray(value)
    ? value.map(item => (item == null ? '' : String(item))).join(', ')
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value)
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
}

export async function genTableExcel<T>(columns: VColumn<T>[], data: T[], filenamePrefix: string) {
  const titleRow = columns.map(col => typeof col.header === 'string' ? col.header : String((col as any).accessorKey ?? col.id ?? ''))
  const rows: import('exceljs').CellValue[][] = [titleRow]
  data.forEach((item) => {
    const row: import('exceljs').CellValue[] = []
    columns.forEach((col) => {
      const accessorKey = (col as any).accessorKey as string | undefined
      if (!accessorKey && !col.cell && !col.exportCell) {
        throw new Error('Column must have accessorKey or cell or exportCell for excel export')
      }
      if (col.exportCell) {
        row.push(sanitizeExcelCell(col.exportCell(item)))
        return
      }
      if (typeof col.cell === 'function') {
        try {
          const ctx: any = {
            row: { original: item },
            getValue: () => resolveCellPath(item, accessorKey),
            column: col
          }
          const v = col.cell(ctx)
          if (typeof v !== 'object' || v === null) {
            row.push(sanitizeExcelCell(v))
            return
          }
        } catch (e) {
          console.warn('col.cell 调用失败，回退到 accessorKey', e)
        }
      }
      row.push(sanitizeExcelCell(resolveCellPath(item, accessorKey)))
    })
    rows.push(row)
  })

  await downloadExcel(rows, filenamePrefix)
}

export async function exportResourceExcel(
  columns: { key: string, label: string }[],
  rows: Record<string, unknown>[],
  filename: string,
  signal?: AbortSignal
) {
  const values = rows.map(row => columns.map(({ key }) => sanitizeExcelCell(resolveCellPath(row, key))))
  await downloadExcel([columns.map(column => column.label), ...values], filename, 60, signal)
}

async function downloadExcel(rows: import('exceljs').CellValue[][], filenamePrefix: string, maxWidth = Infinity, signal?: AbortSignal) {
  const ExcelJs = (await import('exceljs')).default
  if (signal?.aborted) return
  const wb = new ExcelJs.Workbook()
  const ws = wb.addWorksheet('Sheet1')
  ws.addRows(rows)
  // 设置列宽和字体
  for (let colIdx = 1; colIdx <= (rows[0]?.length ?? 0); colIdx++) {
    let cellWidth = 10
    rows.forEach((_, rowIdx) => {
      cellWidth = Math.max(cellWidth, getVisualWidth(String(ws.getCell(rowIdx + 1, colIdx).value ?? '')))
    })
    ws.getColumn(colIdx).width = Math.min(cellWidth, maxWidth)
    ws.getColumn(colIdx).font = { name: '微软雅黑' }
  }

  // save file
  const buffer = await wb.xlsx.writeBuffer()
  if (signal?.aborted) return
  const fileType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const blob = new Blob([buffer], { type: fileType })
  triggerFileDownload(blob, `${filenamePrefix}.xlsx`)
}

// 计算单元格的宽度，中文字符算两个宽度
export function getVisualWidth(cellValue: string | string[] | undefined) {
  if (!cellValue || Array.isArray(cellValue))
    return 0

  let width = 0
  for (let i = 0; i < cellValue.length; i += 1) {
    const charCode = cellValue.charCodeAt(i)
    if (charCode >= 0 && charCode <= 128) {
      // 英文字符
      width += 1.5
    } else {
      // 中文字符
      width += 2.6
    }
  }
  return Math.round(width)
}
