'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Trash2 } from 'lucide-react'
import { accountMutation } from '@/lib/account-client'

export type AccountConfiguration = {
  id: string
  name: string
  created_at: string
  parts: { key: string; category: string; name: string | null; slug: string | null; available: boolean }[]
}

export function AccountConfigurations({ configurations }: { configurations: AccountConfiguration[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const remove = async (configuration: AccountConfiguration) => {
    if (!window.confirm(`Usunąć konfigurację „${configuration.name}”?`)) return
    setBusy(configuration.id); setError('')
    try {
      await accountMutation('/api/configurations', 'DELETE', { id: configuration.id })
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się usunąć konfiguracji.')
    } finally { setBusy(null) }
  }
  if (!configurations.length) return <div className="account-empty"><p>Nie masz jeszcze zapisanych zestawów.</p><Link className="text-link" href="/konfigurator">Otwórz konfigurator <ArrowRight size={14}/></Link></div>
  return <div className="account-stack">{error && <p className="account-error" role="alert">{error}</p>}{configurations.map((configuration) => <article className="account-card" key={configuration.id}><div className="account-card-heading"><div><span className="section-kicker">ZAPISANO / {new Date(configuration.created_at).toLocaleDateString('pl-PL')}</span><h3>{configuration.name}</h3></div><span>{configuration.parts.length} części</span></div><div className="account-parts">{configuration.parts.map((part) => <div key={part.key}><span>{part.category}</span><b>{part.available && part.slug ? <Link href={`/produkt/${part.slug}`}>{part.name}</Link> : `${part.name ?? 'Podzespół'} · niedostępny`}</b></div>)}</div><div className="account-card-actions"><Link className="button-quiet" href={`/konfigurator?saved=${configuration.id}`}>Otwórz w konfiguratorze <ArrowRight size={14}/></Link><button className="button-quiet account-delete" type="button" disabled={busy === configuration.id} onClick={() => remove(configuration)}><Trash2 size={14}/> Usuń</button></div></article>)}</div>
}
