import 'server-only'
import { getDatabase } from '@/lib/postgres'
import type { OptimizationPackage } from '@/lib/optimization'

export type OptimizationSettings = { accepting_requests: boolean; notice: string; version: string }

export async function getOptimizationCatalog() {
  const database = getDatabase()
  const [packages, settings] = await Promise.all([
    database<OptimizationPackage[]>`
      select code, name, features, price_cents, active, sort_order, updated_at::text as version
      from public.optimization_packages order by sort_order, code
    `,
    database<OptimizationSettings[]>`select accepting_requests, notice, updated_at::text as version from public.optimization_settings where id = 1`,
  ])
  if (!settings[0] || packages.length !== 3 || packages.some((item) => !Array.isArray(item.features))) throw new Error('Optimization catalog is incomplete.')
  return { packages, settings: settings[0] }
}
