import { createHash } from 'node:crypto'

const ZALO_MINI_APP_ORIGIN = 'zalo_mini_app'
// A supported, reversible Auth ban. Do not delete booking/game history.
const ZALO_WITHDRAWN_BAN_DURATION = '876000h'

type Account = {
  email?: string
  phone?: string
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
  identities?: readonly { provider: string }[]
}

export function internalEmailForZaloUser(zaloAppUserId: string) {
  const subject = createHash('sha256')
    .update(`vrena:zalo-player:${zaloAppUserId}`)
    .digest('hex')
    .slice(0, 40)
  return `zalo-${subject}@accounts.vrena.internal`
}

export function isZaloOnlyAccount(account: Account | null, zaloAppUserId: string) {
  if (!account || account.email !== internalEmailForZaloUser(zaloAppUserId) || account.phone) return false
  if (account.identities?.some(({ provider }) => provider !== 'email')) return false
  const providers = account.app_metadata?.providers
  if (Array.isArray(providers) && providers.some((provider) => provider !== 'email')) return false
  const primaryProvider = account.app_metadata?.provider
  if (primaryProvider != null && primaryProvider !== 'email') return false

  const appOrigin = account.app_metadata?.auth_origin
  if (appOrigin != null) {
    const appZaloUserId = account.app_metadata?.zalo_app_user_id
    return appOrigin === ZALO_MINI_APP_ORIGIN
      && (appZaloUserId == null || appZaloUserId === zaloAppUserId)
  }
  // Legacy origin is user-editable. Only consider it after verifying the
  // server-generated account address and checking for another login method.
  return account.user_metadata?.auth_origin === ZALO_MINI_APP_ORIGIN
}

type Operations = {
  revokeIdentity: () => PromiseLike<{ error: unknown }>
  invalidateHandoffs: () => PromiseLike<{ error: unknown }>
  disableAccount: (banDuration: string) => PromiseLike<{ error: unknown }>
}

export async function withdrawZaloConsent(
  account: Account | null,
  zaloAppUserId: string,
  operations: Operations,
) {
  // Keep the revoked mapping as a tombstone: registration cannot silently
  // replace it using a still-valid Zalo access token.
  if ((await operations.revokeIdentity()).error) return false
  if ((await operations.invalidateHandoffs()).error) return false
  if (isZaloOnlyAccount(account, zaloAppUserId)) {
    // GoTrue rejects sign-in and refresh while banned. An access JWT
    // already accepted by a stateless verifier may remain valid until exp.
    if ((await operations.disableAccount(ZALO_WITHDRAWN_BAN_DURATION)).error) return false
  }
  return true
}
