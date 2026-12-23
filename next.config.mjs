/** @type {import('next').NextConfig} */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : null
const nextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: supabaseHost ? [{
      protocol: 'https',
      hostname: supabaseHost,
      pathname: '/storage/v1/object/public/product-images/**',
    }] : [],
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }, ...['/konto/:path*', '/sledzenie/:path*', '/konfigurator/:path*', '/zamowienie/:path*', '/admin/:path*', '/api/account/:path*', '/api/admin/optimization/:path*', '/api/optimization/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'private, no-store' },
      ],
    }))]
  },
}
export default nextConfig
