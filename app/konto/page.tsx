import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ClipboardList, Cpu, Heart, LayoutDashboard, MapPin, MessageSquareText, PackageCheck, UserRound, Wrench } from 'lucide-react'
import { AccountAddresses } from '@/components/account-addresses'
import { AccountConfigurations, type AccountConfiguration } from '@/components/account-configurations'
import { AccountProfile } from '@/components/account-profile'
import { AccountReviews } from '@/components/account-reviews'
import { AuthPanel, SignOutButton } from '@/components/auth-panel'
import { FavoriteButton } from '@/components/favorites'
import { ProductGrid } from '@/components/storefront'
import { getAccountAccess } from '@/lib/account-access'
import type { CustomerAddress, CustomerProfile, CustomerReview, ReviewProduct } from '@/lib/account-types'
import { orderStatusLabel } from '@/lib/order-status'
import { getDatabase } from '@/lib/postgres'
import { formatPrice } from '@/lib/product-presentation'
import type { StoreProduct } from '@/lib/products'

export const metadata: Metadata = { title: 'Konto klienta — VoltarisPC', description: 'Konto, konfiguracje, zamówienia i zgłoszenia VoltarisPC.', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
const navigation = [
  { key: 'overview', label: 'Przegląd', icon: LayoutDashboard },
  { key: 'orders', label: 'Zamówienia', icon: ClipboardList },
  { key: 'configurations', label: 'Konfiguracje PC', icon: Cpu },
  { key: 'favorites', label: 'Ulubione', icon: Heart },
  { key: 'service', label: 'Serwis', icon: Wrench },
  { key: 'reviews', label: 'Opinie', icon: MessageSquareText },
  { key: 'profile', label: 'Dane osobowe', icon: UserRound },
  { key: 'addresses', label: 'Adresy dostawy', icon: MapPin },
] as const
type Tab = typeof navigation[number]['key']
const pageSize = 20

function Pagination({ tab, page, hasNext }: { tab: Tab; page: number; hasNext: boolean }) {
  if (page === 1 && !hasNext) return null
  return <nav className="account-pagination" aria-label="Strony wyników">{page > 1 && <Link className="button-quiet" href={`/konto?tab=${tab}&page=${page - 1}`}>Poprzednia</Link>}<span>Strona {page}</span>{hasNext && <Link className="button-quiet" href={`/konto?tab=${tab}&page=${page + 1}`}>Następna</Link>}</nav>
}

async function loadProfile(userId: string, displayName: string): Promise<{ profile: CustomerProfile; saved: boolean }> {
  const rows = await getDatabase()<CustomerProfile[]>`select first_name, last_name, phone from public.customer_profiles where user_id = ${userId}::uuid`
  if (rows[0]) return { profile: rows[0], saved: true }
  const [firstName = '', ...lastName] = displayName.trim().split(/\s+/)
  return { profile: { first_name: firstName, last_name: lastName.join(' '), phone: '' }, saved: false }
}

async function Overview({ userId }: { userId: string }) {
  const database = getDatabase()
  const [counts, recent] = await Promise.all([
    database<{ orders: number; configurations: number; favorites: number; services: number }[]>`
      select (select count(*)::int from public.orders where user_id = ${userId}::uuid) as orders,
        (select count(*)::int from public.saved_configurations where user_id = ${userId}::uuid) as configurations,
        (select count(*)::int from public.product_favorites where user_id = ${userId}::uuid) as favorites,
        (select count(*)::int from public.service_requests where user_id = ${userId}::uuid) as services
    `,
    database<{ id: string; status: string; total_cents: number; created_at: string }[]>`select id, status, total_cents, created_at from public.orders where user_id = ${userId}::uuid order by created_at desc limit 3`,
  ])
  const stats = counts[0]
  if (!stats) throw new Error('Account summary unavailable.')
  const cards = [
    { key: 'orders', label: 'Zamówienia', value: stats.orders, icon: ClipboardList },
    { key: 'configurations', label: 'Konfiguracje', value: stats.configurations, icon: Cpu },
    { key: 'favorites', label: 'Ulubione', value: stats.favorites, icon: Heart },
    { key: 'service', label: 'Zgłoszenia serwisowe', value: stats.services, icon: Wrench },
  ]
  return <><div className="account-welcome"><div><span className="section-kicker">TWOJA PRZESTRZEŃ / VOLTARISPC</span><h2>Wszystko w jednym miejscu.</h2><p>Wracaj do zamówień, ulubionych produktów i własnych zestawów.</p></div><PackageCheck size={26}/></div><div className="account-metrics">{cards.map(({ key, label, value, icon: Icon }) => <Link href={`/konto?tab=${key}`} key={key}><Icon size={18}/><span>{label}</span><b>{value}</b></Link>)}</div><section className="account-panel"><div className="account-panel-head"><div><span className="section-kicker">OSTATNIA AKTYWNOŚĆ</span><h2>Ostatnie zamówienia</h2></div><Link className="text-link" href="/konto?tab=orders">Zobacz wszystkie <ArrowRight size={14}/></Link></div>{recent.length ? <div className="order-list">{recent.map((order) => <article className="order-row" key={order.id}><div><span className="order-id">ZAMÓWIENIE / {order.id.slice(0, 8).toUpperCase()}</span><b>{orderStatusLabel(order.status)}</b><small>{new Date(order.created_at).toLocaleDateString('pl-PL')}</small></div><strong>{formatPrice(Number(order.total_cents))}</strong><Link href={`/sledzenie?order=${order.id}`} className="text-link">Śledź <ArrowRight size={13}/></Link></article>)}</div> : <div className="account-empty"><p>Nie masz jeszcze zamówień.</p><Link className="text-link" href="/komputery">Przeglądaj komputery <ArrowRight size={14}/></Link></div>}</section></>
}

type AccountOrder = {
  id: string; status: string; total_cents: number; created_at: string
  items: { id: string; name: string; quantity: number; unit_price_cents: number; slug: string | null; available: boolean }[]
}
async function Orders({ userId, page }: { userId: string; page: number }) {
  const rows = await getDatabase()<AccountOrder[]>`
    select o.id, o.status, o.total_cents, o.created_at,
      coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_snapshot, 'quantity', i.quantity,
        'unit_price_cents', i.unit_price_cents, 'slug', p.slug,
        'available', p.id is not null and p.active = true and p.deleted_at is null) order by i.created_at)
        filter (where i.id is not null), '[]'::jsonb) as items
    from public.orders o left join public.order_items i on i.order_id = o.id left join public.products p on p.id = i.product_id
    where o.user_id = ${userId}::uuid group by o.id order by o.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  return <><div className="account-stack">{rows.slice(0, pageSize).map((order) => <details className="account-item" key={order.id}><summary><span><b>Zamówienie {order.id.slice(0, 8).toUpperCase()}</b><small>{new Date(order.created_at).toLocaleDateString('pl-PL')} · {orderStatusLabel(order.status)}</small></span><strong>{formatPrice(Number(order.total_cents))}</strong></summary><div className="account-item-content"><div className="account-parts">{order.items.map((item) => <div key={item.id}><span>{item.available && item.slug ? <Link href={`/produkt/${item.slug}`}>{item.name}</Link> : item.name} × {item.quantity}</span><b>{formatPrice(Number(item.unit_price_cents) * item.quantity)}</b></div>)}</div><Link className="button-quiet" href={`/sledzenie?order=${order.id}`}>Sprawdź status <ArrowRight size={14}/></Link></div></details>)}{!rows.length && <div className="account-empty"><p>Nie masz jeszcze zamówień.</p><Link className="text-link" href="/komputery">Przeglądaj komputery <ArrowRight size={14}/></Link></div>}</div><Pagination tab="orders" page={page} hasNext={rows.length > pageSize}/></>
}

async function Configurations({ userId, page }: { userId: string; page: number }) {
  const rows = await getDatabase()<AccountConfiguration[]>`
    select s.id, s.name, s.created_at,
      coalesce((select jsonb_agg(jsonb_build_object('key', entry.key, 'category', coalesce(c.label, entry.key),
        'name', p.name, 'slug', p.slug, 'available', p.id is not null and p.active = true and p.deleted_at is null and p.stock > 0 and c.active = true) order by coalesce(c.sort_order, 9999), entry.key)
        from jsonb_each_text(s.items) entry left join public.products p on p.id::text = entry.value
        left join public.component_categories c on c.key = entry.key), '[]'::jsonb) as parts
    from public.saved_configurations s where s.user_id = ${userId}::uuid
    order by s.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  return <><AccountConfigurations configurations={rows.slice(0, pageSize)}/><Pagination tab="configurations" page={page} hasNext={rows.length > pageSize}/></>
}

type FavoriteProduct = StoreProduct & { active: boolean; deleted_at: string | null }
async function Favorites({ userId, page }: { userId: string; page: number }) {
  const rows = await getDatabase()<FavoriteProduct[]>`
    select p.id, p.name, p.slug, p.brand, p.product_type, p.description, p.image_url, p.price_cents, p.stock, p.specs, p.compatibility, p.active, p.deleted_at
    from public.product_favorites f join public.products p on p.id = f.product_id
    where f.user_id = ${userId}::uuid order by f.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  const displayed = rows.slice(0, pageSize)
  const available = displayed.filter((product) => product.active && !product.deleted_at)
  const unavailable = displayed.filter((product) => !product.active || product.deleted_at)
  return <>{!displayed.length && <div className="account-empty"><p>Nie masz jeszcze ulubionych produktów.</p><Link className="text-link" href="/komputery">Przeglądaj katalog <ArrowRight size={14}/></Link></div>}{available.length > 0 && <ProductGrid products={available}/ >}{unavailable.length > 0 && <div className="account-stack account-unavailable">{unavailable.map((product) => <div className="account-card" key={product.id}><b>{product.name}</b><span>Produkt niedostępny</span><FavoriteButton productId={product.id} productName={product.name}/></div>)}</div>}<Pagination tab="favorites" page={page} hasNext={rows.length > pageSize}/></>
}

type ServiceRequest = { id: string; service_type: string; description: string; status: string; created_at: string; updated_at: string }
const serviceStatus: Record<string, string> = { new: 'Nowe', diagnosis: 'Diagnostyka', repair: 'Naprawa', ready: 'Gotowe do odbioru', completed: 'Zakończone', cancelled: 'Anulowane' }
async function Service({ userId, page }: { userId: string; page: number }) {
  const rows = await getDatabase()<ServiceRequest[]>`select id, service_type, description, status, created_at, updated_at from public.service_requests where user_id = ${userId}::uuid order by created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}`
  return <><p className="account-note">Widzisz zgłoszenia wysłane po zalogowaniu. W sprawie wcześniejszych zgłoszeń skontaktuj się z serwisem.</p><div className="account-stack">{rows.slice(0, pageSize).map((request) => <article className="account-card" key={request.id}><div className="account-card-heading"><div><span className="section-kicker">SERWIS / {request.id.slice(0, 8).toUpperCase()}</span><h3>{request.service_type}</h3><small>{new Date(request.created_at).toLocaleDateString('pl-PL')}</small></div><span className="account-status">{serviceStatus[request.status] ?? 'Nieznany status'}</span></div><p>{request.description}</p></article>)}{!rows.length && <div className="account-empty"><p>Nie masz zgłoszeń powiązanych z kontem.</p></div>}<Link className="button-quiet account-inline-link" href="/serwis">Nowe zgłoszenie <ArrowRight size={14}/></Link></div><Pagination tab="service" page={page} hasNext={rows.length > pageSize}/></>
}

async function Reviews({ userId }: { userId: string }) {
  const database = getDatabase()
  const [reviews, products] = await Promise.all([
    database<CustomerReview[]>`select r.id, r.product_id, p.name as product_name, p.slug as product_slug, r.display_name, r.rating, r.body, r.status, r.created_at from public.product_reviews r join public.products p on p.id = r.product_id where r.user_id = ${userId}::uuid order by r.created_at desc`,
    database<ReviewProduct[]>`select distinct p.id, p.name, p.slug from public.products p join public.order_items i on i.product_id = p.id join public.orders o on o.id = i.order_id where o.user_id = ${userId}::uuid and o.paid_at is not null and o.status <> 'cancelled' and p.deleted_at is null order by p.name`,
  ])
  return <AccountReviews reviews={reviews} products={products}/>
}

async function AccountTab({ tab, userId, profile, email, page }: { tab: Tab; userId: string; profile: CustomerProfile; email: string; page: number }) {
  if (tab === 'overview') return Overview({ userId })
  if (tab === 'orders') return Orders({ userId, page })
  if (tab === 'configurations') return Configurations({ userId, page })
  if (tab === 'favorites') return Favorites({ userId, page })
  if (tab === 'service') return Service({ userId, page })
  if (tab === 'reviews') return Reviews({ userId })
  if (tab === 'profile') return <AccountProfile profile={profile} email={email}/>
  const addresses = await getDatabase()<CustomerAddress[]>`select id, label, first_name, last_name, phone, address, postal_code, city, is_default from public.customer_addresses where user_id = ${userId}::uuid order by is_default desc, created_at, id`
  return <AccountAddresses addresses={addresses} profile={profile}/>
}

export default async function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams
  const access = await getAccountAccess()
  const resetPassword = query['set-password'] === '1'
  const callbackError = query.auth === 'callback-error'
  const requestedTab = navigation.find((item) => item.key === query.tab)?.key
  const nextPath = typeof query.next === 'string' && query.next.startsWith('/') && !query.next.startsWith('//') && !query.next.includes('\\') ? query.next : requestedTab ? `/konto?tab=${requestedTab}` : '/konto'

  if (access.state === 'unauthenticated') return <div className="account-page inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Konto</div><div className="auth-layout"><div className="auth-aside"><span className="section-kicker">VOLTARISPC / TWOJE KONTO</span><h2>Twoje zestawy.<br/><span>Twoje zamówienia.</span></h2><p>Zapisuj konfiguracje, wracaj do historii zakupów i miej najważniejsze informacje w jednym miejscu.</p><div className="auth-aside-line"><UserRound size={18}/><span>Logowanie przez Supabase Auth</span></div></div><AuthPanel nextPath={nextPath} initialMessage={callbackError ? 'Link nie zadziałał lub wygasł. Spróbuj ponownie.' : ''}/></div></div>
  if (access.state !== 'authorized') return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się zweryfikować konta. Spróbuj ponownie później.</div></div>
  if (resetPassword) return <div className="account-page inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Nowe hasło</div><div className="auth-layout"><div className="auth-aside"><span className="section-kicker">VOLTARISPC / BEZPIECZEŃSTWO</span><h2>Odzyskaj<br/><span>dostęp.</span></h2><p>Link z wiadomości został potwierdzony. Ustaw nowe hasło, aby wrócić do konta.</p></div><AuthPanel nextPath="/konto" initialMode="new-password"/></div></div>

  const tab = requestedTab ?? 'overview'
  const parsedPage = typeof query.page === 'string' ? Number(query.page) : 1
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 10000 ? parsedPage : 1
  const displayName = typeof access.user.user_metadata?.display_name === 'string' ? access.user.user_metadata.display_name : ''
  let profile: CustomerProfile
  let savedProfile = false
  let content
  try {
    const loaded = await loadProfile(access.user.id, displayName)
    profile = loaded.profile
    savedProfile = loaded.saved
    content = await AccountTab({ tab, userId: access.user.id, profile, email: access.user.email ?? '', page })
  } catch (error) {
    console.error(`[VoltarisPC] Account ${tab} lookup failed.`, error instanceof Error ? error.message : 'Unknown database error.')
    profile = { first_name: '', last_name: '', phone: '' }
    content = <div className="config-notice" role="alert">Nie udało się pobrać danych konta. Sprawdź połączenie z bazą oraz migrację konta klienta.</div>
  }
  const current = navigation.find((item) => item.key === tab)!
  return <div className="account-page inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Konto</div><div className="account-heading"><div><span className="section-kicker">VOLTARISPC / STREFA KLIENTA</span><h1>Witaj, {profile.first_name || (!savedProfile && displayName) || 'kliencie'}<span>.</span></h1><p>{access.user.email}</p></div><SignOutButton/></div><div className="account-workspace"><nav className="account-nav" aria-label="Nawigacja konta"><span className="account-nav-title">TWOJE KONTO</span>{navigation.map(({ key, label, icon: Icon }) => <Link href={`/konto?tab=${key}`} className={tab === key ? 'active' : ''} aria-current={tab === key ? 'page' : undefined} key={key}><Icon size={16}/>{label}</Link>)}</nav><div className="account-content"><div className="account-content-heading"><div><span className="section-kicker">MOJE KONTO / {current.label.toUpperCase()}</span><h2>{current.label}</h2></div></div>{content}</div></div></div>
}
