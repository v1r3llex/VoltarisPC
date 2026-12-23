import { PcConfigurator } from '@/components/pc-configurator'
import { connection } from 'next/server'
import { getComponentCatalog } from '@/lib/component-catalog'
import { getProducts } from '@/lib/products'
import { getAccountAccess } from '@/lib/account-access'
import { accountUuidPattern } from '@/lib/account-validation'
import { getDatabase } from '@/lib/postgres'
import Link from 'next/link'

export const metadata = { title: 'Konfigurator PC — VoltarisPC' }

export default async function ConfiguratorPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await connection()
  const { saved } = await searchParams
  let initialItems: Record<string, string> | undefined
  if (saved) {
    if (!accountUuidPattern.test(saved)) return <div className="inner-page"><div className="config-notice" role="alert">Nieprawidłowa konfiguracja.</div></div>
    const access = await getAccountAccess()
    if (access.state === 'unauthenticated') return <div className="inner-page"><div className="config-notice">Zaloguj się, aby otworzyć zapisaną konfigurację. <Link className="text-link" href={`/konto?next=${encodeURIComponent(`/konfigurator?saved=${saved}`)}`}>Zaloguj się</Link></div></div>
    if (access.state !== 'authorized') return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się zweryfikować konta.</div></div>
    try {
      const rows = await getDatabase()<{ items: Record<string, string> }[]>`select items from public.saved_configurations where id = ${saved}::uuid and user_id = ${access.user.id}::uuid`
      if (!rows[0]) return <div className="inner-page"><div className="config-notice" role="alert">Nie znaleziono zapisanej konfiguracji.</div></div>
      initialItems = rows[0].items
    } catch (error) {
      console.error('[VoltarisPC] Saved configuration lookup failed.', error instanceof Error ? error.message : 'Unknown database error.')
      return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się wczytać zapisanej konfiguracji.</div></div>
    }
  }
  try {
    const [catalog, products] = await Promise.all([getComponentCatalog(), getProducts('component', true)])
    return <PcConfigurator products={products} categories={catalog.categories} blockedPairs={catalog.blockedPairs} initialItems={initialItems}/>
  } catch (error) {
    console.error('[VoltarisPC] Configurator unavailable.', error instanceof Error ? error.message : 'Unknown catalog error.')
    return <div className="inner-page"><div className="config-notice" role="alert">Nie udało się wczytać konfiguratora. Spróbuj ponownie później.</div></div>
  }
}
