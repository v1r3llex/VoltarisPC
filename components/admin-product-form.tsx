'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Save } from 'lucide-react'
import type { ComponentCategory } from '@/lib/configurator'
import type { AdminProduct, Manufacturer } from '@/lib/admin-types'
import { removeUnusedAdminImage, uploadAdminImage } from '@/lib/admin-upload'
import { formatSpecificationValue } from '@/lib/product-presentation'

const reservedSpecs = new Set(['category', 'recommended', 'socket', 'memory', 'formFactor', 'sockets', 'lengthMm', 'gpuClearanceMm', 'minPsuW', 'wattage', 'boardFormFactors'])
const fieldValue = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : ''
const listValue = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').join(', ') : ''

export function AdminProductForm({ product, component = false, categories, manufacturers }: {
  product?: AdminProduct
  component?: boolean
  categories: ComponentCategory[]
  manufacturers: Manufacturer[]
}) {
  const router = useRouter()
  const [productType, setProductType] = useState<string>(product?.product_type ?? (component ? 'component' : 'pc'))
  const [category, setCategory] = useState(fieldValue(product?.specs.category) || categories[0]?.key || '')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const specs = product?.specs ?? {}
  const compatibility = product?.compatibility ?? {}
  const specifications = Object.entries(specs)
    .filter(([key]) => !component || ![...reservedSpecs].some((reserved) => reserved.toLowerCase() === key.toLowerCase()))
    .map(([key, value]) => `${key}: ${formatSpecificationValue(value)}`).join('\n')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    setError('')
    setFeedback('')
    let uploadedPath: string | null = null
    let safeToRemoveUpload = false
    try {
      let imageUrl = values.get('removeImage') === 'on' ? null : product?.image_url ?? null
      const selectedImage = values.get('image')
      if (selectedImage instanceof File && selectedImage.size > 0) {
        const uploaded = await uploadAdminImage(selectedImage)
        uploadedPath = uploaded.path
        imageUrl = uploaded.url
      }
      const response = await fetch('/api/admin/products', {
        method: product ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(product ? { id: product.id, version: product.version } : {}),
          name: values.get('name'), brand: values.get('brand'), productType,
          description: values.get('description'), price: values.get('price'),
          stock: Number(values.get('stock')), active: values.get('active') === 'on', imageUrl,
          specifications: values.get('specifications'), category,
          recommended: values.get('recommended') === 'on',
          socket: values.get('socket'), memory: values.get('memory'), formFactor: values.get('formFactor'),
          sockets: values.get('sockets'), lengthMm: values.get('lengthMm'),
          gpuClearanceMm: values.get('gpuClearanceMm'), minPsuW: values.get('minPsuW'),
          wattage: values.get('wattage'), boardFormFactors: values.get('boardFormFactors'),
        }),
      })
      safeToRemoveUpload = response.status >= 400 && response.status < 500
      const result: unknown = await response.json()
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać produktu.'
        throw new Error(message)
      }
      uploadedPath = null
      if (!product) form.reset()
      else {
        const image = form.elements.namedItem('image')
        const removeImage = form.elements.namedItem('removeImage')
        if (image instanceof HTMLInputElement) image.value = ''
        if (removeImage instanceof HTMLInputElement) removeImage.checked = false
      }
      setFeedback(product ? 'Zmiany zapisane.' : 'Produkt dodany do katalogu.')
      router.refresh()
    } catch (caught) {
      if (uploadedPath && safeToRemoveUpload) await removeUnusedAdminImage(uploadedPath)
      else if (uploadedPath) console.error('[VoltarisPC] Product save outcome is uncertain; the uploaded image was retained.')
      setError(caught instanceof Error ? caught.message : 'Nie udało się zapisać produktu.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="admin-product-form" onSubmit={submit}>
    <label>Nazwa<input name="name" required minLength={2} maxLength={160} defaultValue={product?.name}/></label>
    {component
      ? <label>Producent<select name="brand" required defaultValue={manufacturers.find((maker) => maker.name.toLowerCase() === product?.brand.toLowerCase())?.name ?? ''}><option value="" disabled>Wybierz producenta</option>{manufacturers.map((maker) => <option key={maker.id} value={maker.name}>{maker.name}</option>)}</select></label>
      : <label>Producent / marka<input name="brand" required maxLength={100} defaultValue={product?.brand}/></label>}
    {component
      ? <label>Kategoria<select value={category} onChange={(event) => setCategory(event.target.value)} required><option value="" disabled>Wybierz kategorię</option>{categories.map((item) => <option value={item.key} key={item.key}>{item.label}{item.active ? '' : ' (wyłączona)'}</option>)}</select></label>
      : <label>Kategoria<select value={productType} onChange={(event) => setProductType(event.target.value)}><option value="pc">Komputery</option><option value="monitor">Monitory</option><option value="accessory">Akcesoria</option></select></label>}
    <label>Cena (zł)<input name="price" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required defaultValue={product ? (product.price_cents / 100).toFixed(2) : ''} placeholder="np. 2499,99"/></label>
    <label>Stan magazynowy<input name="stock" type="number" min="0" max="100000" step="1" defaultValue={product?.stock ?? 0} required/><small>Stan 0 oznacza niedostępność do zakupu.</small></label>
    <label>Zdjęcie<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/><small>JPG, PNG lub WebP, maks. 5 MB.</small></label>
    {product?.image_url && <label className="admin-product-publish"><input name="removeImage" type="checkbox"/><span>Usuń obecne zdjęcie</span></label>}
    {component && <>
      {(category === 'CPU' || category === 'Motherboard') && <label>Socket<input name="socket" maxLength={100} defaultValue={fieldValue(specs.socket)} placeholder="np. AM5"/></label>}
      {(category === 'Motherboard' || category === 'RAM') && <label>Standard pamięci<input name="memory" maxLength={100} defaultValue={fieldValue(specs.memory)} placeholder="np. DDR5"/></label>}
      {category === 'Motherboard' && <label>Format płyty<input name="formFactor" maxLength={100} defaultValue={fieldValue(specs.formFactor)} placeholder="np. ATX"/></label>}
      {category === 'Cooler' && <label>Obsługiwane sockety<input name="sockets" defaultValue={listValue(compatibility.sockets ?? specs.sockets)} placeholder="np. AM5, LGA1700"/><small>Oddziel przecinkami.</small></label>}
      {category === 'GPU' && <><label>Długość karty (mm)<input name="lengthMm" type="number" min="1" max="999999" defaultValue={fieldValue(compatibility.lengthMm ?? specs.lengthMm)}/></label><label>Minimalna moc zasilacza (W)<input name="minPsuW" type="number" min="1" max="999999" defaultValue={fieldValue(compatibility.minPsuW)}/></label></>}
      {category === 'Case' && <><label>Miejsce na kartę (mm)<input name="gpuClearanceMm" type="number" min="1" max="999999" defaultValue={fieldValue(compatibility.gpuClearanceMm ?? specs.gpuClearanceMm)}/></label><label>Obsługiwane formaty płyt<input name="boardFormFactors" defaultValue={listValue(compatibility.boardFormFactors)} placeholder="np. ATX, mATX"/></label></>}
      {category === 'PSU' && <label>Moc zasilacza (W)<input name="wattage" type="number" min="1" max="999999" defaultValue={fieldValue(compatibility.wattage ?? specs.wattage)}/></label>}
      <label className="admin-product-publish"><input name="recommended" type="checkbox" defaultChecked={specs.recommended === true}/><span>Podzespół polecany w konfiguratorze</span></label>
    </>}
    <label className="admin-product-description">Specyfikacja<textarea name="specifications" maxLength={3000} rows={4} defaultValue={specifications} placeholder={'Procesor: AMD Ryzen 7\nPamięć: 32 GB DDR5'}/><small>Jedna pozycja w wierszu: „Nazwa: wartość”. Dane zgodności uzupełnij w osobnych polach.</small></label>
    <label className="admin-product-description">Opis<textarea name="description" maxLength={3000} rows={3} defaultValue={product?.description ?? ''}/></label>
    <label className="admin-product-publish"><input name="active" type="checkbox" defaultChecked={product?.active ?? true}/><span>Opublikuj w sklepie</span></label>
    <div className="admin-product-form-actions"><button className="button-primary" type="submit" disabled={busy || (component && (!categories.length || !manufacturers.length))}>{product ? <Save size={15}/> : <Plus size={15}/>} {busy ? 'Zapisywanie…' : product ? 'Zapisz zmiany' : 'Dodaj produkt'}</button>{feedback && <span className="inventory-feedback success" role="status">{feedback}</span>}{error && <span className="inventory-feedback" role="alert">{error}</span>}</div>
    {component && (!categories.length || !manufacturers.length) && <p className="admin-form-hint">Najpierw dodaj kategorię i producenta w zakładce Konfigurator.</p>}
  </form>
}
