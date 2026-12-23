import type { StoreProduct } from '@/lib/products'

export type AdminProduct = StoreProduct & { active: boolean; version: string }
export type Manufacturer = { id: string; name: string }

export type AdminService = {
  id: string
  customer_name: string
  email: string
  phone: string | null
  service_type: string
  description: string
  status: string
  admin_notes: string
  created_at: string
  history: { id: string; status: string; notes: string; created_at: string }[]
  customer_history: { id: string; service_type: string; status: string; created_at: string }[]
}

export type AdminQuotation = {
  id: string
  customer_name: string
  email: string
  phone: string | null
  budget_cents: number | null
  purpose: string
  preferences: Record<string, unknown>
  status: string
  admin_notes: string
  configuration: { id: string; name: string; price_cents: number }[]
  created_at: string
}

export type AdminContact = {
  id: string
  name: string
  email: string
  message: string
  status: string
  created_at: string
}
