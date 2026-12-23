import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { authorizeAdminMutation, authorizeAdminRead, readAdminJson } from '@/lib/admin-api'
import { getOptimizationCatalog } from '@/lib/optimization-data'
import { parseOptimizationPrice } from '@/lib/optimization'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await authorizeAdminRead()
  if (access.error) return access.error
  try {
    return NextResponse.json(await getOptimizationCatalog(), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[VoltarisPC] Admin optimization package lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się pobrać pakietów optymalizacji.' }, { status: 503 })
  }
}

export async function PUT(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 16_384)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (body.action === 'package') {
    const { code, name, features, price, active, version } = body
    const priceCents = parseOptimizationPrice(price)
    if (Object.keys(body).some((key) => !['action', 'code', 'name', 'features', 'price', 'active', 'version'].includes(key)) ||
      typeof code !== 'string' || !['basic', 'gaming', 'extreme'].includes(code) || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
      !Array.isArray(features) || features.length < 1 || features.length > 15 || features.some((item) => typeof item !== 'string' || !item.trim() || item.trim().length > 200) ||
      priceCents === undefined || typeof active !== 'boolean' || typeof version !== 'string' || !version || version.length > 80) {
      return NextResponse.json({ error: 'Sprawdź nazwę, cenę i zawartość pakietu.' }, { status: 400 })
    }
    try {
      const database = getDatabase()
      const rows = await database<{ version: string }[]>`
        update public.optimization_packages set name = ${name.trim()}, features = ${database.json(features.map((item) => item.trim()))},
          price_cents = ${priceCents}, active = ${active}, updated_at = clock_timestamp()
        where code = ${code} and updated_at::text = ${version} returning updated_at::text as version
      `
      if (!rows[0]) return NextResponse.json({ error: 'Pakiet zmienił się lub nie istnieje. Odśwież dane.' }, { status: 409 })
      revalidatePath('/optymalizacja-pc')
      return NextResponse.json({ ok: true, version: rows[0].version })
    } catch (error) {
      console.error('[VoltarisPC] Optimization package update failed.', error instanceof Error ? error.message : 'Unknown database error.')
      return NextResponse.json({ error: 'Nie udało się zapisać pakietu.' }, { status: 503 })
    }
  }
  if (body.action === 'settings') {
    const { accepting, notice, version } = body
    if (Object.keys(body).some((key) => !['action', 'accepting', 'notice', 'version'].includes(key)) ||
      typeof accepting !== 'boolean' || typeof notice !== 'string' || notice.length > 500 || typeof version !== 'string' || !version || version.length > 80) {
      return NextResponse.json({ error: 'Sprawdź ustawienia usługi.' }, { status: 400 })
    }
    try {
      const rows = await getDatabase()<{ version: string }[]>`
        update public.optimization_settings set accepting_requests = ${accepting}, notice = ${notice.trim()}, updated_at = clock_timestamp()
        where id = 1 and updated_at::text = ${version} returning updated_at::text as version
      `
      if (!rows[0]) return NextResponse.json({ error: 'Ustawienia zmieniły się lub nie istnieją. Odśwież dane.' }, { status: 409 })
      revalidatePath('/optymalizacja-pc')
      return NextResponse.json({ ok: true, version: rows[0].version })
    } catch (error) {
      console.error('[VoltarisPC] Optimization settings update failed.', error instanceof Error ? error.message : 'Unknown database error.')
      return NextResponse.json({ error: 'Nie udało się zapisać ustawień.' }, { status: 503 })
    }
  }
  return NextResponse.json({ error: 'Nieprawidłowa operacja.' }, { status: 400 })
}
