import Link from 'next/link'
import type { Metadata } from 'next'
import { BarChart3, Boxes, ChartNoAxesCombined, CircleDollarSign, ClipboardList, Cpu, FileText, Gauge, LayoutDashboard, LockKeyhole, Mail, MessageSquareText, PackageCheck, Settings, ShieldCheck, SlidersHorizontal, UsersRound, Wrench } from 'lucide-react'
import { AdminConfigurator } from '@/components/admin-configurator'
import { AdminInventory } from '@/components/admin-inventory'
import { AdminOrders, type AdminOrderItem, type AdminOrderRow } from '@/components/admin-orders'
import { AdminProductForm } from '@/components/admin-product-form'
import { AdminContacts, AdminQuotes, AdminServices } from '@/components/admin-requests'
import { AdminSettings } from '@/components/admin-settings'
import { AdminReviews } from '@/components/admin-reviews'
import { AdminOptimizations } from '@/components/admin-optimizations'
import { AdminOptimizationNotifications } from '@/components/admin-optimization-notifications'
import { getAdminAccess } from '@/lib/admin-access'
import type { AdminContact, AdminProduct, AdminQuotation, AdminService, Manufacturer } from '@/lib/admin-types'
import type { AdminReview } from '@/lib/account-types'
import type { ComponentCategory, IncompatiblePair } from '@/lib/configurator'
import { getDatabase } from '@/lib/postgres'
import { formatPrice } from '@/lib/product-presentation'
import { getStoreSettings } from '@/lib/store-settings'

export const metadata: Metadata = { title: 'Panel administratora — VoltarisPC', description: 'Bezpieczne zarządzanie sklepem VoltarisPC.' }
export const dynamic = 'force-dynamic'

const navigation = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'products', label: 'Produkty', icon: Boxes },
  { key: 'components', label: 'Podzespoły', icon: Cpu },
  { key: 'configurator', label: 'Konfigurator', icon: SlidersHorizontal },
  { key: 'orders', label: 'Zamówienia', icon: ClipboardList },
  { key: 'service', label: 'Serwis', icon: Wrench },
  { key: 'optimizations', label: 'Optymalizacje', icon: Gauge },
  { key: 'quotes', label: 'Wyceny', icon: FileText },
  { key: 'reviews', label: 'Opinie', icon: MessageSquareText },
  { key: 'customers', label: 'Klienci', icon: UsersRound },
  { key: 'messages', label: 'Wiadomości', icon: Mail },
  { key: 'settings', label: 'Ustawienia', icon: Settings },
] as const
type Tab = typeof navigation[number]['key']
type SearchParams = Promise<Record<string, string | string[] | undefined>>
const pageSize = 30

function AccessMessage({ title, body, login = false, nextPath = '/admin' }: { title: string; body: string; login?: boolean; nextPath?: string }) {
  return <div className="admin-locked"><span className="admin-lock-icon"><LockKeyhole size={24}/></span><span className="section-kicker">VOLTARISPC / ADMIN</span><h1>{title}</h1><p>{body}</p>{login && <Link className="button-primary" href={`/konto?next=${encodeURIComponent(nextPath)}`}>Zaloguj się <ShieldCheck size={15}/></Link>}<Link className="admin-back-link" href="/">Wróć do sklepu</Link></div>
}

function SectionHeading({ kicker, title, description }: { kicker: string; title: string; description: string }) {
  return <div className="admin-section-heading"><div><span className="section-kicker">{kicker}</span><h2>{title}</h2></div><p>{description}</p></div>
}

function Pagination({ tab, page, hasNext, archived = false }: { tab: Tab; page: number; hasNext: boolean; archived?: boolean }) {
  if (page === 1 && !hasNext) return null
  const suffix = archived ? '&archived=1' : ''
  return <nav className="admin-pagination" aria-label="Strony wyników">{page > 1 && <Link className="button-quiet" href={`/admin?tab=${tab}&page=${page - 1}${suffix}`}>Poprzednia</Link>}<span>Strona {page}</span>{hasNext && <Link className="button-quiet" href={`/admin?tab=${tab}&page=${page + 1}${suffix}`}>Następna</Link>}</nav>
}

async function loadProducts(component?: boolean): Promise<AdminProduct[]> {
  const database = getDatabase()
  const rows = component === undefined
    ? await database<AdminProduct[]>`select id, name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility, active, updated_at::text as version from public.products where deleted_at is null order by active desc, name`
    : await database<AdminProduct[]>`select id, name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility, active, updated_at::text as version from public.products where deleted_at is null and (product_type = 'component') = ${component} order by active desc, name`
  return rows.map((row) => ({ ...row, price_cents: Number(row.price_cents), stock: Number(row.stock), specs: row.specs ?? {}, compatibility: row.compatibility ?? {} }))
}

async function loadConfiguratorData() {
  const database = getDatabase()
  const [categories, manufacturers] = await Promise.all([
    database<ComponentCategory[]>`select key, label, short_label, active, sort_order from public.component_categories order by sort_order, label`,
    database<Manufacturer[]>`select id, name from public.component_manufacturers order by name`,
  ])
  return { categories, manufacturers }
}

async function Dashboard() {
  const database = getDatabase()
  const [metrics, monthly, popular, recent] = await Promise.all([
    database<{ revenue: string; order_count: number; customer_count: number; sold_count: string; new_requests: number }[]>`
      select
        coalesce((select sum(total_cents) from public.orders where paid_at is not null), 0)::text as revenue,
        (select count(*)::int from public.orders) as order_count,
        (select count(*)::int from auth.users u left join public.profiles p on p.id = u.id
          where coalesce(p.role, 'customer') <> 'admin' and coalesce(u.raw_app_meta_data->>'role', '') <> 'admin') as customer_count,
        coalesce((select sum(i.quantity) from public.order_items i join public.orders o on o.id = i.order_id where o.paid_at is not null), 0)::text as sold_count,
        ((select count(*) from public.service_requests where status = 'new') +
         (select count(*) from public.quotations where status = 'new') +
         (select count(*) from public.contact_messages where status = 'new') +
         (select count(*) from public.product_reviews where status = 'pending'))::int as new_requests
    `,
    database<{ month: string; revenue: string; orders: number }[]>`
      select to_char(months.month, 'YYYY-MM') as month, coalesce(sum(o.total_cents), 0)::text as revenue, count(o.id)::int as orders
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') as months(month)
      left join public.orders o on o.paid_at >= months.month and o.paid_at < months.month + interval '1 month'
      group by months.month order by months.month
    `,
    database<{ name: string; quantity: number; revenue: string }[]>`
      select i.name_snapshot as name, sum(i.quantity)::int as quantity, sum(i.unit_price_cents::bigint * i.quantity)::text as revenue
      from public.order_items i join public.orders o on o.id = i.order_id left join public.products p on p.id = i.product_id
      where o.paid_at is not null and coalesce(i.specs_snapshot->>'_productType', p.product_type) = 'pc'
      group by i.product_id, i.name_snapshot order by quantity desc, i.name_snapshot limit 5
    `,
    database<{ id: string; kind: string; name: string; created_at: string }[]>`
      select id, kind, name, created_at from (
        select id, 'service'::text as kind, customer_name as name, created_at from public.service_requests where status = 'new'
        union all select id, 'quotes'::text, customer_name, created_at from public.quotations where status = 'new'
        union all select id, 'messages'::text, name, created_at from public.contact_messages where status = 'new'
        union all select id, 'reviews'::text, display_name, created_at from public.product_reviews where status = 'pending'
      ) requests order by created_at desc limit 6
    `,
  ])
  const stats = metrics[0]
  if (!stats) throw new Error('Dashboard metrics are unavailable.')
  let optimizationCount = 0
  let optimizationUnavailable = false
  let optimizationRecent: { id: string; kind: string; name: string; created_at: string }[] = []
  try {
    const [count, rows] = await Promise.all([
      database<{ count: number }[]>`select count(*)::int as count from public.optimization_requests where status = 'new'`,
      database<{ id: string; kind: string; name: string; created_at: string }[]>`select id, 'optimizations'::text as kind, client_name as name, created_at from public.optimization_requests where status = 'new' order by created_at desc limit 6`,
    ])
    if (!count[0]) throw new Error('Optimization count is unavailable.')
    optimizationCount = Number(count[0].count)
    optimizationRecent = rows
  } catch (error) {
    console.error('[VoltarisPC] Dashboard optimization lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    optimizationUnavailable = true
  }
  const allRecent = [...recent, ...optimizationRecent].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6)
  const maxRevenue = Math.max(1, ...monthly.map((month) => Number(month.revenue)))
  const cards = [
    { label: 'Przychód brutto', value: formatPrice(Number(stats.revenue)), icon: CircleDollarSign, note: 'Potwierdzone płatności' },
    { label: 'Zamówienia', value: String(stats.order_count), icon: ClipboardList, note: 'W tym zarchiwizowane' },
    { label: 'Klienci', value: String(stats.customer_count), icon: UsersRound, note: 'Konta klientów' },
    { label: 'Sprzedane produkty', value: String(stats.sold_count), icon: PackageCheck, note: 'Sztuki w opłaconych zamówieniach' },
  ]
  return <>
    <div className="admin-welcome"><div><span className="section-kicker">PRZEGLĄD SKLEPU / NA ŻYWO</span><h2>Wszystko pod kontrolą.</h2><p>Najważniejsze dane Twojego sklepu w jednym miejscu.</p></div><span><ChartNoAxesCombined size={17}/> PANEL OPERACYJNY</span></div>
    <div className="admin-metrics">{cards.map(({ label, value, icon: Icon, note }) => <article key={label}><div className="admin-metric-top"><span>{label}</span><Icon size={18}/></div><b>{value}</b><small>{note}</small></article>)}</div>
    <div className="admin-dashboard-grid">
      <section className="admin-dashboard-card admin-sales-card"><div className="admin-card-heading"><div><span className="section-kicker">OSTATNIE 6 MIESIĘCY</span><h3>Statystyki sprzedaży</h3></div><BarChart3 size={18}/></div><div className="admin-sales-chart">{monthly.map((month) => <div className="admin-sales-month" key={month.month}><span>{formatPrice(Number(month.revenue))}</span><div className="admin-sales-track"><div style={{ height: `${Number(month.revenue) > 0 ? Math.max(4, Number(month.revenue) / maxRevenue * 100) : 0}%` }}/></div><b>{month.month}</b><small>{month.orders} zam.</small></div>)}</div><p className="admin-card-note">Przychód brutto z potwierdzonych płatności, razem z dostawą; zwroty nie są uwzględniane. Daty starszych płatności mogą być przybliżone.</p></section>
      <section className="admin-dashboard-card"><div className="admin-card-heading"><div><span className="section-kicker">KATALOG / TOP 5</span><h3>Najpopularniejsze komputery</h3></div><Cpu size={18}/></div>{popular.length ? <div className="admin-ranked-list">{popular.map((item, index) => <div key={`${item.name}-${index}`}><span>{String(index + 1).padStart(2, '0')}</span><div><b>{item.name}</b><small>{item.quantity} szt. · {formatPrice(Number(item.revenue))}</small></div></div>)}</div> : <p className="admin-card-note">Brak opłaconych zamówień komputerów.</p>}</section>
      <section className="admin-dashboard-card admin-recent-card"><div className="admin-card-heading"><div><span className="section-kicker">SKRZYNKA / {Number(stats.new_requests) + optimizationCount} NOWYCH</span><h3>Nowe zgłoszenia</h3></div><Mail size={18}/></div>{optimizationUnavailable && <p className="admin-opt-error" role="alert">Nie udało się pobrać zgłoszeń optymalizacji; licznik ich nie uwzględnia.</p>}{allRecent.length ? <div className="admin-recent-list">{allRecent.map((item) => <Link href={item.kind === 'optimizations' ? '/admin/optymalizacje' : `/admin?tab=${item.kind}`} key={`${item.kind}-${item.id}`}><span>{item.kind === 'service' ? 'SERWIS' : item.kind === 'quotes' ? 'WYCENA' : item.kind === 'reviews' ? 'OPINIA' : item.kind === 'optimizations' ? 'OPTYMALIZACJA' : 'WIADOMOŚĆ'}</span><b>{item.name}</b><time>{new Date(item.created_at).toLocaleDateString('pl-PL')}</time></Link>)}</div> : <p className="admin-card-note">Brak nowych zgłoszeń.</p>}</section>
    </div>
  </>
}

async function Catalog({ component }: { component: boolean }) {
  const [products, options] = await Promise.all([loadProducts(component), component ? loadConfiguratorData() : Promise.resolve({ categories: [], manufacturers: [] })])
  return <><section className="admin-content-section"><SectionHeading kicker={component ? 'KATALOG / PODZESPOŁY' : 'KATALOG / PRODUKTY'} title={component ? 'Dodaj podzespół' : 'Dodaj produkt'} description={component ? 'Procesory, grafiki, płyty, RAM, dyski, chłodzenia, obudowy i zasilacze. Zgodność uzupełnij w formularzu.' : 'Dodaj komputer, monitor lub akcesorium wraz z ceną, zdjęciem i stanem.'}/><AdminProductForm component={component} categories={options.categories} manufacturers={options.manufacturers}/></section><section className="admin-content-section"><SectionHeading kicker={`KATALOG / ${products.length} POZYCJI`} title={component ? 'Wszystkie podzespoły' : 'Wszystkie produkty'} description="Rozwiń pozycję, aby edytować dane, stan, cenę lub zdjęcie. Usunięcie zachowuje historię zamówień."/><AdminInventory products={products} component={component} categories={options.categories} manufacturers={options.manufacturers}/></section></>
}

async function ConfiguratorAdmin() {
  const database = getDatabase()
  const [options, products, rules] = await Promise.all([
    loadConfiguratorData(), loadProducts(true),
    database<IncompatiblePair[]>`select product_a, product_b from public.component_incompatibilities order by product_a, product_b`,
  ])
  return <AdminConfigurator {...options} products={products} rules={rules}/>
}

type OrderRecord = {
  id: string; status: string; currency: string; total_cents: number; created_at: string; paid_at: string | null
  customer_snapshot: Record<string, unknown> | null; stripe_checkout_session_id: string | null; items: AdminOrderItem[]
}
const customerValue = (customer: Record<string, unknown>, key: string) => typeof customer[key] === 'string' ? String(customer[key]) : ''

async function Orders({ page, archived }: { page: number; archived: boolean }) {
  const rows = await getDatabase()<OrderRecord[]>`
    select o.id, o.status, o.currency, o.total_cents, o.created_at, o.paid_at, o.customer_snapshot, o.stripe_checkout_session_id,
      coalesce(jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents, 'configuration_id', i.configuration_id, 'specs', i.specs_snapshot) order by i.created_at) filter (where i.id is not null), '[]'::jsonb) as items
    from public.orders o left join public.order_items i on i.order_id = o.id where (o.archived_at is not null) = ${archived}
    group by o.id order by o.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  const orders: AdminOrderRow[] = rows.slice(0, pageSize).map((row) => {
    const customer = row.customer_snapshot ?? {}
    return {
      ...row, total_cents: Number(row.total_cents), items: Array.isArray(row.items) ? row.items : [],
      customer_name: [customerValue(customer, 'firstName'), customerValue(customer, 'lastName')].filter(Boolean).join(' '),
      customer_email: customerValue(customer, 'email') || '—', customer_phone: customerValue(customer, 'phone'),
      customer_address: [customerValue(customer, 'address'), [customerValue(customer, 'postalCode'), customerValue(customer, 'city')].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      delivery_cost_cents: Number.isSafeInteger(customer.deliveryCostCents) && Number(customer.deliveryCostCents) >= 0 ? Number(customer.deliveryCostCents) : 0,
    }
  })
  return <><SectionHeading kicker="SPRZEDAŻ / OBSŁUGA" title="Zamówienia" description="Dane dostawy, produkty i konfiguracje. Płatność potwierdza wyłącznie Stripe."/><nav className="admin-order-filter" aria-label="Widok zamówień"><Link className={!archived ? 'active' : ''} href="/admin?tab=orders">Bieżące</Link><Link className={archived ? 'active' : ''} href="/admin?tab=orders&archived=1">Archiwum</Link></nav><AdminOrders orders={orders} archived={archived}/><Pagination tab="orders" page={page} hasNext={rows.length > pageSize} archived={archived}/></>
}

async function Service({ page }: { page: number }) {
  const rows = await getDatabase()<AdminService[]>`
    select s.id, s.customer_name, s.email, s.phone, s.service_type, s.description, s.status, s.admin_notes, s.created_at,
      coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'status', h.status, 'notes', h.notes, 'created_at', h.created_at) order by h.created_at desc) from public.service_history h where h.request_id = s.id), '[]'::jsonb) as history,
      coalesce((select jsonb_agg(jsonb_build_object('id', previous.id, 'service_type', previous.service_type, 'status', previous.status, 'created_at', previous.created_at) order by previous.created_at desc) from public.service_requests previous where lower(previous.email) = lower(s.email) and previous.id <> s.id and previous.created_at <= s.created_at), '[]'::jsonb) as customer_history
    from public.service_requests s order by s.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  return <><SectionHeading kicker="OBSŁUGA / SERWIS" title="Zgłoszenia serwisowe" description="Aktualizuj status, prowadź notatki i sprawdzaj historię klienta."/><AdminServices requests={rows.slice(0, pageSize)}/><Pagination tab="service" page={page} hasNext={rows.length > pageSize}/></>
}

async function Quotes({ page }: { page: number }) {
  const database = getDatabase()
  const [rows, products] = await Promise.all([
    database<AdminQuotation[]>`select id, customer_name, email, phone, budget_cents, purpose, preferences, status, admin_notes, configuration, created_at from public.quotations order by created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}`,
    loadProducts(),
  ])
  const quotations = rows.slice(0, pageSize).map((row) => ({ ...row, preferences: row.preferences ?? {}, configuration: Array.isArray(row.configuration) ? row.configuration : [] }))
  return <><SectionHeading kicker="OBSŁUGA / WYCENY" title="Wyceny indywidualne" description="Budżet, preferencje i przygotowana konfiguracja w jednym miejscu. Kontakt otwiera program pocztowy."/><AdminQuotes quotations={quotations} products={products}/><Pagination tab="quotes" page={page} hasNext={rows.length > pageSize}/></>
}

type CustomerRow = {
  id: string; email: string | null; created_at: string; display_name: string | null
  customer: Record<string, unknown> | null
  account_profile: { first_name: string; last_name: string; phone: string } | null
  orders: { id: string; status: string; total_cents: number; created_at: string; paid_at: string | null }[]
}
async function Customers({ page }: { page: number }) {
  const rows = await getDatabase()<CustomerRow[]>`
    select u.id, u.email, u.created_at, u.raw_user_meta_data->>'display_name' as display_name,
      case when cp.user_id is not null then jsonb_build_object('first_name', cp.first_name, 'last_name', cp.last_name, 'phone', cp.phone) else null end as account_profile,
      (select o.customer_snapshot from public.orders o where o.user_id = u.id order by o.created_at desc limit 1) as customer,
      coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'total_cents', o.total_cents, 'created_at', o.created_at, 'paid_at', o.paid_at) order by o.created_at desc) from public.orders o where o.user_id = u.id), '[]'::jsonb) as orders
    from auth.users u left join public.profiles p on p.id = u.id left join public.customer_profiles cp on cp.user_id = u.id
    where coalesce(p.role, 'customer') <> 'admin' and coalesce(u.raw_app_meta_data->>'role', '') <> 'admin'
    order by u.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  return <><SectionHeading kicker="KONTA / KLIENCI" title="Lista klientów" description="Konta klientów, ostatnie dane kontaktowe i historia wszystkich zamówień, również zarchiwizowanych."/><div className="admin-record-list">{rows.slice(0, pageSize).map((row) => {
    const customer = row.customer ?? {}
    const name = row.account_profile
      ? [row.account_profile.first_name, row.account_profile.last_name].filter(Boolean).join(' ') || 'Klient'
      : [customerValue(customer, 'firstName'), customerValue(customer, 'lastName')].filter(Boolean).join(' ') || row.display_name || 'Klient'
    const phone = row.account_profile ? row.account_profile.phone : customerValue(customer, 'phone')
    return <details className="admin-customer" key={row.id}><summary><span><b>{name}</b><small>{row.email ?? 'Brak e-maila'}{phone ? ` · ${phone}` : ''}</small></span><span>{row.orders.length} zamówień</span></summary><div className="admin-customer-content"><p>{[customerValue(customer, 'address'), customerValue(customer, 'postalCode'), customerValue(customer, 'city')].filter(Boolean).join(', ') || 'Brak danych adresowych.'}</p>{row.orders.length ? row.orders.map((order) => <div className="admin-customer-order" key={order.id}><span>{order.id.slice(0, 8).toUpperCase()} · {new Date(order.created_at).toLocaleDateString('pl-PL')}</span><span>{order.status} · {order.paid_at ? 'płatność potwierdzona' : 'brak potwierdzenia'}</span><b>{formatPrice(Number(order.total_cents))}</b></div>) : <p>Brak historii zakupów.</p>}</div></details>
  })}{!rows.length && <div className="admin-empty">Brak kont klientów.</div>}</div><Pagination tab="customers" page={page} hasNext={rows.length > pageSize}/></>
}

async function Messages({ page }: { page: number }) {
  const rows = await getDatabase()<AdminContact[]>`select id, name, email, message, status, created_at from public.contact_messages order by created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}`
  return <><SectionHeading kicker="OBSŁUGA / KONTAKT" title="Wiadomości" description="Odpowiedz klientowi w programie pocztowym i oznacz status wiadomości."/><AdminContacts messages={rows.slice(0, pageSize)}/><Pagination tab="messages" page={page} hasNext={rows.length > pageSize}/></>
}

async function Reviews({ page }: { page: number }) {
  const rows = await getDatabase()<AdminReview[]>`
    select r.id, r.product_id, p.name as product_name, p.slug as product_slug,
      r.display_name, r.rating, r.body, r.status, r.created_at, r.updated_at::text as version
    from public.product_reviews r join public.products p on p.id = r.product_id
    order by (r.status = 'pending') desc, r.created_at desc limit ${pageSize + 1} offset ${(page - 1) * pageSize}
  `
  return <><SectionHeading kicker="OBSŁUGA / MODERACJA" title="Opinie klientów" description="Publikować można tylko opinie dotyczące potwierdzonych, nieanulowanych zakupów."/><AdminReviews reviews={rows.slice(0, pageSize)}/><Pagination tab="reviews" page={page} hasNext={rows.length > pageSize}/></>
}

async function TabContent({ tab, page, archived }: { tab: Tab; page: number; archived: boolean }) {
  if (tab === 'dashboard') return Dashboard()
  if (tab === 'products') return Catalog({ component: false })
  if (tab === 'components') return Catalog({ component: true })
  if (tab === 'configurator') return ConfiguratorAdmin()
  if (tab === 'orders') return Orders({ page, archived })
  if (tab === 'service') return Service({ page })
  if (tab === 'optimizations') return <AdminOptimizations/>
  if (tab === 'quotes') return Quotes({ page })
  if (tab === 'reviews') return Reviews({ page })
  if (tab === 'customers') return Customers({ page })
  if (tab === 'messages') return Messages({ page })
  return <><SectionHeading kicker="SKLEP / KONFIGURACJA" title="Ustawienia sklepu" description="Zmiany treści, kosztu dostawy i dostępności płatności są publikowane w sklepie."/><AdminSettings settings={await getStoreSettings()}/></>
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams
  const tab = navigation.find((item) => item.key === query.tab)?.key ?? 'dashboard'
  const access = await getAdminAccess()
  if (access.state === 'unauthenticated') return <div className="inner-page admin-page"><AccessMessage title="Zaloguj się do panelu." body="Panel administracyjny jest dostępny wyłącznie dla upoważnionych kont." login nextPath={tab === 'optimizations' ? '/admin/optymalizacje' : '/admin'}/></div>
  if (access.state === 'forbidden') return <div className="inner-page admin-page"><AccessMessage title="Brak uprawnień administratora." body="To konto nie ma przypisanej roli administratora. Dostęp jest domyślnie zablokowany."/></div>
  if (access.state !== 'authorized') return <div className="inner-page admin-page"><AccessMessage title="Panel chwilowo niedostępny." body="Nie udało się zweryfikować dostępu. Żadne dane administracyjne nie zostały wczytane."/></div>
  const parsedPage = typeof query.page === 'string' ? Number(query.page) : 1
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 10000 ? parsedPage : 1
  const current = navigation.find((item) => item.key === tab)!
  let content
  try {
    content = await TabContent({ tab, page, archived: query.archived === '1' })
  } catch (error) {
    console.error(`[VoltarisPC] Admin ${tab} query failed.`, error instanceof Error ? error.message : 'Unknown database error.')
    content = <div className="config-notice" role="alert">Nie udało się pobrać danych tego modułu. Sprawdź połączenie z bazą oraz uruchomienie skryptu supabase/admin-panel.sql.</div>
  }
  return <div className="inner-page admin-page">
    <div className="breadcrumb"><Link href="/">Sklep</Link><span>/</span>Panel administratora</div>
    <div className="admin-heading"><div><span className="section-kicker">VOLTARISPC / CENTRUM ZARZĄDZANIA</span><h1>Panel administratora<span>.</span></h1><p>Katalog, sprzedaż i obsługa klientów w jednym miejscu.</p></div><span className="admin-verified"><ShieldCheck size={15}/> DOSTĘP ADMINISTRATORA</span></div>
    <div className="admin-workspace"><nav className="admin-nav" aria-label="Nawigacja panelu"><div className="admin-nav-head"><span>V / CONTROL</span><small>MENU ZARZĄDZANIA</small></div>{navigation.map(({ key, label, icon: Icon }) => <Link className={`admin-nav-link${tab === key ? ' active' : ''}`} href={key === 'optimizations' ? '/admin/optymalizacje' : `/admin?tab=${key}`} key={key} aria-current={tab === key ? 'page' : undefined}><Icon size={16}/><span>{label}</span></Link>)}<div className="admin-nav-foot"><ShieldCheck size={15}/><span>Dostęp chroniony rolą administratora</span></div></nav>
      <div className="admin-workspace-content"><div className="admin-content-top"><div><span className="section-kicker">PANEL / {current.label.toUpperCase()}</span><h2>{current.label}</h2></div><AdminOptimizationNotifications/></div>{content}</div>
    </div>
  </div>
}
