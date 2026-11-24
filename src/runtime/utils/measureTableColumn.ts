/** Measure the rendered header (with optional reserve for inactive controls) and cells at their intrinsic width. */
export function measureTableColumn(
  table: HTMLTableElement,
  marker: string,
  options: { extraHeaderWidth?: number } = {}
): number | undefined {
  const cells = Array.from(table.querySelectorAll<HTMLTableCellElement>(`th.${marker}, td.${marker}`))
    .filter(cell => cell.closest('table') === table && !cell.closest('tfoot'))
  if (!cells.length || !table.parentElement) return undefined

  const createSample = () => {
    const sample = table.cloneNode(false) as HTMLTableElement
    sample.removeAttribute('id')
    sample.setAttribute('aria-hidden', 'true')
    sample.inert = true
    Object.assign(sample.style, { position: 'absolute', inset: '0 auto auto 0', visibility: 'hidden', pointerEvents: 'none' })
    sample.style.setProperty('width', 'max-content', 'important')
    sample.style.setProperty('table-layout', 'auto', 'important')
    return sample
  }

  const cloneCell = (source: HTMLTableCellElement) => {
    const cell = source.cloneNode(true) as HTMLTableCellElement
    cell.removeAttribute('id')
    for (const element of cell.querySelectorAll('[id]')) element.removeAttribute('id')
    cell.colSpan = cell.rowSpan = 1
    Object.assign(cell.style, { width: 'auto', minWidth: '0', maxWidth: 'none', position: 'static', inset: 'auto' })
    return cell
  }

  const headSample = createSample()
  const bodySample = createSample()
  const head = headSample.createTHead()
  const body = bodySample.createTBody()
  let hasHeader = false
  let hasBody = false

  for (const source of cells) {
    const cell = cloneCell(source)
    if (source.tagName === 'TH') {
      hasHeader = true
      head.insertRow().appendChild(cell)
    } else {
      hasBody = true
      body.insertRow().appendChild(cell)
    }
  }

  table.parentElement.appendChild(headSample)
  table.parentElement.appendChild(bodySample)
  try {
    const headerWidth = hasHeader ? headSample.getBoundingClientRect().width + (options.extraHeaderWidth ?? 0) : 0
    const bodyWidth = hasBody ? bodySample.getBoundingClientRect().width : 0
    return Math.ceil(Math.max(headerWidth, bodyWidth))
  } finally {
    headSample.remove()
    bodySample.remove()
  }
}
