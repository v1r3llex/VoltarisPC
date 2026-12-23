import { NextResponse } from 'next/server'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody, validateJsonMutation } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const invalidRequest = validateJsonMutation(request)
  if (invalidRequest) return invalidRequest
  const parsed = await readJsonBody(request, 1024)
  if (parsed.error) return parsed.error
  if (Object.keys(parsed.body).length) return NextResponse.json({ error: 'Nieprawidłowe dane formularza.' }, { status: 400 })
  try {
    const database = getDatabase()
    const result = await database.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtext('voltaris-optimization-token'))`
      const settings = await transaction<{ accepting_requests: boolean }[]>`select accepting_requests from public.optimization_settings where id = 1`
      if (!settings[0] || !settings[0].accepting_requests) return { state: 'disabled' as const }
      await transaction`
        delete from public.optimization_form_tokens where id in (
          select id from public.optimization_form_tokens where expires_at < now() - interval '1 day' order by expires_at limit 500
        )
      `
      const recent = await transaction<{ count: number }[]>`select count(*)::int as count from public.optimization_form_tokens where issued_at > now() - interval '1 minute'`
      if (Number(recent[0]?.count) >= 300) return { state: 'limited' as const }
      const tokens = await transaction<{ id: string }[]>`insert into public.optimization_form_tokens default values returning id`
      if (!tokens[0]) throw new Error('Optimization form token was not created.')
      return { state: 'ready' as const, token: tokens[0].id }
    })
    if (result.state === 'disabled') return NextResponse.json({ error: 'Przyjmowanie zgłoszeń jest chwilowo wyłączone.' }, { status: 503 })
    if (result.state === 'limited') return NextResponse.json({ error: 'Dużo osób korzysta teraz z formularza. Spróbuj ponownie za minutę.' }, { status: 429, headers: { 'Retry-After': '60' } })
    return NextResponse.json({ token: result.token }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[VoltarisPC] Optimization form preparation failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się przygotować formularza. Spróbuj ponownie później.' }, { status: 503 })
  }
}
