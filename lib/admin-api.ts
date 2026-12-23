import 'server-only'
import { NextResponse } from 'next/server'
import { getAdminAccess } from '@/lib/admin-access'
import { validateJsonMutation } from '@/lib/request-security'
export { readJsonBody as readAdminJson } from '@/lib/request-security'

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function authorizeAdminRead() {
  const access = await getAdminAccess()
  if (access.state === 'unauthenticated') return { error: NextResponse.json({ error: 'Zaloguj się do panelu.' }, { status: 401 }) }
  if (access.state === 'forbidden') return { error: NextResponse.json({ error: 'Brak uprawnień administratora.' }, { status: 403 }) }
  if (access.state !== 'authorized') return { error: NextResponse.json({ error: 'Nie udało się zweryfikować uprawnień.' }, { status: 503 }) }
  return { user: access.user }
}

export async function authorizeAdminMutation(request: Request) {
  const access = await authorizeAdminRead()
  if (access.error) return access
  const validationError = validateJsonMutation(request)
  if (validationError) return { error: validationError }
  return { user: access.user }
}

const productImagePath = /^\/storage\/v1\/object\/public\/product-images\/products\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i

export function isProductImageUrl(value: string) {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!projectUrl) return false
  try {
    const imageUrl = new URL(value)
    return imageUrl.protocol === 'https:'
      && imageUrl.origin === new URL(projectUrl).origin
      && productImagePath.test(imageUrl.pathname)
      && !imageUrl.search
      && !imageUrl.hash
  } catch {
    return false
  }
}
