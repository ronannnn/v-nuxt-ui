export interface DiffLine {
  type: 'context' | 'added' | 'removed'
  value: string
  oldLine?: number
  newLine?: number
}

export interface TextDiffPart {
  value: string
  added?: boolean
  removed?: boolean
}

function runSequenceDiff(
  a: string[],
  b: string[],
  onMatch: (val: string, oldIdx: number, newIdx: number) => void,
  onRemove: (val: string, oldIdx: number) => void,
  onAdd: (val: string, newIdx: number) => void
) {
  const m = a.length
  const n = b.length

  if (m * n > 250000) {
    let prefix = 0
    while (prefix < m && prefix < n && a[prefix] === b[prefix]) prefix++
    let suffix = 0
    while (suffix < m - prefix && suffix < n - prefix && a[m - 1 - suffix] === b[n - 1 - suffix]) suffix++

    for (let i = 0; i < prefix; i++) onMatch(a[i]!, i, i)
    for (let i = prefix; i < m - suffix; i++) onRemove(a[i]!, i)
    for (let j = prefix; j < n - suffix; j++) onAdd(b[j]!, j)
    for (let k = 0; k < suffix; k++) onMatch(a[m - suffix + k]!, m - suffix + k, n - suffix + k)
    return
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1))
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!
    const nextRow = dp[i + 1]!
    for (let j = n - 1; j >= 0; j--) {
      row[j] = a[i] === b[j]
        ? nextRow[j + 1]! + 1
        : Math.max(nextRow[j]!, row[j + 1]!)
    }
  }

  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      onMatch(a[i]!, i, j)
      i++
      j++
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      onRemove(a[i]!, i)
      i++
    } else {
      onAdd(b[j]!, j)
      j++
    }
  }
  while (i < m) {
    onRemove(a[i]!, i)
    i++
  }
  while (j < n) {
    onAdd(b[j]!, j)
    j++
  }
}

/**
 * Compute a line-by-line LCS diff between two multi-line strings.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText === '' ? [] : oldText.split('\n')
  const b = newText === '' ? [] : newText.split('\n')
  const lines: DiffLine[] = []
  runSequenceDiff(
    a,
    b,
    (value, oldIdx, newIdx) => lines.push({ type: 'context', value, oldLine: oldIdx + 1, newLine: newIdx + 1 }),
    (value, oldIdx) => lines.push({ type: 'removed', value, oldLine: oldIdx + 1 }),
    (value, newIdx) => lines.push({ type: 'added', value, newLine: newIdx + 1 })
  )
  return lines
}

/**
 * Compute a zero-dependency word/character diff matching { value, added, removed }.
 */
export function diffTextTokens(oldText: string, newText: string): TextDiffPart[] {
  if (oldText === newText) {
    return oldText ? [{ value: oldText }] : []
  }
  const tokenize = !oldText.includes(' ') && !newText.includes(' ')
    ? (s: string) => Array.from(s)
    : (s: string) => s.match(/\S+|\s+/g) ?? []

  const parts: TextDiffPart[] = []
  const pushPart = (value: string, added?: boolean, removed?: boolean) => {
    const prev = parts[parts.length - 1]
    if (prev && prev.added === added && prev.removed === removed) {
      prev.value += value
    } else {
      parts.push({ value, ...(added ? { added: true } : {}), ...(removed ? { removed: true } : {}) })
    }
  }

  runSequenceDiff(
    tokenize(oldText),
    tokenize(newText),
    val => pushPart(val),
    val => pushPart(val, undefined, true),
    val => pushPart(val, true)
  )
  return parts
}

export function stringifyDiffValue(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value
    }
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function countDiffStats(lines: readonly DiffLine[]): { added: number, removed: number } {
  let added = 0
  let removed = 0
  for (const line of lines) {
    if (line.type === 'added') added++
    else if (line.type === 'removed') removed++
  }
  return { added, removed }
}
