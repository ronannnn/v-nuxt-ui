import assert from 'node:assert/strict'

const base = process.env.DEMO_API_BASE ?? 'http://127.0.0.1:3001/api'
async function request(method, data, user = 1) {
  const response = await fetch(`${base}/settings/mail`, { method, headers: { 'Content-Type': 'application/json', 'X-Demo-User': String(user) }, ...(data && { body: JSON.stringify(data) }) })
  return { status: response.status, body: await response.json() }
}
const original = (await request('GET')).body.data
assert.ok(original.version)
assert.equal((await request('GET', undefined, 48)).status, 403)
assert.equal((await request('PUT', { ...original, queueSeconds: 1 })).status, 400)
assert.equal((await request('PUT', { ...original, recipients: 'invalid' })).status, 400)
assert.equal((await request('PUT', { ...original, unknown: true })).status, 400)
assert.equal((await request('PUT', original, 48)).status, 403)
try {
  const result = await request('PUT', { ...original, enabled: true })
  assert.equal(result.status, 200)
  assert.equal(result.body.data.version, original.version + 1)
  assert.equal((await request('PUT', original)).status, 409)
  const receipt = await request('POST')
  assert.equal(receipt.status, 200)
  assert.equal(receipt.body.mock, true)
  assert.equal(receipt.body.sent, false)
} finally {
  const current = (await request('GET')).body.data
  assert.equal((await request('PUT', { ...original, version: current.version })).status, 200)
}
console.log('PASS: mail settings validation, access, concurrency, Mock receipt and restoration')
