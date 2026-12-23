import 'server-only'
import { NextResponse } from 'next/server'
import { getAccountAccess } from '@/lib/account-access'
import { validateJsonMutation } from '@/lib/request-security'

export async function authorizeAccount(request?: Request) {
  const access = await getAccountAccess()
  if (access.state === 'unauthenticated') return { error: NextResponse.json({ error: 'Zaloguj się do konta.' }, { status: 401 }) }
  if (access.state !== 'authorized') return { error: NextResponse.json({ error: 'Nie udało się zweryfikować konta.' }, { status: 503 }) }
  if (request) {
    const error = validateJsonMutation(request)
    if (error) return { error }
  }
  return { user: access.user }
}
