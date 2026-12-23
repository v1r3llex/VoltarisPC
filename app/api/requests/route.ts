import { NextResponse } from 'next/server'
import { getDatabase } from '@/lib/postgres'
import { getAccountAccess } from '@/lib/account-access'
import { readJsonBody, validateJsonMutation } from '@/lib/request-security'

export const runtime = 'nodejs'
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: Request) {
  const requestError = validateJsonMutation(request)
  if (requestError) return requestError
  const parsed = await readJsonBody(request, 16_384)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (clean(body.website, 200)) return NextResponse.json({ ok: true })

  const kind = clean(body.kind, 20)
  const name = clean(body.name, 120)
  const email = clean(body.email, 254).toLowerCase()
  const phone = clean(body.phone, 32)
  const message = clean(body.message, 3000)
  if (!['contact', 'service', 'quote'].includes(kind) || name.length < 2 || !emailPattern.test(email) || message.length < 5) return NextResponse.json({ error: 'Sprawdź wymagane pola formularza.' }, { status: 400 })

  try {
    const database = getDatabase()
    if (kind === 'contact') {
      await database`insert into public.contact_messages (name, email, message) values (${name}, ${email}, ${message})`
    } else if (kind === 'service') {
      const access = await getAccountAccess()
      if (access.state === 'unavailable') return NextResponse.json({ error: 'Nie udało się sprawdzić konta. Spróbuj ponownie później.' }, { status: 503 })
      const userId = access.state === 'authorized' ? access.user.id : null
      const serviceType = clean(body.serviceType, 100) || 'Zgłoszenie serwisowe'
      await database`insert into public.service_requests (user_id, customer_name, email, phone, service_type, description) values (${userId}::uuid, ${name}, ${email}, ${phone || null}, ${serviceType}, ${message})`
    } else {
      const budget = body.budget === '' || body.budget === undefined ? null : Number(body.budget)
      if (budget !== null && (!Number.isFinite(budget) || budget < 0 || budget > 1000000)) return NextResponse.json({ error: 'Podaj prawidłowy budżet.' }, { status: 400 })
      const budgetCents = budget !== null && Number.isFinite(budget) && budget >= 0 && budget <= 1000000 ? Math.round(budget * 100) : null
      const purpose = clean(body.purpose, 100) || 'Indywidualna wycena'
      const preferences = { cpu: clean(body.cpu, 100), gpu: clean(body.gpu, 100), details: clean(body.preferences, 500), message }
      await database`insert into public.quotations (customer_name, email, phone, budget_cents, purpose, preferences) values (${name}, ${email}, ${phone || null}, ${budgetCents}, ${purpose}, ${database.json(preferences)})`
    }
  } catch (error) {
    console.error('[VoltarisPC] Request submission failed:', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać zgłoszenia. Spróbuj ponownie później.' }, { status: 503 })
  }
  return NextResponse.json({ ok: true }, { status: 201 })
}
