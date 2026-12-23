import { CatalogPage } from '@/components/storefront'
import { getProducts } from '@/lib/products'
import { connection } from 'next/server'

export const metadata = { title: 'Podzespoły — VoltarisPC' }
export default async function PartsPage() {
  await connection()
  try {
    return <CatalogPage title="Podzespoły" description="Wybierz części osobno lub skorzystaj z konfiguratora komputera." products={await getProducts('component', true)}/>
  } catch (error) {
    console.error('[VoltarisPC] Component catalog unavailable.', error instanceof Error ? error.message : 'Unknown catalog error.')
    return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się wczytać podzespołów. Spróbuj ponownie później.</div></div>
  }
}
