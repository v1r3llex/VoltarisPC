import Stripe from 'stripe'
import { NextResponse } from 'next/server'
import { getDatabase } from '@/lib/postgres'
import { cancelUnpaidOrder } from '@/lib/stripe-orders'
import { getStripe } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const handledEvents = new Set([
  'checkout.session.completed',
  'checkout.session.expired',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
])

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  const signature = request.headers.get('stripe-signature')
  if (!webhookSecret || !process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: 'Stripe webhook is not configured.' }, { status: 503 })
  if (!signature) return NextResponse.json({ error: 'Missing Stripe signature.' }, { status: 400 })

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(await request.text(), signature, webhookSecret)
  } catch (error) {
    console.error('[VoltarisPC] Stripe webhook signature verification failed.', error instanceof Error ? error.message : 'Unknown signature error.')
    return NextResponse.json({ error: 'Invalid Stripe webhook signature.' }, { status: 400 })
  }

  if (!handledEvents.has(event.type)) return NextResponse.json({ received: true })

  const session = event.data.object as Stripe.Checkout.Session
  const orderId = session.metadata?.order_id
  const userId = session.metadata?.user_id
  if (!orderId || !uuidPattern.test(orderId) || !userId || session.client_reference_id !== orderId || session.mode !== 'payment') {
    console.error('[VoltarisPC] Stripe webhook has invalid order metadata.', { eventId: event.id })
    return NextResponse.json({ error: 'Invalid order metadata.' }, { status: 400 })
  }

  try {
    const database = getDatabase()
    const orders = await database<{
      id: string
      user_id: string
      status: string
      currency: string
      total_cents: number
      stripe_checkout_session_id: string | null
      paid_at: string | null
    }[]>`
      select id, user_id, status, currency, total_cents, stripe_checkout_session_id, paid_at
      from public.orders
      where id = ${orderId}::uuid
      limit 1
    `
    const order = orders[0]
    if (!order || order.user_id !== userId) {
      console.error('[VoltarisPC] Stripe webhook references an unknown order.', { eventId: event.id, orderId })
      return NextResponse.json({ error: 'Unknown order.' }, { status: 400 })
    }
    if (order.stripe_checkout_session_id && order.stripe_checkout_session_id !== session.id) {
      console.error('[VoltarisPC] Stripe webhook session does not match the order.', { eventId: event.id, orderId })
      return NextResponse.json({ error: 'Checkout session mismatch.' }, { status: 400 })
    }

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      if (session.payment_status !== 'paid') return NextResponse.json({ received: true })
      if (session.currency !== order.currency.toLowerCase() || session.amount_total !== Number(order.total_cents)) {
        console.error('[VoltarisPC] Stripe payment amount does not match the order.', { eventId: event.id, orderId })
        return NextResponse.json({ error: 'Payment amount mismatch.' }, { status: 400 })
      }

      const updated = await database<{ id: string }[]>`
        update public.orders
        set status = 'paid',
            paid_at = coalesce(paid_at, now()),
            stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ${session.id})
        where id = ${orderId}::uuid
          and user_id = ${userId}::uuid
          and status = 'awaiting_payment'
          and (stripe_checkout_session_id is null or stripe_checkout_session_id = ${session.id})
        returning id
      `
      if (!updated[0] && !(order.paid_at && order.stripe_checkout_session_id === session.id)) {
        console.error('[VoltarisPC] Stripe payment arrived for an order that is not awaiting payment.', { eventId: event.id, orderId, status: order.status })
        return NextResponse.json({ error: 'Order is not awaiting payment.' }, { status: 409 })
      }
    } else {
      await cancelUnpaidOrder(orderId, session.id)
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[VoltarisPC] Stripe webhook processing failed.', error instanceof Error ? error.message : 'Unknown webhook processing error.')
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 503 })
  }
}
