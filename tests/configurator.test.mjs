import assert from 'node:assert/strict'
import test from 'node:test'
import { getConfigurationError, isComponentCategoryKey, restoreConfiguration } from '../lib/configurator.ts'

const part = (id, specs = {}, compatibility = {}) => ({ id, specs, compatibility })

test('checks socket, memory and cooler regardless of selection order', () => {
  const cpu = part('cpu', { socket: 'AM5' })
  const board = part('board', { socket: 'AM5', memory: 'DDR5' })
  const ram = part('ram', { memory: 'DDR5' })
  const cooler = part('cooler', {}, { sockets: ['AM4', 'AM5'] })
  assert.equal(getConfigurationError({ RAM: ram, Cooler: cooler, Motherboard: board, CPU: cpu }), null)
  assert.match(getConfigurationError({ CPU: cpu, Motherboard: part('board', { socket: 'LGA1700' }) }), /Socket/)
  assert.match(getConfigurationError({ Motherboard: board, RAM: part('ram', { memory: 'DDR4' }) }), /RAM/)
  assert.match(getConfigurationError({ Cooler: part('cooler', {}, { sockets: ['AM4'] }), CPU: cpu }), /Chłodzenie/)
})

test('blocks unknown and insufficient GPU clearance and power', () => {
  const gpu = part('gpu', {}, { lengthMm: 320, minPsuW: 750 })
  assert.match(getConfigurationError({ GPU: gpu, Case: part('case') }), /Brakuje danych/)
  assert.match(getConfigurationError({ GPU: gpu, Case: part('case', {}, { gpuClearanceMm: 300 }) }), /nie mieści/)
  assert.match(getConfigurationError({ GPU: gpu, PSU: part('psu', { wattage: 650 }) }), /zbyt niska/)
  assert.equal(getConfigurationError({ GPU: gpu, Case: part('case', {}, { gpuClearanceMm: 320 }), PSU: part('psu', { wattage: 750 }) }), null)
})

test('honors administrator blocks and rejects reused components', () => {
  const a = part('a')
  const b = part('b')
  assert.match(getConfigurationError({ Storage: a, Other: b }, [{ product_a: 'a', product_b: 'b' }]), /niekompatybilne/)
  assert.match(getConfigurationError({ Storage: a, Other: a }), /Ten sam podzespół/)
  assert.equal(getConfigurationError({ Storage: a }), null)
})

test('rejects category identifiers that conflict with object prototype fields', () => {
  assert.equal(isComponentCategoryKey('CPU'), true)
  assert.equal(isComponentCategoryKey('constructor'), false)
  assert.equal(isComponentCategoryKey('toString'), false)
  assert.equal(isComponentCategoryKey('__proto__'), false)
})

test('restores only available compatible saved components and reports omissions', () => {
  const categories = [{ key: 'CPU' }, { key: 'Motherboard' }]
  const cpu = { ...part('cpu', { category: 'CPU', socket: 'AM5' }), stock: 1 }
  const compatible = { ...part('board', { category: 'Motherboard', socket: 'AM5' }), stock: 1 }
  const incompatible = { ...part('wrong', { category: 'Motherboard', socket: 'LGA1700' }), stock: 1 }
  const restored = restoreConfiguration({ CPU: 'cpu', Motherboard: 'board' }, categories, [cpu, compatible], [])
  assert.equal(restored.selected.Motherboard?.id, 'board')
  assert.equal(restored.omitted, false)
  const changed = restoreConfiguration({ CPU: 'cpu', Motherboard: 'wrong', Removed: 'x' }, categories, [cpu, incompatible], [])
  assert.equal(changed.selected.CPU?.id, 'cpu')
  assert.equal(changed.selected.Motherboard, undefined)
  assert.equal(changed.omitted, true)
})
