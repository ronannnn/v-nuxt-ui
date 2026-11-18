import type { TreeItem } from '@nuxt/ui'

function indexChildren<T, K>(rows: readonly T[], getParent: (row: T) => K) {
  const byParent = new Map<K, T[]>()
  for (const row of rows) {
    const parent = getParent(row)
    const siblings = byParent.get(parent)
    if (siblings) siblings.push(row)
    else byParent.set(parent, [row])
  }
  return byParent
}

export type TreeRow<T> = T & { subRows?: TreeRow<T>[] }

/** Build table rows in source order. Rows without a loaded parent become roots. */
export function buildRowTree<T, K>(
  rows: readonly T[],
  getId: (row: T) => K,
  getParent: (row: T) => K
): TreeRow<T>[] {
  const ids = new Set(rows.map(getId))
  const byParent = indexChildren(rows, getParent)
  const ancestors = new Set<K>()
  function build(row: T): TreeRow<T> {
    const id = getId(row)
    ancestors.add(id)
    const subRows = (byParent.get(id) ?? []).filter(child => !ancestors.has(getId(child))).map(build)
    ancestors.delete(id)
    return { ...row, subRows }
  }
  return rows.filter(row => !ids.has(getParent(row))).map(build)
}

export function treeifyModels<T>(
  data: T[],
  rowKey: keyof T,
  treeifyColName: keyof T,
  treeifyColValue = 0
): (T & { children: T[] })[] {
  const byParent = indexChildren<T, unknown>(data, row => row[treeifyColName])
  const ancestors = new Set<unknown>()
  function build(parent: unknown): (T & { children: T[] })[] {
    return (byParent.get(parent) ?? []).flatMap((row) => {
      const id = row[rowKey]
      if (ancestors.has(id)) return []
      ancestors.add(id)
      const children = build(id)
      ancestors.delete(id)
      return [{ ...row, children }]
    })
  }
  return build(treeifyColValue)
}

export function flattenTree<T extends { children?: T[] }>(tree: T[]): T[] {
  return tree.reduce((acc, item) => {
    acc.push(item)
    if (item.children) {
      acc.push(...flattenTree(item.children))
    }
    return acc
  }, [] as T[])
}

export function treeifyOptions<T>(
  data: T[],
  onSelect: (newVal: number) => void,
  labelField: keyof T,
  valueField: keyof T,
  parentValueField: keyof T,
  excludedValue = 0,
  disabledIds = [] as number[],
  defaultExpanded = true,
  visited: Set<number> = new Set()
): TreeItem[] {
  const allIds = new Set(data.map(item => item[valueField] as number))
  const excludedIds = new Set(disabledIds)
  const byParent = indexChildren(data, item => item[parentValueField] as number)
  const rootItems = data.filter(item =>
    (!allIds.has(item[parentValueField] as number) || item[parentValueField] === excludedValue)
    && item[valueField] !== excludedValue
  )

  const ancestors = new Set(visited)
  function buildNode(node: T): TreeItem {
    const nodeId = node[valueField] as number
    const item: TreeItem = {
      defaultExpanded,
      label: node[labelField] as string,
      value: nodeId,
      onSelect: (event) => {
        event.preventDefault()
        onSelect(nodeId)
      },
      disabled: excludedIds.has(nodeId)
    }
    if (ancestors.has(nodeId)) return item

    ancestors.add(nodeId)
    const children = (byParent.get(nodeId) ?? []).filter(child => child[valueField] !== excludedValue).map(buildNode)
    ancestors.delete(nodeId)
    if (children.length) item.children = children
    return item
  }

  return rootItems.map(buildNode)
}
