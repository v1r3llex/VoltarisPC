import { HomePage } from '@/components/storefront'
import { getProducts } from '@/lib/products'
import { getDisplaySettings } from '@/lib/store-settings'

export default async function Page() {
  const [products, settings] = await Promise.all([getProducts(), getDisplaySettings()])
  return <HomePage products={products} heroMessage={settings.hero_message} />
}
