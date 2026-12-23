type ProductIllustrationSource = {
  product_type: string
  image_url: string | null
  specs?: Record<string, unknown> | null
}

const categoryImages: Record<string, string> = {
  CPU: '/images/catalog/cpu-cooler.png',
  Cooler: '/images/catalog/cpu-cooler.png',
  Motherboard: '/images/catalog/motherboard.png',
  GPU: '/images/catalog/graphics-card.png',
  RAM: '/images/catalog/memory-storage.png',
  Storage: '/images/catalog/memory-storage.png',
  Case: '/images/catalog/case-power.png',
  PSU: '/images/catalog/case-power.png',
}

export function formatPrice(cents: number) {
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(cents / 100)
}

export function formatSpecificationValue(value: unknown) {
  if (Array.isArray(value)) {
    return value.length && value.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item))
      ? value.join(', ')
      : JSON.stringify(value)
  }
  if (value !== null && typeof value === 'object') return JSON.stringify(value)
  if (value === '') return '""'
  return String(value)
}

export function getProductIllustration(product: ProductIllustrationSource) {
  if (product.image_url?.startsWith('/images/') && !product.image_url.includes('..') && !product.image_url.includes('\\')) return product.image_url
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '')
  const productImagePrefix = supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/product-images/products/` : ''
  if (productImagePrefix && product.image_url?.startsWith(productImagePrefix) && !product.image_url.includes('..') && !product.image_url.includes('\\') && !/[?#]/.test(product.image_url)) {
    return product.image_url
  }
  if (product.product_type === 'pc') return '/images/voltaris-hero.png'
  if (product.product_type === 'monitor') return '/images/catalog/monitor.png'
  if (product.product_type === 'accessory') return '/images/catalog/accessories.png'
  const category = typeof product.specs?.category === 'string' ? product.specs.category : ''
  return categoryImages[category] ?? '/images/catalog/motherboard.png'
}
