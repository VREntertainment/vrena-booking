export const runtime = 'nodejs'

const ZALO_MINI_APP_ORIGIN = 'https://h5.zdn.vn'

function isAllowedOrigin(origin: string | null) {
  if (!origin || origin === ZALO_MINI_APP_ORIGIN) return true
  if (process.env.NODE_ENV === 'production') return false

  try {
    const parsed = new URL(origin)
    return parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)
  } catch {
    return false
  }
}

function responseHeaders(origin: string | null) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  })
  if (origin && isAllowedOrigin(origin)) {
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Origin', origin)
  }
  return headers
}

// Preserve the endpoint so old Mini App installations get a clear terminal
// status. No credential, location, Zalo or database access occurs here.
export async function POST(request: Request) {
  const origin = request.headers.get('origin')?.trim() || null
  const headers = responseHeaders(origin)
  if (!isAllowedOrigin(origin)) return Response.json({ error: 'Origin not allowed.' }, { status: 403, headers })
  return Response.json({
    error: 'Employee attendance has been retired.',
    code: 'ATTENDANCE_RETIRED',
  }, { status: 410, headers })
}

export async function OPTIONS(request: Request) {
  const origin = request.headers.get('origin')?.trim() || null
  return new Response(null, {
    status: isAllowedOrigin(origin) ? 204 : 403,
    headers: responseHeaders(origin),
  })
}
