import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowRight, ClipboardList, LockKeyhole } from 'lucide-react'
import { getAccountAccess } from '@/lib/account-access'
import { accountUuidPattern } from '@/lib/account-validation'
import { orderStatusLabel, orderStatuses } from '@/lib/order-status'
import { getDatabase } from '@/lib/postgres'
import { formatPrice } from '@/lib/product-presentation'

export const metadata: Metadata = { title: 'Śledzenie zamówienia — VoltarisPC', description: 'Sprawdź bieżący status swoich zamówień.', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

type Order = { id: string; status: string; total_cents: number; created_at: string; items: { name: string; quantity: number }[] }

export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ order?: string; page?: string }> }) {
  const query = await searchParams
  const access = await getAccountAccess()
  if (access.state === 'unauthenticated') return <div className="inner-page info-page"><section className="info-hero"><span className="section-kicker">VOLTARISPC / ŚLEDZENIE</span><h1>Zaloguj się, aby śledzić zamówienie.</h1><p>Dla bezpieczeństwa pokazujemy wyłącznie zamówienia przypisane do Twojego konta.</p><Link className="button-primary" href={`/konto?next=${encodeURIComponent(query.order && accountUuidPattern.test(query.order) ? `/sledzenie?order=${query.order}` : '/sledzenie')}`}>Zaloguj się <ArrowRight size={15}/></Link></section></div>
  if (access.state !== 'authorized') return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się zweryfikować konta. Spróbuj ponownie później.</div></div>
  if (query.order && !accountUuidPattern.test(query.order)) return <div className="inner-page"><div className="config-notice" role="alert">Nieprawidłowy numer zamówienia.</div></div>
  const parsedPage = Number(query.page ?? 1)
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 10000 ? parsedPage : 1
  try {
    const database = getDatabase()
    const rows = query.order
      ? await database<Order[]>`
          select o.id, o.status, o.total_cents, o.created_at,
            coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity) order by i.created_at) filter (where i.id is not null), '[]'::jsonb) as items
          from public.orders o left join public.order_items i on i.order_id = o.id
          where o.id = ${query.order}::uuid and o.user_id = ${access.user.id}::uuid
          group by o.id
        `
      : await database<Order[]>`
          select o.id, o.status, o.total_cents, o.created_at,
            coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity) order by i.created_at) filter (where i.id is not null), '[]'::jsonb) as items
          from public.orders o left join public.order_items i on i.order_id = o.id
          where o.user_id = ${access.user.id}::uuid group by o.id
          order by o.created_at desc limit 21 offset ${(page - 1) * 20}
        `
    const orders = rows.slice(0, 20)
    return <div className="inner-page tracking-page">
      <div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Śledzenie zamówienia</div>
      <div className="catalog-heading"><span className="section-kicker">VOLTARISPC / TWOJE ZAMÓWIENIA</span><h1>Śledź swoje zamówienie.</h1><p>Aktualny status pobieramy z Twojego konta. Lista obejmuje również zamówienia zarchiwizowane przez sklep.</p></div>
      <div className="tracking-security"><LockKeyhole size={15}/> Widzisz wyłącznie zamówienia przypisane do Twojego konta.</div>
      {query.order && <Link className="text-link" href="/sledzenie">Wszystkie moje zamówienia <ArrowRight size={14}/></Link>}
      {orders.length ? <div className="tracking-list">{orders.map((order) => <article className="tracking-card" key={order.id}>
        <div className="tracking-card-head"><div><span className="section-kicker">ZAMÓWIENIE / {order.id.toUpperCase()}</span><h2>{orderStatusLabel(order.status)}</h2><p>{new Date(order.created_at).toLocaleDateString('pl-PL')} · {formatPrice(Number(order.total_cents))}</p></div><ClipboardList size={22}/></div>
        <div className="tracking-items">{order.items.map((item, index) => <span key={`${order.id}-${index}`}>{item.name} × {item.quantity}</span>)}</div>
        <p className="tracking-caption">Bieżący status wyróżniono na liście możliwych etapów:</p>
        <ol className="tracking-statuses">{orderStatuses.map(([value, label]) => <li className={value === order.status ? 'current' : ''} aria-current={value === order.status ? 'step' : undefined} key={value}><span/>{label}</li>)}</ol>
        {!query.order && <Link className="text-link" href={`/sledzenie?order=${order.id}`}>Szczegóły statusu <ArrowRight size={14}/></Link>}
      </article>)}</div> : <div className="account-empty">{query.order ? 'Nie znaleziono zamówienia na tym koncie.' : 'Nie masz jeszcze zamówień.'}</div>}
      {!query.order && (page > 1 || rows.length > 20) && <nav className="account-pagination" aria-label="Strony zamówień">{page > 1 && <Link className="button-quiet" href={`/sledzenie?page=${page - 1}`}>Poprzednia</Link>}<span>Strona {page}</span>{rows.length > 20 && <Link className="button-quiet" href={`/sledzenie?page=${page + 1}`}>Następna</Link>}</nav>}
    </div>
  } catch (error) {
    console.error('[VoltarisPC] Order tracking lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się pobrać statusu zamówienia. Spróbuj ponownie później.</div></div>
  }
}
