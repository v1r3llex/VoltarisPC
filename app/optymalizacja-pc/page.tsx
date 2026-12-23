import Link from 'next/link'
import type { Metadata } from 'next'
import { connection } from 'next/server'
import { OptimizationForm } from '@/components/optimization-form'
import { getOptimizationCatalog } from '@/lib/optimization-data'
import styles from './optimization.module.css'

export const metadata: Metadata = {
  title: 'Optymalizacja PC — VoltarisPC',
  description: 'Zgłoś indywidualną optymalizację komputera do gier, pracy i streamingu.',
}

export default async function OptimizationPage() {
  await connection()
  try {
    const { packages, settings } = await getOptimizationCatalog()
    return <OptimizationForm packages={packages.filter((item) => item.active)} accepting={settings.accepting_requests} notice={settings.notice}/>
  } catch (error) {
    console.error('[VoltarisPC] Optimization catalog unavailable.', error instanceof Error ? error.message : 'Unknown database error.')
    return <div className={`inner-page ${styles.unavailable}`}><span className="section-kicker">VOLTARISPC / OPTYMALIZACJA PC</span><h1>Optymalizacja PC</h1><p role="alert">Nie udało się wczytać pakietów i formularza. Spróbuj ponownie później.</p><Link className="button-quiet" href="/kontakt">Przejdź do kontaktu</Link></div>
  }
}
