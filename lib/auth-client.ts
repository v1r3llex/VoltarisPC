export function getAuthCallbackUrl(nextPath: string) {
  const fallback = `${window.location.origin}/auth/callback`
  const callback = new URL(process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? fallback, window.location.origin)
  callback.searchParams.set('next', nextPath)
  return callback.toString()
}
