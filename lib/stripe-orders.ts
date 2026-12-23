import 'server-only'
import { getDatabase } from '@/lib/postgres'

export async function cancelUnpaidOrder(orderId: string, sessionId: string | null) {
  const database = getDatabase()
  return database.begin(async (transaction) => {
    const cancelled = await transaction<{ id: string }[]>`
      update public.orders
      set status = 'cancelled',
          stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ${sessionId})
      where id = ${orderId}::uuid
        and status = 'awaiting_payment'
        and (${sessionId}::text is null or stripe_checkout_session_id is null or stripe_checkout_session_id = ${sessionId})
      returning id
    `
    if (!cancelled[0]) return false

    await transaction`
      update public.products as product
      set stock = least(100000, product.stock + item.quantity),
          updated_at = now()
      from (
        select product_id, sum(quantity)::integer as quantity
        from public.order_items
        where order_id = ${orderId}::uuid and product_id is not null
        group by product_id
      ) as item
      where item.product_id = product.id
    `
    return true
  })
}
