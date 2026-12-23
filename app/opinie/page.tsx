import Link from 'next/link'
import { connection } from 'next/server'
import { PublicReviews } from '@/components/public-reviews'
import { getPublicReviews } from '@/lib/reviews'

export const metadata = { title: 'Opinie klientów — VoltarisPC', description: 'Opinie klientów o zakupionych produktach.' }

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await connection()
  const query = await searchParams
  const parsedPage = Number(query.page ?? 1)
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 10000 ? parsedPage : 1
  try {
    const reviews = await getPublicReviews(null, 21, (page - 1) * 20)
    return <div className="inner-page info-page"><div className="breadcrumb"><Link href="/">Strona główna</Link><span>/</span>Opinie klientów</div><section className="info-hero"><span className="section-kicker">VOLTARISPC / VOICES</span><h1>Opinie klientów.</h1><p>Publikujemy moderowane opinie o produktach z potwierdzonych zakupów.</p></section><PublicReviews reviews={reviews.slice(0, 20)} showProduct/>{(page > 1 || reviews.length > 20) && <nav className="account-pagination" aria-label="Strony opinii">{page > 1 && <Link className="button-quiet" href={`/opinie?page=${page - 1}`}>Poprzednia</Link>}<span>Strona {page}</span>{reviews.length > 20 && <Link className="button-quiet" href={`/opinie?page=${page + 1}`}>Następna</Link>}</nav>}<div className="info-bottom-link"><span>MASZ ZAKUPIONY PRODUKT?</span><Link href="/konto?tab=reviews">Dodaj opinię w swoim koncie</Link></div></div>
  } catch (error) {
    console.error('[VoltarisPC] Public reviews unavailable.', error instanceof Error ? error.message : 'Unknown database error.')
    return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się pobrać opinii. Spróbuj ponownie później.</div></div>
  }
}
