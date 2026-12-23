'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Heart } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type FavoriteState = { status: 'loading' | 'guest' | 'ready' | 'error'; ids: string[] }
type FavoriteContextValue = FavoriteState & { refresh: () => Promise<void>; toggle: (id: string, favorite: boolean) => Promise<void> }
const FavoriteContext = createContext<FavoriteContextValue | null>(null)

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FavoriteState>({ status: 'loading', ids: [] })
  const requestSequence = useRef(0)
  const authEpoch = useRef(0)
  const refresh = useCallback(async () => {
    const sequence = ++requestSequence.current
    try {
      const response = await fetch('/api/account/favorites', { cache: 'no-store' })
      if (sequence !== requestSequence.current) return
      if (response.status === 401) { setState({ status: 'guest', ids: [] }); return }
      const result: unknown = await response.json()
      if (!response.ok || !result || typeof result !== 'object' || !('ids' in result) || !Array.isArray(result.ids) || result.ids.some((id) => typeof id !== 'string')) {
        throw new Error('Favorites are unavailable.')
      }
      setState({ status: 'ready', ids: result.ids })
    } catch (error) {
      if (sequence !== requestSequence.current) return
      console.error('[VoltarisPC] Favorites loading failed.', error instanceof Error ? error.message : 'Unknown error.')
      setState({ status: 'error', ids: [] })
    }
  }, [])

  useEffect(() => {
    let unsubscribe = () => {}
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const client = createClient()
      const sequence = ++requestSequence.current
      void client.auth.getSession().then(({ data, error }: { data: { session: unknown }; error: Error | null }) => {
        if (sequence !== requestSequence.current) return
        if (error) {
          console.error('[VoltarisPC] Favorites session lookup failed.', error.message)
          setState({ status: 'error', ids: [] })
        } else if (data.session) {
          void refresh()
        } else {
          setState({ status: 'guest', ids: [] })
        }
      }).catch((error: unknown) => {
        if (sequence !== requestSequence.current) return
        console.error('[VoltarisPC] Favorites session lookup failed.', error instanceof Error ? error.message : 'Unknown error.')
        setState({ status: 'error', ids: [] })
      })
      const { data: { subscription } } = client.auth.onAuthStateChange((event: string) => {
        if (event === 'SIGNED_OUT') {
          authEpoch.current += 1
          requestSequence.current += 1
          setState({ status: 'guest', ids: [] })
        } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          authEpoch.current += 1
          requestSequence.current += 1
          setState({ status: 'loading', ids: [] })
          if (timer) clearTimeout(timer)
          timer = setTimeout(() => { void refresh() }, 0)
        }
      })
      unsubscribe = () => subscription.unsubscribe()
    } catch (error) {
      console.error('[VoltarisPC] Favorites session listener failed.', error instanceof Error ? error.message : 'Unknown error.')
      setState({ status: 'error', ids: [] })
    }
    return () => { authEpoch.current += 1; requestSequence.current += 1; if (timer) clearTimeout(timer); unsubscribe() }
  }, [refresh])

  const toggle = async (id: string, favorite: boolean) => {
    const epoch = authEpoch.current
    const response = await fetch('/api/account/favorites', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: id, favorite }),
    })
    const result: unknown = await response.json()
    if (response.status === 401) {
      authEpoch.current += 1
      requestSequence.current += 1
      setState({ status: 'guest', ids: [] })
    }
    if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać ulubionych.')
    if (epoch !== authEpoch.current) return
    requestSequence.current += 1
    setState((current) => ({ status: 'ready', ids: favorite ? [...new Set([...current.ids, id])] : current.ids.filter((item) => item !== id) }))
  }
  return <FavoriteContext.Provider value={{ ...state, refresh, toggle }}>{children}</FavoriteContext.Provider>
}

export function FavoriteButton({ productId, productName, compact = false }: { productId: string; productName: string; compact?: boolean }) {
  const context = useContext(FavoriteContext)
  if (!context) throw new Error('FavoriteButton must be used inside FavoritesProvider.')
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = context.ids.includes(productId)

  const change = async () => {
    if (context.status === 'guest') {
      router.push(`/konto?next=${encodeURIComponent(pathname)}`)
      return
    }
    if (context.status === 'error') {
      setError('Nie udało się pobrać ulubionych. Spróbuj ponownie.')
      await context.refresh()
      return
    }
    setBusy(true)
    setError('')
    try {
      await context.toggle(productId, !selected)
      if (pathname === '/konto') router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać ulubionych.')
    } finally {
      setBusy(false)
    }
  }
  return <span className={compact ? 'favorite-wrap compact' : 'favorite-wrap'}>
    <button className={`favorite-button${selected ? ' selected' : ''}`} type="button" aria-pressed={selected} aria-label={`${selected ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}: ${productName}`} title={selected ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'} disabled={busy || context.status === 'loading'} onClick={change}><Heart size={16} fill={selected ? 'currentColor' : 'none'}/>{!compact && <span>{selected ? 'W ulubionych' : 'Dodaj do ulubionych'}</span>}</button>
    {error && <small className="favorite-error" role="alert">{error}</small>}
  </span>
}
