'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Save, Trash2 } from 'lucide-react'
import type { ComponentCategory, IncompatiblePair } from '@/lib/configurator'
import type { AdminProduct, Manufacturer } from '@/lib/admin-types'

export function AdminConfigurator({ categories, manufacturers, products, rules }: {
  categories: ComponentCategory[]
  manufacturers: Manufacturer[]
  products: AdminProduct[]
  rules: IncompatiblePair[]
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const names = new Map(products.map((product) => [product.id, product.name]))

  const send = async (payload: Record<string, unknown>, form?: HTMLFormElement) => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch('/api/admin/configurator', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać zmian.')
      form?.reset()
      setMessage('Zmiany zapisane.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać zmian.')
    } finally {
      setBusy(false)
    }
  }
  const saveCategory = (event: FormEvent<HTMLFormElement>, create: boolean) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    void send({ action: 'saveCategory', key: values.get('key'), label: values.get('label'), shortLabel: values.get('shortLabel'), sortOrder: Number(values.get('sortOrder')), active: values.get('active') === 'on', create }, create ? form : undefined)
  }
  const saveManufacturer = (event: FormEvent<HTMLFormElement>, id?: string) => {
    event.preventDefault()
    const form = event.currentTarget
    void send({ action: 'saveManufacturer', ...(id ? { id } : {}), name: new FormData(form).get('name') }, id ? undefined : form)
  }
  const addRule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    void send({ action: 'addRule', productA: values.get('productA'), productB: values.get('productB') }, form)
  }
  const remove = (payload: Record<string, unknown>, text: string) => {
    if (window.confirm(text)) void send(payload)
  }
  const partOptions = products.map((product) => <option key={product.id} value={product.id}>{product.name} · {categories.find((category) => category.key === product.specs.category)?.label ?? String(product.specs.category ?? '')}</option>)

  return <div className="admin-configuration">
    {(message || error) && <p className={error ? 'admin-list-error' : 'admin-list-feedback'} role={error ? 'alert' : 'status'}>{error || message}</p>}
    <div className="config-notice">Konfigurator blokuje podane niżej pary oraz zgodność wynikającą z parametrów podzespołów. Brak danych dla podstawowych połączeń uniemożliwia ich wybór; pozostałe cechy wymagają ręcznej weryfikacji.</div>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">KONFIGURATOR / KATEGORIE</span><h2>Kategorie podzespołów</h2></div><p>Identyfikator istniejącej kategorii pozostaje niezmienny. Wyłączona kategoria znika z konfiguratora.</p></div>
      <div className="admin-manage-list">{categories.map((category) => <form className="admin-inline-form" key={category.key} onSubmit={(event) => saveCategory(event, false)}>
        <input type="hidden" name="key" value={category.key}/><span className="admin-code">{category.key}</span>
        <label>Nazwa<input name="label" aria-label={`Nazwa kategorii ${category.key}`} required maxLength={80} defaultValue={category.label}/></label>
        <label>Skrót<input name="shortLabel" aria-label={`Skrót kategorii ${category.key}`} required maxLength={12} defaultValue={category.short_label}/></label>
        <label>Kolejność<input name="sortOrder" type="number" min="0" max="10000" required defaultValue={category.sort_order}/></label>
        <label className="admin-check"><input name="active" type="checkbox" defaultChecked={category.active}/> Aktywna</label>
        <button className="button-quiet" disabled={busy}><Save size={14}/> Zapisz</button>
        <button className="admin-icon-delete" type="button" disabled={busy} aria-label={`Usuń kategorię ${category.label}`} onClick={() => remove({ action: 'deleteCategory', key: category.key }, `Usunąć kategorię „${category.label}”?`)}><Trash2 size={15}/></button>
      </form>)}</div>
      <form className="admin-inline-form admin-add-row" onSubmit={(event) => saveCategory(event, true)}>
        <label>Identyfikator<input name="key" required pattern="[A-Za-z][A-Za-z0-9_-]{0,39}" placeholder="np. Fans"/></label>
        <label>Nazwa<input name="label" required minLength={2} maxLength={80} placeholder="np. Wentylatory"/></label>
        <label>Skrót<input name="shortLabel" required maxLength={12} placeholder="FAN"/></label>
        <label>Kolejność<input name="sortOrder" type="number" min="0" max="10000" required defaultValue={90}/></label>
        <label className="admin-check"><input name="active" type="checkbox" defaultChecked/> Aktywna</label>
        <button className="button-primary" disabled={busy}><Plus size={14}/> Dodaj kategorię</button>
      </form>
    </section>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">KONFIGURATOR / MARKI</span><h2>Producenci</h2></div><p>Zmiana nazwy aktualizuje przypisane podzespoły.</p></div>
      <div className="admin-manage-list">{manufacturers.map((maker) => <form className="admin-inline-form manufacturer-row" key={maker.id} onSubmit={(event) => saveManufacturer(event, maker.id)}>
        <label>Producent<input name="name" aria-label={`Nazwa producenta ${maker.name}`} required maxLength={100} defaultValue={maker.name}/></label>
        <button className="button-quiet" disabled={busy}><Save size={14}/> Zapisz</button>
        <button className="admin-icon-delete" type="button" disabled={busy} aria-label={`Usuń producenta ${maker.name}`} onClick={() => remove({ action: 'deleteManufacturer', id: maker.id }, `Usunąć producenta „${maker.name}”?`)}><Trash2 size={15}/></button>
      </form>)}</div>
      <form className="admin-inline-form manufacturer-row admin-add-row" onSubmit={(event) => saveManufacturer(event)}>
        <label>Nowy producent<input name="name" required maxLength={100} placeholder="Nazwa producenta"/></label><button className="button-primary" disabled={busy}><Plus size={14}/> Dodaj producenta</button>
      </form>
    </section>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">KONFIGURATOR / KOMPATYBILNOŚĆ</span><h2>Zablokowane połączenia</h2></div><p>Wskaż pary części z różnych kategorii, których nie wolno łączyć.</p></div>
      <div className="admin-manage-list">{rules.length ? rules.map((rule) => <div className="admin-rule" key={`${rule.product_a}-${rule.product_b}`}><span>{names.get(rule.product_a) ?? 'Usunięty podzespół'} <b>×</b> {names.get(rule.product_b) ?? 'Usunięty podzespół'}</span><button className="admin-icon-delete" type="button" disabled={busy} aria-label="Usuń regułę" onClick={() => remove({ action: 'deleteRule', productA: rule.product_a, productB: rule.product_b }, 'Usunąć tę regułę niekompatybilności?')}><Trash2 size={15}/></button></div>) : <p className="admin-form-hint">Brak dodatkowych blokad.</p>}</div>
      <form className="admin-inline-form admin-add-row" onSubmit={addRule}>
        <label>Pierwszy podzespół<select name="productA" required defaultValue=""><option value="" disabled>Wybierz część</option>{partOptions}</select></label>
        <label>Drugi podzespół<select name="productB" required defaultValue=""><option value="" disabled>Wybierz część</option>{partOptions}</select></label>
        <button className="button-primary" disabled={busy || products.length < 2}><Plus size={14}/> Zablokuj parę</button>
      </form>
    </section>
  </div>
}
