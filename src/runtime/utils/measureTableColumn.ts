/** Measure the rendered header and cells at their intrinsic width. */
export function measureTableColumn(table: HTMLTableElement, marker: string): number | undefined {
  const cells = Array.from(table.querySelectorAll<HTMLTableCellElement>(`th.${marker}, td.${marker}`))
    .filter(cell => cell.closest('table') === table && !cell.closest('tfoot'))
  if (!cells.length || !table.parentElement) return undefined

  const sample = table.cloneNode(false) as HTMLTableElement
  sample.removeAttribute('id')
  sample.setAttribute('aria-hidden', 'true')
  sample.inert = true
  Object.assign(sample.style, { position: 'absolute', inset: '0 auto auto 0', visibility: 'hidden', pointerEvents: 'none' })
  sample.style.setProperty('width', 'max-content', 'important')
  sample.style.setProperty('table-layout', 'auto', 'important')
  const head = sample.createTHead()
  const body = sample.createTBody()
  for (const source of cells) {
    const cell = source.cloneNode(true) as HTMLTableCellElement
    cell.removeAttribute('id')
    for (const element of cell.querySelectorAll('[id]')) element.removeAttribute('id')
    cell.colSpan = cell.rowSpan = 1
    Object.assign(cell.style, { width: 'auto', minWidth: '0', maxWidth: 'none', position: 'static', inset: 'auto' })
    const section = source.tagName === 'TH' ? head : body
    section.insertRow().appendChild(cell)
  }

  table.parentElement.appendChild(sample)
  try {
    return Math.ceil(sample.getBoundingClientRect().width)
  } finally {
    sample.remove()
  }
}
