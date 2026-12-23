import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { authorizeAdminMutation, isProductImageUrl, readAdminJson } from '@/lib/admin-api'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'
const limits = {
  company_name: 120, company_details: 2000, contact_email: 254, contact_phone: 32,
  shipping_description: 3000, payment_description: 3000, seo_title: 120, seo_description: 300,
  announcement: 180, hero_message: 500, terms_text: 30000, privacy_text: 30000,
  cookies_text: 30000, returns_text: 30000, warranty_text: 30000,
} as const

export async function PUT(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 500_000)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (Object.keys(body).some((key) => !(key in limits) && !['logo_url', 'delivery_cost', 'stripe_enabled'].includes(key))) {
    return NextResponse.json({ error: 'Nieprawidłowe pola ustawień.' }, { status: 400 })
  }
  const text = {} as Record<keyof typeof limits, string>
  for (const [key, limit] of Object.entries(limits) as [keyof typeof limits, number][]) {
    const value = body[key]
    if (typeof value !== 'string' || value.length > limit) return NextResponse.json({ error: `Sprawdź pole ${key}.` }, { status: 400 })
    text[key] = value.trim()
  }
  const logo = body.logo_url
  const price = typeof body.delivery_cost === 'string' ? body.delivery_cost.trim().replace(',', '.') : ''
  if (!text.company_name || !text.seo_title || !text.seo_description || !/^\d{1,6}(?:\.\d{1,2})?$/.test(price) ||
    (text.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.contact_email)) ||
    (logo !== null && (typeof logo !== 'string' || !isProductImageUrl(logo))) || typeof body.stripe_enabled !== 'boolean') {
    return NextResponse.json({ error: 'Sprawdź nazwę firmy, SEO, kontakt, koszt dostawy i logo.' }, { status: 400 })
  }
  const [whole, fraction = ''] = price.split('.')
  const deliveryCost = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (deliveryCost > 10_000_000) return NextResponse.json({ error: 'Koszt dostawy jest zbyt wysoki.' }, { status: 400 })
  try {
    const rows = await getDatabase()<{ id: number }[]>`
      update public.store_settings set
        logo_url = ${logo}, company_name = ${text.company_name}, company_details = ${text.company_details},
        contact_email = ${text.contact_email}, contact_phone = ${text.contact_phone},
        shipping_description = ${text.shipping_description}, delivery_cost_cents = ${deliveryCost},
        payment_description = ${text.payment_description}, stripe_enabled = ${body.stripe_enabled},
        seo_title = ${text.seo_title}, seo_description = ${text.seo_description},
        announcement = ${text.announcement}, hero_message = ${text.hero_message},
        terms_text = ${text.terms_text}, privacy_text = ${text.privacy_text}, cookies_text = ${text.cookies_text},
        returns_text = ${text.returns_text}, warranty_text = ${text.warranty_text}, updated_at = now()
      where id = 1 returning id
    `
    if (!rows[0]) throw new Error('Store settings row is missing.')
    revalidatePath('/', 'layout')
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Store settings update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać ustawień sklepu.' }, { status: 503 })
  }
}
