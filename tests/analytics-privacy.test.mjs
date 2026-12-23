import assert from 'node:assert/strict'
import test from 'node:test'
import { publicAnalyticsUrl } from '../lib/analytics-privacy.ts'

test('excludes private account and order pages and strips query strings elsewhere', () => {
  const origin = 'https://shop.example'
  assert.equal(publicAnalyticsUrl('/konto?tab=addresses', origin), null)
  assert.equal(publicAnalyticsUrl('/sledzenie?order=private', origin), null)
  assert.equal(publicAnalyticsUrl('/zamowienie/potwierdzenie?session_id=private', origin), null)
  assert.equal(publicAnalyticsUrl('/%6bonto', origin), null)
  assert.equal(publicAnalyticsUrl('/konfigurator?saved=private#part', origin), 'https://shop.example/konfigurator')
  assert.equal(publicAnalyticsUrl('https://other.example/konto', origin), null)
})
