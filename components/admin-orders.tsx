'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArchiveRestore, ArrowRight, ClipboardList, Save, Trash2 } from 'lucide-react'
import { formatPrice } from '@/lib/product-presentation'

export type AdminOrderItem = {
  name: string
  quantity: number
  unit_price_cents: number
  configuration_id: string | null
  specs: Record<string, unknown>
}
export type AdminOrderRow = {
  id: string
  status: string
  currency: string
  total_cents: number
  customer_name: string
  customer_email: string
  customer_phone: string
  customer_address: string
  delivery_cost_cents: number
  created_at: string
  paid_at: string | null
  stripe_checkout_session_id: string | null
  items: AdminOrderItem[]
}

const statuses = [
  ['received', 'Przyjęte'], ['processing', 'W realizacji'], ['assembly', 'Montaż'], ['testing', 'Testowanie'], ['ready', 'Gotowe'], ['shipped', 'Wysłane'], ['delivered', 'Dostarczone'], ['cancelled', 'Anulowane'],
] as const

export function AdminOrders({ orders, archived = false }: { orders: AdminOrderRow[]; archived?: boolean }) {
  const router = useRouter()
  const [rows, setRows] = useState(orders)
  const [draftStatuses, setDraftStatuses] = useState<Record<string, string>>(() => Object.fromEntries(orders.map((order) => [order.id, order.status])))
  const [savingId, setSavingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [listMessage, setListMessage] = useState('')

  useEffect(() => {
    setRows(orders)
    setDraftStatuses(Object.fromEntries(orders.map((order) => [order.id, order.status])))
  }, [orders])

  const saveStatus = async (order: AdminOrderRow) => {
    const status = draftStatuses[order.id]
    if (status === 'cancelled' && order.paid_at && !window.confirm('Anulowanie statusu nie zwraca płatności. Zwrot należy wykonać osobno w Stripe. Kontynuować?')) return
    setSavingId(order.id)
    setFeedback((current) => ({ ...current, [order.id]: '' }))
    try {
      const response = await fetch('/api/admin/orders', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: order.id, status }) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać statusu.')
      setFeedback((current) => ({ ...current, [order.id]: 'Status zapisany.' }))
      router.refresh()
    } catch (caught) {
      setFeedback((current) => ({ ...current, [order.id]: caught instanceof Error ? caught.message : 'Nie udało się zapisać statusu.' }))
    } finally {
      setSavingId(null)
    }
  }

  const archiveOrder = async (order: AdminOrderRow) => {
    if (!archived && !window.confirm('Usunąć zamówienie z listy? Historia zostanie zachowana. Nieopłacone zamówienie zostanie anulowane, a towar wróci na stan; opłacone nie zostanie zwrócone.')) return
    setDeletingId(order.id)
    setListMessage('')
    try {
      const response = await fetch('/api/admin/orders', { method: archived ? 'POST' : 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: order.id, ...(archived ? { action: 'restore' } : {}) }) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się usunąć zamówienia z listy.')
      setRows((current) => current.filter((row) => row.id !== order.id))
      setListMessage(archived ? 'Zamówienie przywrócono na listę bieżącą.' : 'Zamówienie usunięto z listy. Historia płatności i zamówienia została zachowana.')
      router.refresh()
    } catch (caught) {
      setListMessage(caught instanceof Error ? caught.message : 'Nie udało się usunąć zamówienia z listy.')
    } finally {
      setDeletingId(null)
    }
  }

  const verifyPayment = async (order: AdminOrderRow, sessionId?: string) => {
    setVerifyingId(order.id)
    setFeedback((current) => ({ ...current, [order.id]: '' }))
    try {
      const response = await fetch('/api/admin/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: order.id, action: 'verifyPayment', ...(sessionId ? { sessionId } : {}) }) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się sprawdzić płatności.')
      setFeedback((current) => ({ ...current, [order.id]: 'Płatność zweryfikowano w Stripe.' }))
      router.refresh()
    } catch (error) {
      setFeedback((current) => ({ ...current, [order.id]: error instanceof Error ? error.message : 'Nie udało się sprawdzić płatności.' }))
    } finally {
      setVerifyingId(null)
    }
  }

  if (!rows.length) return <>{listMessage && <p role="status">{listMessage}</p>}<div className="admin-empty"><ClipboardList size={22}/><p>{archived ? 'Archiwum zamówień jest puste.' : 'Nie ma jeszcze zamówień.'}</p></div></>
  return <div className="admin-order-list">{listMessage && <p className="admin-order-list-message" role="status">{listMessage}</p>}{rows.map((order) => {
    const groups = new Map<string, AdminOrderItem[]>()
    for (const item of order.items) {
      const group = item.configuration_id ?? 'single'
      groups.set(group, [...(groups.get(group) ?? []), item])
    }
    return <article className="admin-order" key={order.id}>
      <div className="admin-order-top"><div><span className="order-id">ORD / {order.id.toUpperCase()}</span><h3>{order.customer_name || 'Klient'}</h3><p>{order.customer_email}{order.customer_phone ? ` · ${order.customer_phone}` : ''}</p><p>{order.customer_address}</p><small>{new Date(order.created_at).toLocaleString('pl-PL')}</small></div><strong>{formatPrice(order.total_cents)}</strong></div>
      <div className="admin-payment-state"><b>{order.paid_at ? 'Płatność potwierdzona przez Stripe' : order.status === 'awaiting_payment' ? 'Oczekuje na płatność' : order.status === 'cancelled' ? 'Brak potwierdzenia / anulowane' : 'Płatność wymaga weryfikacji'}</b><span>{order.paid_at ? ` · ${new Date(order.paid_at).toLocaleString('pl-PL')} · zwroty sprawdź w Stripe` : ''}{order.stripe_checkout_session_id ? ` · sesja …${order.stripe_checkout_session_id.slice(-8)}` : ''} · dostawa {formatPrice(order.delivery_cost_cents)}</span>{!order.paid_at && (order.stripe_checkout_session_id
        ? <button className="button-quiet" type="button" disabled={verifyingId === order.id} onClick={() => verifyPayment(order)}>{verifyingId === order.id ? 'Sprawdzanie…' : 'Sprawdź płatność w Stripe'}</button>
        : <form className="admin-payment-verify" onSubmit={(event) => { event.preventDefault(); const session = new FormData(event.currentTarget).get('sessionId'); if (typeof session === 'string') void verifyPayment(order, session.trim()) }}><label>Identyfikator sesji Stripe<input name="sessionId" required pattern="cs_(test|live)_[A-Za-z0-9]+" placeholder="cs_live_…"/></label><button className="button-quiet" disabled={verifyingId === order.id}>{verifyingId === order.id ? 'Sprawdzanie…' : 'Zweryfikuj płatność'}</button></form>)}</div>
      {[...groups.entries()].map(([group, items]) => <div className="admin-order-group" key={group}><b>{group === 'single' ? 'Produkty' : `Konfiguracja ${group.slice(0, 8).toUpperCase()}`}</b><div className="admin-order-items">{items.map((item, index) => <span key={`${group}-${index}`}>{item.name} × {item.quantity} · {formatPrice(item.unit_price_cents)}</span>)}</div></div>)}
      <div className="admin-order-controls"><label htmlFor={`status-${order.id}`}>Status<select id={`status-${order.id}`} value={draftStatuses[order.id] ?? order.status} onChange={(event) => setDraftStatuses((current) => ({ ...current, [order.id]: event.target.value }))}>{order.status === 'awaiting_payment' && <option value="awaiting_payment" disabled>Oczekuje na płatność</option>}{order.status === 'paid' && <option value="paid" disabled>Opłacone · potwierdzone przez Stripe</option>}{statuses.map(([value, label]) => <option value={value} key={value} disabled={!order.paid_at && value !== 'cancelled' && value !== order.status}>{label}</option>)}</select></label><div className="admin-order-actions"><button className="button-quiet" type="button" disabled={savingId === order.id || deletingId === order.id || draftStatuses[order.id] === order.status} onClick={() => saveStatus(order)}><Save size={14}/>{savingId === order.id ? 'Zapis…' : 'Zapisz status'} <ArrowRight size={14}/></button><button className={`button-quiet${archived ? '' : ' admin-archive-button'}`} type="button" disabled={savingId === order.id || deletingId === order.id} onClick={() => archiveOrder(order)}>{archived ? <ArchiveRestore size={14}/> : <Trash2 size={14}/ >}{deletingId === order.id ? 'Zapisywanie…' : archived ? 'Przywróć na listę' : 'Usuń z listy'}</button></div></div>{feedback[order.id] && <small className="admin-feedback" role="status">{feedback[order.id]}</small>}
    </article>
  })}</div>
}
