import { NextResponse } from 'next/server'
import { formatOptimizationNumber, optimizationConsent, optimizationRateLimit, parseOptimizationSubmission } from '@/lib/optimization'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody, validateJsonMutation } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const invalidRequest = validateJsonMutation(request)
  if (invalidRequest) return invalidRequest
  const parsed = await readJsonBody(request, 24_576)
  if (parsed.error) return parsed.error
  const validated = parseOptimizationSubmission(parsed.body)
  if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 })
  const { idempotencyKey, token, data, contact } = validated.value
  try {
    const database = getDatabase()
    const result = await database.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtext('voltaris-optimization-submit'))`
      const existing = await transaction<{ request_number: string; same: boolean }[]>`
        select request_number::text,
          (client_name = ${contact.name} and phone_normalized = ${contact.normalizedPhone}
            and email is not distinct from ${contact.email || null} and preferred_time is not distinct from ${contact.preferredTime || null}
            and message = ${contact.message} and request_data = ${database.json(data)}) as same
        from public.optimization_requests where idempotency_key = ${idempotencyKey}::uuid limit 1
      `
      if (existing[0]) return existing[0].same
        ? { state: 'saved' as const, number: existing[0].request_number }
        : { state: 'conflict' as const }

      const settings = await transaction<{ accepting_requests: boolean }[]>`select accepting_requests from public.optimization_settings where id = 1 for share`
      if (!settings[0] || !settings[0].accepting_requests) return { state: 'disabled' as const }
      const tokens = await transaction<{ valid: boolean; mature: boolean; consumed: boolean }[]>`
        select expires_at > now() as valid, issued_at <= now() - interval '2 seconds' as mature,
          consumed_at is not null as consumed
        from public.optimization_form_tokens where id = ${token}::uuid for update
      `
      if (!tokens[0] || !tokens[0].valid || tokens[0].consumed) return { state: 'token' as const }
      if (!tokens[0].mature) return { state: 'early' as const }

      const duplicate = await transaction<{ request_number: string }[]>`
        select request_number::text from public.optimization_requests
        where created_at > now() - interval '10 minutes' and client_name = ${contact.name}
          and phone_normalized = ${contact.normalizedPhone} and email is not distinct from ${contact.email || null}
          and preferred_time is not distinct from ${contact.preferredTime || null} and message = ${contact.message}
          and request_data = ${database.json(data)}
        order by created_at desc limit 1
      `
      if (duplicate[0]) return { state: 'saved' as const, number: duplicate[0].request_number }
      const limits = await transaction<{ by_phone: number; total: number }[]>`
        select (select count(*)::int from public.optimization_requests where phone_normalized = ${contact.normalizedPhone} and created_at > now() - interval '1 hour') as by_phone,
          (select count(*)::int from public.optimization_requests where created_at > now() - interval '1 minute') as total
      `
      if (!limits[0]) throw new Error('Optimization rate limits are unavailable.')
      const limit = optimizationRateLimit(Number(limits[0].by_phone), Number(limits[0].total))
      if (limit) return { state: limit }

      const packages = data.packageCode === 'advice'
        ? []
        : await transaction<{ name: string; price_cents: number | null; features: string[]; version: string }[]>`
            select name, price_cents, features, updated_at::text as version from public.optimization_packages where code = ${data.packageCode} and active = true for share
          `
      if (data.packageCode !== 'advice' && (!packages[0] || packages[0].version !== data.packageVersion)) return { state: 'package' as const }
      const selectedPackage = packages[0]
      const rows = await transaction<{ request_number: string }[]>`
        insert into public.optimization_requests (
          idempotency_key, client_name, phone, phone_normalized, email, preferred_time, message,
          package_code, package_name, package_price_cents, package_features, request_data, consent_text
        ) values (
          ${idempotencyKey}::uuid, ${contact.name}, ${contact.phone}, ${contact.normalizedPhone}, ${contact.email || null},
          ${contact.preferredTime || null}, ${contact.message},
          ${data.packageCode === 'advice' ? null : data.packageCode}, ${selectedPackage?.name ?? 'Pomoc w wyborze pakietu'},
          ${selectedPackage?.price_cents ?? null}, ${database.json(selectedPackage?.features ?? [])},
          ${database.json(data)}, ${optimizationConsent}
        ) returning request_number::text
      `
      if (!rows[0]) throw new Error('Optimization request insert returned no record.')
      await transaction`update public.optimization_form_tokens set consumed_at = now() where id = ${token}::uuid`
      return { state: 'saved' as const, number: rows[0].request_number }
    })
    if (result.state === 'saved') return NextResponse.json({ number: formatOptimizationNumber(result.number) }, { status: 201 })
    if (result.state === 'conflict') return NextResponse.json({ code: 'idempotency_conflict', error: 'Dane zgłoszenia zmieniły się. Spróbuj wysłać formularz ponownie.' }, { status: 409 })
    if (result.state === 'token') return NextResponse.json({ code: 'token_expired', error: 'Sesja formularza wygasła. Przygotuj formularz ponownie.' }, { status: 409 })
    if (result.state === 'early') return NextResponse.json({ error: 'Odczekaj chwilę przed wysłaniem zgłoszenia.' }, { status: 429, headers: { 'Retry-After': '2' } })
    if (result.state === 'phone_limited') return NextResponse.json({ error: 'Osiągnięto limit zgłoszeń dla tego numeru. Spróbuj ponownie za godzinę.' }, { status: 429, headers: { 'Retry-After': '3600' } })
    if (result.state === 'global_limited') return NextResponse.json({ error: 'Dużo osób korzysta teraz z formularza. Spróbuj ponownie za minutę.' }, { status: 429, headers: { 'Retry-After': '60' } })
    if (result.state === 'package') return NextResponse.json({ code: 'package_changed', error: 'Wybrany pakiet lub jego cena zmieniły się. Odśwież stronę i wybierz ponownie.' }, { status: 409 })
    return NextResponse.json({ error: 'Przyjmowanie zgłoszeń jest chwilowo wyłączone.' }, { status: 503 })
  } catch (error) {
    console.error('[VoltarisPC] Optimization request submission failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się wysłać zgłoszenia. Spróbuj ponownie później.' }, { status: 503 })
  }
}
