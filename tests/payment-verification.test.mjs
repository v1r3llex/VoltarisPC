import assert from 'node:assert/strict'
import test from 'node:test'
import { isConfirmedOrderPayment } from '../lib/payment-verification.ts'

const order = { id: 'order', userId: 'customer', currency: 'PLN', totalCents: 12345, sessionId: 'session' }
const session = {
  id: 'session', status: 'complete', payment_status: 'paid', mode: 'payment',
  client_reference_id: 'order', metadata: { order_id: 'order', user_id: 'customer' },
  currency: 'pln', amount_total: 12345, created: 1700000000,
}

test('only accepts a paid Stripe session matching the order, customer and amount', () => {
  assert.equal(isConfirmedOrderPayment(session, order), true)
  for (const change of [
    { id: 'other' }, { payment_status: 'unpaid' }, { status: 'open' }, { mode: 'setup' },
    { client_reference_id: 'other' }, { metadata: { order_id: 'order', user_id: 'other' } },
    { metadata: null }, { currency: 'eur' }, { amount_total: 12344 }, { created: 0 },
  ]) {
    assert.equal(isConfirmedOrderPayment({ ...session, ...change }, order), false)
  }
})
