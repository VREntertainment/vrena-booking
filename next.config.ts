import type { NextConfig } from 'next'
import { buildContentSecurityPolicy, configuredSupabaseOrigins } from './lib/security/csp'

const isDev = process.env.NODE_ENV !== 'production'

const supabaseImageRemotePatterns = (() => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL

  if (!supabaseUrl) return []

  try {
    const { hostname } = new URL(supabaseUrl)

    return [
      {
        protocol: 'https' as const,
        hostname,
        pathname: '/storage/v1/object/public/**',
      },
    ]
  } catch {
    return []
  }
})()

const { supabaseOrigin, supabaseRealtimeOrigin } = configuredSupabaseOrigins()
const csp = buildContentSecurityPolicy({ isDev, supabaseOrigin, supabaseRealtimeOrigin, allowGoogleAnalytics: true })

const bookingCsp = buildContentSecurityPolicy({ isDev, supabaseOrigin, supabaseRealtimeOrigin, allowGoogleAnalytics: true, allowFamilyTournamentForm: true })

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: csp,
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
]

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    formats: ['image/webp'],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    remotePatterns: [
      ...supabaseImageRemotePatterns,
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/a/**',
        search: '',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      ...['/', '/tickets'].map(source => ({
        source,
        headers: [{ key: 'Content-Security-Policy', value: bookingCsp }],
      })),
      {
        source: '/auth/zalo',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store',
          },
          {
            key: 'Referrer-Policy',
            value: 'no-referrer',
          },
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ]
  },
}

export default nextConfig
