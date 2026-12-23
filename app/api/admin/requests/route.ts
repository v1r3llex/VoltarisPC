import { NextResponse } from 'next/server'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { getConfigurationError, isComponentCategoryKey, type Configuration, type IncompatiblePair } from '@/lib/configurator'
import { getDatabase } from '@/lib/postgres'
import type { StoreProduct } from '@/lib/products'

export const runtime = 'nodejs'
const serviceStatuses = new Set(['new', 'diagnosis', 'repair', 'ready', 'completed', 'cancelled'])
const quoteStatuses = new Set(['new', 'in_progress', 'contacted', 'closed'])
const contactStatuses = new Set(['new', 'contacted', 'closed'])

export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 16_384)
  if (parsed.error) return parsed.error
  const body = parsed.body
  const { kind, id, status } = body
  if (typeof id !== 'string' || !uuidPattern.test(id) || typeof status !== 'string' || typeof kind !== 'string') {
    return NextResponse.json({ error: 'Nieprawidłowe zgłoszenie.' }, { status: 400 })
  }
  const allowedFields = kind === 'quote' ? ['kind', 'id', 'status', 'notes', 'productIds'] : kind === 'service' ? ['kind', 'id', 'status', 'notes'] : ['kind', 'id', 'status']
  if (Object.keys(body).some((key) => !allowedFields.includes(key))) return NextResponse.json({ error: 'Nieprawidłowe pola zgłoszenia.' }, { status: 400 })
  if ((kind === 'service' || kind === 'quote') && typeof body.notes !== 'string') return NextResponse.json({ error: 'Nieprawidłowa notatka.' }, { status: 400 })
  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (notes.length > 5000) return NextResponse.json({ error: 'Notatka może mieć maksymalnie 5000 znaków.' }, { status: 400 })

  try {
    const database = getDatabase()
    if (kind === 'service' && serviceStatuses.has(status)) {
      const saved = await database.begin(async (transaction) => {
        const rows = await transaction<{ status: string; admin_notes: string }[]>`select status, admin_notes from public.service_requests where id = ${id}::uuid for update`
        if (!rows[0]) return false
        if (rows[0].status !== status || rows[0].admin_notes !== notes) {
          await transaction`update public.service_requests set status = ${status}, admin_notes = ${notes}, updated_at = now() where id = ${id}::uuid`
          await transaction`insert into public.service_history (request_id, actor_user_id, status, notes) values (${id}::uuid, ${access.user.id}::uuid, ${status}, ${notes})`
        }
        return true
      })
      if (!saved) return NextResponse.json({ error: 'Zgłoszenie serwisowe nie istnieje.' }, { status: 404 })
    } else if (kind === 'quote' && quoteStatuses.has(status)) {
      if (!Array.isArray(body.productIds) || body.productIds.length > 20 || body.productIds.some((value) => typeof value !== 'string' || !uuidPattern.test(value)) || new Set(body.productIds).size !== body.productIds.length) {
        return NextResponse.json({ error: 'Nieprawidłowa konfiguracja wyceny.' }, { status: 400 })
      }
      const productIds: string[] = body.productIds
      const result = await database.begin(async (transaction) => {
        await transaction`lock table public.component_categories, public.component_incompatibilities in share mode`
        const products = productIds.length
          ? await transaction<StoreProduct[]>`select id, name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility from public.products where id = any(${productIds}::uuid[]) and deleted_at is null order by id for share`
          : []
        if (products.length !== productIds.length) return { error: 'Jeden z produktów nie jest już dostępny w katalogu.', status: 409 }
        const selected: Configuration = {}
        for (const product of products) {
          if (product.product_type !== 'component') continue
          const category = product.specs.category
          if (typeof category !== 'string' || !isComponentCategoryKey(category) || selected[category]) {
            return { error: 'Wybierz po jednym podzespole z każdej prawidłowej kategorii.', status: 409 }
          }
          selected[category] = product
        }
        const rules = await transaction<IncompatiblePair[]>`select product_a, product_b from public.component_incompatibilities`
        const issue = getConfigurationError(selected, rules)
        if (issue) return { error: issue, status: 409 }
        const rows = await transaction<{ id: string }[]>`
          update public.quotations set status = ${status}, admin_notes = ${notes},
            configuration = ${database.json(products.map((product) => ({ id: product.id, name: product.name, price_cents: Number(product.price_cents) })))}, updated_at = now()
          where id = ${id}::uuid returning id
        `
        return rows[0] ? null : { error: 'Wycena nie istnieje.', status: 404 }
      })
      if (result) return NextResponse.json({ error: result.error }, { status: result.status })
    } else if (kind === 'contact' && contactStatuses.has(status)) {
      const rows = await database<{ id: string }[]>`update public.contact_messages set status = ${status} where id = ${id}::uuid returning id`
      if (!rows[0]) return NextResponse.json({ error: 'Wiadomość nie istnieje.' }, { status: 404 })
    } else {
      return NextResponse.json({ error: 'Nieprawidłowy rodzaj lub status zgłoszenia.' }, { status: 400 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Admin request update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać zgłoszenia.' }, { status: 503 })
  }
}
