'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Mail, Save } from 'lucide-react'
import type { AdminContact, AdminProduct, AdminQuotation, AdminService } from '@/lib/admin-types'
import { formatPrice } from '@/lib/product-presentation'

const serviceStatuses = [['new', 'Nowe'], ['diagnosis', 'Diagnostyka'], ['repair', 'Naprawa'], ['ready', 'Gotowe do odbioru'], ['completed', 'Zakończone'], ['cancelled', 'Anulowane']] as const
const quoteStatuses = [['new', 'Nowa'], ['in_progress', 'W przygotowaniu'], ['contacted', 'Kontakt z klientem'], ['closed', 'Zamknięta']] as const
const contactStatuses = [['new', 'Nowa'], ['contacted', 'Odpowiedziano'], ['closed', 'Zamknięta']] as const
const date = (value: string) => new Date(value).toLocaleString('pl-PL')

function useSaveRequest() {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const save = async (id: string, payload: Record<string, unknown>) => {
    setBusy(id)
    setFeedback((current) => ({ ...current, [id]: '' }))
    try {
      const response = await fetch('/api/admin/requests', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, id }) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać zgłoszenia.')
      setFeedback((current) => ({ ...current, [id]: 'Zmiany zapisane.' }))
      router.refresh()
    } catch (error) {
      setFeedback((current) => ({ ...current, [id]: error instanceof Error ? error.message : 'Nie udało się zapisać zgłoszenia.' }))
    } finally {
      setBusy(null)
    }
  }
  return { busy, feedback, save }
}

function Contact({ email, phone }: { email: string; phone?: string | null }) {
  return <div className="admin-contact-links"><a href={`mailto:${encodeURIComponent(email)}`}><Mail size={14}/>{email}</a>{phone && <a href={`tel:${phone.replace(/[^+0-9]/g, '')}`}>{phone}</a>}</div>
}

export function AdminServices({ requests }: { requests: AdminService[] }) {
  const { busy, feedback, save } = useSaveRequest()
  const submit = (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void save(id, { kind: 'service', status: form.get('status'), notes: form.get('notes') })
  }
  if (!requests.length) return <div className="admin-empty">Brak zgłoszeń serwisowych.</div>
  return <div className="admin-record-list">{requests.map((item) => <article className="admin-record" key={item.id}>
    <div className="admin-record-heading"><div><span className="section-kicker">SERWIS / {item.id.slice(0, 8).toUpperCase()} · {date(item.created_at)}</span><h3>{item.customer_name}</h3><Contact email={item.email} phone={item.phone}/></div><span className="admin-record-tag">{item.service_type}</span></div>
    <p className="admin-record-copy">{item.description}</p>
    <form className="admin-record-form" onSubmit={(event) => submit(event, item.id)}><label>Status naprawy<select name="status" defaultValue={item.status}>{serviceStatuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="admin-wide">Notatki serwisowe<textarea name="notes" rows={3} maxLength={5000} defaultValue={item.admin_notes}/></label><button className="button-quiet" disabled={busy === item.id}><Save size={14}/>{busy === item.id ? 'Zapisywanie…' : 'Zapisz zgłoszenie'}</button>{feedback[item.id] && <span role="status">{feedback[item.id]}</span>}</form>
    <details className="admin-history"><summary>Historia serwisowa ({item.history.length} zmian, {item.customer_history.length} wcześniejszych zgłoszeń)</summary>{item.history.length ? item.history.map((entry) => <div key={entry.id}><b>{serviceStatuses.find(([value]) => value === entry.status)?.[1] ?? entry.status}</b><time>{date(entry.created_at)}</time>{entry.notes && <p>{entry.notes}</p>}</div>) : <p>Brak zmian statusu i notatek.</p>}{item.customer_history.map((previous) => <div key={previous.id}><b>Wcześniej: {previous.service_type} · {serviceStatuses.find(([value]) => value === previous.status)?.[1] ?? previous.status}</b><time>{date(previous.created_at)}</time></div>)}</details>
  </article>)}</div>
}

export function AdminQuotes({ quotations, products }: { quotations: AdminQuotation[]; products: AdminProduct[] }) {
  const { busy, feedback, save } = useSaveRequest()
  const submit = (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void save(id, { kind: 'quote', status: form.get('status'), notes: form.get('notes'), productIds: form.getAll('products') })
  }
  if (!quotations.length) return <div className="admin-empty">Brak zgłoszeń wyceny.</div>
  return <div className="admin-record-list">{quotations.map((item) => {
    const missing = item.configuration.filter((part) => !products.some((product) => product.id === part.id))
    return <article className="admin-record" key={item.id}>
    <div className="admin-record-heading"><div><span className="section-kicker">WYCENA / {item.id.slice(0, 8).toUpperCase()} · {date(item.created_at)}</span><h3>{item.customer_name}</h3><Contact email={item.email} phone={item.phone}/></div><span className="admin-record-tag">{item.budget_cents === null ? 'Budżet nieokreślony' : `Budżet ${formatPrice(item.budget_cents)}`}</span></div>
    <div className="admin-preferences"><b>Przeznaczenie: {item.purpose}</b>{Object.entries(item.preferences).filter(([, value]) => typeof value === 'string' && value).map(([key, value]) => <span key={key}>{({ cpu: 'Procesor', gpu: 'Grafika', details: 'Preferencje', message: 'Wiadomość' } as Record<string, string>)[key] ?? key}: {String(value)}</span>)}</div>
    {item.configuration.length > 0 && <div className="admin-quote-summary"><b>Przygotowana konfiguracja</b>{item.configuration.map((part) => <span key={part.id}>{part.name} · {formatPrice(part.price_cents)}</span>)}<strong>Suma w chwili zapisu: {formatPrice(item.configuration.reduce((sum, part) => sum + Number(part.price_cents), 0))}</strong></div>}
    <form className="admin-record-form" onSubmit={(event) => submit(event, item.id)}><label>Status<select name="status" defaultValue={item.status}>{quoteStatuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="admin-wide">Produkty w propozycji<select name="products" multiple size={Math.min(8, Math.max(3, products.length))} defaultValue={item.configuration.map((part) => part.id)}>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {formatPrice(product.price_cents)}{product.active ? '' : ' · ukryty'}</option>)}</select><small>Wybierz kilka pozycji klawiszem Ctrl. Podzespoły muszą być zgodne; wybierz po jednej części z kategorii. Ceny zapisywane są jako migawka.</small></label>{missing.length > 0 && <label className="admin-wide admin-check"><input name="removeMissing" type="checkbox" required/> Potwierdzam usunięcie {missing.length} wycofanych pozycji z tej wyceny.</label>}<label className="admin-wide">Notatki i ustalenia<textarea name="notes" rows={3} maxLength={5000} defaultValue={item.admin_notes}/></label><button className="button-quiet" disabled={busy === item.id}><Save size={14}/>{busy === item.id ? 'Zapisywanie…' : 'Zapisz wycenę'}</button>{feedback[item.id] && <span role="status">{feedback[item.id]}</span>}</form>
  </article>})}</div>
}

export function AdminContacts({ messages }: { messages: AdminContact[] }) {
  const { busy, feedback, save } = useSaveRequest()
  if (!messages.length) return <div className="admin-empty">Brak wiadomości kontaktowych.</div>
  return <div className="admin-record-list">{messages.map((item) => <article className="admin-record" key={item.id}>
    <div className="admin-record-heading"><div><span className="section-kicker">WIADOMOŚĆ / {date(item.created_at)}</span><h3>{item.name}</h3><Contact email={item.email}/></div></div><p className="admin-record-copy">{item.message}</p>
    <form className="admin-record-form" onSubmit={(event) => { event.preventDefault(); void save(item.id, { kind: 'contact', status: new FormData(event.currentTarget).get('status') }) }}><label>Status<select name="status" defaultValue={item.status}>{contactStatuses.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><button className="button-quiet" disabled={busy === item.id}><Save size={14}/> Zapisz</button>{feedback[item.id] && <span role="status">{feedback[item.id]}</span>}</form>
  </article>)}</div>
}
