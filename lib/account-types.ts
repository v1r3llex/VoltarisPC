export type CustomerProfile = { first_name: string; last_name: string; phone: string }

export type CustomerAddress = {
  id: string
  label: string
  first_name: string
  last_name: string
  phone: string
  address: string
  postal_code: string
  city: string
  is_default: boolean
}

export type CustomerReview = {
  id: string
  product_id: string
  product_name: string
  product_slug: string
  display_name: string
  rating: number
  body: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export type ReviewProduct = { id: string; name: string; slug: string }
export type PublicReview = { id: string; display_name: string; rating: number; body: string; created_at: string; product_name: string; product_slug: string }
export type AdminReview = CustomerReview & { version: string }
