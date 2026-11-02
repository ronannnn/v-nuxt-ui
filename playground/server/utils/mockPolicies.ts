// Public playground transport fixtures, not an authorization implementation.
type PolicyFixtureKind = 'policies' | 'row_policies'
type PolicyFixture = Record<string, any> & { id: number, version: number }
const fixtures: Record<PolicyFixtureKind, PolicyFixture[]> = { policies: [], row_policies: [] }
let nextPolicyFixtureID = 1
export function queryPolicyFixtures(kind: PolicyFixtureKind, query: any = {}) {
  const matched = fixtures[kind].filter(record => (query.whereQuery?.items ?? []).every((item: any) => record[item.field] === item.value))
  const pageNum = Math.max(1, Number(query.pagination?.pageNum) || 1)
  const pageSize = Math.min(500, Math.max(1, Number(query.pagination?.pageSize) || 20))
  return { list: matched.slice((pageNum - 1) * pageSize, pageNum * pageSize), total: matched.length, pageNum, pageSize }
}
export function savePolicyFixture(kind: PolicyFixtureKind, value: any) {
  if (!value.id) {
    const record = { ...value, id: nextPolicyFixtureID++, version: 1 }
    fixtures[kind].push(record)
    return { id: record.id, version: record.version }
  }
  const record = fixtures[kind].find(item => item.id === value.id)
  if (!record) throw createError({ statusCode: 404, message: 'Policy not found' })
  if (value.version !== record.version) throw createError({ statusCode: 409, message: 'Policy version changed' })
  Object.assign(record, value, { version: record.version + 1 })
  return { id: record.id, version: record.version }
}
export function getPolicyFixture(kind: PolicyFixtureKind, id: number) {
  const record = fixtures[kind].find(item => item.id === id)
  if (!record) throw createError({ statusCode: 404, message: 'Policy not found' })
  return record
}
export function deletePolicyFixture(kind: PolicyFixtureKind, id: number) {
  const index = fixtures[kind].findIndex(item => item.id === id)
  if (index === -1) throw createError({ statusCode: 404, message: 'Policy not found' })
  fixtures[kind].splice(index, 1)
}
