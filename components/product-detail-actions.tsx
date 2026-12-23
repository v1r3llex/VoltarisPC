'use client'

import { useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import type { StoreProduct } from '@/lib/products'
import { useCart } from '@/components/storefront'
import { FavoriteButton } from '@/components/favorites'
export function ProductDetailActions({ product }: { product: StoreProduct }) {
  const { add } = useCart()
  const [added, setAdded] = useState(false)
  const inStock = product.stock > 0
  return <div className="detail-actions"><button className="button-primary" disabled={!inStock} onClick={() => setAdded(add(product))}><ShoppingBag size={16}/>{!inStock ? 'Brak na stanie' : added ? 'Dodano do koszyka' : 'Dodaj do koszyka'}{added && <Check size={15}/>}</button><FavoriteButton productId={product.id} productName={product.name}/><small>{inStock ? `Na stanie: ${product.stock} szt.` : 'Produkt jest obecnie niedostępny.'}</small></div>
}
