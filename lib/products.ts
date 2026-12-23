import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { connection } from 'next/server'

export type StoreProduct = {
  id: string
  name: string
  slug: string
  brand: string
  product_type: 'pc' | 'component' | 'monitor' | 'accessory'
  description: string | null
  image_url: string | null
  price_cents: number
  stock: number
  specs: Record<string, unknown>
  compatibility: Record<string, unknown>
}

function jsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export async function getProducts(type?: StoreProduct['product_type'], requireAvailable = false) {
  await connection()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    if (requireAvailable) throw new Error('Supabase product catalog configuration is missing.')
    return [] as StoreProduct[]
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  let query = supabase.from('products').select('id,name,slug,brand,product_type,description,image_url,price_cents,stock,specs,compatibility').eq('active', true).order('name')
  if (type) query = query.eq('product_type', type)
  const { data, error } = await query
  if (error) {
    console.error('[VoltarisPC] Product catalog unavailable:', error.message)
    if (requireAvailable) throw new Error('Product catalog unavailable.')
    return [] as StoreProduct[]
  }
  return (data ?? []).map((product) => ({
    ...product,
    specs: jsonRecord(product.specs),
    compatibility: jsonRecord(product.compatibility),
  })) as StoreProduct[]
}

export async function getProductBySlug(slug: string) {
  const products = await getProducts()
  return products.find((product) => product.slug === slug) ?? null
}

