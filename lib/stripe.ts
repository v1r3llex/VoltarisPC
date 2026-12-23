import 'server-only'
import Stripe from 'stripe'

let stripe: Stripe | undefined

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) throw new Error('Stripe is not configured.')
  if (!stripe) stripe = new Stripe(secretKey)
  return stripe
}

export function getSiteUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL
  const siteUrl = configuredUrl ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '')
  if (!siteUrl) throw new Error('NEXT_PUBLIC_SITE_URL is not configured.')

  const url = new URL(siteUrl)
  if (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'development' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('NEXT_PUBLIC_SITE_URL must use HTTPS.')
  }
  return url.origin
}
