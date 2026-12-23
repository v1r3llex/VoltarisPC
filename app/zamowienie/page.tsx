import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { CheckoutForm } from '@/components/checkout-form'
import { createClient } from '@/lib/supabase/server'
import { getStoreSettings } from '@/lib/store-settings'
import { getDatabase } from '@/lib/postgres'
import type { CustomerAddress, CustomerProfile } from '@/lib/account-types'

export const metadata: Metadata = { title: 'Zamówienie — VoltarisPC', description: 'Dane dostawy i bezpieczna płatność Stripe.' }

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const query = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return <div className="inner-page info-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span><Link href="/koszyk">Koszyk</Link><span>/</span>Zamówienie</div><section className="info-hero"><div className="section-kicker">VOLTARISPC / CHECKOUT</div><h1>Zaloguj się, aby kontynuować.</h1><p>Utworzymy zamówienie na Twoim koncie, żeby można było sprawdzić jego status.</p><Link className="button-primary" href={`/konto?next=${encodeURIComponent('/zamowienie')}`}>Przejdź do logowania <ArrowRight size={16}/></Link></section></div>
  }
  if (!user.email_confirmed_at || !user.email) {
    return <div className="inner-page info-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Zamówienie</div><section className="info-hero"><div className="section-kicker">VOLTARISPC / WERYFIKACJA KONTA</div><h1>Potwierdź swój e-mail.</h1><p>Przed złożeniem zamówienia potwierdź adres e-mail przypisany do konta.</p><Link className="button-primary" href="/konto">Wróć do konta <ArrowRight size={16}/></Link></section></div>
  }
  const displayName = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : ''
  let addresses: CustomerAddress[] = []
  let profile: CustomerProfile | null = null
  let addressError = false
  try {
    const database = getDatabase()
    const [addressRows, profileRows] = await Promise.all([
      database<CustomerAddress[]>`select id, label, first_name, last_name, phone, address, postal_code, city, is_default from public.customer_addresses where user_id = ${user.id}::uuid order by is_default desc, created_at, id`,
      database<CustomerProfile[]>`select first_name, last_name, phone from public.customer_profiles where user_id = ${user.id}::uuid`,
    ])
    addresses = addressRows
    profile = profileRows[0] ?? null
  } catch (error) {
    console.error('[VoltarisPC] Checkout address lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    addressError = true
  }
  let settings
  try {
    settings = await getStoreSettings()
  } catch (error) {
    console.error('[VoltarisPC] Checkout settings unavailable.', error instanceof Error ? error.message : 'Unknown settings error.')
    return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się pobrać kosztu dostawy. Spróbuj ponownie później.</div></div>
  }
  const paymentReady = Boolean(settings.stripe_enabled && process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && (process.env.NEXT_PUBLIC_SITE_URL || process.env.NODE_ENV === 'development'))
  return <div className="inner-page checkout-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span><Link href="/koszyk">Koszyk</Link><span>/</span>Zamówienie</div><div className="catalog-heading"><div className="section-kicker">VOLTARISPC / BEZPIECZNY CHECKOUT</div><h1>Jeszcze kilka szczegółów.</h1><p>Wymagamy potwierdzonego konta. Cena i stan magazynowy są weryfikowane ponownie przed płatnością.</p></div><div className="checkout-security"><LockKeyhole size={16}/><span>Zalogowano jako {user.email}. Zamówienia są przypisane do Twojego konta.</span></div><CheckoutForm email={user.email} displayName={displayName} paymentReady={paymentReady} paymentCancelled={query.cancelled === '1'} deliveryCost={settings.delivery_cost_cents} addresses={addresses} profile={profile} addressError={addressError}/></div>
}
