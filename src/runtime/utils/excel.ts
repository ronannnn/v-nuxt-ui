import type { VColumn } from '#v/types'
import { triggerFileDownload } from './download/tagA'

export async function genTableExcel<T>(columns: VColumn<T>[], data: T[], filenamePrefix: string) {
  const titleRow = columns.map(col => col.header)
  const rows: any[] = [titleRow]
  data.forEach((item) => {
    const row: any[] = []
    columns.forEach((col) => {
      if (!(col as any)['accessorKey'] && !col.cell && !col.exportCell) {
        throw new Error('Column must have accessorKey or cell or exportCell for excel export')
      }
      if (col.exportCell) {
        row.push(col.exportCell(item))
      } else if (typeof col.cell === 'function') {
        // 为 cell 提供一个最小的 CellContext（尽量兼容 tanstack 的签名）
        try {
          const ctx: any = {
            row: { original: item },
            getValue: () => ((col as any)['accessorKey'] ? item[(col as any)['accessorKey'] as keyof T] : undefined),
            column: col
            // 其他字段按需补充
          }
          const v = col.cell(ctx)
          // 如果是 ReactNode/对象，尽量转为字符串作为导出（用户应优先使用 exportCell）
          row.push(v == null ? '' : String(v))
          return
        } catch (e) {
          // 如果调用失败，继续回退到 accessorKey
          console.warn('col.cell 调用失败，回退到 accessorKey', e)
        }
      } else {
        row.push(item[(col as any)['accessorKey'] as keyof T])
      }
    })
    rows.push(row)
  })

  await downloadExcel(rows, filenamePrefix)
}

export async function exportResourceExcel(
  columns: { key: string, label: string }[],
  rows: Record<string, unknown>[],
  filename: string
) {
  const values = rows.map(row => columns.map(({ key }) => {
    const value = row[key]
    // Only scalar values go into cells; resource objects are JSON, not Excel formulas.
    if (value == null) return ''
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return value
    return typeof value === 'object' ? JSON.stringify(value) : String(value)
  }))
  await downloadExcel([columns.map(column => column.label), ...values], filename, 60)
}

async function downloadExcel(rows: import('exceljs').CellValue[][], filenamePrefix: string, maxWidth = Infinity) {
  const ExcelJs = (await import('exceljs')).default
  const wb = new ExcelJs.Workbook()
  const ws = wb.addWorksheet('Sheet1')
  ws.addRows(rows)
  // 设置列宽和字体
  for (let colIdx = 1; colIdx <= (rows[0]?.length ?? 0); colIdx++) {
    let cellWidth = 10
    rows.forEach((_, rowIdx) => {
      cellWidth = Math.max(cellWidth, getVisualWidth(String(ws.getCell(rowIdx + 1, colIdx).value)))
    })
    ws.getColumn(colIdx).width = Math.min(cellWidth, maxWidth)
    ws.getColumn(colIdx).font = { name: '微软雅黑' }
  }

  // save file
  const buffer = await wb.xlsx.writeBuffer()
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
