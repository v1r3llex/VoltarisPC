import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/account-validation') return nextResolve(new URL('../lib/account-validation.ts', import.meta.url).href, context)
    return nextResolve(specifier, context)
  },
})

const { formatOptimizationNumber, normalizeOptimizationPhone, optimizationPriorities, optimizationRateLimit, parseOptimizationPrice, parseOptimizationSubmission } = await import('../lib/optimization.ts')
const token = '11111111-1111-4111-8111-111111111111'
const base = () => ({
  idempotencyKey: token,
  token,
  categories: ['gaming', 'windows'],
  priorities: Object.fromEntries(optimizationPriorities.map(({ key }, index) => [key, index === 0 ? 0 : index === 1 ? 100 : 50])),
  games: ['cs2', 'other'],
  otherGame: 'Przykładowa gra',
  computer: { unknownHardware: false, cpu: 'Ryzen', gpu: 'GeForce', ram: '32 GB', os: 'Windows 11', resolution: '1920x1080', refreshRate: '144', deviceType: 'desktop', fps: '120', problems: 'Spadki FPS', details: '' },
  packageCode: 'gaming',
  packageVersion: '2026-01-01 10:00:00+00',
  contact: { name: 'Klient testowy', phone: '+48 123 456 789', email: '', preferredTime: '17:30', message: '' },
  consent: true,
  website: '',
})

test('accepts all priorities from 0 to 100 and optional contact email', () => {
  const parsed = parseOptimizationSubmission(base())
  assert.equal(parsed.ok, true)
  assert.equal(parsed.value.data.priorities.fps, 0)
  assert.equal(parsed.value.data.priorities.inputLag, 100)
  assert.equal(parsed.value.contact.email, '')
  assert.equal(parsed.value.contact.normalizedPhone, '123456789')
  assert.equal(formatOptimizationNumber(42), 'OPT-000042')
})

test('rejects missing, fractional and out-of-range priorities', () => {
  const missing = base()
  delete missing.priorities.fps
  assert.equal(parseOptimizationSubmission(missing).ok, false)
  const tooLarge = base()
  tooLarge.priorities.fps = 101
  assert.equal(parseOptimizationSubmission(tooLarge).ok, false)
  const fractional = base()
  fractional.priorities.fps = 42.5
  assert.equal(parseOptimizationSubmission(fractional).ok, false)
})

test('validates categories, games, hardware and explicit consent', () => {
  const none = base()
  none.categories = []
  assert.equal(parseOptimizationSubmission(none).ok, false)
  const other = base()
  other.otherGame = ''
  assert.equal(parseOptimizationSubmission(other).ok, false)
  const unknown = base()
  unknown.computer.unknownHardware = true
  assert.equal(parseOptimizationSubmission(unknown).ok, false)
  unknown.computer.cpu = ''; unknown.computer.gpu = ''; unknown.computer.ram = ''
  assert.equal(parseOptimizationSubmission(unknown).ok, true)
  const noConsent = base()
  noConsent.consent = false
  assert.equal(parseOptimizationSubmission(noConsent).ok, false)
  const spam = base()
  spam.website = 'https://example.invalid'
  assert.equal(parseOptimizationSubmission(spam).ok, false)
})

test('normalizes phone numbers and rejects malformed contact details', () => {
  assert.equal(normalizeOptimizationPhone('+48 123 456 789'), '123456789')
  assert.equal(normalizeOptimizationPhone('0048 123 456 789'), '123456789')
  assert.equal(normalizeOptimizationPhone('++48 123 456 789'), null)
  assert.equal(normalizeOptimizationPhone('12345678'), null)
  const input = base()
  input.contact.email = 'invalid'
  assert.equal(parseOptimizationSubmission(input).ok, false)
  input.contact.email = ''
  input.contact.preferredTime = '25:30'
  assert.equal(parseOptimizationSubmission(input).ok, false)
})

test('requires a current package version and validates optional prices', () => {
  const input = base()
  input.packageVersion = ''
  assert.equal(parseOptimizationSubmission(input).ok, false)
  input.packageCode = 'advice'
  assert.equal(parseOptimizationSubmission(input).ok, true)
  assert.equal(parseOptimizationPrice(''), null)
  assert.equal(parseOptimizationPrice('249,99'), 24999)
  assert.equal(parseOptimizationPrice('1000000'), 100000000)
  assert.equal(parseOptimizationPrice('1000000,01'), undefined)
  assert.equal(parseOptimizationPrice('-1'), undefined)
})

test('canonicalizes category and game order for duplicate detection', () => {
  const first = base(), second = base()
  second.categories.reverse()
  second.games.reverse()
  assert.deepEqual(parseOptimizationSubmission(first).value.data, parseOptimizationSubmission(second).value.data)
})

test('enforces phone and global submission thresholds', () => {
  assert.equal(optimizationRateLimit(2, 59), null)
  assert.equal(optimizationRateLimit(3, 0), 'phone_limited')
  assert.equal(optimizationRateLimit(0, 60), 'global_limited')
})
