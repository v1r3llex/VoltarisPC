import Link from 'next/link'
import { Star } from 'lucide-react'
import type { PublicReview } from '@/lib/account-types'

export function PublicReviews({ reviews, showProduct = false }: { reviews: PublicReview[]; showProduct?: boolean }) {
  if (!reviews.length) return <p className="account-empty">Nie ma jeszcze opublikowanych opinii.</p>
  return <div className="public-review-list">{reviews.map((review) => <article className="public-review" key={review.id}>
    <div className="public-review-heading"><div><b>{review.display_name}</b><small>Zweryfikowany zakup · {new Date(review.created_at).toLocaleDateString('pl-PL')}</small></div><span className="review-stars" aria-label={`Ocena ${review.rating} na 5`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={14} fill={star <= review.rating ? 'currentColor' : 'none'}/>)}</span></div>
    {showProduct && <Link className="text-link" href={`/produkt/${review.product_slug}`}>{review.product_name}</Link>}
    <p>{review.body}</p>
  </article>)}</div>
}
