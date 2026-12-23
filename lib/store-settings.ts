import 'server-only'
import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import { connection } from 'next/server'

export type StoreSettings = {
  logo_url: string | null
  company_name: string
  company_details: string
  contact_email: string
  contact_phone: string
  shipping_description: string
  delivery_cost_cents: number
  payment_description: string
  stripe_enabled: boolean
  seo_title: string
  seo_description: string
  announcement: string
  hero_message: string
  terms_text: string
  privacy_text: string
  cookies_text: string
  returns_text: string
  warranty_text: string
}

export const defaultStoreSettings: StoreSettings = {
  logo_url: null,
  company_name: 'VoltarisPC',
  company_details: '',
  contact_email: '',
  contact_phone: '',
  shipping_description: '',
  delivery_cost_cents: 0,
  payment_description: '',
  stripe_enabled: true,
  seo_title: 'VoltarisPC — POWER YOUR SETUP.',
  seo_description: 'Wybierz komputer dopasowany do swoich potrzeb, sprawdź dostępne zestawy i poznaj ofertę VoltarisPC.',
  announcement: 'SPRZĘT WYBRANY. KOMPUTER ZŁOŻONY. GOTOWY NA WIĘCEJ.',
  hero_message: 'Wybierz gotowy komputer dopasowany do swoich potrzeb. Jeśli szukasz czegoś konkretnego, poproś nas o indywidualną wycenę.',
  terms_text: '',
  privacy_text: '',
  cookies_text: '',
  returns_text: '',
  warranty_text: '',
}

export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  await connection()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase configuration is missing.')
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  const { data, error } = await supabase.from('store_settings').select('logo_url,company_name,company_details,contact_email,contact_phone,shipping_description,delivery_cost_cents,payment_description,stripe_enabled,seo_title,seo_description,announcement,hero_message,terms_text,privacy_text,cookies_text,returns_text,warranty_text').eq('id', 1).maybeSingle()
  if (error || !data) throw new Error(error?.message ?? 'Store settings are missing.')
  return data as StoreSettings
})

export async function getDisplaySettings() {
  await connection()
  try {
    return await getStoreSettings()
  } catch (error) {
    console.error('[VoltarisPC] Store settings unavailable; displaying the original storefront defaults.', error instanceof Error ? error.message : 'Unknown settings error.')
    return defaultStoreSettings
  }
}
