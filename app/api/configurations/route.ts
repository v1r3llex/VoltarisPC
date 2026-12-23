import { NextResponse } from 'next/server'
import { getConfigurationError, isComponentCategoryKey, type Configuration, type IncompatiblePair } from '@/lib/configurator'
import { authorizeAccount } from '@/lib/account-api'
import { accountUuidPattern } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import type { StoreProduct } from '@/lib/products'
import { readJsonBody, validateJsonMutation } from '@/lib/request-security'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się, aby zapisać konfigurację.' }, { status: 401 })
  const requestError = validateJsonMutation(request)
  if (requestError) return requestError

  const parsed = await readJsonBody(request, 8192)
  if (parsed.error) return parsed.error
  const body = parsed.body
  if (Object.keys(body).some((key) => !['name', 'items'].includes(key))) return NextResponse.json({ error: 'Nieprawidłowe dane konfiguracji.' }, { status: 400 })
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 80 || !body.items || typeof body.items !== 'object' || Array.isArray(body.items)) return NextResponse.json({ error: 'Podaj nazwę i wybierz co najmniej jeden podzespół.' }, { status: 400 })
  const entries = Object.entries(body.items)
  if (!entries.length || entries.length > 20 || entries.some(([category, id]) => !isComponentCategoryKey(category) || typeof id !== 'string' || !uuidPattern.test(id))) {
    return NextResponse.json({ error: 'Konfiguracja zawiera nieprawidłowe pozycje.' }, { status: 400 })
  }

  const productIds = entries.map(([, id]) => String(id))
  if (new Set(productIds).size !== productIds.length) return NextResponse.json({ error: 'Ten sam produkt nie może zajmować kilku kategorii.' }, { status: 400 })

  try {
    const database = getDatabase()
    const result = await database.begin(async (transaction) => {
      await transaction`lock table public.component_categories, public.component_incompatibilities in share mode`
      const products = await transaction<StoreProduct[]>`
        select id, name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility
        from public.products where id = any(${productIds}::uuid[]) and product_type = 'component'
          and active = true and deleted_at is null and stock > 0 order by id for share
      `
      const categories = await transaction<{ key: string }[]>`select key from public.component_categories where active = true`
      const rules = await transaction<IncompatiblePair[]>`select product_a, product_b from public.component_incompatibilities`
      const activeCategories = new Set(categories.map((category) => category.key))
      const byId = new Map(products.map((product) => [product.id, product]))
      const selected: Configuration = {}
      for (const [category, id] of entries) {
        const product = byId.get(String(id))
        if (!product || !activeCategories.has(category) || product.specs.category !== category) return 'Jeden z podzespołów lub jego kategoria nie są już dostępne.'
        selected[category] = product
      }
      const issue = getConfigurationError(selected, rules)
      if (issue) return issue
      await transaction`insert into public.saved_configurations (user_id, name, items) values (${user.id}::uuid, ${name}, ${database.json(Object.fromEntries(entries) as Record<string, string>)})`
      return null
    })
    if (result) return NextResponse.json({ error: result }, { status: 409 })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (error) {
    console.error('[VoltarisPC] Configuration save failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać konfiguracji.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 4096)
  if (parsed.error) return parsed.error
  const id = parsed.body.id
  if (Object.keys(parsed.body).some((key) => key !== 'id') || typeof id !== 'string' || !accountUuidPattern.test(id)) return NextResponse.json({ error: 'Nieprawidłowa konfiguracja.' }, { status: 400 })
  try {
    const rows = await getDatabase()<{ id: string }[]>`delete from public.saved_configurations where id = ${id}::uuid and user_id = ${access.user.id}::uuid returning id`
    if (!rows[0]) return NextResponse.json({ error: 'Konfiguracja nie istnieje.' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Configuration deletion failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się usunąć konfiguracji.' }, { status: 503 })
  }
}
