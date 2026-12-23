export type CheckoutLineKey = { productId: string; configurationId: string | null; quantity: number }
export type CheckoutCustomer = { firstName: string; lastName: string; email: string; phone: string; address: string; postalCode: string; city: string }
type PersistedCheckoutLine = { product_id: string | null; configuration_id: string | null; quantity: number }

export function compareCheckoutLines(a: CheckoutLineKey, b: CheckoutLineKey) {
  if (a.productId !== b.productId) return a.productId < b.productId ? -1 : 1
  const firstGroup = a.configurationId ?? ''
  const secondGroup = b.configurationId ?? ''
  return firstGroup === secondGroup ? 0 : firstGroup < secondGroup ? -1 : 1
}

export function matchesCheckoutSnapshot(lines: CheckoutLineKey[], persisted: PersistedCheckoutLine[], customer: CheckoutCustomer, snapshot: Record<string, unknown>) {
  const expected = [...lines].sort(compareCheckoutLines)
  const actual = persisted.map((item) => ({ productId: item.product_id ?? '', configurationId: item.configuration_id, quantity: Number(item.quantity) })).sort(compareCheckoutLines)
  return expected.length === actual.length
    && expected.every((item, index) => item.productId === actual[index].productId && item.configurationId === actual[index].configurationId && item.quantity === actual[index].quantity)
    && Object.entries(customer).every(([key, value]) => snapshot[key] === value)
}

export async function checkoutFingerprint(lines: CheckoutLineKey[], customer: CheckoutCustomer, deliveryCost: number, salt: string) {
  const data = JSON.stringify({ salt, lines: [...lines].sort(compareCheckoutLines), customer, deliveryCost })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
