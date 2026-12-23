import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { ProductDetailActions } from '@/components/product-detail-actions'
import { PublicReviews } from '@/components/public-reviews'
import { getProductBySlug } from '@/lib/products'
import { formatPrice, getProductIllustration } from '@/lib/product-presentation'
import { getPublicReviews } from '@/lib/reviews'
import type { PublicReview } from '@/lib/account-types'
export const dynamicParams = true
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const product = await getProductBySlug(slug); return { title: product ? `${product.name} — VoltarisPC` : 'Produkt — VoltarisPC', description: product?.description ?? 'Specyfikacja produktu VoltarisPC.' } }
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()
  const inStock = product.stock > 0
  let reviews: PublicReview[]
  let reviewsError = false
  try { reviews = await getPublicReviews(product.id, 6) } catch (error) {
    console.error('[VoltarisPC] Product reviews unavailable.', error instanceof Error ? error.message : 'Unknown database error.')
    reviewsError = true
    reviews = []
  }
  return <div className="inner-page product-detail"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span><Link href="/komputery">Komputery</Link><span>/</span>{product.name}</div><div className="detail-layout"><div className="detail-visual"><Image src={getProductIllustration(product)} alt={`Ilustracja poglądowa produktu ${product.name}`} fill sizes="(max-width: 760px) 100vw, 50vw" className="detail-product-image"/><div className="detail-visual-caption"><span>{product.brand.toUpperCase()}</span><small>ILUSTRACJA POGLĄDOWA · MODEL MOŻE SIĘ RÓŻNIĆ</small></div></div><div className="detail-copy"><div className="section-kicker">{product.brand} / {String(product.specs.category ?? product.product_type).toUpperCase()}</div><h1>{product.name}</h1><p>{product.description ?? 'Szczegóły produktu.'}</p><div className="detail-price">{formatPrice(product.price_cents)} <small>CENA</small></div><div className="detail-status"><span className={inStock ? 'in-stock-dot' : 'out-of-stock-dot'}/><div><b>{inStock ? 'Na stanie' : 'Brak na stanie'}</b><small>{inStock ? `${product.stock} szt. dostępne` : 'Obecnie nie można zamówić tego produktu.'}</small></div></div><ProductDetailActions product={product}/><div className="detail-assurance"><ShieldCheck size={17}/><span>Stan jest ponownie sprawdzany podczas składania zamówienia. Zamówienia wymagają płatności online przez Stripe.</span></div><div className="detail-spec-list"><span className="section-kicker">SPECYFIKACJA</span>{Object.entries(product.specs).map(([key, value]) => <div key={key}><span>{key.replace(/([A-Z])/g, ' $1')}</span><b>{Array.isArray(value) ? value.join(', ') : String(value)}</b></div>)}</div><Link href="/komputery" className="text-link"><ArrowLeft size={15}/> Wróć do komputerów</Link></div></div><section className="product-reviews"><div className="section-heading"><div><span className="section-kicker">ZWERYFIKOWANE ZAKUPY</span><h2>Opinie o produkcie</h2></div><Link className="text-link" href="/konto?tab=reviews">Dodaj opinię</Link></div>{reviewsError ? <p className="account-error" role="alert">Nie udało się pobrać opinii.</p> : <PublicReviews reviews={reviews}/>}</section></div>
}
