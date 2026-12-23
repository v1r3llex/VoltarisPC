'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Save } from 'lucide-react'
import { accountMutation } from '@/lib/account-client'
import { getAuthCallbackUrl } from '@/lib/auth-client'
import type { CustomerProfile } from '@/lib/account-types'
import { createClient } from '@/lib/supabase/client'

export function AccountProfile({ profile, email }: { profile: CustomerProfile; email: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailMessage, setEmailMessage] = useState('')
  const [emailError, setEmailError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setBusy(true); setMessage(''); setError('')
    try {
      await accountMutation('/api/account/profile', 'PUT', { firstName: values.get('firstName'), lastName: values.get('lastName'), phone: values.get('phone') })
      setMessage('Dane zostały zapisane.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać danych.')
    } finally { setBusy(false) }
  }
  const changeEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const value = new FormData(form).get('email')
    if (typeof value !== 'string' || value.trim().toLowerCase() === email.toLowerCase()) {
      setEmailError('Podaj nowy adres e-mail.')
      return
    }
    setEmailBusy(true); setEmailMessage(''); setEmailError('')
    try {
      const { error: updateError } = await createClient().auth.updateUser({ email: value.trim() }, { emailRedirectTo: getAuthCallbackUrl('/konto?tab=profile') })
      if (updateError) throw updateError
      form.reset()
      setEmailMessage('Żądanie zmiany zapisano. Jeśli wymagane, potwierdź je w wiadomościach e-mail.')
      router.refresh()
    } catch (caught) {
      console.error('[VoltarisPC] Account email update failed.', caught instanceof Error ? caught.name : 'Unknown auth error.')
      setEmailError('Nie udało się zmienić adresu e-mail. Spróbuj ponownie później.')
    } finally { setEmailBusy(false) }
  }
  return <div className="account-stack"><form className="account-form" onSubmit={submit}>
    <label>Imię<input name="firstName" autoComplete="given-name" maxLength={80} defaultValue={profile.first_name}/></label>
    <label>Nazwisko<input name="lastName" autoComplete="family-name" maxLength={80} defaultValue={profile.last_name}/></label>
    <label>Telefon<input name="phone" type="tel" autoComplete="tel" maxLength={32} defaultValue={profile.phone}/></label>
    <label>E-mail konta<input value={email} readOnly aria-readonly="true"/><small>Zmianę adresu potwierdzasz przez system logowania.</small></label>
    <div className="account-form-actions"><button className="button-primary" disabled={busy}><Save size={15}/>{busy ? 'Zapisywanie…' : 'Zapisz dane'}</button>{message && <span role="status">{message}</span>}{error && <span className="account-error" role="alert">{error}</span>}</div>
  </form><details className="account-item"><summary><span><b>Zmień adres e-mail</b><small>System logowania może wymagać potwierdzenia wiadomości.</small></span></summary><div className="account-item-content"><form className="account-form" onSubmit={changeEmail}><label>Nowy adres e-mail<input name="email" type="email" autoComplete="email" maxLength={254} required/></label><div className="account-form-actions"><button className="button-quiet" disabled={emailBusy}>{emailBusy ? 'Wysyłanie…' : 'Zmień e-mail'}</button>{emailMessage && <span role="status">{emailMessage}</span>}{emailError && <span className="account-error" role="alert">{emailError}</span>}</div></form></div></details></div>
}
