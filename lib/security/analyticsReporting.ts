import { createHash } from 'node:crypto'

export const AUTHENTICATED_ANALYTICS = 'authenticated_profile'
export const UNVERIFIED_ANALYTICS = 'unverified_anonymous'

type AnalyticsEventIdentityInput = {
  profileId: string | null
  accessToken: string
  submittedClientId: string
  submittedSessionId: string
}

export type AnalyticsEventIdentity = {
  clientId: string
  sessionId: string
  reportingAuthenticity: typeof AUTHENTICATED_ANALYTICS | typeof UNVERIFIED_ANALYTICS
}

function authenticatedSessionId(accessToken: string) {
  try {
    const tokenParts = accessToken.split('.')
    if (tokenParts.length === 3) {
      const claims = JSON.parse(Buffer.from(tokenParts[1], 'base64url').toString('utf8')) as Record<string, unknown>
      if (typeof claims.session_id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claims.session_id)) {
        return claims.session_id
      }
    }
  } catch {
    // getUser validated the token; hashing keeps legacy tokens without a session claim usable.
  }

  const digest = createHash('sha256')
    .update('vrena-product-analytics-session\0')
    .update(accessToken)
    .digest('hex')

  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`
}

export function analyticsEventIdentity({
  profileId,
  accessToken,
  submittedClientId,
  submittedSessionId,
}: AnalyticsEventIdentityInput): AnalyticsEventIdentity {
  if (!profileId || !accessToken) {
    return {
      clientId: submittedClientId,
      sessionId: submittedSessionId,
      reportingAuthenticity: UNVERIFIED_ANALYTICS,
    }
  }

  return {
    clientId: profileId,
    sessionId: authenticatedSessionId(accessToken),
    reportingAuthenticity: AUTHENTICATED_ANALYTICS,
  }
}
