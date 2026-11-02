export default defineEventHandler(async (event) => {
  deletePolicyFixture('policies', Number(getRouterParam(event, 'id')))
  const data = null
  return { code: 0, showType: 0, success: true, data }
})
