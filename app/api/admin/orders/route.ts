import { NextResponse } from 'next/server'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { getDatabase } from '@/lib/postgres'
import { isConfirmedOrderPayment } from '@/lib/payment-verification'
import { cancelUnpaidOrder } from '@/lib/stripe-orders'
import { getStripe } from '@/lib/stripe'

export const runtime = 'nodejs'
const allowedStatuses = new Set(['received', 'processing', 'assembly', 'testing', 'ready', 'shipped', 'delivered', 'cancelled'])

export async function POST(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const { id, action, sessionId: submittedSessionId } = parsed.body
  if (Object.keys(parsed.body).some((key) => !['id', 'action', 'sessionId'].includes(key)) || typeof id !== 'string' || !uuidPattern.test(id) || !['verifyPayment', 'restore'].includes(String(action))) {
    return NextResponse.json({ error: 'Nieprawidłowa operacja płatności.' }, { status: 400 })
  }
  try {
    const database = getDatabase()
    if (action === 'restore') {
      if (submittedSessionId !== undefined) return NextResponse.json({ error: 'Nieprawidłowe dane przywracania.' }, { status: 400 })
      const restored = await database<{ id: string }[]>`update public.orders set archived_at = null where id = ${id}::uuid and archived_at is not null returning id`
      if (!restored[0]) return NextResponse.json({ error: 'Zamówienie nie istnieje w archiwum.' }, { status: 404 })
      return NextResponse.json({ ok: true })
    }
    if (submittedSessionId !== undefined && (typeof submittedSessionId !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(submittedSessionId))) {
      return NextResponse.json({ error: 'Podaj prawidłowy identyfikator sesji Stripe.' }, { status: 400 })
    }
    const rows = await database<{ user_id: string; currency: string; total_cents: number; stripe_checkout_session_id: string | null }[]>`
      select user_id, currency, total_cents, stripe_checkout_session_id from public.orders where id = ${id}::uuid limit 1
    `
    const order = rows[0]
    if (!order) return NextResponse.json({ error: 'Zamówienie nie istnieje.' }, { status: 404 })
    if (order.stripe_checkout_session_id && submittedSessionId && order.stripe_checkout_session_id !== submittedSessionId) return NextResponse.json({ error: 'Zamówienie ma już przypisaną inną sesję Stripe.' }, { status: 409 })
    const sessionId = order.stripe_checkout_session_id ?? submittedSessionId
    if (typeof sessionId !== 'string') return NextResponse.json({ error: 'Podaj identyfikator sesji Stripe dla tego zamówienia.' }, { status: 400 })
    const session = await getStripe().checkout.sessions.retrieve(sessionId)
    if (!isConfirmedOrderPayment(session, { id, userId: order.user_id, currency: order.currency, totalCents: Number(order.total_cents), sessionId })) {
      return NextResponse.json({ error: 'Stripe nie potwierdził płatności zgodnej z tym zamówieniem.' }, { status: 409 })
    }
    const updated = await database<{ id: string }[]>`
      update public.orders set paid_at = coalesce(paid_at, to_timestamp(${session.created})),
        stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ${session.id}),
        status = case when status = 'awaiting_payment' then 'paid' else status end
      where id = ${id}::uuid and user_id = ${order.user_id}::uuid and (stripe_checkout_session_id is null or stripe_checkout_session_id = ${session.id})
      returning id
    `
    if (!updated[0]) return NextResponse.json({ error: 'Dane zamówienia zmieniły się podczas weryfikacji.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'Ta sesja Stripe jest już przypisana do innego zamówienia.' }, { status: 409 })
    }
    console.error('[VoltarisPC] Admin payment verification failed.', error instanceof Error ? error.message : 'Unknown payment error.')
    return NextResponse.json({ error: 'Nie udało się sprawdzić płatności w Stripe.' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (Object.keys(body).some((key) => !['id', 'status'].includes(key))) return NextResponse.json({ error: 'Niedozwolone pola.' }, { status: 400 })
  const id = typeof body.id === 'string' ? body.id : ''
  const status = typeof body.status === 'string' ? body.status : ''
  if (!uuidPattern.test(id) || !allowedStatuses.has(status)) {
    return NextResponse.json({ error: status === 'paid' ? 'Płatność potwierdza automatycznie Stripe.' : 'Nieprawidłowy status zamówienia.' }, { status: 400 })
  }

  try {
    const database = getDatabase()
    const currentOrders = await database<{ status: string; stripe_checkout_session_id: string | null; paid_at: string | null }[]>`
      select status, stripe_checkout_session_id, paid_at
      from public.orders
      where id = ${id}::uuid
      limit 1
    `
    const currentOrder = currentOrders[0]
    if (!currentOrder) return NextResponse.json({ error: 'Zamówienie nie istnieje.' }, { status: 404 })

    if (status === 'cancelled' && currentOrder.status === 'awaiting_payment') {
      if (!currentOrder.stripe_checkout_session_id) {
        return NextResponse.json({ error: 'Nie można anulować zamówienia przed utworzeniem sesji Stripe.' }, { status: 409 })
      }
      const session = await getStripe().checkout.sessions.retrieve(currentOrder.stripe_checkout_session_id)
      if (session.status === 'complete') {
        return NextResponse.json({ error: 'Sesja została zakończona. Poczekaj na potwierdzenie płatności Stripe.' }, { status: 409 })
      }
      if (session.status === 'open') await getStripe().checkout.sessions.expire(session.id)
      const cancelled = await cancelUnpaidOrder(id, session.id)
      if (!cancelled) return NextResponse.json({ error: 'Status zamówienia zmienił się. Odśwież listę i sprawdź płatność.' }, { status: 409 })
      return NextResponse.json({ id, status: 'cancelled' })
    }

    if (!currentOrder.paid_at) {
      return NextResponse.json({ error: 'Nie można zmienić statusu bez potwierdzenia płatności Stripe. Zweryfikuj starsze zamówienie w Stripe.' }, { status: 409 })
    }
    const rows = await database<{ id: string; status: string }[]>`
      update public.orders
      set status = ${status}
      where id = ${id}::uuid and status = ${currentOrder.status} and paid_at is not null
      returning id, status
    `
    if (!rows[0]) return NextResponse.json({ error: 'Status zamówienia zmienił się. Odśwież listę.' }, { status: 409 })
    return NextResponse.json({ id: rows[0].id, status: rows[0].status })
  } catch {
    console.error('[VoltarisPC] Admin order update failed.')
    return NextResponse.json({ error: 'Nie udało się zapisać statusu zamówienia.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (Object.keys(body).some((key) => key !== 'id')) return NextResponse.json({ error: 'Niedozwolone pola.' }, { status: 400 })
  const id = typeof body.id === 'string' ? body.id : ''
  if (!uuidPattern.test(id)) return NextResponse.json({ error: 'Nieprawidłowe zamówienie.' }, { status: 400 })

  try {
    const database = getDatabase()
    const orders = await database<{ status: string; stripe_checkout_session_id: string | null }[]>`
      select status, stripe_checkout_session_id
      from public.orders
      where id = ${id}::uuid and archived_at is null
      limit 1
    `
    const order = orders[0]
    if (!order) return NextResponse.json({ error: 'Zamówienie nie istnieje lub jest już zarchiwizowane.' }, { status: 404 })

    if (order.status === 'awaiting_payment') {
      if (order.stripe_checkout_session_id) {
        const stripe = getStripe()
        const session = await stripe.checkout.sessions.retrieve(order.stripe_checkout_session_id)
        if (session.status === 'complete') {
          return NextResponse.json({ error: 'Sesja płatności została zakończona. Poczekaj na potwierdzenie Stripe przed archiwizacją.' }, { status: 409 })
        }
        if (session.status === 'open') await stripe.checkout.sessions.expire(session.id)
        await cancelUnpaidOrder(id, session.id)
      } else {
        await cancelUnpaidOrder(id, null)
      }

      const current = await database<{ status: string }[]>`
        select status from public.orders where id = ${id}::uuid
      `
      if (current[0]?.status !== 'cancelled') {
        return NextResponse.json({ error: 'Nie udało się bezpiecznie anulować nieopłaconego zamówienia.' }, { status: 409 })
      }
    }

    const archived = await database<{ id: string }[]>`
      update public.orders
      set archived_at = now()
      where id = ${id}::uuid and archived_at is null
      returning id
    `
    if (!archived[0]) return NextResponse.json({ error: 'Zamówienie nie istnieje lub jest już zarchiwizowane.' }, { status: 404 })
    return NextResponse.json({ id: archived[0].id, archived: true })
  } catch (error) {
    console.error('[VoltarisPC] Admin order archive failed.', error instanceof Error ? error.message : 'Unknown archive error.')
    return NextResponse.json({ error: 'Nie udało się usunąć zamówienia z listy.' }, { status: 503 })
  }
}
