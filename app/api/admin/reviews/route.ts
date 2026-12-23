import { NextResponse } from 'next/server'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'

export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const { id, status, version } = parsed.body
  if (Object.keys(parsed.body).some((key) => !['id', 'status', 'version'].includes(key)) || typeof id !== 'string' || !uuidPattern.test(id) || typeof version !== 'string' || !version || version.length > 80 || typeof status !== 'string' || !['approved', 'rejected', 'pending'].includes(status)) {
    return NextResponse.json({ error: 'Nieprawidłowa opinia lub status.' }, { status: 400 })
  }
  try {
    const rows = await getDatabase()<{ id: string }[]>`
      update public.product_reviews r set status = ${status}, updated_at = now()
      where r.id = ${id}::uuid and r.updated_at::text = ${version} and (${status} <> 'approved' or exists (
        select 1 from public.products p join public.order_items i on i.product_id = p.id
        join public.orders o on o.id = i.order_id
        where p.id = r.product_id and p.deleted_at is null and p.active = true
          and o.user_id = r.user_id and o.paid_at is not null and o.status <> 'cancelled'
      )) returning r.id
    `
    if (!rows[0]) return NextResponse.json({ error: 'Opinia zmieniła się, nie istnieje albo zakup lub produkt nie spełnia warunków publikacji. Odśwież listę.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Review moderation failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zmienić statusu opinii.' }, { status: 503 })
  }
}
