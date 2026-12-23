import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { isComponentCategoryKey, type ComponentCategory, type IncompatiblePair } from '@/lib/configurator'

export async function getComponentCatalog(): Promise<{ categories: ComponentCategory[]; blockedPairs: IncompatiblePair[] }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase configuration is missing.')
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  const [categories, rules] = await Promise.all([
    supabase.from('component_categories').select('key,label,short_label,active,sort_order').eq('active', true).order('sort_order').order('label'),
    supabase.from('component_incompatibilities').select('product_a,product_b'),
  ])
  if (categories.error || rules.error) throw new Error(categories.error?.message ?? rules.error?.message ?? 'Component catalog unavailable.')
  if (categories.data?.some((category) => !isComponentCategoryKey(category.key))) throw new Error('Invalid component category identifier.')
  return { categories: categories.data ?? [], blockedPairs: rules.data ?? [] }
}
