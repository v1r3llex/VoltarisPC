import assert from 'node:assert/strict'
import test from 'node:test'
import { readJsonBody, validateJsonMutation } from '../lib/request-security.ts'

const request = (headers) => new Request('https://shop.example/api/admin/products', { method: 'POST', headers })

test('accepts same-origin JSON mutations', () => {
  assert.equal(validateJsonMutation(request({ origin: 'https://shop.example', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json; charset=utf-8' })), null)
})

test('rejects cross-origin and non-JSON mutations', () => {
  assert.equal(validateJsonMutation(request({ origin: 'https://attacker.example', 'content-type': 'application/json' }))?.status, 403)
  assert.equal(validateJsonMutation(request({ 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }))?.status, 403)
  assert.equal(validateJsonMutation(request({ origin: 'https://shop.example', 'content-type': 'text/plain' }))?.status, 415)
})

test('limits actual request bytes even without a content-length header', async () => {
  const oversized = new Request('https://shop.example/api/requests', { method: 'POST', body: JSON.stringify({ message: 'ą'.repeat(20) }) })
  const invalid = new Request('https://shop.example/api/requests', { method: 'POST', body: '[]' })
  assert.equal((await readJsonBody(oversized, 32)).error?.status, 413)
  assert.equal((await readJsonBody(invalid, 32)).error?.status, 400)
})
