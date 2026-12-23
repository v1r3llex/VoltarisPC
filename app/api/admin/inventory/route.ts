import { NextResponse } from 'next/server'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'
export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (Object.keys(body).some((key) => !['id', 'stock'].includes(key))) return NextResponse.json({ error: 'Niedozwolone pola.' }, { status: 400 })
  const id = typeof body.id === 'string' ? body.id : ''
  const stock = body.stock
  if (!uuidPattern.test(id) || !Number.isInteger(stock) || Number(stock) < 0 || Number(stock) > 100000) return NextResponse.json({ error: 'Stan musi być liczbą całkowitą od 0 do 100 000.' }, { status: 400 })

  try {
    const database = getDatabase()
    const rows = await database<{ id: string; stock: number }[]>`
      update public.products
      set stock = ${Number(stock)}, updated_at = now()
      where id = ${id}::uuid and deleted_at is null
      returning id, stock
    `
    if (!rows[0]) return NextResponse.json({ error: 'Produkt nie istnieje.' }, { status: 404 })
    return NextResponse.json({ id: rows[0].id, stock: Number(rows[0].stock) })
  } catch {
    console.error('[VoltarisPC] Admin inventory update failed.')
    return NextResponse.json({ error: 'Nie udało się zapisać stanu magazynowego.' }, { status: 503 })
  }
}
