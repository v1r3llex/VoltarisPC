import { CatalogPage } from '@/components/storefront'
import { getProducts } from '@/lib/products'
export const metadata = { title: 'Monitory — VoltarisPC', description: 'Monitory do gamingu i pracy.' }
export default async function Page() { return <CatalogPage title="Monitory" description="Monitory do stanowisk gamingowych i pracy. Aktualny stan magazynowy widoczny przy każdym produkcie." products={await getProducts('monitor')} /> }
