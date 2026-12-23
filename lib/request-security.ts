export function validateJsonMutation(request: Request): Response | null {
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if ((origin && origin !== new URL(request.url).origin) || (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) {
    return Response.json({ error: 'Niedozwolone źródło żądania.' }, { status: 403 })
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return Response.json({ error: 'Wymagany jest format JSON.' }, { status: 415 })
  }
  return null
}

export async function readJsonBody(request: Request, limit: number): Promise<
  { body: Record<string, unknown>; error?: never } | { error: Response; body?: never }
> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) {
    return { error: Response.json({ error: 'Dane są zbyt duże.' }, { status: 413 }) }
  }
  try {
    const reader = request.body?.getReader()
    if (!reader) return { error: Response.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }) }
    const chunks: Uint8Array[] = []
    let length = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) {
        await reader.cancel()
        return { error: Response.json({ error: 'Dane są zbyt duże.' }, { status: 413 }) }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(length)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { error: Response.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }) }
    }
    return { body: body as Record<string, unknown> }
  } catch {
    return { error: Response.json({ error: 'Nieprawidłowy format żądania.' }, { status: 400 }) }
  }
}
