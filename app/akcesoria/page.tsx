import { CatalogPage } from '@/components/storefront'
import { getProducts } from '@/lib/products'
export const metadata = { title: 'Akcesoria — VoltarisPC', description: 'Akcesoria komputerowe do Twojego stanowiska.' }
export default async function Page() { return <CatalogPage title="Akcesoria" description="Dopełnij swoje stanowisko. Produkty bez zapasu są oznaczone jako niedostępne." products={await getProducts('accessory')} /> }
