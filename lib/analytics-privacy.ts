const privatePath = /^\/(?:konto|sledzenie|zamowienie|admin|auth)(?:\/|$)/i

export function publicAnalyticsUrl(value: string, origin: string) {
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || privatePath.test(decodeURIComponent(url.pathname))) return null
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}
