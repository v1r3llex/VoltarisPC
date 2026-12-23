import assert from 'node:assert/strict'
import test from 'node:test'
import { checkoutFingerprint, compareCheckoutLines, matchesCheckoutSnapshot } from '../lib/checkout-order.ts'

test('checkout lines use the same deterministic order as persisted Stripe retries', () => {
  const lines = [
    { productId: 'b', configurationId: null },
    { productId: 'a', configurationId: 'b' },
    { productId: 'a', configurationId: null },
    { productId: 'a', configurationId: 'a' },
  ]
  assert.deepEqual(lines.sort(compareCheckoutLines), [
    { productId: 'a', configurationId: null },
    { productId: 'a', configurationId: 'a' },
    { productId: 'a', configurationId: 'b' },
    { productId: 'b', configurationId: null },
  ])
})

test('rejects reused checkout keys when items or delivery details differ', () => {
  const lines = [{ productId: 'product', configurationId: null, quantity: 1 }]
  const persisted = [{ product_id: 'product', configuration_id: null, quantity: 1 }]
  const customer = { firstName: 'Anna', lastName: 'Test', email: 'test@example.invalid', phone: '123456789', address: 'Testowa 1', postalCode: '00-000', city: 'Warszawa' }
  assert.equal(matchesCheckoutSnapshot(lines, persisted, customer, { ...customer }), true)
  assert.equal(matchesCheckoutSnapshot(lines, persisted, customer, { ...customer, address: 'Inna 2' }), false)
  assert.equal(matchesCheckoutSnapshot(lines, [{ ...persisted[0], quantity: 2 }], customer, { ...customer }), false)
  assert.equal(matchesCheckoutSnapshot(lines, [{ ...persisted[0], configuration_id: 'different' }], customer, { ...customer }), false)
})

test('checkout fingerprint changes with address without storing the address in plaintext', async () => {
  const lines = [{ productId: 'product', configurationId: null, quantity: 1 }]
  const customer = { firstName: 'Anna', lastName: 'Test', email: 'test@example.invalid', phone: '123456789', address: 'Testowa 1', postalCode: '00-000', city: 'Warszawa' }
  const fingerprint = await checkoutFingerprint(lines, customer, 0, 'test-salt')
  assert.equal(fingerprint.length, 64)
  assert.equal(fingerprint.includes(customer.address), false)
  assert.equal(fingerprint, await checkoutFingerprint(lines, customer, 0, 'test-salt'))
  assert.notEqual(fingerprint, await checkoutFingerprint(lines, { ...customer, address: 'Inna 2' }, 0, 'test-salt'))
})
