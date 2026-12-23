'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Save } from 'lucide-react'
import { removeUnusedAdminImage, uploadAdminImage } from '@/lib/admin-upload'
import type { StoreSettings } from '@/lib/store-settings'

export function AdminSettings({ settings }: { settings: StoreSettings }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    setMessage('')
    setError('')
    let uploadedPath: string | null = null
    let safeToRemoveUpload = false
    try {
      let logo = values.get('removeLogo') === 'on' ? null : settings.logo_url
      const file = values.get('logo')
      if (file instanceof File && file.size > 0) {
        const uploaded = await uploadAdminImage(file)
        uploadedPath = uploaded.path
        logo = uploaded.url
      }
      const fields = ['company_name', 'company_details', 'contact_email', 'contact_phone', 'shipping_description', 'payment_description', 'seo_title', 'seo_description', 'announcement', 'hero_message', 'terms_text', 'privacy_text', 'cookies_text', 'returns_text', 'warranty_text']
      const response = await fetch('/api/admin/settings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(fields.map((field) => [field, values.get(field)])), logo_url: logo, delivery_cost: values.get('delivery_cost'), stripe_enabled: values.get('stripe_enabled') === 'on' }),
      })
      safeToRemoveUpload = response.status >= 400 && response.status < 500
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać ustawień.')
      uploadedPath = null
      const logoInput = form.elements.namedItem('logo')
      const removeLogo = form.elements.namedItem('removeLogo')
      if (logoInput instanceof HTMLInputElement) logoInput.value = ''
      if (removeLogo instanceof HTMLInputElement) removeLogo.checked = false
      setMessage('Ustawienia zapisane i opublikowane.')
      router.refresh()
    } catch (caught) {
      if (uploadedPath && safeToRemoveUpload) await removeUnusedAdminImage(uploadedPath)
      else if (uploadedPath) console.error('[VoltarisPC] Settings save outcome is uncertain; the uploaded image was retained.')
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać ustawień.')
    } finally {
      setBusy(false)
    }
  }
  return <form className="admin-settings-form" onSubmit={submit}>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">USTAWIENIA / MARKA</span><h2>Logo i dane firmy</h2></div></div><div className="admin-settings-grid">
      <label>Nazwa firmy<input name="company_name" required maxLength={120} defaultValue={settings.company_name}/></label>
      <label>Logo<input name="logo" type="file" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG lub WebP, maks. 5 MB.</small></label>
      {settings.logo_url && <label className="admin-check"><input name="removeLogo" type="checkbox"/> Usuń aktualne logo</label>}
      <label>E-mail kontaktowy<input name="contact_email" type="email" maxLength={254} defaultValue={settings.contact_email}/></label>
      <label>Telefon kontaktowy<input name="contact_phone" maxLength={32} defaultValue={settings.contact_phone}/></label>
      <label className="admin-wide">Dane firmy i adres<textarea name="company_details" rows={4} maxLength={2000} defaultValue={settings.company_details}/></label>
    </div></section>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">USTAWIENIA / ZAMÓWIENIA</span><h2>Dostawa i płatność</h2></div><p>Opisy są publiczne. Koszt dostawy jest doliczany do zamówienia i płatności Stripe.</p></div><div className="admin-settings-grid">
      <label>Koszt dostawy (zł)<input name="delivery_cost" required pattern="[0-9]+([.,][0-9]{1,2})?" inputMode="decimal" defaultValue={(settings.delivery_cost_cents / 100).toFixed(2)}/></label>
      <label className="admin-check"><input name="stripe_enabled" type="checkbox" defaultChecked={settings.stripe_enabled}/> Przyjmuj nowe płatności Stripe</label>
      <label className="admin-wide">Informacje o dostawie<textarea name="shipping_description" rows={3} maxLength={3000} defaultValue={settings.shipping_description}/></label>
      <label className="admin-wide">Informacje o płatnościach<textarea name="payment_description" rows={3} maxLength={3000} defaultValue={settings.payment_description}/><small>Jedyną obsługiwaną metodą online pozostaje Stripe. Klucze konfiguruje się w środowisku serwera.</small></label>
    </div></section>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">USTAWIENIA / WIDOCZNOŚĆ</span><h2>SEO i banery</h2></div></div><div className="admin-settings-grid">
      <label>Tytuł SEO<input name="seo_title" required maxLength={120} defaultValue={settings.seo_title}/></label>
      <label>Opis SEO<input name="seo_description" required maxLength={300} defaultValue={settings.seo_description}/></label>
      <label className="admin-wide">Baner nad nawigacją<input name="announcement" maxLength={180} defaultValue={settings.announcement}/></label>
      <label className="admin-wide">Tekst banera głównego<textarea name="hero_message" rows={3} maxLength={500} defaultValue={settings.hero_message}/></label>
    </div></section>
    <section className="admin-manage-card"><div className="admin-manage-heading"><div><span className="section-kicker">USTAWIENIA / DOKUMENTY</span><h2>Regulaminy i polityki</h2></div><p>Treści należy zweryfikować prawnie przed publikacją. Puste pole pozostawia dotychczasowy tekst informacyjny.</p></div><div className="admin-settings-grid">
      {([['terms_text', 'Regulamin sklepu'], ['privacy_text', 'Polityka prywatności'], ['cookies_text', 'Polityka cookies'], ['returns_text', 'Zwroty i reklamacje'], ['warranty_text', 'Gwarancja']] as const).map(([field, label]) => <label className="admin-wide" key={field}>{label}<textarea name={field} rows={6} maxLength={30000} defaultValue={settings[field]}/></label>)}
    </div></section>
    <div className="admin-product-form-actions"><button className="button-primary" disabled={busy}><Save size={15}/>{busy ? 'Zapisywanie…' : 'Zapisz ustawienia'}</button>{message && <span className="inventory-feedback success" role="status">{message}</span>}{error && <span className="inventory-feedback" role="alert">{error}</span>}</div>
  </form>
}
