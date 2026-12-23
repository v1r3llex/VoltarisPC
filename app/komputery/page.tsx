import { CatalogPage } from '@/components/storefront'
import { getProducts } from '@/lib/products'
export const metadata = { title: 'Komputery — VoltarisPC', description: 'Przeglądaj zestawy komputerowe VoltarisPC.' }
export default async function Page() { return <CatalogPage title="Komputery" description="Zestawy zbudowane z myślą o grach, pracy i twórczości. Aktualny stan magazynowy widoczny przy każdym produkcie." products={await getProducts('pc')} /> }
