import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const base = path.join(root, specifier.slice(2))
      const target = [base, `${base}.ts`, `${base}.tsx`].find((candidate) => existsSync(candidate))
      if (target) return nextResolve(pathToFileURL(target).href, context)
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.tsx')) {
      const source = readFileSync(fileURLToPath(url), 'utf8')
      return { shortCircuit: true, format: 'module', source: ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText }
    }
    return nextLoad(url, context)
  },
})

const { OptimizationRequestCard } = await import('../components/admin-optimizations.tsx')
const { optimizationPriorities } = await import('../lib/optimization.ts')

test('admin request card renders all selected priorities, contact and device details', () => {
  const item = {
    id: '11111111-1111-4111-8111-111111111111', request_number: '42', client_name: 'TEST OPTYMALIZACJI',
    phone: '+48 000 000 000', email: 'test@example.invalid', preferred_time: '17:30', message: 'Test kontaktu',
    package_name: 'GAMING', package_price_cents: null, package_features: ['Optymalizacja Windows'],
    request_data: {
      categories: ['gaming', 'windows'], priorities: Object.fromEntries(optimizationPriorities.map(({ key }, index) => [key, index * 10])),
      games: ['fortnite', 'other'], otherGame: 'Gra testowa',
      computer: { unknownHardware: false, cpu: 'CPU TEST', gpu: 'GPU TEST', ram: '32 GB', os: 'Windows 11', resolution: '1920 x 1080', refreshRate: '144', deviceType: 'desktop', fps: '120', problems: 'Spadki', details: 'Dodatkowe dane' },
      packageCode: 'gaming', packageVersion: 'version',
    },
    status: 'new', agreed_price_cents: null, admin_notes: '', created_at: '2026-01-01T10:00:00Z', version: 'version',
  }
  const html = renderToStaticMarkup(React.createElement(OptimizationRequestCard, { item, onSaved() {} }))
  for (const value of ['OPT-000042', 'TEST OPTYMALIZACJI', 'Zadzwoń do klienta', 'GAMING', 'Fortnite', 'Gra testowa', 'CPU TEST', 'GPU TEST', 'Windows 11', '1920 x 1080', '144 Hz', 'Spadki', 'Dodatkowe dane', '17:30', 'Test kontaktu']) assert.ok(html.includes(value), value)
  for (const { label } of optimizationPriorities) assert.ok(html.includes(label), label)
  assert.ok(html.includes('W trakcie optymalizacji'))
  assert.ok(html.includes('Ustalona cena'))
  assert.ok(html.includes('Notatki administratora'))
})
