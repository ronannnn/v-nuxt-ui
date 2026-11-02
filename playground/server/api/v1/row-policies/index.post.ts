export default defineEventHandler(async (event) => {
  const data = savePolicyFixture('row_policies', { ...await readBody(event), id: 0 })
  return { code: 0, showType: 0, success: true, data }
})
