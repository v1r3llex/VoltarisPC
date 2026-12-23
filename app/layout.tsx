import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { StoreShell } from '@/components/storefront'
import { PrivacyAnalytics } from '@/components/privacy-analytics'
import { getDisplaySettings } from '@/lib/store-settings'
import './globals.css'

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getDisplaySettings()
  return {
    title: { default: settings.seo_title, template: `%s | ${settings.company_name}` },
    description: settings.seo_description,
    openGraph: { title: settings.seo_title, description: settings.seo_description, locale: 'pl_PL', type: 'website' },
    icons: { icon: '/voltaris-icon.svg', apple: '/apple-icon.png' },
  }
}

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#080b10', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const settings = await getDisplaySettings()
  const branding = { company_name: settings.company_name, logo_url: settings.logo_url, announcement: settings.announcement }
  return <html lang="pl" className="bg-background" data-scroll-behavior="smooth"><body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}><StoreShell branding={branding}>{children}</StoreShell>{process.env.NODE_ENV === 'production' && <PrivacyAnalytics/>}</body></html>
}
