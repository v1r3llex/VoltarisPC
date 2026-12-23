export async function accountMutation(path: string, method: 'PUT' | 'DELETE' | 'PATCH', payload: Record<string, unknown>) {
  const response = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  const result: unknown = await response.json()
  if (!response.ok) {
    throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : 'Nie udało się zapisać zmian.')
  }
}
