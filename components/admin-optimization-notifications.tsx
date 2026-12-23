'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, BellRing } from 'lucide-react'

export function AdminOptimizationNotifications() {
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')
  const latest = useRef<string | null>(null)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const response = await fetch('/api/admin/optimization/notifications', { cache: 'no-store' })
      const result: unknown = await response.json()
      if (!response.ok || !result || typeof result !== 'object' || !('new_count' in result) || !Number.isInteger(result.new_count) || !('latest' in result) || typeof result.latest !== 'string' || !/^\d+$/.test(result.latest)) {
        throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się sprawdzić zgłoszeń.')
      }
      if (latest.current !== null && BigInt(result.latest) > BigInt(latest.current)) {
        setMessage('Nowe zgłoszenie optymalizacji czeka w panelu.')
        window.dispatchEvent(new Event('voltaris-optimization-new'))
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('VoltarisPC — nowe zgłoszenie', { body: 'Otwórz panel, aby sprawdzić zgłoszenie optymalizacji.' }) }
          catch (notificationError) { console.error('[VoltarisPC] Browser notification failed.', notificationError instanceof Error ? notificationError.message : 'Unknown notification error.') }
        }
      }
      latest.current = result.latest
      setCount(Number(result.new_count))
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się sprawdzić zgłoszeń.')
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    setPermission('Notification' in window ? Notification.permission : 'unsupported')
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 30_000)
    const changed = () => { void refresh() }
    window.addEventListener('focus', changed)
    window.addEventListener('voltaris-optimization-changed', changed)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', changed); window.removeEventListener('voltaris-optimization-changed', changed) }
  }, [refresh])

  const enableNotifications = async () => {
    if (!('Notification' in window)) return
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      setMessage(result === 'granted' ? 'Powiadomienia przeglądarki włączone dla otwartego panelu.' : 'Powiadomienia przeglądarki nie zostały włączone.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się włączyć powiadomień.')
    }
  }
  return <div className="admin-opt-notifications">
    <Link href="/admin/optymalizacje" className="admin-opt-counter" aria-label={`Optymalizacje: ${count === null ? 'liczba nieznana' : `${count} nowych zgłoszeń`}`}><Bell size={15}/> Optymalizacje <b>{count === null ? '—' : count}</b></Link>
    {permission === 'default' && <button className="admin-opt-notification-button" type="button" onClick={enableNotifications}><BellRing size={14}/> Włącz powiadomienia</button>}
    {message && <span className="admin-opt-notification-message" role="status">{message}</span>}
    {error && <span className="admin-opt-notification-error" role="alert">{error}</span>}
  </div>
}
