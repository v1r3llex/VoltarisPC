import type { MetadataRoute } from 'next'
import { getProducts } from '@/lib/products'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const routes = ['', '/komputery', '/podzespoly', '/konfigurator', '/monitory', '/akcesoria', '/serwis', '/optymalizacja-pc', '/wycena', '/o-nas', '/opinie', '/kontakt', '/faq', '/zestawy', '/regulamin', '/polityka-prywatnosci', '/polityka-cookies', '/zwroty-i-reklamacje', '/dostawa-i-platnosc', '/gwarancja']
  const products = await getProducts()
  return [...routes.map((route) => ({ url: `${base}${route}`, lastModified: new Date() })), ...products.map((product) => ({ url: `${base}/produkt/${product.slug}`, lastModified: new Date() }))]
}
