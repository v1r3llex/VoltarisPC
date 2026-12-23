'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CreditCard, LockKeyhole, PackageCheck } from 'lucide-react'
import { useCart } from '@/components/storefront'
import { formatPrice } from '@/lib/product-presentation'
import { checkoutFingerprint } from '@/lib/checkout-order'
import type { CustomerAddress, CustomerProfile } from '@/lib/account-types'

export function CheckoutForm({ email, displayName, paymentReady, paymentCancelled, deliveryCost, addresses, profile, addressError }: { email: string; displayName: string; paymentReady: boolean; paymentCancelled: boolean; deliveryCost: number; addresses: CustomerAddress[]; profile: CustomerProfile | null; addressError: boolean }) {
  const { lines, ready, total } = useCart()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKey = useRef<{ fingerprint: string; key: string } | null>(null)
  const nameParts = displayName.trim().split(/\s+/)
  const defaultAddress = addresses.find((address) => address.is_default)
  const [selectedAddress, setSelectedAddress] = useState(defaultAddress?.id ?? '')
  const [fields, setFields] = useState({
    firstName: defaultAddress?.first_name ?? profile?.first_name ?? nameParts[0] ?? '',
    lastName: defaultAddress?.last_name ?? profile?.last_name ?? nameParts.slice(1).join(' '),
    phone: defaultAddress?.phone ?? profile?.phone ?? '',
    address: defaultAddress?.address ?? '',
    postalCode: defaultAddress?.postal_code ?? '',
    city: defaultAddress?.city ?? '',
  })

  const chooseAddress = (id: string) => {
    setSelectedAddress(id)
    const address = addresses.find((item) => item.id === id)
    if (address) setFields({ firstName: address.first_name, lastName: address.last_name, phone: address.phone, address: address.address, postalCode: address.postal_code, city: address.city })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    setBusy(true)
    setError('')
    const values = new FormData(formElement)
    try {
      if (!globalThis.crypto?.subtle || typeof globalThis.crypto.randomUUID !== 'function') {
        setError('Zamówienie wymaga bezpiecznego połączenia HTTPS i aktualnej przeglądarki.')
        return
      }
      const customer = {
        firstName: String(values.get('firstName') ?? '').trim(), lastName: String(values.get('lastName') ?? '').trim(), email,
        phone: String(values.get('phone') ?? '').trim(), address: String(values.get('address') ?? '').trim(),
        postalCode: String(values.get('postalCode') ?? '').trim(), city: String(values.get('city') ?? '').trim(),
      }
      const salt = sessionStorage.getItem('voltaris-checkout-salt') ?? crypto.randomUUID()
      sessionStorage.setItem('voltaris-checkout-salt', salt)
      const fingerprint = await checkoutFingerprint(lines.map(({ product, quantity, configurationId }) => ({ productId: product.id, quantity, configurationId: configurationId ?? null })), customer, deliveryCost, salt)
      const stored = sessionStorage.getItem('voltaris-checkout-request')
      if (idempotencyKey.current?.fingerprint !== fingerprint) idempotencyKey.current = null
      if (!idempotencyKey.current) {
        try {
          const parsed: unknown = stored ? JSON.parse(stored) : null
          if (parsed && typeof parsed === 'object' && 'fingerprint' in parsed && parsed.fingerprint === fingerprint && 'key' in parsed && typeof parsed.key === 'string') {
            idempotencyKey.current = { fingerprint, key: parsed.key }
          }
        } catch {
          sessionStorage.removeItem('voltaris-checkout-request')
        }
      }
      if (!idempotencyKey.current) {
        idempotencyKey.current = { fingerprint, key: crypto.randomUUID() }
        sessionStorage.setItem('voltaris-checkout-request', JSON.stringify(idempotencyKey.current))
      }
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idempotencyKey.current.key,
          items: lines.map(({ product, quantity, configurationId }) => ({ productId: product.id, quantity, ...(configurationId ? { configurationId } : {}) })),
          customer: {
            firstName: customer.firstName,
            lastName: customer.lastName,
            phone: customer.phone,
            address: customer.address,
            postalCode: customer.postalCode,
            city: customer.city,
            acceptOnlinePayment: values.get('onlinePayment') === 'on',
          },
        }),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
          ? result.error
          : 'Nie udało się rozpocząć płatności.'
        if (result && typeof result === 'object' && 'code' in result && ['order_cancelled', 'checkout_expired', 'order_details_changed'].includes(String(result.code))) {
          idempotencyKey.current = null
          sessionStorage.removeItem('voltaris-checkout-request')
        }
        setError(message)
        return
      }
      if (!result || typeof result !== 'object' || !('checkoutUrl' in result) || typeof result.checkoutUrl !== 'string') {
        throw new Error('Stripe nie zwrócił adresu płatności. Odśwież stronę i spróbuj ponownie.')
      }
      window.location.assign(result.checkoutUrl)
    } catch {
      setError('Nie udało się połączyć z płatnością. Koszyk zachowaliśmy — spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  if (!ready) return <div className="checkout-loading" aria-busy="true">Przygotowujemy koszyk…</div>
  if (!lines.length) return <div className="empty-cart"><PackageCheck size={28}/><h2>Nie ma produktów do zamówienia</h2><p>Przejdź do katalogu komputerów, aby wybrać produkt.</p><Link className="button-primary" href="/komputery">Przeglądaj komputery <ArrowRight size={16}/></Link></div>

  return <div className="checkout-layout"><form className="checkout-form" onSubmit={submit}>
    <section className="checkout-section"><span className="section-kicker">01 / DANE DO DOSTAWY</span><h2>Gdzie wysłać komputer?</h2>{addressError && <p className="checkout-error" role="alert">Nie udało się pobrać zapisanych adresów. Wpisz dane ręcznie.</p>}{addresses.length > 0 && <label className="checkout-address-picker">Zapisany adres<select value={selectedAddress} onChange={(event) => chooseAddress(event.target.value)}><option value="">Wpisz lub zmień dane ręcznie</option>{addresses.map((address) => <option value={address.id} key={address.id}>{address.label}{address.is_default ? ' · domyślny' : ''} — {address.city}</option>)}</select><small>Zmiany w formularzu dotyczą tylko tego zamówienia.</small></label>}<div className="checkout-fields"><label>Imię<input name="firstName" autoComplete="given-name" required minLength={2} maxLength={80} value={fields.firstName} onChange={(event) => setFields((current) => ({ ...current, firstName: event.target.value }))}/></label><label>Nazwisko<input name="lastName" autoComplete="family-name" required minLength={2} maxLength={80} value={fields.lastName} onChange={(event) => setFields((current) => ({ ...current, lastName: event.target.value }))}/></label><label className="field-full">E-mail konta<input value={email} type="email" readOnly aria-readonly="true"/></label><label>Telefon<input name="phone" type="tel" autoComplete="tel" required minLength={9} maxLength={32} pattern="[+0-9 ()-]{9,32}" placeholder="+48 123 456 789" value={fields.phone} onChange={(event) => setFields((current) => ({ ...current, phone: event.target.value }))}/></label><label className="field-full">Ulica i numer<input name="address" autoComplete="street-address" required minLength={5} maxLength={180} value={fields.address} onChange={(event) => setFields((current) => ({ ...current, address: event.target.value }))}/></label><label>Kod pocztowy<input name="postalCode" autoComplete="postal-code" required pattern="[0-9]{2}-[0-9]{3}" placeholder="00-000" value={fields.postalCode} onChange={(event) => setFields((current) => ({ ...current, postalCode: event.target.value }))}/></label><label>Miasto<input name="city" autoComplete="address-level2" required minLength={2} maxLength={100} value={fields.city} onChange={(event) => setFields((current) => ({ ...current, city: event.target.value }))}/></label></div></section>
    <section className="checkout-section"><span className="section-kicker">02 / PŁATNOŚĆ</span><h2>Zapłać online</h2><div className="online-payment"><CreditCard size={18}/><div><b>Bezpieczna płatność przez Stripe</b><p>Po sprawdzeniu dostępności przekierujemy Cię do Stripe, aby opłacić zamówienie kartą. Koszt dostawy: {deliveryCost ? formatPrice(deliveryCost) : 'bezpłatna'}.</p></div></div><label className="manual-consent"><input type="checkbox" name="onlinePayment" required/><span>Potwierdzam dane zamówienia i przejdę do płatności online przez Stripe.</span></label></section>
    {paymentCancelled && <p className="checkout-error" role="status">Płatność została anulowana. Nie pobrano środków; możesz wrócić do Stripe i spróbować ponownie.</p>}
    {!paymentReady && <p className="checkout-error" role="alert">Przyjmowanie nowych płatności online jest chwilowo niedostępne.</p>}
    {error && <p className="checkout-error" role="alert">{error}</p>}
    <div className="checkout-submit"><button className="button-primary" type="submit" disabled={busy || !lines.length || !paymentReady}>{busy ? 'Przekierowujemy do Stripe…' : 'Przejdź do płatności Stripe'} <ArrowRight size={16}/></button><span><LockKeyhole size={14}/> Cena i stan magazynu są sprawdzane na serwerze przed płatnością.</span></div>
  </form><aside className="checkout-summary"><span className="section-kicker">PODSUMOWANIE / {lines.length} POZYCJI</span><div className="checkout-lines">{lines.map(({ product, quantity, configurationId }) => <div className="checkout-line" key={`${product.id}-${configurationId ?? 'single'}`}><span>{product.name} <small>× {quantity}{configurationId ? ' · konfiguracja' : ''}</small></span><b>{formatPrice(product.price_cents * quantity)}</b></div>)}</div><div className="checkout-line"><span>Dostawa</span><b>{deliveryCost ? formatPrice(deliveryCost) : 'Bezpłatna'}</b></div><div className="checkout-grand-total"><span>Do zapłaty</span><b>{formatPrice(total + deliveryCost)}</b></div><p>Zapłata przez Stripe jest wymagana do złożenia zamówienia.</p><Link href="/koszyk" className="text-link"><ArrowLeft size={15}/> Wróć do koszyka</Link></aside></div>
}
