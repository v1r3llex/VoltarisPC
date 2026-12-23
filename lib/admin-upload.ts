'use client'

import { createClient } from '@/lib/supabase/client'

const imageTypes: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export async function uploadAdminImage(file: File) {
  const extension = imageTypes[file.type]
  if (!extension) throw new Error('Zdjęcie musi być w formacie JPG, PNG lub WebP.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Zdjęcie może mieć maksymalnie 5 MB.')
  const client = createClient()
  const path = `products/${crypto.randomUUID()}.${extension}`
  const { error } = await client.storage.from('product-images').upload(path, file, {
    cacheControl: '3600', contentType: file.type, upsert: false,
  })
  if (error) {
    console.error('[VoltarisPC] Image upload failed.', error.message)
    throw new Error('Nie udało się przesłać zdjęcia. Sprawdź konfigurację magazynu zdjęć i uprawnienia.')
  }
  return { path, url: client.storage.from('product-images').getPublicUrl(path).data.publicUrl }
}

export async function removeUnusedAdminImage(path: string) {
  const { error } = await createClient().storage.from('product-images').remove([path])
  if (error) console.error('[VoltarisPC] Failed to remove an unused image.', error.message)
}
