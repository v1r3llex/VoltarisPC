import { isValidPhone } from '@/lib/account-validation'

export const optimizationCategories = [
  { key: 'gaming', label: 'Optymalizacja gamingowa', description: 'Ustawienia dopasowane do Twoich gier.' },
  { key: 'windows', label: 'Optymalizacja Windows 10/11', description: 'Porządek i sprawniejsze działanie systemu.' },
  { key: 'performance', label: 'Zwiększenie wydajności komputera', description: 'Diagnoza i dopasowanie ustawień sprzętu.' },
  { key: 'inputLag', label: 'Zmniejszenie input laga', description: 'Reakcja systemu i urządzeń wejściowych.' },
  { key: 'fpsStability', label: 'Poprawa stabilności FPS', description: 'Płynniejsza rozgrywka i analiza spadków.' },
  { key: 'temperatures', label: 'Optymalizacja temperatur', description: 'Diagnostyka chłodzenia i temperatur.' },
  { key: 'internet', label: 'Optymalizacja internetu i opóźnień', description: 'Sprawdzenie ustawień sieciowych.' },
  { key: 'streaming', label: 'Optymalizacja do streamingu', description: 'Ustawienia transmisji i obciążenia PC.' },
  { key: 'laptop', label: 'Optymalizacja laptopa', description: 'Balans wydajności, temperatur i kultury pracy.' },
  { key: 'comprehensive', label: 'Kompleksowa optymalizacja PC', description: 'Indywidualne podejście do całego zestawu.' },
] as const

export const optimizationPriorities = [
  { key: 'fps', label: 'Maksymalna liczba FPS' },
  { key: 'inputLag', label: 'Niski input lag' },
  { key: 'fpsStability', label: 'Stabilność FPS' },
  { key: 'windows', label: 'Szybkość działania Windows' },
  { key: 'temperatures', label: 'Niskie temperatury' },
  { key: 'quiet', label: 'Cicha praca komputera' },
  { key: 'systemStability', label: 'Stabilność systemu' },
  { key: 'graphics', label: 'Jakość grafiki' },
  { key: 'internet', label: 'Wydajność internetu' },
  { key: 'streaming', label: 'Wydajność podczas streamowania' },
] as const

export const optimizationGames = [
  { key: 'fortnite', label: 'Fortnite', short: 'FN' },
  { key: 'cs2', label: 'Counter-Strike 2', short: 'CS2' },
  { key: 'valorant', label: 'Valorant', short: 'VAL' },
  { key: 'gtav', label: 'GTA V', short: 'GTA' },
  { key: 'fivem', label: 'FiveM', short: '5M' },
  { key: 'warzone', label: 'Call of Duty: Warzone', short: 'WZ' },
  { key: 'minecraft', label: 'Minecraft', short: 'MC' },
  { key: 'roblox', label: 'Roblox', short: 'RBX' },
  { key: 'apex', label: 'Apex Legends', short: 'APX' },
  { key: 'lol', label: 'League of Legends', short: 'LOL' },
  { key: 'rocketleague', label: 'Rocket League', short: 'RL' },
  { key: 'other', label: 'Inna gra', short: '+' },
] as const

export const optimizationStatuses = [
  { key: 'new', label: 'Nowe zgłoszenie' },
  { key: 'awaiting_contact', label: 'Oczekuje na kontakt' },
  { key: 'contacted', label: 'Skontaktowano się' },
  { key: 'scheduled', label: 'Ustalono termin' },
  { key: 'awaiting_payment', label: 'Oczekuje na płatność' },
  { key: 'in_progress', label: 'W trakcie optymalizacji' },
  { key: 'completed', label: 'Zakończone' },
  { key: 'cancelled', label: 'Anulowane' },
] as const

export const optimizationConsent = 'Potwierdzam zapoznanie się z informacją o przetwarzaniu danych oraz akceptuję bezpłatne zgłoszenie i kontakt telefoniczny w jego sprawie.'

export type OptimizationCategoryKey = typeof optimizationCategories[number]['key']
export type OptimizationPriorityKey = typeof optimizationPriorities[number]['key']
export type OptimizationGameKey = typeof optimizationGames[number]['key']
export type OptimizationStatus = typeof optimizationStatuses[number]['key']
export type OptimizationPackageCode = 'basic' | 'gaming' | 'extreme'

export type OptimizationPackage = {
  code: OptimizationPackageCode
  name: string
  features: string[]
  price_cents: number | null
  active: boolean
  sort_order: number
  version: string
}

export type OptimizationComputer = {
  unknownHardware: boolean
  cpu: string
  gpu: string
  ram: string
  os: string
  resolution: string
  refreshRate: string
  deviceType: 'desktop' | 'laptop'
  fps: string
  problems: string
  details: string
}

export type OptimizationData = {
  categories: OptimizationCategoryKey[]
  priorities: Record<OptimizationPriorityKey, number>
  games: OptimizationGameKey[]
  otherGame: string
  computer: OptimizationComputer
  packageCode: OptimizationPackageCode | 'advice'
  packageVersion: string
}

export type OptimizationSubmission = {
  idempotencyKey: string
  token: string
  data: OptimizationData
  contact: { name: string; phone: string; normalizedPhone: string; email: string; preferredTime: string; message: string }
}

export type OptimizationRequest = {
  id: string
  request_number: string
  client_name: string
  phone: string
  email: string | null
  preferred_time: string | null
  message: string
  package_name: string
  package_price_cents: number | null
  package_features: string[]
  request_data: OptimizationData
  status: OptimizationStatus
  agreed_price_cents: number | null
  admin_notes: string
  created_at: string
  version: string
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const only = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key))
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length <= max ? value.trim() : null
const keys = <T extends { key: string }>(items: readonly T[]) => items.map((item) => item.key)

export function formatOptimizationNumber(value: string | number) {
  return `OPT-${String(value).padStart(6, '0')}`
}

export function parseOptimizationPrice(value: unknown): number | null | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(normalized)) return undefined
  const [whole, fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cents <= 100_000_000 ? cents : undefined
}

export function optimizationRateLimit(phoneCount: number, totalCount: number): 'phone_limited' | 'global_limited' | null {
  if (phoneCount >= 3) return 'phone_limited'
  if (totalCount >= 60) return 'global_limited'
  return null
}

export function normalizeOptimizationPhone(phone: string) {
  if (!isValidPhone(phone) || !/^\+?[0-9 ()-]+$/.test(phone)) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('48')) digits = digits.slice(2)
  return digits.length >= 9 && digits.length <= 15 ? digits : null
}

export function parseOptimizationSubmission(body: Record<string, unknown>):
  | { ok: true; value: OptimizationSubmission }
  | { ok: false; error: string } {
  const invalid = (error: string) => ({ ok: false as const, error })
  if (!only(body, ['idempotencyKey', 'token', 'categories', 'priorities', 'games', 'otherGame', 'computer', 'packageCode', 'packageVersion', 'contact', 'consent', 'website'])) return invalid('Nieprawidłowe dane zgłoszenia.')
  if (typeof body.idempotencyKey !== 'string' || !uuidPattern.test(body.idempotencyKey) || typeof body.token !== 'string' || !uuidPattern.test(body.token)) return invalid('Sesja formularza wygasła. Odśwież stronę i spróbuj ponownie.')
  if (typeof body.website !== 'string' || body.website.trim()) return invalid('Nie udało się zweryfikować formularza.')

  const categoryKeys = new Set<string>(keys(optimizationCategories))
  const gameKeys = new Set<string>(keys(optimizationGames))
  const selectedCategories = body.categories
  const selectedGames = body.games
  if (!Array.isArray(selectedCategories) || !selectedCategories.length || selectedCategories.length > categoryKeys.size || selectedCategories.some((key) => typeof key !== 'string' || !categoryKeys.has(key)) || new Set(selectedCategories).size !== selectedCategories.length) return invalid('Wybierz co najmniej jeden rodzaj optymalizacji.')
  if (!Array.isArray(selectedGames) || selectedGames.length > gameKeys.size || selectedGames.some((key) => typeof key !== 'string' || !gameKeys.has(key)) || new Set(selectedGames).size !== selectedGames.length) return invalid('Sprawdź wybrane gry.')
  const categories = optimizationCategories.filter((item) => selectedCategories.includes(item.key)).map((item) => item.key)
  const games = optimizationGames.filter((item) => selectedGames.includes(item.key)).map((item) => item.key)
  const otherGame = text(body.otherGame, 100)
  if (otherGame === null || (games.includes('other') && otherGame.length < 2) || (!games.includes('other') && otherGame)) return invalid('Podaj nazwę innej gry albo usuń jej wybór.')

  const priorityKeys = keys(optimizationPriorities)
  if (!record(body.priorities) || Object.keys(body.priorities).length !== priorityKeys.length || !only(body.priorities, priorityKeys)) return invalid('Sprawdź wartości priorytetów.')
  const priorities = {} as Record<OptimizationPriorityKey, number>
  for (const item of optimizationPriorities) {
    const value = body.priorities[item.key]
    if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 100) return invalid('Priorytety muszą mieć wartości od 0 do 100%.')
    priorities[item.key] = Number(value)
  }

  if (!record(body.computer) || !only(body.computer, ['unknownHardware', 'cpu', 'gpu', 'ram', 'os', 'resolution', 'refreshRate', 'deviceType', 'fps', 'problems', 'details'])) return invalid('Sprawdź dane komputera.')
  const raw = body.computer
  const cpu = text(raw.cpu, 120), gpu = text(raw.gpu, 120), ram = text(raw.ram, 60), os = text(raw.os, 80)
  const resolution = text(raw.resolution, 60), refreshRate = text(raw.refreshRate, 4), fps = text(raw.fps, 5)
  const problems = text(raw.problems, 3000), details = text(raw.details, 2000)
  const deviceType = raw.deviceType
  if (typeof raw.unknownHardware !== 'boolean' || cpu === null || gpu === null || ram === null || os === null || resolution === null || refreshRate === null || fps === null || problems === null || details === null || (deviceType !== 'desktop' && deviceType !== 'laptop')) return invalid('Sprawdź dane komputera.')
  if ((refreshRate && (!/^\d+$/.test(refreshRate) || Number(refreshRate) < 1 || Number(refreshRate) > 1000)) || (fps && (!/^\d+$/.test(fps) || Number(fps) < 1 || Number(fps) > 10000))) return invalid('Podaj poprawną liczbę FPS i odświeżanie monitora.')
  if (raw.unknownHardware && (cpu || gpu || ram)) return invalid('Usuń podzespoły albo odznacz opcję „Nie znam swoich podzespołów”.')
  const packageCode = body.packageCode
  if (packageCode !== 'basic' && packageCode !== 'gaming' && packageCode !== 'extreme' && packageCode !== 'advice') return invalid('Wybierz pakiet lub poproś o kontakt.')
  const packageVersion = text(body.packageVersion, 80)
  if (packageVersion === null || (packageCode === 'advice' ? Boolean(packageVersion) : !packageVersion)) return invalid('Nie udało się potwierdzić wybranego pakietu.')
  if (!record(body.contact) || !only(body.contact, ['name', 'phone', 'email', 'preferredTime', 'message'])) return invalid('Sprawdź dane kontaktowe.')
  const name = text(body.contact.name, 120), phone = text(body.contact.phone, 32), email = text(body.contact.email, 254)
  const preferredTime = text(body.contact.preferredTime, 5), message = text(body.contact.message, 2000)
  if (!name || name.length < 2 || !phone || email === null || preferredTime === null || message === null) return invalid('Podaj imię i prawidłowy numer telefonu.')
  const normalizedPhone = normalizeOptimizationPhone(phone)
  if (!normalizedPhone) return invalid('Podaj prawidłowy numer telefonu (9–15 cyfr).')
  if (email && !emailPattern.test(email)) return invalid('Podaj prawidłowy adres e-mail albo pozostaw pole puste.')
  if (preferredTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) return invalid('Podaj prawidłową godzinę kontaktu.')
  if (body.consent !== true) return invalid('Potwierdź warunki kontaktu i zapoznanie się z informacją o danych.')

  return {
    ok: true,
    value: {
      idempotencyKey: body.idempotencyKey.toLowerCase(), token: body.token.toLowerCase(),
      data: {
        categories, priorities, games, otherGame,
        computer: { unknownHardware: raw.unknownHardware, cpu, gpu, ram, os, resolution, refreshRate, deviceType, fps, problems, details },
        packageCode, packageVersion,
      },
      contact: { name, phone, normalizedPhone, email: email.toLowerCase(), preferredTime, message },
    },
  }
}
