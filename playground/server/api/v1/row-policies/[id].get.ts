export default defineEventHandler(async (event) => {
  const data = getPolicyFixture('row_policies', Number(getRouterParam(event, 'id')))
  return { code: 0, showType: 0, success: true, data }
})
