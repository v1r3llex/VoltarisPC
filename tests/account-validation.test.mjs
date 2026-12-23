import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCustomerAddress, parseCustomerProfile, parseCustomerReview } from '../lib/account-validation.ts'
import { orderStatusLabel, orderStatuses } from '../lib/order-status.ts'

test('validates delivery addresses and rejects extra ownership fields', () => {
  const address = { label: 'Dom', firstName: 'Anna', lastName: 'Test', phone: '+48 123 456 789', address: 'Testowa 1', postalCode: '00-000', city: 'Warszawa', isDefault: true }
  assert.equal(parseCustomerAddress(address)?.postalCode, '00-000')
  assert.equal(parseCustomerAddress({ ...address, postalCode: '00000' }), null)
  assert.equal(parseCustomerAddress({ ...address, phone: '123' }), null)
  assert.equal(parseCustomerAddress({ ...address, userId: 'another-user' }), null)
})

test('profile and review inputs cannot contain role or invalid rating', () => {
  assert.equal(parseCustomerProfile({ firstName: 'Anna', lastName: 'Test', phone: '', role: 'admin' }), null)
  const review = { productId: '11111111-1111-4111-8111-111111111111', displayName: 'Klient', rating: 5, body: 'Dobry produkt.' }
  assert.equal(parseCustomerReview(review)?.rating, 5)
  assert.equal(parseCustomerReview({ ...review, rating: 6 }), null)
  assert.equal(parseCustomerReview({ ...review, body: 'Krótko' }), null)
})

test('exposes all requested order statuses without inventing unknown states', () => {
  assert.deepEqual(orderStatuses.map(([value]) => value), ['received', 'awaiting_payment', 'paid', 'processing', 'assembly', 'testing', 'ready', 'shipped', 'delivered', 'cancelled'])
  assert.equal(orderStatusLabel('assembly'), 'Montaż')
  assert.equal(orderStatusLabel('unknown'), 'Nieznany status')
})
