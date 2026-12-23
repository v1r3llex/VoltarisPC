import type { StoreProduct } from '@/lib/products'

export type ComponentCategory = {
  key: string
  label: string
  short_label: string
  active: boolean
  sort_order: number
}

export type IncompatiblePair = { product_a: string; product_b: string }
export type Configuration = Record<string, StoreProduct | undefined>

export function isComponentCategoryKey(value: string) {
  return /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(value) && !Object.prototype.hasOwnProperty.call(Object.prototype, value)
}

const text = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '') : ''
const positiveNumber = (value: unknown) => {
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}
const sockets = (value: unknown) => Array.isArray(value) ? value.map(text).filter(Boolean) : []

export function getConfigurationError(selected: Configuration, blockedPairs: readonly IncompatiblePair[] = []): string | null {
  const parts = Object.values(selected).filter((part): part is StoreProduct => Boolean(part))
  const ids = new Set(parts.map((part) => part.id))
  if (ids.size !== parts.length) return 'Ten sam podzespół nie może zajmować kilku kategorii.'
  if (blockedPairs.some(({ product_a, product_b }) => ids.has(product_a) && ids.has(product_b))) {
    return 'Wybrane podzespoły zostały oznaczone jako niekompatybilne.'
  }

  const { CPU: cpu, Motherboard: board, RAM: ram, GPU: gpu, Case: caseItem, PSU: psu, Cooler: cooler } = selected
  if (cpu && board) {
    const cpuSocket = text(cpu.specs.socket)
    const boardSocket = text(board.specs.socket)
    if (!cpuSocket || !boardSocket) return 'Brakuje danych o socketach procesora lub płyty głównej.'
    if (cpuSocket !== boardSocket) return 'Socket procesora nie pasuje do płyty głównej.'
  }
  if (board && ram) {
    const boardMemory = text(board.specs.memory)
    const ramMemory = text(ram.specs.memory)
    if (!boardMemory || !ramMemory) return 'Brakuje danych o standardzie pamięci płyty głównej lub RAM.'
    if (boardMemory !== ramMemory) return 'Pamięć RAM nie pasuje do płyty głównej.'
  }
  if (gpu && caseItem) {
    const length = positiveNumber(gpu.compatibility.lengthMm ?? gpu.specs.lengthMm)
    const clearance = positiveNumber(caseItem.compatibility.gpuClearanceMm ?? caseItem.specs.gpuClearanceMm)
    if (!length || !clearance) return 'Brakuje danych o długości karty lub miejscu w obudowie.'
    if (length > clearance) return 'Karta graficzna nie mieści się w obudowie.'
  }
  if (gpu && psu) {
    const minimum = positiveNumber(gpu.compatibility.minPsuW)
    const wattage = positiveNumber(psu.compatibility.wattage ?? psu.specs.wattage)
    if (!minimum || !wattage) return 'Brakuje danych o wymaganej lub dostępnej mocy zasilacza.'
    if (wattage < minimum) return 'Moc zasilacza jest zbyt niska dla karty graficznej.'
  }
  if (cpu && cooler) {
    const cpuSocket = text(cpu.specs.socket)
    const supported = sockets(cooler.compatibility.sockets ?? cooler.specs.sockets)
    if (!cpuSocket || !supported.length) return 'Brakuje danych o socketach procesora lub chłodzenia.'
    if (!supported.includes(cpuSocket)) return 'Chłodzenie nie pasuje do socketu procesora.'
  }
  if (board && caseItem) {
    const formFactor = text(board.specs.formFactor)
    const supported = sockets(caseItem.compatibility.boardFormFactors)
    if (formFactor && supported.length && !supported.includes(formFactor)) {
      return 'Format płyty głównej nie pasuje do obudowy.'
    }
  }
  return null
}

export function restoreConfiguration(ids: Record<string, unknown>, categories: readonly ComponentCategory[], products: readonly StoreProduct[], blockedPairs: readonly IncompatiblePair[]) {
  const selected: Configuration = {}
  const keys = new Set(categories.map((category) => category.key))
  let omitted = Object.entries(ids).some(([key, id]) => Boolean(id) && !keys.has(key))
  for (const category of categories) {
    const id = ids[category.key]
    const part = typeof id === 'string' ? products.find((product) => product.id === id && product.stock > 0 && product.specs.category === category.key) : undefined
    if (part && !getConfigurationError({ ...selected, [category.key]: part }, blockedPairs)) selected[category.key] = part
    else if (id) omitted = true
  }
  return { selected, omitted }
}
