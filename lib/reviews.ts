import 'server-only'
import { connection } from 'next/server'
import type { PublicReview } from '@/lib/account-types'
import { getDatabase } from '@/lib/postgres'

export async function getPublicReviews(productId: string | null, limit: number, offset = 0): Promise<PublicReview[]> {
  await connection()
  return getDatabase()<PublicReview[]>`
    select r.id, r.display_name, r.rating, r.body, r.created_at, p.name as product_name, p.slug as product_slug
    from public.product_reviews r join public.products p on p.id = r.product_id
    where r.status = 'approved' and p.active = true and p.deleted_at is null
      and (${productId}::uuid is null or p.id = ${productId}::uuid)
      and exists (
        select 1 from public.order_items i join public.orders o on o.id = i.order_id
        where i.product_id = r.product_id and o.user_id = r.user_id and o.paid_at is not null and o.status <> 'cancelled'
      )
    order by r.created_at desc, r.id desc limit ${limit} offset ${offset}
  `
}
