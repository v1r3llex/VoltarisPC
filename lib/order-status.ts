export const orderStatuses = [
  ['received', 'Przyjęte'],
  ['awaiting_payment', 'Oczekuje na płatność'],
  ['paid', 'Opłacone'],
  ['processing', 'W realizacji'],
  ['assembly', 'Montaż'],
  ['testing', 'Testowanie'],
  ['ready', 'Gotowe'],
  ['shipped', 'Wysłane'],
  ['delivered', 'Dostarczone'],
  ['cancelled', 'Anulowane'],
] as const

export function orderStatusLabel(status: string) {
  return orderStatuses.find(([value]) => value === status)?.[1] ?? 'Nieznany status'
}
