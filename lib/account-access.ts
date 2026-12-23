import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export type AccountAccess =
  | { state: 'unauthenticated' }
  | { state: 'unavailable' }
  | { state: 'authorized'; user: User }

export async function getAccountAccess(): Promise<AccountAccess> {
  try {
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error && (error.name === 'AuthRetryableFetchError' || error.name === 'AuthUnknownError' || error.status === 0 || (error.status !== undefined && error.status >= 500))) {
      console.error('[VoltarisPC] Account authentication unavailable.', error.message)
      return { state: 'unavailable' }
    }
    if (error || !user) return { state: 'unauthenticated' }
    return { state: 'authorized', user }
  } catch (error) {
    console.error('[VoltarisPC] Account authentication failed.', error instanceof Error ? error.message : 'Unknown authentication error.')
    return { state: 'unavailable' }
  }
}
