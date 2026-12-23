'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Save, Trash2 } from 'lucide-react'
import { accountMutation } from '@/lib/account-client'
import type { CustomerReview, ReviewProduct } from '@/lib/account-types'

const reviewStatus = { pending: 'Oczekuje na moderację', approved: 'Opublikowana', rejected: 'Odrzucona' } as const

export function AccountReviews({ reviews, products }: { reviews: CustomerReview[]; products: ReviewProduct[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const eligible = products.filter((product) => !reviews.some((review) => review.product_id === product.id))
  const save = async (event: FormEvent<HTMLFormElement>, review?: CustomerReview) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(review?.id ?? 'new'); setMessage(''); setError('')
    try {
      await accountMutation('/api/account/reviews', 'PUT', {
        productId: review?.product_id ?? values.get('productId'), displayName: values.get('displayName'),
        rating: Number(values.get('rating')), body: values.get('body'),
      })
      if (!review) form.reset()
      setMessage('Opinia została zapisana i oczekuje na moderację.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać opinii.')
    } finally { setBusy(null) }
  }
  const remove = async (review: CustomerReview) => {
    if (!window.confirm('Usunąć tę opinię?')) return
    setBusy(review.id); setMessage(''); setError('')
    try {
      await accountMutation('/api/account/reviews', 'DELETE', { id: review.id })
      setMessage('Opinia została usunięta.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się usunąć opinii.')
    } finally { setBusy(null) }
  }
  const fields = (review?: CustomerReview) => <>
    {!review && <label>Zakupiony produkt<select name="productId" required defaultValue=""><option value="" disabled>Wybierz produkt</option>{eligible.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}</select></label>}
    <label>Publiczna nazwa<input name="displayName" required minLength={2} maxLength={60} defaultValue={review?.display_name ?? 'Klient'}/><small>Będzie widoczna po publikacji opinii.</small></label>
    <label>Ocena<select name="rating" required defaultValue={review?.rating ?? ''}><option value="" disabled>Wybierz ocenę</option>{[5, 4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating} / 5</option>)}</select></label>
    <label className="account-form-wide">Opinia<textarea name="body" required minLength={10} maxLength={2000} rows={4} defaultValue={review?.body}/><small>Po zmianie opinia ponownie trafi do moderacji. Nie umieszczaj danych wrażliwych.</small></label>
  </>
  return <div className="account-stack">
    <p className="account-note">Opinie możesz dodać do produktów z potwierdzonych, nieanulowanych zakupów. Publikujemy je po moderacji.</p>
    {message && <p className="account-feedback" role="status">{message}</p>}{error && <p className="account-error" role="alert">{error}</p>}
    {reviews.map((review) => <details className="account-item" key={review.id}><summary><span><b>{review.product_name}</b><small>{review.rating}/5 · {reviewStatus[review.status]}</small></span><span>Edytuj</span></summary><div className="account-item-content"><form className="account-form" onSubmit={(event) => save(event, review)}>{fields(review)}<div className="account-form-actions"><button className="button-quiet" disabled={busy === review.id}><Save size={14}/> Zapisz opinię</button><button className="button-quiet account-delete" type="button" disabled={busy === review.id} onClick={() => remove(review)}><Trash2 size={14}/> Usuń</button></div></form></div></details>)}
    {eligible.length > 0 ? <details className="account-item"><summary><span><b>Dodaj opinię</b><small>Wybierz produkt z historii zakupów.</small></span></summary><div className="account-item-content"><form className="account-form" onSubmit={(event) => save(event)}>{fields()}<div className="account-form-actions"><button className="button-primary" disabled={busy === 'new'}><Save size={14}/>{busy === 'new' ? 'Zapisywanie…' : 'Wyślij do moderacji'}</button></div></form></div></details> : !reviews.length && <p className="account-empty">Nie masz jeszcze produktów kwalifikujących się do opinii.</p>}
  </div>
}
