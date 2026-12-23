import { NextResponse } from 'next/server'
import { authorizeAdminRead } from '@/lib/admin-api'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await authorizeAdminRead()
  if (access.error) return access.error
  try {
    const rows = await getDatabase()<{ new_count: number; latest: string }[]>`
      select count(*) filter (where status = 'new')::int as new_count, coalesce(max(request_number), 0)::text as latest
      from public.optimization_requests
    `
    if (!rows[0]) throw new Error('Optimization notification count is unavailable.')
    return NextResponse.json(rows[0], { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[VoltarisPC] Optimization notification lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się pobrać liczby zgłoszeń optymalizacji.' }, { status: 503 })
  }
}
