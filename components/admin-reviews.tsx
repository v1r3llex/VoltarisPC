'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Save } from 'lucide-react'
import { accountMutation } from '@/lib/account-client'
import type { AdminReview } from '@/lib/account-types'

export function AdminReviews({ reviews }: { reviews: AdminReview[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const submit = async (event: FormEvent<HTMLFormElement>, review: AdminReview) => {
    event.preventDefault()
    const status = new FormData(event.currentTarget).get('status')
    setBusy(review.id)
    setFeedback((current) => ({ ...current, [review.id]: '' }))
    try {
      await accountMutation('/api/admin/reviews', 'PATCH', { id: review.id, status, version: review.version })
      setFeedback((current) => ({ ...current, [review.id]: 'Status zapisany.' }))
      router.refresh()
    } catch (error) {
      setFeedback((current) => ({ ...current, [review.id]: error instanceof Error ? error.message : 'Nie udało się zapisać statusu.' }))
    } finally { setBusy(null) }
  }
  if (!reviews.length) return <div className="admin-empty">Brak opinii do wyświetlenia.</div>
  return <div className="admin-record-list">{reviews.map((review) => <article className="admin-record" key={review.id}>
    <div className="admin-record-heading"><div><span className="section-kicker">OPINIA / {new Date(review.created_at).toLocaleDateString('pl-PL')}</span><h3>{review.product_name}</h3><span>{review.display_name} · {review.rating}/5</span></div></div>
    <p className="admin-record-copy">{review.body}</p>
    <form className="admin-record-form" key={review.version} onSubmit={(event) => submit(event, review)}><label>Status<select name="status" defaultValue={review.status}><option value="pending">Oczekuje na moderację</option><option value="approved">Opublikowana</option><option value="rejected">Odrzucona</option></select></label><button className="button-quiet" disabled={busy === review.id}><Save size={14}/> Zapisz status</button>{feedback[review.id] && <span role="status">{feedback[review.id]}</span>}</form>
  </article>)}</div>
}
