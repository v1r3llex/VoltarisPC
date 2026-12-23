'use client'

import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Package, PhoneCall, RefreshCw, Save, Search, Settings2 } from 'lucide-react'
import { formatPrice } from '@/lib/product-presentation'
import { formatOptimizationNumber, optimizationCategories, optimizationGames, optimizationPriorities, optimizationStatuses, type OptimizationPackage, type OptimizationRequest } from '@/lib/optimization'
import type { OptimizationSettings } from '@/lib/optimization-data'

type Feedback = { message: string; error: boolean }
type Catalog = { packages: OptimizationPackage[]; settings: OptimizationSettings }

async function responseJson(response: Response): Promise<unknown> {
  const result: unknown = await response.json()
  if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się wykonać operacji.')
  return result
}

function priceText(cents: number | null) {
  return cents === null ? 'Do ustalenia' : formatPrice(Number(cents))
}

export function OptimizationRequestCard({ item, onSaved }: { item: OptimizationRequest; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const data = item.request_data
  const computer = data.computer
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setBusy(true); setFeedback(null)
    try {
      await responseJson(await fetch('/api/admin/optimization/requests', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, status: values.get('status'), price: values.get('price'), notes: values.get('notes'), version: item.version }),
      }))
      setFeedback({ message: 'Zgłoszenie zapisane.', error: false })
      window.dispatchEvent(new Event('voltaris-optimization-changed'))
      onSaved()
    } catch (caught) {
      setFeedback({ message: caught instanceof Error ? caught.message : 'Nie udało się zapisać zgłoszenia.', error: true })
    } finally { setBusy(false) }
  }
  return <details className="admin-opt-request">
    <summary><div><span className="section-kicker">{formatOptimizationNumber(item.request_number)} · {new Date(item.created_at).toLocaleString('pl-PL')}</span><h3>{item.client_name}</h3><span>{item.phone} · {item.package_name}</span></div><b>{optimizationStatuses.find((status) => status.key === item.status)?.label ?? item.status}</b></summary>
    <div className="admin-opt-request-body">
      <div className="admin-opt-contact"><a className="button-primary" href={`tel:${item.phone.replace(/[^+0-9]/g, '')}`}><PhoneCall size={14}/> Zadzwoń do klienta</a>{item.email && <a className="text-link" href={`mailto:${encodeURIComponent(item.email)}`}>{item.email}</a>}<span>Preferowana godzina: {item.preferred_time ?? 'Nie podano'}</span></div>
      <div className="admin-opt-details">
        <section><h4>Wybrany pakiet</h4><p>{item.package_name} · cena przy zgłoszeniu: {priceText(item.package_price_cents)}</p>{item.package_features.length > 0 && <ul>{item.package_features.map((feature) => <li key={feature}>{feature}</li>)}</ul>}</section>
        <section><h4>Rodzaje optymalizacji</h4><p>{optimizationCategories.filter((category) => data.categories.includes(category.key)).map((category) => category.label).join(' · ') || 'Nie wybrano'}</p></section>
        <section><h4>Wybrane gry</h4><p>{data.games.length ? optimizationGames.filter((game) => data.games.includes(game.key)).map((game) => game.key === 'other' ? data.otherGame : game.label).join(' · ') : 'Nie wybrano'}</p></section>
        <section><h4>Specyfikacja komputera</h4><dl><div><dt>Urządzenie</dt><dd>{computer.deviceType === 'desktop' ? 'Komputer stacjonarny' : 'Laptop'}</dd></div><div><dt>Podzespoły</dt><dd>{computer.unknownHardware ? 'Klient nie zna podzespołów' : [computer.cpu, computer.gpu, computer.ram].filter(Boolean).join(' · ') || 'Nie podano'}</dd></div><div><dt>System</dt><dd>{computer.os || 'Nie podano'}</dd></div><div><dt>Monitor</dt><dd>{[computer.resolution, computer.refreshRate ? `${computer.refreshRate} Hz` : ''].filter(Boolean).join(' · ') || 'Nie podano'}</dd></div><div><dt>Aktualny FPS</dt><dd>{computer.fps || 'Nie podano'}</dd></div></dl></section>
        <section className="admin-opt-priorities"><h4>Priorytety klienta</h4><div>{optimizationPriorities.map((priority) => <div key={priority.key}><span>{priority.label}</span><b>{data.priorities[priority.key]}%</b><i><i style={{ width: `${data.priorities[priority.key]}%` }}/></i></div>)}</div><small>Wartości oznaczają priorytet, nie wzrost wydajności.</small></section>
        <section><h4>Problemy klienta</h4><p>{computer.problems || 'Nie podano'}</p><h4>Dodatkowe informacje o sprzęcie</h4><p>{computer.details || 'Nie podano'}</p><h4>Wiadomość klienta</h4><p>{item.message || 'Nie podano'}</p></section>
      </div>
      <form className="admin-record-form" key={item.version} onSubmit={submit}><label>Status zgłoszenia<select name="status" defaultValue={item.status}>{optimizationStatuses.map((status) => <option value={status.key} key={status.key}>{status.label}</option>)}</select></label><label>Ustalona cena (zł)<input className="admin-opt-input" name="price" type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={item.agreed_price_cents === null ? '' : (Number(item.agreed_price_cents) / 100).toFixed(2)} placeholder="Nie ustalono"/><small>Puste pole oznacza brak ustalonej ceny.</small></label><label className="admin-wide">Notatki administratora<textarea name="notes" rows={4} maxLength={5000} defaultValue={item.admin_notes}/></label><button className="button-quiet" disabled={busy}><Save size={14}/>{busy ? 'Zapisywanie…' : 'Zapisz zgłoszenie'}</button>{feedback && <span className={feedback.error ? 'admin-opt-error' : ''} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</span>}</form>
      <p className="admin-opt-footnote">Status płatności jest informacyjny — zgłoszenie nie pobiera ani nie potwierdza płatności.</p>
    </div>
  </details>
}

function PackageEditor({ catalog, onRefresh }: { catalog: Catalog; onRefresh: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const save = async (event: FormEvent<HTMLFormElement>, item?: OptimizationPackage) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setBusy(item?.code ?? 'settings'); setFeedback(null)
    try {
      const payload = item
        ? { action: 'package', code: item.code, name: values.get('name'), price: values.get('price'), features: String(values.get('features') ?? '').split(/\r?\n/).map((value) => value.trim()).filter(Boolean), active: values.get('active') === 'on', version: item.version }
        : { action: 'settings', accepting: values.get('accepting') === 'on', notice: values.get('notice'), version: catalog.settings.version }
      await responseJson(await fetch('/api/admin/optimization/packages', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }))
      await onRefresh()
      setFeedback({ message: item ? 'Pakiet zapisany.' : 'Ustawienia zapisane.', error: false })
    } catch (caught) {
      setFeedback({ message: caught instanceof Error ? caught.message : 'Nie udało się zapisać zmian.', error: true })
    } finally { setBusy(null) }
  }
  return <div className="admin-opt-package-list">
    {feedback && <p className={feedback.error ? 'admin-opt-error' : 'admin-list-feedback'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
    <form className="admin-manage-card" key={catalog.settings.version} onSubmit={(event) => save(event)}><div className="admin-manage-heading"><div><span className="section-kicker">USŁUGA / DOSTĘPNOŚĆ</span><h2>Ustawienia zgłoszeń</h2></div><p>Wyłączenie blokuje nowe zgłoszenia, ale nie usuwa już zapisanych.</p></div><div className="admin-settings-grid"><label className="admin-check"><input name="accepting" type="checkbox" defaultChecked={catalog.settings.accepting_requests}/> Przyjmuj zgłoszenia</label><label className="admin-wide">Komunikat na stronie<textarea name="notice" rows={2} maxLength={500} defaultValue={catalog.settings.notice} placeholder="Opcjonalna informacja dla klientów"/></label><button className="button-quiet" disabled={busy === 'settings'}><Save size={14}/> Zapisz ustawienia</button></div></form>
    {catalog.packages.map((item) => <form className="admin-manage-card" key={`${item.code}-${item.version}`} onSubmit={(event) => save(event, item)}><div className="admin-manage-heading"><div><span className="section-kicker">PAKIET / {item.code.toUpperCase()}</span><h2>{item.name}</h2></div><p>Zmiany dotyczą nowych zgłoszeń. Starsze zachowują wybraną nazwę, cenę i zakres.</p></div><div className="admin-settings-grid"><label>Nazwa pakietu<input name="name" required minLength={2} maxLength={80} defaultValue={item.name}/></label><label>Cena (zł)<input name="price" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={item.price_cents === null ? '' : (Number(item.price_cents) / 100).toFixed(2)} placeholder="Do ustalenia"/><small>Puste pole = cena do ustalenia.</small></label><label className="admin-wide">Zawartość pakietu<textarea name="features" required rows={6} defaultValue={item.features.join('\n')}/><small>Jedna pozycja w wierszu, maksymalnie 15.</small></label><label className="admin-check"><input name="active" type="checkbox" defaultChecked={item.active}/> Pakiet dostępny</label><button className="button-quiet" disabled={busy === item.code}><Save size={14}/> Zapisz pakiet</button></div></form>)}
  </div>
}

export function AdminOptimizations() {
  const [mode, setMode] = useState<'requests' | 'packages'>('requests')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<OptimizationRequest[]>([])
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [newMessage, setNewMessage] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogError, setCatalogError] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])
  useEffect(() => {
    const changed = () => setNewMessage(true)
    window.addEventListener('voltaris-optimization-new', changed)
    return () => window.removeEventListener('voltaris-optimization-new', changed)
  }, [])
  useEffect(() => {
    if (mode !== 'requests') return
    const controller = new AbortController()
    setLoading(true); setError('')
    void fetch('/api/admin/optimization/requests', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ query: debouncedQuery, status, page }),
    }).then(responseJson).then((result) => {
      if (!result || typeof result !== 'object' || !('items' in result) || !Array.isArray(result.items) || !('hasNext' in result) || typeof result.hasNext !== 'boolean') throw new Error('Nieprawidłowa odpowiedź listy zgłoszeń.')
      setItems(result.items); setHasNext(result.hasNext); setLoading(false)
    }).catch((caught: unknown) => {
      if (controller.signal.aborted) return
      setError(caught instanceof Error ? caught.message : 'Nie udało się pobrać zgłoszeń.')
      setLoading(false)
    })
    return () => controller.abort()
  }, [mode, debouncedQuery, status, page, refreshKey])

  const loadCatalog = useCallback(async () => {
    setCatalogError('')
    const result = await responseJson(await fetch('/api/admin/optimization/packages', { cache: 'no-store' }))
    if (!result || typeof result !== 'object' || !('packages' in result) || !Array.isArray(result.packages) || !('settings' in result) || !result.settings || typeof result.settings !== 'object') throw new Error('Nieprawidłowa odpowiedź pakietów.')
    setCatalog({ packages: result.packages, settings: result.settings as OptimizationSettings })
  }, [])
  useEffect(() => {
    if (mode !== 'packages' || catalog) return
    void loadCatalog().catch((caught: unknown) => setCatalogError(caught instanceof Error ? caught.message : 'Nie udało się pobrać pakietów.'))
  }, [mode, catalog, loadCatalog])

  const reload = () => { setNewMessage(false); setRefreshKey((current) => current + 1) }
  return <div className="admin-optimization">
    <div className="admin-section-heading"><div><span className="section-kicker">USŁUGI / PERFORMANCE</span><h2>Optymalizacja PC</h2></div><p>Zgłoszenia są zapisywane w bazie. Powiadomienia przeglądarki działają, gdy panel jest otwarty.</p></div>
    <nav className="admin-order-filter" aria-label="Sekcje optymalizacji"><button type="button" className={mode === 'requests' ? 'active' : ''} onClick={() => setMode('requests')}><Search size={14}/> Zgłoszenia</button><button type="button" className={mode === 'packages' ? 'active' : ''} onClick={() => setMode('packages')}><Package size={14}/> Pakiety i ustawienia</button></nav>
    {mode === 'requests' ? <>
      {newMessage && <div className="config-notice" role="status"><span>Otrzymano nowe zgłoszenie.</span><button type="button" className="button-quiet" onClick={reload}><RefreshCw size={13}/> Odśwież listę</button></div>}
      {savedMessage && <p className="admin-list-feedback" role="status">{savedMessage}</p>}
      <div className="admin-opt-filters"><label><Search size={15}/><input type="search" value={query} maxLength={120} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Szukaj numeru, imienia, telefonu lub e-maila" aria-label="Szukaj zgłoszeń optymalizacji"/></label><label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="all">Wszystkie statusy</option>{optimizationStatuses.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}</select></label><button className="button-quiet" type="button" onClick={reload}><RefreshCw size={14}/> Odśwież</button></div>
      {loading ? <div className="admin-empty" aria-busy="true">Ładowanie zgłoszeń…</div> : error ? <div className="config-notice admin-opt-error" role="alert">{error}</div> : items.length ? <div className="admin-record-list">{items.map((item) => <OptimizationRequestCard key={item.id} item={item} onSaved={() => { setSavedMessage(`Zapisano ${formatOptimizationNumber(item.request_number)}.`); reload() }}/>)}</div> : <div className="admin-empty">Brak zgłoszeń dla wybranych filtrów.</div>}
      {!loading && !error && (page > 1 || hasNext) && <nav className="admin-pagination" aria-label="Strony zgłoszeń">{page > 1 && <button className="button-quiet" type="button" onClick={() => setPage((current) => current - 1)}>Poprzednia</button>}<span>Strona {page}</span>{hasNext && <button className="button-quiet" type="button" onClick={() => setPage((current) => current + 1)}>Następna</button>}</nav>}
    </> : catalog ? <PackageEditor catalog={catalog} onRefresh={loadCatalog}/> : catalogError ? <div className="config-notice admin-opt-error" role="alert">{catalogError} <button type="button" className="button-quiet" onClick={() => void loadCatalog().catch((caught: unknown) => setCatalogError(caught instanceof Error ? caught.message : 'Nie udało się pobrać pakietów.'))}><RefreshCw size={14}/> Ponów</button></div> : <div className="admin-empty" aria-busy="true"><Settings2 size={18}/> Ładowanie pakietów…</div>}
    <p className="admin-opt-footnote"><Check size={13}/> Zgłoszenia nie uruchamiają płatności online.</p>
  </div>
}
