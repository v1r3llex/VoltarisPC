import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { authorizeAdminMutation, readAdminJson, uuidPattern } from '@/lib/admin-api'
import { isComponentCategoryKey } from '@/lib/configurator'
import { getDatabase } from '@/lib/postgres'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const access = await authorizeAdminMutation(request)
  if (access.error) return access.error
  const parsed = await readAdminJson(request, 8192)
  if (parsed.error) return parsed.error
  const body = parsed.body
  const action = body.action
  const allowed: Record<string, string[]> = {
    saveCategory: ['action', 'key', 'label', 'shortLabel', 'active', 'sortOrder', 'create'],
    deleteCategory: ['action', 'key'],
    saveManufacturer: ['action', 'id', 'name'],
    deleteManufacturer: ['action', 'id'],
    addRule: ['action', 'productA', 'productB'],
    deleteRule: ['action', 'productA', 'productB'],
  }
  if (typeof action !== 'string' || !allowed[action] || Object.keys(body).some((key) => !allowed[action].includes(key))) {
    return NextResponse.json({ error: 'Nieprawidłowa operacja konfiguratora.' }, { status: 400 })
  }

  try {
    const database = getDatabase()
    if (action === 'saveCategory') {
      const { key, label, shortLabel, active, sortOrder, create } = body
      if (typeof key !== 'string' || !isComponentCategoryKey(key) || typeof label !== 'string' || label.trim().length < 2 || label.trim().length > 80 ||
        typeof shortLabel !== 'string' || shortLabel.trim().length < 1 || shortLabel.trim().length > 12 ||
        typeof active !== 'boolean' || !Number.isInteger(sortOrder) || Number(sortOrder) < 0 || Number(sortOrder) > 10000 || typeof create !== 'boolean') {
        return NextResponse.json({ error: 'Sprawdź identyfikator, nazwę i kolejność kategorii.' }, { status: 400 })
      }
      const rows = create
        ? await database<{ key: string }[]>`insert into public.component_categories (key, label, short_label, active, sort_order) values (${key}, ${label.trim()}, ${shortLabel.trim()}, ${active}, ${Number(sortOrder)}) returning key`
        : await database<{ key: string }[]>`update public.component_categories set label = ${label.trim()}, short_label = ${shortLabel.trim()}, active = ${active}, sort_order = ${Number(sortOrder)} where key = ${key} returning key`
      if (!rows[0]) return NextResponse.json({ error: 'Kategoria nie istnieje.' }, { status: 404 })
    } else if (action === 'deleteCategory') {
      const key = body.key
      if (typeof key !== 'string' || !isComponentCategoryKey(key)) return NextResponse.json({ error: 'Nieprawidłowa kategoria.' }, { status: 400 })
      const result = await database.begin(async (transaction) => {
        const rows = await transaction<{ key: string }[]>`select key from public.component_categories where key = ${key} for update`
        if (!rows[0]) return 'missing'
        const used = await transaction<{ count: number }[]>`select count(*)::int as count from public.products where product_type = 'component' and deleted_at is null and specs->>'category' = ${key}`
        if (Number(used[0]?.count) > 0) return 'used'
        await transaction`delete from public.component_categories where key = ${key}`
        return 'deleted'
      })
      if (result === 'missing') return NextResponse.json({ error: 'Kategoria nie istnieje.' }, { status: 404 })
      if (result === 'used') return NextResponse.json({ error: 'Najpierw przenieś lub usuń podzespoły z tej kategorii.' }, { status: 409 })
    } else if (action === 'saveManufacturer') {
      const id = body.id
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name || name.length > 100 || (id !== undefined && (typeof id !== 'string' || !uuidPattern.test(id)))) {
        return NextResponse.json({ error: 'Podaj prawidłową nazwę producenta.' }, { status: 400 })
      }
      if (typeof id === 'string') {
        const updated = await database.begin(async (transaction) => {
          const previous = await transaction<{ name: string }[]>`select name from public.component_manufacturers where id = ${id}::uuid for update`
          if (!previous[0]) return false
          await transaction`update public.component_manufacturers set name = ${name} where id = ${id}::uuid`
          await transaction`update public.products set brand = ${name}, updated_at = now() where product_type = 'component' and lower(brand) = lower(${previous[0].name})`
          return true
        })
        if (!updated) return NextResponse.json({ error: 'Producent nie istnieje.' }, { status: 404 })
      } else {
        await database`insert into public.component_manufacturers (name) values (${name})`
      }
    } else if (action === 'deleteManufacturer') {
      const id = body.id
      if (typeof id !== 'string' || !uuidPattern.test(id)) return NextResponse.json({ error: 'Nieprawidłowy producent.' }, { status: 400 })
      const result = await database.begin(async (transaction) => {
        const rows = await transaction<{ name: string }[]>`select name from public.component_manufacturers where id = ${id}::uuid for update`
        if (!rows[0]) return 'missing'
        const used = await transaction<{ count: number }[]>`select count(*)::int as count from public.products where product_type = 'component' and deleted_at is null and lower(brand) = lower(${rows[0].name})`
        if (Number(used[0]?.count) > 0) return 'used'
        await transaction`delete from public.component_manufacturers where id = ${id}::uuid`
        return 'deleted'
      })
      if (result === 'missing') return NextResponse.json({ error: 'Producent nie istnieje.' }, { status: 404 })
      if (result === 'used') return NextResponse.json({ error: 'Najpierw zmień producenta przypisanych podzespołów.' }, { status: 409 })
    } else {
      const a = typeof body.productA === 'string' ? body.productA.toLowerCase() : ''
      const b = typeof body.productB === 'string' ? body.productB.toLowerCase() : ''
      if (!uuidPattern.test(a) || !uuidPattern.test(b) || a === b) return NextResponse.json({ error: 'Wybierz dwa różne podzespoły.' }, { status: 400 })
      const [first, second] = [a, b].sort()
      if (action === 'addRule') {
        const parts = await database<{ id: string; category: string }[]>`
          select id, specs->>'category' as category from public.products
          where id in (${first}::uuid, ${second}::uuid) and product_type = 'component' and deleted_at is null
        `
        if (parts.length !== 2 || !parts[0].category || !parts[1].category || parts[0].category === parts[1].category) {
          return NextResponse.json({ error: 'Wybierz istniejące podzespoły z różnych kategorii.' }, { status: 400 })
        }
        await database`insert into public.component_incompatibilities (product_a, product_b) values (${first}::uuid, ${second}::uuid)`
      } else {
        const rows = await database<{ product_a: string }[]>`delete from public.component_incompatibilities where product_a = ${first}::uuid and product_b = ${second}::uuid returning product_a`
        if (!rows[0]) return NextResponse.json({ error: 'Reguła nie istnieje.' }, { status: 404 })
      }
    }
    revalidatePath('/', 'layout')
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'Taka kategoria, producent lub reguła już istnieje.' }, { status: 409 })
    }
    console.error('[VoltarisPC] Configurator administration failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać ustawień konfiguratora.' }, { status: 503 })
  }
}
