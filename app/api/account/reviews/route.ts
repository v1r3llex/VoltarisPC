import { NextResponse } from 'next/server'
import { authorizeAccount } from '@/lib/account-api'
import { accountUuidPattern, parseCustomerReview } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function PUT(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 8192)
  if (parsed.error) return parsed.error
  const review = parseCustomerReview(parsed.body)
  if (!review) return NextResponse.json({ error: 'Podaj produkt, nazwę publiczną, ocenę 1–5 i opinię (10–2000 znaków).' }, { status: 400 })
  try {
    const database = getDatabase()
    const saved = await database.begin(async (transaction) => {
      const products = await transaction<{ id: string }[]>`
        select p.id from public.products p
        where p.id = ${review.productId}::uuid and p.deleted_at is null and exists (
          select 1 from public.order_items i join public.orders o on o.id = i.order_id
          where i.product_id = p.id and o.user_id = ${access.user.id}::uuid
            and o.paid_at is not null and o.status <> 'cancelled'
        )
        for share
      `
      if (!products[0]) return false
      await transaction`
        insert into public.product_reviews (user_id, product_id, display_name, rating, body)
        values (${access.user.id}::uuid, ${review.productId}::uuid, ${review.displayName}, ${review.rating}, ${review.body})
        on conflict (user_id, product_id) do update set display_name = excluded.display_name, rating = excluded.rating,
          body = excluded.body, status = 'pending', updated_at = now()
      `
      return true
    })
    if (!saved) return NextResponse.json({ error: 'Opinię można dodać tylko do produktu z potwierdzonego, nieanulowanego zakupu.' }, { status: 403 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Customer review save failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać opinii.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 4096)
  if (parsed.error) return parsed.error
  const id = parsed.body.id
  if (Object.keys(parsed.body).some((key) => key !== 'id') || typeof id !== 'string' || !accountUuidPattern.test(id)) return NextResponse.json({ error: 'Nieprawidłowa opinia.' }, { status: 400 })
  try {
    const rows = await getDatabase()<{ id: string }[]>`delete from public.product_reviews where id = ${id}::uuid and user_id = ${access.user.id}::uuid returning id`
    if (!rows[0]) return NextResponse.json({ error: 'Opinia nie istnieje.' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Customer review deletion failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się usunąć opinii.' }, { status: 503 })
  }
}
