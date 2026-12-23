export const accountUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function text(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return null
  const result = value.trim()
  return result.length >= min && result.length <= max ? result : null
}

export function isValidPhone(value: string) {
  const digits = value.replace(/\D/g, '')
  return /^[+0-9 ()-]*$/.test(value) && digits.length >= 9 && digits.length <= 15 && value.length <= 32
}

export function parseCustomerProfile(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !['firstName', 'lastName', 'phone'].includes(key))) return null
  const firstName = text(body.firstName, 0, 80)
  const lastName = text(body.lastName, 0, 80)
  const phone = text(body.phone, 0, 32)
  if (firstName === null || lastName === null || phone === null || (phone && !isValidPhone(phone))) return null
  return { firstName, lastName, phone }
}

export function parseCustomerAddress(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !['id', 'label', 'firstName', 'lastName', 'phone', 'address', 'postalCode', 'city', 'isDefault'].includes(key))) return null
  const id = body.id === undefined ? null : typeof body.id === 'string' && accountUuidPattern.test(body.id) ? body.id : undefined
  const label = text(body.label, 1, 60)
  const firstName = text(body.firstName, 2, 80)
  const lastName = text(body.lastName, 2, 80)
  const phone = text(body.phone, 9, 32)
  const address = text(body.address, 5, 180)
  const postalCode = text(body.postalCode, 6, 6)
  const city = text(body.city, 2, 100)
  if (id === undefined || !label || !firstName || !lastName || !phone || !isValidPhone(phone) || !address || !postalCode || !/^\d{2}-\d{3}$/.test(postalCode) || !city || typeof body.isDefault !== 'boolean') return null
  return { id, label, firstName, lastName, phone, address, postalCode, city, isDefault: body.isDefault }
}

export function parseCustomerReview(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !['productId', 'displayName', 'rating', 'body'].includes(key))) return null
  const productId = typeof body.productId === 'string' && accountUuidPattern.test(body.productId) ? body.productId.toLowerCase() : ''
  const displayName = text(body.displayName, 2, 60)
  const review = text(body.body, 10, 2000)
  if (!productId || !displayName || !review || !Number.isInteger(body.rating) || Number(body.rating) < 1 || Number(body.rating) > 5) return null
  return { productId, displayName, rating: Number(body.rating), body: review }
}
