'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Package, Trash2 } from 'lucide-react'
import { AdminProductForm } from '@/components/admin-product-form'
import type { ComponentCategory } from '@/lib/configurator'
import type { AdminProduct, Manufacturer } from '@/lib/admin-types'
import { formatPrice, getProductIllustration } from '@/lib/product-presentation'

export function AdminInventory({ products, categories, manufacturers, component = false }: {
  products: AdminProduct[]
  categories: ComponentCategory[]
  manufacturers: Manufacturer[]
  component?: boolean
}) {
  const router = useRouter()
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const remove = async (product: AdminProduct) => {
    if (!window.confirm(`Usunąć „${product.name}” z katalogu? Historia zamówień zostanie zachowana.`)) return
    setRemovingId(product.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/products', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: product.id }) })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się usunąć produktu.')
      setMessage('Produkt usunięto z katalogu.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nie udało się usunąć produktu.')
    } finally {
      setRemovingId(null)
    }
  }

  return <div className="admin-catalog-list">
    {message && <p className="admin-list-feedback" role="status">{message}</p>}
    {!products.length && <div className="admin-empty"><Package size={22}/><p>W tej części katalogu nie ma produktów.</p></div>}
    {products.map((product) => <details className="admin-catalog-item" key={product.id}>
      <summary>
        <span className="admin-catalog-thumb"><Image src={getProductIllustration(product)} alt="" fill sizes="64px"/></span>
        <span className="admin-catalog-title"><b>{product.name}</b><small>{product.brand} · {component ? categories.find((category) => category.key === product.specs.category)?.label ?? String(product.specs.category ?? 'Bez kategorii') : product.product_type}</small></span>
        <span className="admin-catalog-price">{formatPrice(product.price_cents)}<small>{product.stock} szt. · {product.active ? 'Opublikowany' : 'Ukryty'}</small></span>
        <span className="admin-catalog-edit">Edytuj</span>
      </summary>
      <div className="admin-catalog-details"><AdminProductForm key={product.id} product={product} component={component} categories={categories} manufacturers={manufacturers}/><button className="button-quiet admin-delete" type="button" disabled={removingId === product.id} onClick={() => remove(product)}><Trash2 size={14}/>{removingId === product.id ? 'Usuwanie…' : 'Usuń z katalogu'}</button></div>
    </details>)}
  </div>
}
