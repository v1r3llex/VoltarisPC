'use client'

import { FormEvent, useState } from 'react'
import { ArrowRight, Check, Send } from 'lucide-react'

type Kind = 'contact' | 'service' | 'quote'
export function RequestForm({ kind }: { kind: Kind }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formElement = event.currentTarget
    setBusy(true); setError(''); setResult('')
    const form = new FormData(formElement)
    const payload = Object.fromEntries(form.entries())
    try {
      const response = await fetch('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, kind }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Nie udało się wysłać formularza.')
      setResult('Dziękujemy. Zgłoszenie zostało przyjęte.')
      formElement.reset()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Wystąpił błąd. Spróbuj ponownie.')
    } finally { setBusy(false) }
  }
  return <form className="request-form" onSubmit={submit}>
    <div className="request-form-grid"><label>Imię i nazwisko<input name="name" autoComplete="name" required maxLength={120}/></label><label>E-mail<input type="email" name="email" autoComplete="email" required maxLength={254}/></label><label>Telefon <span>(opcjonalnie)</span><input name="phone" type="tel" autoComplete="tel" maxLength={32}/></label>
    {kind === 'quote' && <><label>Budżet (PLN)<input name="budget" type="number" min="0" max="1000000" step="100" placeholder="np. 7000"/></label><label>Przeznaczenie<select name="purpose" required defaultValue=""><option value="" disabled>Wybierz zastosowanie</option><option>Gaming</option><option>Praca i nauka</option><option>Streaming</option><option>Montaż wideo</option><option>Inne</option></select></label><label>Preferowany procesor<input name="cpu" maxLength={100}/></label><label>Preferowana karta graficzna<input name="gpu" maxLength={100}/></label><label>RAM / dysk / wygląd<input name="preferences" maxLength={500}/></label></>}
    <label className="form-wide">{kind === 'contact' ? 'Wiadomość' : kind === 'service' ? 'Opisz problem lub usługę' : 'Dodatkowe informacje'}<textarea name="message" required maxLength={3000} rows={5}/></label><label className="honeypot" aria-hidden="true">Nie wypełniaj tego pola<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <div className="form-actions"><button className="button-primary" disabled={busy}>{busy ? 'Wysyłanie…' : 'Wyślij zgłoszenie'} <Send size={15}/></button><span>{kind === 'service' ? 'Zgłoszenia wysłane po zalogowaniu pojawią się w Twoim koncie.' : 'Twoje dane wykorzystamy wyłącznie do obsługi zgłoszenia.'}</span></div>{result && <p className="form-success" role="status"><Check size={16}/>{result}</p>}{error && <p className="form-error" role="alert">{error}</p>}
  </form>
}
