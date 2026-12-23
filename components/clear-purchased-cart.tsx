'use client'

import { useEffect, useRef } from 'react'
import { useCart } from '@/components/storefront'

export function ClearPurchasedCart() {
  const { clear } = useCart()
  const cleared = useRef(false)

  useEffect(() => {
    if (cleared.current) return
    cleared.current = true
    clear()
    sessionStorage.removeItem('voltaris-checkout-request')
  }, [clear])

  return null
}
