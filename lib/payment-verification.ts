type PaymentSession = {
  id: string
  status: string | null
  payment_status: string
  mode: string | null
  client_reference_id: string | null
  metadata: Record<string, string> | null
  currency: string | null
  amount_total: number | null
  created: number
}

type PaymentOrder = { id: string; userId: string; currency: string; totalCents: number; sessionId: string }

export function isConfirmedOrderPayment(session: PaymentSession, order: PaymentOrder) {
  return session.id === order.sessionId
    && session.status === 'complete'
    && session.payment_status === 'paid'
    && session.mode === 'payment'
    && session.client_reference_id === order.id
    && session.metadata?.order_id === order.id
    && session.metadata?.user_id === order.userId
    && session.currency === order.currency.toLowerCase()
    && session.amount_total === order.totalCents
    && Number.isSafeInteger(session.created)
    && session.created > 0
}
