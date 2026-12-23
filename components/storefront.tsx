'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Cpu, Gauge, Menu, Minus, Monitor, Plus, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, Sparkles, UserRound, X, Zap } from 'lucide-react'
import type { StoreProduct } from '@/lib/products'
import type { StoreSettings } from '@/lib/store-settings'
import { formatPrice, getProductIllustration } from '@/lib/product-presentation'
import { FavoriteButton, FavoritesProvider } from '@/components/favorites'

type CartLine = { product: StoreProduct; quantity: number; configurationId?: string }
type CartApi = { lines: CartLine[]; ready: boolean; add: (product: StoreProduct) => boolean; addConfiguration: (products: StoreProduct[]) => boolean; remove: (id: string, configurationId?: string) => void; setQuantity: (id: string, quantity: number, configurationId?: string) => void; clear: () => void; total: number }

function restoreCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 20).flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || !('product' in entry) || !('quantity' in entry)) return []
    const product = entry.product as Partial<StoreProduct>
    const quantity = entry.quantity
    const configurationId = 'configurationId' in entry && typeof entry.configurationId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entry.configurationId) ? entry.configurationId : undefined
    if (typeof product.id !== 'string' || typeof product.name !== 'string' || typeof product.slug !== 'string' || typeof product.brand !== 'string' || (product.product_type !== 'pc' && product.product_type !== 'monitor' && product.product_type !== 'accessory' && product.product_type !== 'component') || !Number.isSafeInteger(product.price_cents) || Number(product.price_cents) < 0 || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 25 || (configurationId && (product.product_type !== 'component' || quantity !== 1))) return []
    return [{ product: { id: product.id.slice(0, 64), name: product.name.slice(0, 160), slug: product.slug.slice(0, 160), brand: product.brand.slice(0, 100), product_type: product.product_type, description: null, image_url: null, price_cents: Number(product.price_cents), stock: 0, specs: {}, compatibility: {} }, quantity: Number(quantity), ...(configurationId ? { configurationId } : {}) }]
  })
}
const CartContext = createContext<CartApi | null>(null)
export function useCart() {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('useCart must be used inside StoreShell')
  return cart
}

const links = [
  ['Komputery', '/komputery'], ['Podzespoły', '/podzespoly'], ['Konfigurator', '/konfigurator'], ['Monitory', '/monitory'], ['Akcesoria', '/akcesoria'], ['Serwis', '/serwis'], ['Optymalizacja PC', '/optymalizacja-pc'],
]

const scrollRevealSelector = [
  '.page-transition > .trust-strip',
  '.page-transition > .section-shell',
  '.page-transition > .service-banner',
  '.page-transition > .closing-cta',
  '.page-transition > .inner-page > .catalog-heading',
  '.page-transition > .inner-page > .catalog-toolbar',
  '.page-transition > .inner-page .product-grid > .product-card',
  '.page-transition > .inner-page > .detail-layout > *',
  '.page-transition > .inner-page .info-hero',
  '.page-transition > .inner-page .info-bullets > div',
  '.page-transition > .inner-page .info-copy > p',
  '.page-transition > .inner-page .form-section',
  '.page-transition > .inner-page .info-bottom-link',
  '.page-transition > .inner-page .auth-layout',
  '.page-transition > .inner-page .admin-locked',
  '.page-transition > .inner-page .admin-heading',
  '.page-transition > .inner-page .admin-metrics > article',
  '.page-transition > .inner-page .admin-section-heading',
  '.page-transition > .inner-page .admin-product-form',
  '.page-transition > .inner-page .admin-product',
  '.page-transition > .inner-page .admin-order',
  '.page-transition > .inner-page .admin-payment-notice',
  '.page-transition > .inner-page .account-heading',
  '.page-transition > .inner-page .account-panel',
  '.page-transition > .inner-page .cart-lines > .cart-line',
  '.page-transition > .inner-page .cart-summary',
  '.page-transition > .inner-page .empty-cart',
  '.page-transition > .inner-page .checkout-security',
  '.page-transition > .inner-page .checkout-layout > *',
  '.page-transition > .inner-page .order-confirmation',
].join(',')

type Branding = Pick<StoreSettings, 'company_name' | 'logo_url' | 'announcement'>

export function StoreShell({ children, branding }: { children: React.ReactNode; branding: Branding }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [ready, setReady] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('voltarispc-cart-v1')
      if (saved) setLines(restoreCart(JSON.parse(saved)))
    } catch {
      try { sessionStorage.removeItem('voltarispc-cart-v1') } catch {}
    }
    setReady(true)
  }, [])

  useEffect(() => {
    const page = document.querySelector<HTMLElement>('.page-transition')
    if (!page || !('IntersectionObserver' in window)) return

    const targets = new Set<HTMLElement>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const target = entry.target as HTMLElement
        target.dataset.scrollReveal = 'visible'
        observer.unobserve(target)
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' })

    const revealNode = (node: Node) => {
      if (!(node instanceof HTMLElement)) return
      const candidates = [
        ...(node.matches(scrollRevealSelector) ? [node] : []),
        ...node.querySelectorAll<HTMLElement>(scrollRevealSelector),
      ]
      for (const target of candidates) {
        if (targets.has(target)) continue
        targets.add(target)
        target.dataset.scrollReveal = 'pending'
        target.style.setProperty('--reveal-delay', `${(targets.size - 1) % 4 * 65}ms`)
        observer.observe(target)
      }
    }

    const removeNode = (node: Node) => {
      for (const target of targets) {
        if (target !== node && (!(node instanceof HTMLElement) || !node.contains(target))) continue
        observer.unobserve(target)
        target.removeAttribute('data-scroll-reveal')
        target.style.removeProperty('--reveal-delay')
        targets.delete(target)
      }
    }

    revealNode(page)
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach(removeNode)
        record.addedNodes.forEach(revealNode)
      }
    })
    mutations.observe(page, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      observer.disconnect()
      targets.forEach((target) => {
        target.removeAttribute('data-scroll-reveal')
        target.style.removeProperty('--reveal-delay')
      })
    }
  }, [pathname])

  useEffect(() => {
    if (!ready) return
    try { sessionStorage.setItem('voltarispc-cart-v1', JSON.stringify(lines)) } catch {}
  }, [lines, ready])

  const add = (product: StoreProduct) => {
    if (product.stock < 1 || lines.reduce((sum, line) => sum + line.quantity, 0) >= 25) return false
    if (lines.filter((line) => line.product.id === product.id).reduce((sum, line) => sum + line.quantity, 0) >= product.stock) return false
    const found = lines.find((line) => line.product.id === product.id && !line.configurationId)
    if (!found && lines.length >= 20) return false
    if (found && found.quantity >= Math.min(25, product.stock)) return false
    setLines((current) => {
      const currentLine = current.find((line) => line.product.id === product.id && !line.configurationId)
      if (currentLine) {
        if (currentLine.quantity >= Math.min(25, product.stock)) return current
        return current.map((line) => line.product.id === product.id && !line.configurationId ? { product, quantity: line.quantity + 1 } : line)
      }
      return [...current, { product, quantity: 1 }]
    })
    return true
  }
  const addConfiguration = (products: StoreProduct[]) => {
    if (!products.length || products.some((product) => product.product_type !== 'component' || product.stock < 1 || lines.filter((line) => line.product.id === product.id).reduce((sum, line) => sum + line.quantity, 0) >= product.stock) || new Set(products.map((product) => product.id)).size !== products.length || lines.length + products.length > 20 || lines.reduce((sum, line) => sum + line.quantity, 0) + products.length > 25) return false
    const configurationId = crypto.randomUUID()
    setLines((current) => [...current, ...products.map((product) => ({ product, quantity: 1, configurationId }))])
    return true
  }
  const remove = (id: string, configurationId?: string) => setLines((current) => current.filter((line) => line.product.id !== id || line.configurationId !== configurationId))
  const setQuantity = (id: string, quantity: number, configurationId?: string) => setLines((current) => current.map((line) => line.product.id === id && line.configurationId === configurationId && !configurationId ? { ...line, quantity: Math.max(1, Math.min(25 - current.reduce((sum, other) => sum + (other === line ? 0 : other.quantity), 0), quantity)) } : line))
  const clear = () => setLines([])
  const total = lines.reduce((sum, line) => sum + line.product.price_cents * line.quantity, 0)
  const cart = useMemo(() => ({ lines, ready, add, addConfiguration, remove, setQuantity, clear, total }), [lines, ready, total])
  return <FavoritesProvider><CartContext.Provider value={cart}><SiteHeader branding={branding} cartCount={lines.reduce((sum, line) => sum + line.quantity, 0)} /><main><div className="page-transition" key={pathname}>{children}</div></main><SiteFooter branding={branding}/></CartContext.Provider></FavoritesProvider>
}

function Brand({ branding }: { branding: Branding }) {
  return <Link href="/" className="brand" aria-label={`${branding.company_name} — strona główna`}>{branding.logo_url ? <Image className="brand-logo" src={branding.logo_url} alt={branding.company_name} width={170} height={48}/> : <><span className="brand-mark"><Zap size={20} fill="currentColor" strokeWidth={1.5}/></span><span>{branding.company_name === 'VoltarisPC' ? <>VOLTARIS<span className="brand-light">PC</span></> : branding.company_name}<small>POWER YOUR SETUP.</small></span></>}</Link>
}

function SiteHeader({ cartCount, branding }: { cartCount: number; branding: Branding }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  return <div className="site-chrome">
    {branding.announcement && <div className="announcement"><span>{branding.announcement}</span><Link href="/komputery">Poznaj gotowe zestawy <ArrowUpRight size={13}/></Link></div>}
    <header className="site-header">
      <Brand branding={branding}/>
      <nav className="desktop-nav" aria-label="Główna nawigacja">{links.map(([label, href]) => <Link className={pathname === href ? 'nav-link active' : 'nav-link'} href={href} key={href}>{label}</Link>)}</nav>
      <div className="header-actions"><Link href="/szukaj" aria-label="Szukaj" className="icon-button"><Search size={18}/></Link><Link href="/konto" aria-label="Konto klienta" className="icon-button account-icon"><UserRound size={17}/></Link><Link href="/koszyk" aria-label={`Koszyk, ${cartCount} produktów`} className="cart-link"><ShoppingBag size={17}/><span>Koszyk</span><b>{cartCount}</b></Link><button className="mobile-menu icon-button" aria-label={mobileOpen ? 'Zamknij menu' : 'Otwórz menu'} onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X size={20}/> : <Menu size={20}/>}</button></div>
    </header>
    {mobileOpen && <nav className="mobile-nav" aria-label="Menu mobilne">{links.map(([label, href]) => <Link key={href} href={href} onClick={() => setMobileOpen(false)}>{label}<ArrowRight size={15}/></Link>)}<Link href="/kontakt" onClick={() => setMobileOpen(false)}>Kontakt<ArrowRight size={15}/></Link><Link href="/konto" onClick={() => setMobileOpen(false)}>Moje konto<ArrowRight size={15}/></Link></nav>}
  </div>
}

export function SiteFooter({ branding }: { branding: Branding }) {
  return <footer className="site-footer"><div className="footer-top"><Brand branding={branding}/><p>Sprzęt, który nadąża za Twoimi planami.</p><Link href="/komputery" className="footer-cta">Zobacz komputery <ArrowUpRight size={16}/></Link></div><div className="footer-columns"><div><span className="footer-label">SKLEP</span><Link href="/komputery">Komputery</Link><Link href="/podzespoly">Podzespoły</Link><Link href="/konfigurator">Konfigurator</Link><Link href="/monitory">Monitory</Link><Link href="/akcesoria">Akcesoria</Link></div><div><span className="footer-label">USŁUGI</span><Link href="/wycena">Wycena indywidualna</Link><Link href="/serwis">Serwis komputerowy</Link><Link href="/optymalizacja-pc">Optymalizacja PC</Link><Link href="/sledzenie">Śledzenie zamówienia</Link></div><div><span className="footer-label">POMOC</span><Link href="/faq">FAQ</Link><Link href="/kontakt">Kontakt</Link><Link href="/dostawa-i-platnosc">Dostawa i płatność</Link><Link href="/zwroty-i-reklamacje">Zwroty i reklamacje</Link></div><div><span className="footer-label">INFORMACJE</span><Link href="/o-nas">O VoltarisPC</Link><Link href="/regulamin">Regulamin</Link><Link href="/polityka-prywatnosci">Polityka prywatności</Link><Link href="/gwarancja">Gwarancja</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {branding.company_name}</span><span>POWER YOUR SETUP.</span><span className="demo-note">Zamówienia opłacane online przez Stripe.</span></div></footer>
}

export function HomePage({ products, heroMessage }: { products: StoreProduct[]; heroMessage: string }) {
  const pcs = products.filter((product) => product.product_type === 'pc').slice(0, 3)
  return <>
    <section className="hero-wrap"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> VOLTARISPC / CUSTOM SYSTEMS</div><h1>TWÓJ KOMPUTER.<br/><span>TWOJE ZASADY.</span></h1><p>{heroMessage}</p><div className="hero-actions"><Link className="button-primary" href="/komputery">Zobacz komputery <ArrowRight size={17}/></Link><Link className="button-text" href="/wycena">Poproś o wycenę</Link></div><div className="hero-proof"><span><Check size={14}/> Montaż i testy</span><span><Check size={14}/> Wsparcie po zakupie</span></div></div><div className="hero-visual"><Image src="/images/voltaris-hero.png" alt="Komputer VoltarisPC z niebieskim podświetleniem wewnątrz obudowy" fill priority sizes="(max-width: 760px) 100vw, 60vw"/><div className="hero-image-caption"><span>VP / 001</span><span>SYSTEM BUILT AROUND YOU</span></div><div className="hero-side-label">ENGINEERED FOR YOUR NEXT</div></div><div className="hero-index"><span>01</span><span className="index-rule"/><span>03</span></div></section>
    <div className="trust-strip"><span><ShieldCheck size={16}/> Każdy zestaw testujemy</span><span><Cpu size={16}/> Konfiguracja bez zgadywania</span><span><Gauge size={16}/> Dobór do Twoich zadań</span><span><Monitor size={16}/> Wsparcie po zakupie</span></div>
    <section className="section-shell catalog-section"><div className="section-heading"><div><div className="section-kicker">01 / GOTOWE DO DZIAŁANIA</div><h2>Wybrane zestawy</h2></div><Link className="text-link" href="/komputery">Wszystkie komputery <ArrowRight size={16}/></Link></div>{pcs.length ? <ProductGrid products={pcs}/> : <div className="empty-catalog"><span>01</span><div><h3>Katalog zestawów jest w przygotowaniu</h3><p>Poproś o indywidualną wycenę komputera dopasowanego do Twoich potrzeb.</p></div><Link href="/wycena">Poproś o wycenę <ArrowRight size={16}/></Link></div>}</section>
    <section className="service-banner home-optimization"><div className="service-mark"><Gauge size={23}/><span>V / BOOST</span></div><div><div className="section-kicker">OPTYMALIZACJA / TWÓJ PROFIL WYDAJNOŚCI</div><h2>Twój komputer. Twoje priorytety.</h2><p>Powiedz nam, co chcesz poprawić — dobierzemy zakres optymalizacji do Twojego sprzętu.</p></div><Link className="button-secondary" href="/optymalizacja-pc">Poznaj optymalizację <ArrowUpRight size={16}/></Link></section>
    <section className="service-banner"><div className="service-mark"><Sparkles size={22}/><span>V / SERVICE</span></div><div><div className="section-kicker">MONTAŻ · DIAGNOSTYKA · OPIEKA</div><h2>Dobry zestaw to początek.</h2><p>Możemy złożyć, sprawdzić i przygotować komputer do pracy.</p></div><Link className="button-secondary" href="/serwis">Poznaj serwis <ArrowUpRight size={16}/></Link></section>
    <section className="section-shell principles"><div className="section-kicker">03 / DLACZEGO VOLTARIS</div><div className="principle-grid"><article><span>01</span><h3>Sprawdzone zestawy</h3><p>Komputery przygotowane do gier, pracy i twórczości.</p></article><article><span>02</span><h3>Wsparcie w wyborze</h3><p>Jeśli nie wiesz, który komputer wybrać, pomożemy dopasować go do Twoich potrzeb.</p></article><article><span>03</span><h3>Jasne zasady</h3><p>Stan magazynowy jest widoczny przy produkcie; płatność online obsługuje Stripe.</p></article></div></section>
    <section className="closing-cta"><div className="section-kicker">VOLTARISPC / POWER YOUR SETUP.</div><h2>Masz plan.<br/><span>Wybierz swój komputer.</span></h2><Link className="button-primary" href="/komputery">Zobacz komputery <ArrowRight size={16}/></Link></section>
  </>
}

export function ProductGrid({ products }: { products: StoreProduct[] }) {
  const { add } = useCart()
  if (!products.length) return <div className="empty-catalog compact-empty"><span>—</span><div><h3>Brak produktów w tej kategorii</h3><p>Asortyment można uzupełnić z poziomu bazy sklepu.</p></div></div>
  return <div className="product-grid">{products.map((product, index) => { const inStock = product.stock > 0; return <article className="product-card" key={product.id}><FavoriteButton productId={product.id} productName={product.name} compact/><Link href={`/produkt/${product.slug}`} className="product-image"><Image src={getProductIllustration(product)} alt={`Ilustracja poglądowa produktu ${product.name}`} fill sizes="(max-width: 700px) 90vw, 30vw" className="product-art"/><span className="product-index">VP / {String(index + 1).padStart(2, '0')}</span><span className="product-type">{product.product_type === 'pc' ? 'GOTOWY ZESTAW' : product.product_type === 'monitor' ? 'MONITOR' : product.product_type === 'accessory' ? 'AKCESORIUM' : String(product.specs.category ?? 'PODZESPÓŁ').toUpperCase()}</span><span className="product-illustration-label">Ilustracja poglądowa</span></Link><div className="product-meta"><span>{product.brand}</span><span className={`stock-note${inStock ? '' : ' out-of-stock'}`}>{inStock ? `Na stanie: ${product.stock}` : 'Brak na stanie'}</span></div><Link href={`/produkt/${product.slug}`} className="product-name">{product.name}</Link><div className="product-bottom"><b>{formatPrice(product.price_cents)}<small> cena</small></b><button type="button" className="add-icon" aria-label={inStock ? `Dodaj ${product.name} do koszyka` : `${product.name} — brak na stanie`} title={inStock ? 'Dodaj do koszyka' : 'Brak na stanie'} disabled={!inStock} onClick={() => add(product)}><Plus size={17}/></button></div></article>})}</div>
}

export function CatalogPage({ title, description, products }: { title: string; description: string; products: StoreProduct[] }) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('featured')
  const [availableOnly, setAvailableOnly] = useState(false)
  const filtered = products.filter((product) => `${product.name} ${product.brand}`.toLowerCase().includes(search.toLowerCase()) && (!availableOnly || product.stock > 0)).sort((a, b) => sort === 'price-low' ? a.price_cents - b.price_cents : sort === 'price-high' ? b.price_cents - a.price_cents : a.name.localeCompare(b.name))
  return <div className="inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>{title}</div><div className="catalog-heading"><div className="section-kicker">VOLTARISPC / SKLEP</div><h1>{title}</h1><p>{description}</p></div><div className="catalog-toolbar"><label className="catalog-search"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Szukaj po nazwie lub producencie" aria-label="Szukaj produktów"/></label><label className="catalog-sort"><SlidersHorizontal size={16}/><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sortuj produkty"><option value="featured">Sortuj: polecane</option><option value="price-low">Cena: od najniższej</option><option value="price-high">Cena: od najwyższej</option><option value="name">Nazwa: A–Z</option></select></label><label className="availability-filter"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)}/> Tylko dostępne</label><span className="result-count">{filtered.length} pozycji w katalogu</span></div><ProductGrid products={filtered}/></div>
}

export function CartPage() {
  const { lines, ready, remove, setQuantity, total } = useCart()
  if (!ready) return <div className="inner-page"><div className="checkout-loading" aria-busy="true">Przygotowujemy koszyk…</div></div>
  return <div className="inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Koszyk</div><div className="catalog-heading"><div className="section-kicker">TWOJE WYBORY / KOSZYK</div><h1>Twój koszyk</h1><p>Koszyk jest zachowywany w tej karcie na czas bieżącej sesji.</p></div>{lines.length ? <div className="cart-layout"><div className="cart-lines">{lines.map(({ product, quantity, configurationId }) => <article className="cart-line" key={`${product.id}-${configurationId ?? 'single'}`}><div className="cart-thumb"><Cpu size={24}/></div><div className="cart-product"><span>{product.brand}{configurationId ? ` · Konfiguracja ${configurationId.slice(0, 8).toUpperCase()}` : ''}</span><h3>{product.name}</h3><small>{product.stock > 0 ? `Na stanie: ${product.stock}` : 'Stan będzie ponownie sprawdzony przy zamówieniu'}</small></div><div className="quantity-control">{!configurationId && <button aria-label="Zmniejsz ilość" onClick={() => setQuantity(product.id, quantity - 1)}><Minus size={14}/></button>}<span>{quantity}</span>{!configurationId && <button aria-label="Zwiększ ilość" onClick={() => setQuantity(product.id, quantity + 1)}><Plus size={14}/></button>}</div><b>{formatPrice(product.price_cents * quantity)}</b><button className="remove-button" aria-label={`Usuń ${product.name}`} onClick={() => remove(product.id, configurationId)}><X size={16}/></button></article>)}</div><aside className="cart-summary"><span className="section-kicker">PODSUMOWANIE</span><div><span>Suma produktów</span><b>{formatPrice(total)}</b></div><small>Cena i dostępność są weryfikowane ponownie przy składaniu zamówienia.</small><Link className="button-primary" href="/zamowienie">Przejdź do zamówienia <ArrowRight size={16}/></Link><p>Zapłacisz online przez Stripe.</p><Link href="/wycena" className="text-link">Poproś o indywidualną wycenę <ArrowRight size={15}/></Link></aside></div> : <div className="empty-cart"><ShoppingBag size={28}/><h2>Na razie jest tu pusto</h2><p>Dodaj produkty ze sklepu, aby kontynuować.</p><Link className="button-primary" href="/komputery">Przeglądaj komputery <ArrowRight size={16}/></Link></div>}</div>
}

export function SearchPage({ products }: { products: StoreProduct[] }) {
  const [query, setQuery] = useState('')
  const found = query.length > 1 ? products.filter((product) => `${product.name} ${product.brand}`.toLowerCase().includes(query.toLowerCase())) : []
  return <div className="inner-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Szukaj</div><div className="catalog-heading"><div className="section-kicker">VOLTARISPC / WYSZUKIWARKA</div><h1>Znajdź swój sprzęt.</h1></div><label className="search-page-input"><Search size={20}/><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nazwa, model lub producent" aria-label="Wyszukaj produkty"/></label>{query.length > 1 && <ProductGrid products={found}/>}</div>
}
