'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { getAuthCallbackUrl } from '@/lib/auth-client'

type AuthMode = 'signin' | 'signup' | 'reset' | 'new-password'

function publicAuthMessage(error: { code?: string; status?: number }) {
  if (error.code === 'email_not_confirmed') return 'Potwierdź adres e-mail, korzystając z linku wysłanego przez Supabase.'
  if (error.code === 'weak_password') return 'Hasło jest zbyt słabe. Użyj co najmniej 8 znaków.'
  if (error.code === 'signup_disabled') return 'Rejestracja jest wyłączona w Supabase. Włącz „Allow new users to sign up” w Authentication → Settings → General.'
  if (error.code === 'email_exists') return 'Konto z tym adresem e-mail już istnieje. Zaloguj się lub skorzystaj z opcji odzyskiwania hasła.'
  if (error.code === 'invalid_credentials') return 'Nieprawidłowy adres e-mail lub hasło. Sprawdź dane albo odzyskaj hasło.'
  if (error.status === 429 || error.code?.includes('rate_limit')) return 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.'
  return 'Nie udało się wykonać tej operacji. Sprawdź dane i spróbuj ponownie.'
}

export function AuthPanel({ nextPath = '/konto', initialMode = 'signin', initialMessage = '' }: { nextPath?: string; initialMode?: AuthMode; initialMessage?: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(initialMessage)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    const supabase = createClient()
    try {
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (signInError) {
          setError(publicAuthMessage(signInError))
          return
        }
        router.replace(nextPath)
        router.refresh()
        return
      }

      if (mode === 'signup') {
        if (password.length < 8) {
          setError('Hasło musi mieć co najmniej 8 znaków.')
          return
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: getAuthCallbackUrl(nextPath),
            data: { display_name: name.trim().slice(0, 80) },
          },
        })
        if (signUpError) {
          setError(publicAuthMessage(signUpError))
          return
        }
        if (data.session) {
          router.replace(nextPath)
          router.refresh()
          return
        }
        setMessage('Jeśli adres może zostać użyty, wysłaliśmy na niego link potwierdzający. Potwierdź konto, aby się zalogować.')
        return
      }

      if (mode === 'reset') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: getAuthCallbackUrl('/konto?set-password=1'),
        })
        if (resetError && resetError.status === 429) setError(publicAuthMessage(resetError))
        else if (resetError && (resetError.name === 'AuthRetryableFetchError' || resetError.status === 0 || (resetError.status !== undefined && resetError.status >= 500))) setError('Usługa odzyskiwania hasła jest chwilowo niedostępna. Spróbuj ponownie później.')
        else setMessage('Jeśli konto jest powiązane z tym adresem, otrzymasz wiadomość z instrukcją odzyskania dostępu.')
        return
      }

      if (password.length < 8) {
        setError('Hasło musi mieć co najmniej 8 znaków.')
        return
      }
      if (password !== confirmPassword) {
        setError('Hasła nie są takie same.')
        return
      }
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(publicAuthMessage(updateError))
        return
      }
      setPassword('')
      setConfirmPassword('')
      setMessage('Hasło zostało zmienione. Możesz wrócić do konta.')
      setMode('signin')
    } catch {
      setError('Usługa logowania jest chwilowo niedostępna. Spróbuj ponownie później.')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'signup' ? 'Utwórz konto' : mode === 'reset' ? 'Odzyskaj dostęp' : mode === 'new-password' ? 'Ustaw nowe hasło' : 'Witaj ponownie'
  return <section className="auth-card" aria-labelledby="auth-title">
    <div className="auth-card-mark"><ShieldCheck size={20}/><span>BEZPIECZNE KONTO</span></div>
    <h1 id="auth-title">{title}</h1>
    <p className="auth-intro">{mode === 'signup' ? 'Zapisz konfiguracje i śledź swoje zamówienia.' : mode === 'reset' ? 'Podamy dalsze instrukcje e-mailem.' : mode === 'new-password' ? 'Wybierz nowe hasło do konta VoltarisPC.' : 'Zaloguj się, aby wrócić do swoich konfiguracji i zamówień.'}</p>
    <form className="auth-form" onSubmit={submit}>
      {mode === 'signup' && <label>Imię i nazwisko<input autoComplete="name" maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} /></label>}
      {mode !== 'new-password' && <label>Adres e-mail<input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
      {mode !== 'reset' && <label>Hasło<div className="password-field"><input type={visible ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : mode === 'new-password' ? 'new-password' : 'current-password'} minLength={mode === 'signin' ? undefined : 8} required value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" aria-label={visible ? 'Ukryj hasło' : 'Pokaż hasło'} onClick={() => setVisible((current) => !current)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
      {mode === 'new-password' && <label>Powtórz nowe hasło<input type={visible ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>}
      <button className="button-primary auth-submit" type="submit" disabled={busy}>{busy ? 'Chwileczkę…' : mode === 'signup' ? 'Utwórz konto' : mode === 'reset' ? 'Wyślij instrukcję' : mode === 'new-password' ? 'Zapisz nowe hasło' : 'Zaloguj się'} <ArrowRight size={16}/></button>
    </form>
    {message && <p className="auth-message" role="status">{message}</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    <div className="auth-links">{mode === 'signin' && <><button type="button" onClick={() => { setMode('reset'); setError(''); setMessage('') }}>Nie pamiętasz hasła?</button><span>Nie masz konta?</span><button type="button" onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Zarejestruj się</button></>}{mode !== 'signin' && <button type="button" onClick={() => { setMode('signin'); setError(''); setMessage('') }}>Wróć do logowania</button>}</div>
    <p className="auth-privacy">Konto zabezpiecza Supabase Auth. Hasła nie są zapisywane przez aplikację.</p>
    <Link href="/" className="auth-back">Wróć do sklepu <ArrowRight size={14}/></Link>
  </section>
}

export function SignOutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      const { error: signOutError } = await createClient().auth.signOut()
      if (signOutError) throw signOutError
      router.replace('/konto')
      router.refresh()
    } catch (caught) {
      console.error('[VoltarisPC] Sign-out failed.', caught instanceof Error ? caught.message : 'Unknown auth error.')
      setError('Nie udało się wylogować. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }
  return <div><button className="button-quiet" type="button" disabled={busy} onClick={signOut}>{busy ? 'Wylogowywanie…' : 'Wyloguj się'}</button>{error && <p className="account-error" role="alert">{error}</p>}</div>
}
