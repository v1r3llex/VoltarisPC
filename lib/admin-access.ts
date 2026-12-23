import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export type AdminAccess =
  | { state: 'unauthenticated' }
  | { state: 'forbidden'; user: User }
  | { state: 'unavailable'; user?: User }
  | { state: 'authorized'; user: User }

export async function getAdminAccess(): Promise<AdminAccess> {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return { state: 'unauthenticated' }
    if (user.app_metadata?.role === 'admin') return { state: 'authorized', user }
    const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (error) {
      console.error('[VoltarisPC] Admin role lookup failed.', error.message)
      return { state: 'unavailable', user }
    }
    if (profile?.role !== 'admin') return { state: 'forbidden', user }
    return { state: 'authorized', user }
  } catch (error) {
    console.error('[VoltarisPC] Admin access verification failed.', error instanceof Error ? error.message : 'Unknown authentication error.')
    return { state: 'unavailable' }
  }
}
