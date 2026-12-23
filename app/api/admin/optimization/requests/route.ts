import { NextResponse } from 'next/server'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { optimizationStatuses, parseOptimizationPrice, type OptimizationRequest } from '@/lib/optimization'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'
const allowedStatuses = new Set<string>(optimizationStatuses.map((status) => status.key))

export async function POST(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const { query, status, page } = parsed.body
  if (Object.keys(parsed.body).some((key) => !['query', 'status', 'page'].includes(key)) || typeof query !== 'string' || query.trim().length > 120 || typeof status !== 'string' || (status !== 'all' && !allowedStatuses.has(status)) || !Number.isSafeInteger(page) || Number(page) < 1 || Number(page) > 10000) {
    return NextResponse.json({ error: 'Nieprawidłowe filtry zgłoszeń.' }, { status: 400 })
  }
  const search = query.trim()
  const digits = search.replace(/\D/g, '')
  const requestNumber = /^(?:OPT[-\s]*)?\d+$/i.test(search) ? digits.replace(/^0+/, '') || '0' : ''
  try {
    const rows = await getDatabase()<OptimizationRequest[]>`
      select id, request_number::text, client_name, phone, email, preferred_time, message, package_name,
        package_price_cents, package_features, request_data, status, agreed_price_cents, admin_notes,
        created_at::text, updated_at::text as version
      from public.optimization_requests
      where (${status} = 'all' or status = ${status}) and (
        ${search} = '' or position(lower(${search}) in lower(client_name)) > 0
        or position(lower(${search}) in lower(coalesce(email, ''))) > 0
        or position(lower(${search}) in lower(phone)) > 0
        or (${digits} <> '' and position(${digits} in phone_normalized) > 0)
        or (${requestNumber} <> '' and request_number::text = ${requestNumber})
      )
      order by created_at desc, request_number desc limit 21 offset ${(Number(page) - 1) * 20}
    `
    return NextResponse.json({ items: rows.slice(0, 20), hasNext: rows.length > 20 }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[VoltarisPC] Admin optimization search failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się pobrać zgłoszeń optymalizacji.' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 12_288)
  if (parsed.error) return parsed.error
  const { id, status, price, notes, version } = parsed.body
  const priceCents = parseOptimizationPrice(price)
  if (Object.keys(parsed.body).some((key) => !['id', 'status', 'price', 'notes', 'version'].includes(key)) || typeof id !== 'string' || !uuidPattern.test(id) || typeof status !== 'string' || !allowedStatuses.has(status) || priceCents === undefined || typeof notes !== 'string' || notes.length > 5000 || typeof version !== 'string' || !version || version.length > 80) {
    return NextResponse.json({ error: 'Sprawdź status, cenę i notatki zgłoszenia.' }, { status: 400 })
  }
  try {
    const rows = await getDatabase()<{ id: string; version: string }[]>`
      update public.optimization_requests set status = ${status}, agreed_price_cents = ${priceCents},
        admin_notes = ${notes.trim()}, updated_at = clock_timestamp()
      where id = ${id}::uuid and updated_at::text = ${version} returning id, updated_at::text as version
    `
    if (!rows[0]) return NextResponse.json({ error: 'Zgłoszenie zmieniło się lub nie istnieje. Odśwież listę przed zapisem.' }, { status: 409 })
    return NextResponse.json({ ok: true, version: rows[0].version })
  } catch (error) {
    console.error('[VoltarisPC] Admin optimization update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać zgłoszenia.' }, { status: 503 })
  }
}
