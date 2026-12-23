import { NextResponse } from 'next/server'
import { authorizeAccount } from '@/lib/account-api'
import { parseCustomerProfile } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function PUT(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 4096)
  if (parsed.error) return parsed.error
  const profile = parseCustomerProfile(parsed.body)
  if (!profile) return NextResponse.json({ error: 'Sprawdź dane osobowe i numer telefonu.' }, { status: 400 })
  try {
    await getDatabase()`
      insert into public.customer_profiles (user_id, first_name, last_name, phone)
      values (${access.user.id}::uuid, ${profile.firstName}, ${profile.lastName}, ${profile.phone})
      on conflict (user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name,
        phone = excluded.phone, updated_at = now()
    `
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Customer profile update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać danych.' }, { status: 503 })
  }
}
