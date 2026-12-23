import { NextResponse } from 'next/server'
import { authorizeAccount } from '@/lib/account-api'
import { accountUuidPattern } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function GET() {
  const access = await authorizeAccount()
  if (access.error) return access.error
  try {
    const rows = await getDatabase()<{ product_id: string }[]>`select product_id from public.product_favorites where user_id = ${access.user.id}::uuid`
    return NextResponse.json({ ids: rows.map((row) => row.product_id) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[VoltarisPC] Favorites lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się pobrać ulubionych produktów.' }, { status: 503 })
  }
}

export async function PUT(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 4096)
  if (parsed.error) return parsed.error
  const { productId, favorite } = parsed.body
  if (Object.keys(parsed.body).some((key) => !['productId', 'favorite'].includes(key)) || typeof productId !== 'string' || !accountUuidPattern.test(productId) || typeof favorite !== 'boolean') {
    return NextResponse.json({ error: 'Nieprawidłowy produkt.' }, { status: 400 })
  }
  try {
    const database = getDatabase()
    if (favorite) {
      const rows = await database<{ product_id: string }[]>`
        insert into public.product_favorites (user_id, product_id)
        select ${access.user.id}::uuid, id from public.products
        where id = ${productId}::uuid and active = true and deleted_at is null
        on conflict (user_id, product_id) do update set product_id = excluded.product_id
        returning product_id
      `
      if (!rows[0]) return NextResponse.json({ error: 'Produkt nie jest już dostępny.' }, { status: 404 })
    } else {
      await database`delete from public.product_favorites where user_id = ${access.user.id}::uuid and product_id = ${productId}::uuid`
    }
    return NextResponse.json({ productId, favorite })
  } catch (error) {
    console.error('[VoltarisPC] Favorite update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać ulubionego produktu.' }, { status: 503 })
  }
}
