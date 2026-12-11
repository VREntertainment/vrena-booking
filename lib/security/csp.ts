import { familyTournamentFormFrameSource } from '../familyTournament.ts'

type ContentSecurityPolicyOptions = {
  isDev: boolean
  allowGoogleAnalytics?: boolean
  allowFamilyTournamentForm?: boolean
  nonce?: string
  supabaseOrigin?: string | null
  supabaseRealtimeOrigin?: string | null
}

export const contentStudioFrameAncestors = [
  "'self'",
  'https://vre-vietnam.com',
  'https://www.vre-vietnam.com',
  'https://vrena-website.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3002',
  'http://127.0.0.1:3002',
] as const

export function buildContentSecurityPolicy({
  isDev,
  nonce,
  allowGoogleAnalytics = false,
  allowFamilyTournamentForm = false,
  supabaseOrigin,
  supabaseRealtimeOrigin,
}: ContentSecurityPolicyOptions) {
  const scriptSources = [
    "'self'",
    nonce ? `'nonce-${nonce}'` : "'unsafe-inline'",
    nonce ? "'strict-dynamic'" : null,
    isDev ? "'unsafe-eval'" : null,
    allowGoogleAnalytics ? 'https://www.googletagmanager.com' : null,
    allowGoogleAnalytics ? 'https://bzrcdn.openai.com' : null,
    'https://js.hcaptcha.com',
    'https://hcaptcha.com',
    'https://*.hcaptcha.com',
  ].filter(Boolean).join(' ')

  return [
    "default-src 'self'",
    `script-src ${scriptSources}`,
    "style-src 'self' 'unsafe-inline'",
    [
      "img-src 'self' data: blob:",
      supabaseOrigin,
      'https://lh3.googleusercontent.com',
      ...(allowGoogleAnalytics ? ['https://bzr.openai.com'] : []),
      ...(allowGoogleAnalytics ? ['https://www.googletagmanager.com', 'https://www.google-analytics.com', 'https://*.google-analytics.com'] : []),
    ].filter(Boolean).join(' '),
    "font-src 'self' data:",
    [
      "connect-src 'self'",
      supabaseOrigin,
      supabaseRealtimeOrigin,
      'https://hcaptcha.com',
      'https://*.hcaptcha.com',
      ...(allowGoogleAnalytics ? [
        'https://www.googletagmanager.com',
        'https://www.google-analytics.com',
        'https://*.google-analytics.com',
        'https://bzr.openai.com',
        'https://bzrcdn.openai.com',
        'https://analytics.google.com',
        'https://*.analytics.google.com',
      ] : []),
      'https://vitals.vercel-insights.com',
      'https://*.vercel-insights.com',
    ].filter(Boolean).join(' '),
    ['frame-src https://hcaptcha.com https://*.hcaptcha.com https://www.google.com',
      ...(allowFamilyTournamentForm ? [familyTournamentFormFrameSource] : []),
    ].join(' '),
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${contentStudioFrameAncestors.join(' ')}`,
    isDev ? null : 'upgrade-insecure-requests',
  ].filter(Boolean).join('; ')
}

export function configuredSupabaseOrigins() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl) return { supabaseOrigin: null, supabaseRealtimeOrigin: null }

  try {
    const url = new URL(supabaseUrl)
    const supabaseOrigin = url.origin
    url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
    return { supabaseOrigin, supabaseRealtimeOrigin: url.origin }
  } catch {
    return { supabaseOrigin: null, supabaseRealtimeOrigin: null }
  }
}
