import Stripe from 'stripe'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { compareCheckoutLines, matchesCheckoutSnapshot } from '@/lib/checkout-order'
import { getConfigurationError, isComponentCategoryKey, type Configuration, type IncompatiblePair } from '@/lib/configurator'
import { getDatabase } from '@/lib/postgres'
import type { StoreProduct } from '@/lib/products'
import { readJsonBody, validateJsonMutation } from '@/lib/request-security'
import { cancelUnpaidOrder } from '@/lib/stripe-orders'
import { getSiteUrl, getStripe } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''

class CheckoutError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message)
  }
}

function invalid(message = 'Sprawdź poprawność danych zamówienia.') {
  throw new CheckoutError('invalid_order', 400, message)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się, aby złożyć zamówienie.' }, { status: 401 })
  const requestError = validateJsonMutation(request)
  if (requestError) return requestError
  if (!user.email || !user.email_confirmed_at || !emailPattern.test(user.email)) {
    return NextResponse.json({ error: 'Potwierdź adres e-mail na swoim koncie przed złożeniem zamówienia.' }, { status: 403 })
  }
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Płatności online nie są jeszcze skonfigurowane. Spróbuj ponownie później.' }, { status: 503 })
  }

  let stripe: Stripe
  let siteUrl: string
  try {
    stripe = getStripe()
    siteUrl = getSiteUrl()
  } catch (error) {
    console.error('[VoltarisPC] Stripe checkout configuration is invalid.', error instanceof Error ? error.message : 'Unknown configuration error.')
    return NextResponse.json({ error: 'Konfiguracja płatności online jest nieprawidłowa.' }, { status: 503 })
  }

  const parsed = await readJsonBody(request, 16_384)
  if (parsed.error) return parsed.error
  const body = parsed.body

  let reservedOrderId: string | null = null
  try {
    if (Object.keys(body).some((key) => !['items', 'customer', 'idempotencyKey'].includes(key))) invalid()
    const idempotencyKey = clean(body.idempotencyKey, 36)
    if (!uuidPattern.test(idempotencyKey)) invalid()
    const submittedItems = body.items
    if (!Array.isArray(submittedItems) || submittedItems.length < 1 || submittedItems.length > 20) invalid('Koszyk jest pusty lub zawiera zbyt wiele pozycji.')
    if (!body.customer || typeof body.customer !== 'object' || Array.isArray(body.customer)) invalid()

    const rawCustomer = body.customer as Record<string, unknown>
    if (Object.keys(rawCustomer).some((key) => !['firstName', 'lastName', 'phone', 'address', 'postalCode', 'city', 'acceptOnlinePayment'].includes(key))) invalid()
    const firstName = clean(rawCustomer.firstName, 80)
    const lastName = clean(rawCustomer.lastName, 80)
    const phone = clean(rawCustomer.phone, 32)
    const address = clean(rawCustomer.address, 180)
    const postalCode = clean(rawCustomer.postalCode, 12)
    const city = clean(rawCustomer.city, 100)
    const digits = phone.replace(/\D/g, '')
    if (firstName.length < 2 || lastName.length < 2 || address.length < 5 || city.length < 2 || !/^\d{2}-\d{3}$/.test(postalCode) || digits.length < 9 || digits.length > 15) invalid()
    if (rawCustomer.acceptOnlinePayment !== true) invalid('Potwierdź, że opłacisz zamówienie online przez Stripe.')

    const quantities = new Map<string, number>()
    const requestedLines = new Map<string, { productId: string; quantity: number; configurationId: string | null }>()
    for (const item of submittedItems as unknown[]) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) invalid()
      const candidate = item as Record<string, unknown>
      if (Object.keys(candidate).some((key) => !['productId', 'quantity', 'configurationId'].includes(key))) invalid()
      const productId = clean(candidate.productId, 36).toLowerCase()
      const quantity = candidate.quantity
      const configurationId = candidate.configurationId === undefined || candidate.configurationId === null ? null : clean(candidate.configurationId, 36).toLowerCase()
      if (!uuidPattern.test(productId) || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 25) invalid()
      if (configurationId !== null && (!uuidPattern.test(configurationId) || quantity !== 1)) invalid('Nieprawidłowa pozycja konfiguracji.')
      const aggregate = (quantities.get(productId) ?? 0) + Number(quantity)
      if (aggregate > 25) invalid('Łączna ilość jednego produktu nie może przekraczać 25 sztuk.')
      quantities.set(productId, aggregate)
      const lineKey = `${productId}:${configurationId ?? ''}`
      const previous = requestedLines.get(lineKey)
      if (configurationId && previous) invalid('Podzespół występuje w konfiguracji więcej niż raz.')
      requestedLines.set(lineKey, { productId, configurationId, quantity: (previous?.quantity ?? 0) + Number(quantity) })
    }
    const aggregateQuantity = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0)
    if (aggregateQuantity > 25) invalid('Jedno zamówienie może zawierać maksymalnie 25 produktów.')

    const database = getDatabase()
    const persisted = await database.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`
      const scopedKey = `${user.id}:${idempotencyKey}`
      const existing = await transaction<{ id: string; status: string; total_cents: number; stripe_checkout_session_id: string | null; customer_snapshot: Record<string, unknown> }[]>`
        select id, status, total_cents, stripe_checkout_session_id, customer_snapshot
        from public.orders
        where user_id = ${user.id}::uuid and idempotency_key = ${scopedKey}
        limit 1
      `
      if (existing[0]) {
        const items = await transaction<{ product_id: string | null; configuration_id: string | null; name_snapshot: string; unit_price_cents: number; quantity: number }[]>`
          select product_id, configuration_id, name_snapshot, unit_price_cents, quantity
          from public.order_items
          where order_id = ${existing[0].id}::uuid
          order by product_id asc nulls last, configuration_id asc nulls first, id
        `
        const customer = { firstName, lastName, email: user.email!, phone, address, postalCode, city }
        if (!matchesCheckoutSnapshot([...requestedLines.values()], items, customer, existing[0].customer_snapshot ?? {})) {
          throw new CheckoutError('order_details_changed', 409, 'Dane różnią się od poprzedniego zamówienia. Wyślij formularz ponownie.')
        }
        const delivery = existing[0].customer_snapshot?.deliveryCostCents
        const deliveryCostCents = Number.isSafeInteger(delivery) && Number(delivery) >= 0 ? Number(delivery) : 0
        return { order: existing[0], items, deliveryCostCents }
      }

      const recent = await transaction<{ count: number }[]>`
        select count(*)::integer as count
        from public.orders
        where user_id = ${user.id}::uuid and created_at > now() - interval '1 hour'
      `
      if (Number(recent[0]?.count ?? 0) >= 5) throw new CheckoutError('rate_limited', 429, 'Osiągnięto limit nowych zamówień. Spróbuj ponownie później.')

      const settings = await transaction<{ delivery_cost_cents: number; stripe_enabled: boolean }[]>`
        select delivery_cost_cents, stripe_enabled from public.store_settings where id = 1 for share
      `
      if (!settings[0]) throw new CheckoutError('settings_unavailable', 503, 'Ustawienia dostawy są chwilowo niedostępne.')
      if (!settings[0].stripe_enabled) throw new CheckoutError('payments_disabled', 503, 'Przyjmowanie nowych płatności jest chwilowo wyłączone.')
      const deliveryCostCents = Number(settings[0].delivery_cost_cents)
      if (!Number.isSafeInteger(deliveryCostCents) || deliveryCostCents < 0) throw new CheckoutError('settings_unavailable', 503, 'Koszt dostawy jest nieprawidłowy.')

      const hasConfigurations = [...requestedLines.values()].some((line) => line.configurationId)
      if (hasConfigurations) await transaction`lock table public.component_categories, public.component_incompatibilities in share mode`
      const productIds = [...quantities.keys()].sort()
      const products: StoreProduct[] = []
      for (const productId of productIds) {
        const matched = await transaction<StoreProduct[]>`
          select id, name, slug, brand, product_type, description, image_url, price_cents, stock, specs, compatibility
          from public.products
          where id = ${productId}::uuid and active = true and deleted_at is null
          for update
        `
        if (matched.length !== 1) throw new CheckoutError('catalog_changed', 409, 'Jeden z wybranych produktów nie jest już dostępny.')
        products.push(matched[0])
      }

      const productById = new Map(products.map((product) => [product.id, product]))
      for (const productId of productIds) {
        const product = productById.get(productId)
        const quantity = quantities.get(productId) ?? 0
        if (!product || product.stock < quantity) {
          throw new CheckoutError('out_of_stock', 409, `${product?.name ?? 'Wybrany produkt'} nie ma wystarczającego potwierdzonego stanu magazynowego.`)
        }
      }
      const lines = [...requestedLines.values()].sort(compareCheckoutLines).map((line) => {
        const product = productById.get(line.productId)
        if (!product) throw new CheckoutError('catalog_changed', 409, 'Jeden z wybranych produktów nie jest już dostępny.')
        return { ...line, product }
      })
      if (hasConfigurations) {
        const categories = await transaction<{ key: string }[]>`select key from public.component_categories where active = true`
        const rules = await transaction<IncompatiblePair[]>`select product_a, product_b from public.component_incompatibilities`
        const activeCategories = new Set(categories.map((category) => category.key))
        const configurations = new Map<string, Configuration>()
        for (const line of lines) {
          if (!line.configurationId) continue
          const category = line.product.specs.category
          if (line.product.product_type !== 'component' || typeof category !== 'string' || !isComponentCategoryKey(category) || !activeCategories.has(category)) {
            throw new CheckoutError('configuration_changed', 409, 'Podzespół lub jego kategoria nie są już dostępne w konfiguratorze.')
          }
          const configuration = configurations.get(line.configurationId) ?? {}
          if (configuration[category]) throw new CheckoutError('configuration_changed', 409, 'Konfiguracja zawiera kilka części z tej samej kategorii.')
          configuration[category] = line.product
          configurations.set(line.configurationId, configuration)
        }
        for (const configuration of configurations.values()) {
          const issue = getConfigurationError(configuration, rules)
          if (issue) throw new CheckoutError('configuration_changed', 409, issue)
        }
      }
      const totalCents = deliveryCostCents + lines.reduce((sum, line) => sum + line.product.price_cents * line.quantity, 0)
      if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > 2_147_483_647) invalid('Suma zamówienia przekracza dozwolony limit.')

      const customerSnapshot = {
        firstName,
        lastName,
        email: user.email,
        phone,
        address,
        postalCode,
        city,
        deliveryMethod: 'courier',
        deliveryCostCents,
        paymentMethod: 'stripe',
      }
      const insertedOrders = await transaction<{ id: string; status: string; total_cents: number; stripe_checkout_session_id: string | null }[]>`
        insert into public.orders (user_id, status, currency, total_cents, customer_snapshot, idempotency_key)
        values (${user.id}::uuid, 'awaiting_payment', 'PLN', ${totalCents}, ${database.json(customerSnapshot)}, ${scopedKey})
        returning id, status, total_cents, stripe_checkout_session_id
      `
      const order = insertedOrders[0]
      if (!order) throw new Error('Order creation returned no record.')

      for (const product of products) {
        const quantity = quantities.get(product.id) ?? 0
        const updated = await transaction<{ id: string }[]>`
          update public.products
          set stock = stock - ${quantity}, updated_at = now()
          where id = ${product.id}::uuid and active = true and stock >= ${quantity}
          returning id
        `
        if (updated.length !== 1) throw new CheckoutError('out_of_stock', 409, `${product.name} nie ma już wystarczającego stanu magazynowego.`)
      }
      for (const { product, quantity, configurationId } of lines) {
        const specsSnapshot = { ...product.specs, _productType: product.product_type }
        await transaction`
          insert into public.order_items (order_id, product_id, name_snapshot, unit_price_cents, quantity, specs_snapshot, configuration_id)
          values (${order.id}::uuid, ${product.id}::uuid, ${product.name}, ${product.price_cents}, ${quantity}, ${database.json(specsSnapshot)}, ${configurationId}::uuid)
        `
      }
      return {
        order,
        items: lines.map(({ product, quantity }) => ({
          name_snapshot: product.name,
          unit_price_cents: product.price_cents,
          quantity,
        })),
        deliveryCostCents,
      }
    })
    reservedOrderId = persisted.order.id

    if (persisted.order.status === 'cancelled') {
      throw new CheckoutError('order_cancelled', 409, 'To zamówienie wygasło. Wyślij je ponownie, aby rozpocząć nową płatność.')
    }
    if (persisted.order.status !== 'awaiting_payment' && !persisted.order.stripe_checkout_session_id) {
      throw new CheckoutError('order_closed', 409, 'To zamówienie nie oczekuje już na płatność.')
    }

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      allowed_payment_method_types: ['card'],
      billing_address_collection: 'auto',
      customer_email: user.email,
      client_reference_id: persisted.order.id,
      metadata: { order_id: persisted.order.id, user_id: user.id },
      payment_intent_data: { metadata: { order_id: persisted.order.id, user_id: user.id } },
      line_items: [...persisted.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: 'pln',
          unit_amount: item.unit_price_cents,
          product_data: { name: item.name_snapshot },
        },
      })), ...(persisted.deliveryCostCents > 0 ? [{
        quantity: 1,
        price_data: { currency: 'pln', unit_amount: persisted.deliveryCostCents, product_data: { name: 'Dostawa' } },
      }] : [])],
      success_url: `${siteUrl}/zamowienie/potwierdzenie?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/zamowienie?cancelled=1`,
    }
    let session: Stripe.Checkout.Session
    try {
      session = persisted.order.stripe_checkout_session_id
        ? await stripe.checkout.sessions.retrieve(persisted.order.stripe_checkout_session_id)
        : await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `voltaris-order-${persisted.order.id}` })
    } catch (error) {
      if (!persisted.order.stripe_checkout_session_id
        && error instanceof Stripe.errors.StripeError
        && error.statusCode !== undefined
        && error.statusCode >= 400
        && error.statusCode < 500
        && error.type !== 'StripeRateLimitError') {
        await cancelUnpaidOrder(persisted.order.id, null)
        throw new CheckoutError('order_cancelled', 503, 'Stripe odrzucił konfigurację płatności. Zamówienie nie zostało opłacone; spróbuj ponownie później.')
      }
      throw error
    }

    if (session.status === 'expired') {
      await cancelUnpaidOrder(persisted.order.id, session.id)
      throw new CheckoutError('checkout_expired', 409, 'Sesja płatności wygasła. Wyślij zamówienie ponownie, aby zapłacić.')
    }

    const savedSession = await database<{ status: string; stripe_checkout_session_id: string | null }[]>`
      update public.orders
      set stripe_checkout_session_id = ${session.id}
      where id = ${persisted.order.id}::uuid
        and status = 'awaiting_payment'
        and (stripe_checkout_session_id is null or stripe_checkout_session_id = ${session.id})
      returning status, stripe_checkout_session_id
    `
    const currentOrder = savedSession[0] ?? (await database<{ status: string; stripe_checkout_session_id: string | null }[]>`
      select status, stripe_checkout_session_id
      from public.orders
      where id = ${persisted.order.id}::uuid and user_id = ${user.id}::uuid
    `)[0]
    if (!currentOrder || currentOrder.stripe_checkout_session_id !== session.id) {
      throw new CheckoutError('payment_session_unavailable', 503, 'Nie udało się powiązać sesji Stripe z zamówieniem.')
    }

    const checkoutUrl = session.status === 'open' ? session.url : `${siteUrl}/zamowienie/potwierdzenie?session_id=${encodeURIComponent(session.id)}`
    if (!checkoutUrl) throw new CheckoutError('payment_session_unavailable', 503, 'Stripe nie udostępnił adresu płatności.')
    return NextResponse.json({
      order: { id: persisted.order.id, status: currentOrder.status, totalCents: Number(persisted.order.total_cents) },
      checkoutUrl,
    }, { status: 200 })
  } catch (error) {
    if (error instanceof CheckoutError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    if (reservedOrderId) {
      console.error('[VoltarisPC] Stripe checkout session creation failed for a reserved order.', {
        orderId: reservedOrderId,
        error: error instanceof Error ? error.message : 'Unknown Stripe error.',
      })
    } else {
      console.error('[VoltarisPC] Checkout transaction failed.', error instanceof Error ? error.message : 'Unknown database error.')
    }
    return NextResponse.json({ error: 'Nie udało się rozpocząć płatności. Spróbuj ponownie później.' }, { status: 503 })
  }
}
