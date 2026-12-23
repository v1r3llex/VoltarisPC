'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp, Cpu, Download, RotateCcw, Save, ShieldCheck, ShoppingBag, SlidersHorizontal, X } from 'lucide-react'
import { useCart } from '@/components/storefront'
import { getConfigurationError, restoreConfiguration, type ComponentCategory, type Configuration, type IncompatiblePair } from '@/lib/configurator'
import type { StoreProduct } from '@/lib/products'
import { formatPrice, getProductIllustration } from '@/lib/product-presentation'

export function PcConfigurator({ products, categories, blockedPairs, initialItems }: {
  products: StoreProduct[]
  categories: ComponentCategory[]
  blockedPairs: IncompatiblePair[]
  initialItems?: Record<string, string>
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [selected, setSelected] = useState<Configuration>({})
  const [configReady, setConfigReady] = useState(false)
  const [filter, setFilter] = useState('')
  const [feedback, setFeedback] = useState('')
  const [saving, setSaving] = useState(false)
  const [loginRequired, setLoginRequired] = useState(false)
  const { addConfiguration } = useCart()

  useEffect(() => {
    try {
      const saved = initialItems ?? (() => {
        const stored = sessionStorage.getItem('voltarispc-config-v1')
        return stored ? JSON.parse(stored) as Record<string, unknown> : null
      })()
      if (saved) {
        const restored = restoreConfiguration(saved, categories, products, blockedPairs)
        setSelected(restored.selected)
        if (restored.omitted) setFeedback('Część zapisanej konfiguracji jest niedostępna lub niezgodna i została pominięta.')
      }
    } catch {
      try { sessionStorage.removeItem('voltarispc-config-v1') } catch {}
    }
    setConfigReady(true)
  }, [products, categories, blockedPairs, initialItems])

  useEffect(() => {
    if (!configReady) return
    const ids = Object.fromEntries(Object.entries(selected).flatMap(([key, product]) => product ? [[key, product.id]] : []))
    try { sessionStorage.setItem('voltarispc-config-v1', JSON.stringify(ids)) } catch {}
  }, [selected, configReady])

  const active = categories[Math.min(activeIndex, categories.length - 1)]
  const parts = useMemo(() => active ? products
    .filter((product) => product.stock > 0 && product.specs.category === active.key && !getConfigurationError({ ...selected, [active.key]: product }, blockedPairs) && `${product.name} ${product.brand}`.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => Number(b.specs.recommended === true) - Number(a.specs.recommended === true) || a.name.localeCompare(b.name, 'pl'))
    : [], [products, active, selected, filter, blockedPairs])
  const selectedParts = Object.values(selected).filter((product): product is StoreProduct => Boolean(product))
  const total = selectedParts.reduce((sum, product) => sum + product.price_cents, 0)
  const selectedCount = selectedParts.length

  const addToCart = () => {
    const issue = getConfigurationError(selected, blockedPairs)
    if (issue) { setFeedback(issue); return }
    setFeedback(addConfiguration(selectedParts)
      ? 'Konfigurację dodano do koszyka. Zgodność i stan sprawdzimy ponownie przy zamówieniu.'
      : 'Nie dodano konfiguracji. Sprawdź dostępność i limit koszyka (20 pozycji, 25 sztuk).')
  }
  const saveConfig = () => {
    const blob = new Blob([JSON.stringify({ createdAt: new Date().toISOString(), items: Object.fromEntries(Object.entries(selected).flatMap(([key, value]) => value ? [[key, value.slug]] : [])) }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'voltarispc-konfiguracja.json'
    anchor.click()
    URL.revokeObjectURL(url)
    setFeedback('Pobrano plik konfiguracji JSON.')
  }
  const saveToAccount = async () => {
    if (!selectedCount || saving) return
    setSaving(true)
    setLoginRequired(false)
    setFeedback('')
    try {
      const items = Object.fromEntries(Object.entries(selected).flatMap(([key, product]) => product ? [[key, product.id]] : []))
      const response = await fetch('/api/configurations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Moja konfiguracja', items }) })
      const result = await response.json()
      if (response.status === 401) {
        setLoginRequired(true)
        setFeedback('Zaloguj się, aby zapisać konfigurację na koncie.')
      } else if (!response.ok) {
        setFeedback(typeof result.error === 'string' ? result.error : 'Nie udało się zapisać konfiguracji.')
      } else {
        setFeedback('Konfiguracja została zapisana na Twoim koncie.')
      }
    } catch {
      setFeedback('Nie udało się zapisać konfiguracji. Spróbuj ponownie.')
    } finally {
      setSaving(false)
    }
  }

  if (!active) return <div className="inner-page"><div className="config-notice">Konfigurator nie ma obecnie aktywnych kategorii.</div></div>
  return <div className="inner-page configurator-page">
    <div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Konfigurator PC</div>
    <div className="config-intro"><div><div className="section-kicker">VOLTARISPC / SYSTEM BUILDER</div><h1>Zbuduj zestaw<br/><span>po swojemu.</span></h1><p>Wybierz podzespoły, a konfigurator sprawdzi podstawową zgodność na podstawie dostępnych parametrów i reguł sklepu.</p></div><div className="config-price"><span>SUMA CZĘŚCI</span><b>{formatPrice(total)}</b><small>{selectedCount} / {categories.length} kategorii</small></div></div>
    <div className="config-notice"><CircleHelp size={17}/><span>Pokazujemy podzespoły na stanie. Zgodność pozostałych parametrów wymaga dodatkowej weryfikacji; cenę i dostępność sprawdzamy ponownie przy zamówieniu.</span></div>
    <div className="config-progress" aria-label={`Postęp konfiguracji: ${selectedCount} z ${categories.length} kategorii`}><div style={{ width: `${(selectedCount / categories.length) * 100}%` }}/></div>
    <div className="config-layout">
      <aside className="config-steps"><div className="config-steps-head"><span>KOMPONENTY</span><span>{selectedCount}/{categories.length}</span></div>{categories.map((category, index) => <button key={category.key} className={`config-step ${index === activeIndex ? 'current' : ''} ${selected[category.key] ? 'complete' : ''}`} onClick={() => { setActiveIndex(index); setFilter('') }}><span className="step-code">{selected[category.key] ? <Check size={14}/> : category.short_label}</span><span>{category.label}</span>{selected[category.key] && <span className="step-check"><Check size={12}/></span>}</button>)}<div className="config-help"><ShieldCheck size={16}/><span>Nie pokazujemy połączeń sprzecznych z zapisanymi danymi.</span></div></aside>
      <section className="component-picker"><div className="picker-heading"><div><span className="section-kicker">KROK {String(activeIndex + 1).padStart(2, '0')} / {categories.length}</span><h2>{active.label}</h2><p>{selected[active.key] ? 'Zmień wybraną część albo zostaw obecną.' : 'Wybierz element, aby dodać go do zestawu.'}</p></div><label className="picker-search"><SlidersHorizontal size={15}/><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Szukaj modelu" aria-label={`Szukaj: ${active.label}`}/></label></div>
        <div className="part-list">{parts.map((product) => <article className={`part-card ${selected[active.key]?.id === product.id ? 'selected' : ''}`} key={product.id}><div className="part-visual"><Image src={getProductIllustration(product)} alt="" aria-hidden="true" width={68} height={46} className="part-product-art"/><span>{active.short_label}</span><small>{product.brand}</small></div><div className="part-info"><span className="part-brand">{product.brand} / {active.short_label}{product.specs.recommended === true ? ' · POLECANE' : ''}</span><h3>{product.name}</h3><div className="part-specs">{Object.entries(product.specs).filter(([key]) => key !== 'category' && key !== 'recommended').slice(0, 4).map(([key, value]) => <span key={key}>{Array.isArray(value) ? value.join(', ') : String(value)}</span>)}</div><span className="demo-stock">Na stanie: {product.stock} szt.</span></div><div className="part-action"><b>{formatPrice(product.price_cents)}</b><small>cena</small><button className={selected[active.key]?.id === product.id ? 'part-selected' : 'part-choose'} onClick={() => { setSelected((current) => ({ ...current, [active.key]: product })); setFeedback(`${active.label} dodany do konfiguracji.`) }}>{selected[active.key]?.id === product.id ? <><Check size={14}/> Wybrano</> : <>Wybierz <ArrowRight size={14}/></>}</button></div></article>)}{!parts.length && <div className="empty-catalog compact-empty"><span>—</span><div><h3>Brak dostępnych, zgodnych części</h3><p>Sprawdź inne wyszukiwanie lub zmień wybrane części. Niepełne dane o podstawowej zgodności blokują połączenie.</p></div></div>}</div>
        <div className="picker-footer"><button className="button-quiet" onClick={() => { setSelected({}); setFeedback('Konfiguracja została wyczyszczona.') }}><RotateCcw size={15}/> Wyczyść zestaw</button><div><button className="button-quiet" disabled={activeIndex === 0} onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}><ArrowLeft size={15}/> Wstecz</button><button className="button-quiet" disabled={activeIndex === categories.length - 1} onClick={() => setActiveIndex((index) => Math.min(categories.length - 1, index + 1))}>Dalej <ArrowRight size={15}/></button></div></div>
      </section>
      <aside className="config-summary"><div className="summary-title"><span className="section-kicker">TWÓJ ZESTAW</span><button aria-label="Wyczyść konfigurację" onClick={() => { setSelected({}); setFeedback('Konfiguracja została wyczyszczona.') }}><RotateCcw size={15}/></button></div><div className="summary-items">{categories.map((category) => <div className={`summary-item ${selected[category.key] ? 'has-part' : ''}`} key={category.key}><div className="summary-part-icon"><Cpu size={15}/></div><div className="summary-part"><span>{category.label}</span><b>{selected[category.key]?.name ?? 'Nie wybrano'}</b></div>{selected[category.key] && <><strong>{formatPrice(selected[category.key]!.price_cents)}</strong><button aria-label={`Usuń ${category.label}`} onClick={() => setSelected((current) => ({ ...current, [category.key]: undefined }))}><X size={14}/></button></>}</div>)}</div><div className="summary-total"><span>ŁĄCZNA CENA CZĘŚCI</span><b>{formatPrice(total)}</b><small>Bez kosztów montażu i dostawy</small></div><button className="button-primary summary-add" disabled={!selectedCount} onClick={addToCart}><ShoppingBag size={16}/> Dodaj konfigurację do koszyka</button><button className="save-config" onClick={saveToAccount} disabled={!selectedCount || saving}><Save size={15}/> {saving ? 'Zapisywanie…' : 'Zapisz na koncie'}</button>{loginRequired && <Link className="config-login-link" href="/konto?next=%2Fkonfigurator" target="_blank" rel="noreferrer">Otwórz logowanie w nowej karcie</Link>}<button className="save-config" onClick={saveConfig} disabled={!selectedCount}><Download size={15}/> Pobierz specyfikację JSON</button><p className="summary-disclaimer">Zgodność jest sprawdzana tylko na podstawie dostępnych danych.</p>{feedback && <p className="config-feedback" role="status">{feedback}</p>}</aside>
    </div>
    <div className="config-bottom-note"><Save size={15}/> Zapisane zestawy pojawią się w Twoim koncie klienta.</div>
  </div>
}
