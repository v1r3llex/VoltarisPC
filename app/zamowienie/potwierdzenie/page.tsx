import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, CheckCircle2, Clock3, LockKeyhole } from 'lucide-react'
import type Stripe from 'stripe'
import { ClearPurchasedCart } from '@/components/clear-purchased-cart'
import { createClient } from '@/lib/supabase/server'
import { getDatabase } from '@/lib/postgres'
import { getStripe } from '@/lib/stripe'
import { formatPrice } from '@/lib/product-presentation'

export const dynamic = 'force-dynamic'

const sessionIdPattern = /^cs_(test|live)_[A-Za-z0-9]+$/
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const statusLabels: Record<string, string> = {
  paid: 'Opłacone',
  processing: 'W realizacji',
  assembly: 'Montaż',
  testing: 'Testowanie',
  ready: 'Gotowe',
  shipped: 'Wysłane',
  delivered: 'Dostarczone',
}

export default async function PaymentConfirmationPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams
  if (!sessionId || !sessionIdPattern.test(sessionId)) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return <main className="inner-page info-page"><section className="order-confirmation"><span className="section-kicker">PŁATNOŚĆ / WERYFIKACJA</span><h1>Zaloguj się, aby zobaczyć zamówienie.</h1><p>Stripe przyjął płatność, ale szczegóły zamówienia są dostępne po zalogowaniu.</p><Link className="button-primary" href={`/konto?next=${encodeURIComponent(`/zamowienie/potwierdzenie?session_id=${sessionId}`)}`}>Zaloguj się <ArrowRight size={16}/></Link></section></main>
  }

  let session: Stripe.Checkout.Session
  try {
    session = await getStripe().checkout.sessions.retrieve(sessionId)
  } catch (error) {
    console.error('[VoltarisPC] Stripe payment confirmation lookup failed.', error instanceof Error ? error.message : 'Unknown Stripe error.')
    return <main className="inner-page info-page"><section className="order-confirmation"><span className="section-kicker">PŁATNOŚĆ / WERYFIKACJA</span><h1>Nie udało się potwierdzić płatności.</h1><p>Odśwież stronę za chwilę lub sprawdź status zamówienia na swoim koncie.</p><Link className="button-primary" href="/konto">Przejdź do konta <ArrowRight size={16}/></Link></section></main>
  }

  const orderId = session.metadata?.order_id
  if (session.metadata?.user_id !== user.id || !orderId || !uuidPattern.test(orderId) || session.client_reference_id !== orderId) notFound()

  const rows = await getDatabase()<{
    id: string
    status: string
    total_cents: number
    customer_snapshot: Record<string, unknown>
  }[]>`
    select id, status, total_cents, customer_snapshot
    from public.orders
    where id = ${orderId}::uuid
      and user_id = ${user.id}::uuid
      and stripe_checkout_session_id = ${session.id}
    limit 1
  `
  const order = rows[0]
  if (!order) notFound()

  const paid = session.payment_status === 'paid' && session.currency === 'pln' && session.amount_total === Number(order.total_cents)
  if (session.payment_status === 'paid' && !paid) {
    console.error('[VoltarisPC] Stripe payment does not match the stored order.', { orderId: order.id })
    return <main className="inner-page info-page"><section className="order-confirmation"><span className="section-kicker">PŁATNOŚĆ / WERYFIKACJA</span><h1>Weryfikujemy szczegóły płatności.</h1><p>Nie kontynuuj płatności ponownie. Skontaktuj się z obsługą, jeśli status nie zmieni się wkrótce.</p><Link className="button-primary" href="/konto">Przejdź do konta <ArrowRight size={16}/></Link></section></main>
  }

  const status = statusLabels[order.status]
  const deliveryCost = Number(order.customer_snapshot?.deliveryCostCents ?? 0)
  return <main className="inner-page info-page">
    {paid && <ClearPurchasedCart/>}
    <section className="order-confirmation" role="status">
      <span className="confirmation-icon">{paid ? <CheckCircle2 size={28}/> : <Clock3 size={28}/>}</span>
      <span className="section-kicker">ZAMÓWIENIE / {paid ? 'PŁATNOŚĆ POTWIERDZONA' : 'WERYFIKACJA'}</span>
      <h1>{paid ? 'Dziękujemy za płatność.' : 'Płatność jest weryfikowana.'}</h1>
      <p>Numer zamówienia: <b>{order.id}</b></p>
      <p>Kwota: <b>{formatPrice(Number(order.total_cents))}</b> · dostawa {deliveryCost > 0 ? formatPrice(deliveryCost) : 'bezpłatna'}</p>
      <div className="config-notice"><LockKeyhole size={17}/><span>Status zamówienia: {status ?? 'oczekuje na potwierdzenie Stripe'}.</span></div>
      <p>{paid ? 'Potwierdzenie płatności zostało zweryfikowane bezpośrednio w Stripe.' : 'Po potwierdzeniu płatności status zamówienia zaktualizuje się automatycznie.'}</p>
      <Link className="button-primary" href="/konto">Przejdź do konta <ArrowRight size={16}/></Link>
    </section>
  </main>
}
