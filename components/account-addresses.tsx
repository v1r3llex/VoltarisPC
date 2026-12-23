'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Save, Trash2 } from 'lucide-react'
import { accountMutation } from '@/lib/account-client'
import type { CustomerAddress, CustomerProfile } from '@/lib/account-types'

function AddressFields({ address, profile }: { address?: CustomerAddress; profile: CustomerProfile }) {
  return <>
    <label>Nazwa adresu<input name="label" required maxLength={60} defaultValue={address?.label} placeholder="np. Dom"/></label>
    <label>Imię<input name="firstName" autoComplete="given-name" required minLength={2} maxLength={80} defaultValue={address?.first_name ?? profile.first_name}/></label>
    <label>Nazwisko<input name="lastName" autoComplete="family-name" required minLength={2} maxLength={80} defaultValue={address?.last_name ?? profile.last_name}/></label>
    <label>Telefon<input name="phone" type="tel" autoComplete="tel" required maxLength={32} defaultValue={address?.phone ?? profile.phone}/></label>
    <label className="account-form-wide">Ulica i numer<input name="address" autoComplete="street-address" required minLength={5} maxLength={180} defaultValue={address?.address}/></label>
    <label>Kod pocztowy<input name="postalCode" autoComplete="postal-code" required pattern="[0-9]{2}-[0-9]{3}" placeholder="00-000" defaultValue={address?.postal_code}/></label>
    <label>Miasto<input name="city" autoComplete="address-level2" required minLength={2} maxLength={100} defaultValue={address?.city}/></label>
    <label className="account-check"><input name="isDefault" type="checkbox" defaultChecked={address?.is_default ?? false} disabled={address?.is_default}/> Adres domyślny</label>
  </>
}

export function AccountAddresses({ addresses, profile }: { addresses: CustomerAddress[]; profile: CustomerProfile }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const save = async (event: FormEvent<HTMLFormElement>, address?: CustomerAddress) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(address?.id ?? 'new'); setMessage(''); setError('')
    try {
      await accountMutation('/api/account/addresses', 'PUT', {
        ...(address ? { id: address.id } : {}),
        label: values.get('label'), firstName: values.get('firstName'), lastName: values.get('lastName'),
        phone: values.get('phone'), address: values.get('address'), postalCode: values.get('postalCode'),
        city: values.get('city'), isDefault: address?.is_default || values.get('isDefault') === 'on',
      })
      if (!address) form.reset()
      setMessage('Adres został zapisany.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać adresu.')
    } finally { setBusy(null) }
  }
  const remove = async (address: CustomerAddress) => {
    if (!window.confirm(`Usunąć adres „${address.label}”?`)) return
    setBusy(address.id); setMessage(''); setError('')
    try {
      await accountMutation('/api/account/addresses', 'DELETE', { id: address.id })
      setMessage('Adres został usunięty.')
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się usunąć adresu.')
    } finally { setBusy(null) }
  }
  return <div className="account-stack">
    {message && <p className="account-feedback" role="status">{message}</p>}{error && <p className="account-error" role="alert">{error}</p>}
    {addresses.map((address) => <details className="account-item" key={address.id}><summary><span><b>{address.label}{address.is_default ? ' · domyślny' : ''}</b><small>{address.first_name} {address.last_name} · {address.address}, {address.postal_code} {address.city}</small></span><span>Edytuj</span></summary><div className="account-item-content"><form className="account-form" onSubmit={(event) => save(event, address)}><AddressFields address={address} profile={profile}/><div className="account-form-actions"><button className="button-quiet" disabled={busy === address.id}><Save size={14}/> Zapisz adres</button><button className="button-quiet account-delete" type="button" disabled={busy === address.id} onClick={() => remove(address)}><Trash2 size={14}/> Usuń</button></div></form></div></details>)}
    {!addresses.length && <p className="account-empty">Nie masz jeszcze zapisanych adresów. Pierwszy adres stanie się domyślny.</p>}
    <details className="account-item"><summary><span><b>Dodaj adres dostawy</b><small>Wykorzystasz go podczas składania zamówienia.</small></span><Plus size={16}/></summary><div className="account-item-content"><form className="account-form" onSubmit={(event) => save(event)}><AddressFields profile={profile}/><div className="account-form-actions"><button className="button-primary" disabled={busy === 'new'}><Plus size={14}/>{busy === 'new' ? 'Zapisywanie…' : 'Dodaj adres'}</button></div></form></div></details>
  </div>
}
