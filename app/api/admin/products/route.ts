import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { authorizeAdminMutation, isProductImageUrl, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { isComponentCategoryKey } from '@/lib/configurator'
import { getDatabase } from '@/lib/postgres'
import { formatSpecificationValue } from '@/lib/product-presentation'

export const runtime = 'nodejs'

const productTypes = new Set(['pc', 'component', 'monitor', 'accessory'])
const fields = new Set([
  'id', 'version', 'name', 'brand', 'productType', 'description', 'price', 'stock', 'active', 'imageUrl',
  'specifications', 'category', 'recommended', 'socket', 'memory', 'formFactor', 'sockets',
  'lengthMm', 'gpuClearanceMm', 'minPsuW', 'wattage', 'boardFormFactors',
])
const reservedSpecs = new Set(['category', 'recommended', 'socket', 'memory', 'formFactor', 'sockets', 'lengthMm', 'gpuClearanceMm', 'minPsuW', 'wattage', 'boardFormFactors'])
const slugify = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 150).replace(/-+$/g, '')

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

function parseProduct(body: Record<string, unknown>) {
  const invalid = (error: string) => ({ error })
  if (Object.keys(body).some((key) => !fields.has(key))) return invalid('Niedozwolone pola produktu.')
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const brand = typeof body.brand === 'string' ? body.brand.trim() : ''
  const productType = typeof body.productType === 'string' ? body.productType : ''
  const description = typeof body.description === 'string' ? body.description.trim() : ''
  const price = typeof body.price === 'string' ? body.price.trim().replace(',', '.') : ''
  const imageUrl = body.imageUrl === null || body.imageUrl === undefined ? null : typeof body.imageUrl === 'string' ? body.imageUrl : ''
  const specifications = typeof body.specifications === 'string' ? body.specifications.trim() : ''
  if (name.length < 2 || name.length > 160 || !brand || brand.length > 100 || !productTypes.has(productType) || description.length > 3000 || specifications.length > 3000) {
    return invalid('Sprawdź nazwę, producenta, typ i opis produktu.')
  }
  if (imageUrl !== null && !isProductImageUrl(imageUrl) && !/^\/images\/(?!.*\.\.)[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/i.test(imageUrl)) {
    return invalid('Zdjęcie musi pochodzić z magazynu zdjęć produktów.')
  }
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) return invalid('Podaj prawidłową cenę od 0,01 do 1 000 000,00 zł.')
  const [whole, fraction = ''] = price.split('.')
  const priceCents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (priceCents < 1 || priceCents > 100_000_000) return invalid('Podaj prawidłową cenę od 0,01 do 1 000 000,00 zł.')
  if (!Number.isInteger(body.stock) || Number(body.stock) < 0 || Number(body.stock) > 100_000 || typeof body.active !== 'boolean') {
    return invalid('Sprawdź stan magazynowy i status publikacji.')
  }

  const specs: Record<string, JsonValue> = {}
  const compatibility: Record<string, JsonValue> = {}
  const lines = specifications.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length > 20) return invalid('Możesz dodać maksymalnie 20 pozycji specyfikacji.')
  const labels = new Set<string>()
  for (const line of lines) {
    const separator = line.indexOf(':')
    const label = separator > 0 ? line.slice(0, separator).trim() : ''
    const value = separator > 0 ? line.slice(separator + 1).trim() : ''
    const normalized = label.toLocaleLowerCase('pl-PL')
    if (!label || !value || label.length > 60 || value.length > 250 || labels.has(normalized) || (productType === 'component' && [...reservedSpecs].some((key) => key.toLowerCase() === normalized))) {
      return invalid('Specyfikacja wymaga unikalnych pozycji „Nazwa: wartość”; pola zgodności uzupełnij osobno.')
    }
    labels.add(normalized)
    specs[label] = value
  }

  let category = ''
  if (productType === 'component') {
    category = typeof body.category === 'string' ? body.category : ''
    if (!isComponentCategoryKey(category) || typeof body.recommended !== 'boolean') return invalid('Wybierz kategorię i status polecenia podzespołu.')
    specs.category = category
    specs.recommended = body.recommended
    for (const key of ['socket', 'memory', 'formFactor'] as const) {
      const value = typeof body[key] === 'string' ? body[key].trim() : ''
      if (value.length > 100) return invalid('Parametr techniczny jest zbyt długi.')
      if (value) specs[key] = value
    }
    for (const key of ['sockets', 'boardFormFactors'] as const) {
      const value = typeof body[key] === 'string' ? body[key].trim() : ''
      const values = value ? value.split(',').map((entry) => entry.trim()).filter(Boolean) : []
      if (values.length > 20 || values.some((entry) => entry.length > 60)) return invalid('Lista zgodności jest zbyt długa.')
      if (values.length) compatibility[key] = [...new Set(values)]
    }
    for (const key of ['lengthMm', 'gpuClearanceMm', 'minPsuW', 'wattage'] as const) {
      const value = typeof body[key] === 'string' ? body[key].trim() : ''
      if (value && (!/^\d{1,6}$/.test(value) || Number(value) < 1)) return invalid('Wymiary i moc muszą być dodatnimi liczbami całkowitymi.')
      if (value) compatibility[key] = Number(value)
    }
  }
  const slug = slugify(name)
  if (!slug) return invalid('Nazwa nie tworzy prawidłowego adresu produktu.')
  return { product: { name, brand, productType, description, priceCents, stock: Number(body.stock), active: body.active, imageUrl, specs, compatibility, category, slug } }
}

async function saveProduct(request: Request, editing: boolean) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 16_384)
  if (parsed.error) return parsed.error
  const result = parseProduct(parsed.body)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })
  const product = result.product
  const id = typeof parsed.body.id === 'string' ? parsed.body.id : ''
  const version = typeof parsed.body.version === 'string' ? parsed.body.version : ''
  if ((editing && (!uuidPattern.test(id) || !version || version.length > 80)) || (!editing && ('id' in parsed.body || 'version' in parsed.body))) return NextResponse.json({ error: 'Nieprawidłowy identyfikator lub wersja produktu.' }, { status: 400 })

  try {
    const database = getDatabase()
    const saved = await database.begin(async (transaction) => {
      if (product.productType === 'component') {
        const categories = await transaction<{ key: string }[]>`select key from public.component_categories where key = ${product.category} for share`
        const manufacturers = await transaction<{ name: string }[]>`select name from public.component_manufacturers where lower(name) = lower(${product.brand}) for share`
        if (!categories[0] || !manufacturers[0]) return { error: 'Wybierz kategorię i producenta z listy konfiguratora.', status: 400 }
        product.brand = manufacturers[0].name
      }
      if (editing) {
        const existing = await transaction<{ product_type: string; version: string; specs: Record<string, JsonValue>; compatibility: Record<string, JsonValue> }[]>`select product_type, updated_at::text as version, specs, compatibility from public.products where id = ${id}::uuid and deleted_at is null for update`
        if (!existing[0]) return { error: 'Produkt nie istnieje.', status: 404 }
        if (existing[0].version !== version) return { error: 'Produkt lub jego stan zmienił się od otwarcia formularza. Odśwież stronę i sprawdź dane.', status: 409 }
        if ((existing[0].product_type === 'component') !== (product.productType === 'component')) {
          return { error: 'Podzespołu nie można zmienić w inny typ produktu ani odwrotnie.', status: 400 }
        }
        for (const [key, value] of Object.entries(product.specs)) {
          const previous = existing[0].specs[key]
          if (typeof value === 'string' && previous !== undefined && formatSpecificationValue(previous) === value) product.specs[key] = previous
        }
        const previousCompatibility = { ...existing[0].compatibility }
        if (product.productType === 'component') {
          for (const key of ['sockets', 'boardFormFactors', 'lengthMm', 'gpuClearanceMm', 'minPsuW', 'wattage']) delete previousCompatibility[key]
          product.compatibility = { ...previousCompatibility, ...product.compatibility }
        } else {
          product.compatibility = previousCompatibility
        }
        const rows = await transaction<{ id: string; slug: string }[]>`
          update public.products set name = ${product.name}, brand = ${product.brand}, product_type = ${product.productType},
            description = ${product.description || null}, image_url = ${product.imageUrl}, price_cents = ${product.priceCents},
            stock = ${product.stock}, active = ${product.active}, specs = ${database.json(product.specs)},
            compatibility = ${database.json(product.compatibility)}, updated_at = now()
          where id = ${id}::uuid and deleted_at is null returning id, slug
        `
        if (!rows[0]) throw new Error('Product update returned no record.')
        return { row: rows[0], status: 200 }
      }
      const rows = await transaction<{ id: string; slug: string }[]>`
        insert into public.products (name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility, active)
        values (${product.name}, ${product.slug}, ${product.brand}, ${product.productType}, ${product.description || null}, ${product.imageUrl},
          ${product.priceCents}, ${product.stock}, ${database.json(product.specs)}, ${database.json(product.compatibility)}, ${product.active})
        returning id, slug
      `
      if (!rows[0]) throw new Error('Product insert returned no record.')
      return { row: rows[0], status: 201 }
    })
    if ('error' in saved) return NextResponse.json({ error: saved.error }, { status: saved.status })
    revalidatePath('/', 'layout')
    return NextResponse.json(saved.row, { status: saved.status })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'Produkt o tej nazwie już istnieje. Zmień nazwę, aby utworzyć unikalny adres.' }, { status: 409 })
    }
    console.error('[VoltarisPC] Admin product save failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać produktu.' }, { status: 503 })
  }
}

export async function POST(request: Request) { return saveProduct(request, false) }
export async function PUT(request: Request) { return saveProduct(request, true) }

export async function PATCH(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const { id, active } = parsed.body
  if (Object.keys(parsed.body).some((key) => !['id', 'active'].includes(key)) || typeof id !== 'string' || !uuidPattern.test(id) || typeof active !== 'boolean') {
    return NextResponse.json({ error: 'Nieprawidłowy produkt lub status publikacji.' }, { status: 400 })
  }
  try {
    const rows = await getDatabase()<{ id: string; active: boolean }[]>`
      update public.products set active = ${active}, updated_at = now()
      where id = ${id}::uuid and deleted_at is null returning id, active
    `
    if (!rows[0]) return NextResponse.json({ error: 'Produkt nie istnieje.' }, { status: 404 })
    revalidatePath('/', 'layout')
    return NextResponse.json(rows[0])
  } catch (error) {
    console.error('[VoltarisPC] Admin product publication update failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zmienić publikacji produktu.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 4096)
  if (parsed.error) return parsed.error
  const id = parsed.body.id
  if (Object.keys(parsed.body).some((key) => key !== 'id') || typeof id !== 'string' || !uuidPattern.test(id)) {
    return NextResponse.json({ error: 'Nieprawidłowy produkt.' }, { status: 400 })
  }
  try {
    const rows = await getDatabase()<{ id: string }[]>`
      update public.products set active = false, deleted_at = now(), slug = slug || '-deleted-' || id::text, updated_at = now()
      where id = ${id}::uuid and deleted_at is null returning id
    `
    if (!rows[0]) return NextResponse.json({ error: 'Produkt nie istnieje.' }, { status: 404 })
    revalidatePath('/', 'layout')
    return NextResponse.json({ id: rows[0].id })
  } catch (error) {
    console.error('[VoltarisPC] Admin product removal failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się usunąć produktu.' }, { status: 503 })
  }
}
