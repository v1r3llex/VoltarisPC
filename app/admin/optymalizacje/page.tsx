import type { Metadata } from 'next'
import AdminPage from '@/app/admin/page'

export const metadata: Metadata = { title: 'Optymalizacje — panel administratora', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function AdminOptimizationPage() {
  return AdminPage({ searchParams: Promise.resolve({ tab: 'optimizations' }) })
}
