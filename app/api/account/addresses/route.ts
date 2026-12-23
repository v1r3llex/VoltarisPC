import { NextResponse } from 'next/server'
import { authorizeAccount } from '@/lib/account-api'
import { accountUuidPattern, parseCustomerAddress } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import { readJsonBody } from '@/lib/request-security'

export const runtime = 'nodejs'

export async function PUT(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 8192)
  if (parsed.error) return parsed.error
  const address = parseCustomerAddress(parsed.body)
  if (!address) return NextResponse.json({ error: 'Sprawdź nazwę adresu, dane odbiorcy, telefon i kod pocztowy.' }, { status: 400 })
  try {
    const database = getDatabase()
    const result = await database.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtextextended(${access.user.id} || ':customer-addresses', 0))`
      let isDefault = address.isDefault
      if (address.id) {
        const existing = await transaction<{ is_default: boolean }[]>`
          select is_default from public.customer_addresses where id = ${address.id}::uuid and user_id = ${access.user.id}::uuid for update
        `
        if (!existing[0]) return 'missing'
        if (existing[0].is_default && !address.isDefault) return 'default'
      } else {
        const count = await transaction<{ count: number }[]>`select count(*)::int as count from public.customer_addresses where user_id = ${access.user.id}::uuid`
        if (Number(count[0]?.count) === 0) isDefault = true
      }
      if (isDefault) await transaction`update public.customer_addresses set is_default = false, updated_at = now() where user_id = ${access.user.id}::uuid and is_default = true`
      if (address.id) {
        await transaction`
          update public.customer_addresses set label = ${address.label}, first_name = ${address.firstName}, last_name = ${address.lastName},
            phone = ${address.phone}, address = ${address.address}, postal_code = ${address.postalCode}, city = ${address.city},
            is_default = ${isDefault}, updated_at = now()
          where id = ${address.id}::uuid and user_id = ${access.user.id}::uuid
        `
      } else {
        await transaction`
          insert into public.customer_addresses (user_id, label, first_name, last_name, phone, address, postal_code, city, is_default)
          values (${access.user.id}::uuid, ${address.label}, ${address.firstName}, ${address.lastName}, ${address.phone},
            ${address.address}, ${address.postalCode}, ${address.city}, ${isDefault})
        `
      }
      return 'saved'
    })
    if (result === 'missing') return NextResponse.json({ error: 'Adres nie istnieje.' }, { status: 404 })
    if (result === 'default') return NextResponse.json({ error: 'Najpierw ustaw inny adres jako domyślny.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Customer address save failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się zapisać adresu.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeAccount(request)
  if (access.error) return access.error
  const parsed = await readJsonBody(request, 4096)
  if (parsed.error) return parsed.error
  const id = parsed.body.id
  if (Object.keys(parsed.body).some((key) => key !== 'id') || typeof id !== 'string' || !accountUuidPattern.test(id)) {
    return NextResponse.json({ error: 'Nieprawidłowy adres.' }, { status: 400 })
  }
  try {
    const database = getDatabase()
    const deleted = await database.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtextextended(${access.user.id} || ':customer-addresses', 0))`
      const rows = await transaction<{ is_default: boolean }[]>`delete from public.customer_addresses where id = ${id}::uuid and user_id = ${access.user.id}::uuid returning is_default`
      if (!rows[0]) return false
      if (rows[0].is_default) await transaction`
        update public.customer_addresses set is_default = true, updated_at = now()
        where id = (select id from public.customer_addresses where user_id = ${access.user.id}::uuid order by created_at, id limit 1)
      `
      return true
    })
    if (!deleted) return NextResponse.json({ error: 'Adres nie istnieje.' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[VoltarisPC] Customer address deletion failed.', error instanceof Error ? error.message : 'Unknown database error.')
    return NextResponse.json({ error: 'Nie udało się usunąć adresu.' }, { status: 503 })
  }
}
