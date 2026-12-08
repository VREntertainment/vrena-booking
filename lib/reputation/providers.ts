import type { Platform, Stars, Venue } from './metrics'

export type Review = { provider_id: string; published_at: string; edited_at: string; stars: number }
export type Observation = { total: number; rating: number | null; stars: Stars | null; reviews: Review[] | null; removed: string[] }
type Transport = typeof fetch
export type Provider = { platform: 'google'; id: string; placeId: string; clientId: string; secret: string; refresh: string }
  | { platform: 'tripadvisor'; id: string; apiKey: string }

export function configuredProvider(venue: Venue, platform: Platform): Provider | null {
  const suffix = venue === 'ha-do-centrosa' ? 'HA_DO' : 'THAO_DIEN'
  const env = process.env
  if (platform === 'google') {
    const id = env['REPUTATION_GOOGLE_LOCATION_' + suffix]
    const placeId = env['REPUTATION_GOOGLE_PLACE_' + suffix]
    if (env.REPUTATION_GOOGLE_RETENTION_APPROVED === 'true' && id && /^accounts\/\d+\/locations\/\d+$/.test(id)
      && placeId && env.REPUTATION_GOOGLE_CLIENT_ID && env.REPUTATION_GOOGLE_CLIENT_SECRET && env.REPUTATION_GOOGLE_REFRESH_TOKEN) {
      return { platform, id, placeId, clientId: env.REPUTATION_GOOGLE_CLIENT_ID,
        secret: env.REPUTATION_GOOGLE_CLIENT_SECRET, refresh: env.REPUTATION_GOOGLE_REFRESH_TOKEN }
    }
  } else {
    const id = env['REPUTATION_TRIPADVISOR_LOCATION_' + suffix]
    if (env.REPUTATION_TRIPADVISOR_RETENTION_APPROVED === 'true' && id && /^\d+$/.test(id) && env.REPUTATION_TRIPADVISOR_API_KEY) {
      return { platform, id, apiKey: env.REPUTATION_TRIPADVISOR_API_KEY }
    }
  }
  return null
}

export function missingState(venue: Venue, platform: Platform) {
  const suffix = venue === 'ha-do-centrosa' ? 'HA_DO' : 'THAO_DIEN'
  return platform === 'tripadvisor' && !process.env['REPUTATION_TRIPADVISOR_LOCATION_' + suffix]
    ? 'unverified' : 'authorization'
}

export class ProviderError extends Error {
  readonly code: string
  readonly retryable: boolean

  constructor(code: string, retryable = false) {
    super(code)
    this.code = code
    this.retryable = retryable
  }
}

async function request(url: string | URL, init: RequestInit, transport: Transport) {
  const sent = await transport(url, { ...init, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8_000) })
    .catch(() => { throw new ProviderError('provider_network', true) })
  if (!sent.ok) throw new ProviderError('provider_http_' + sent.status, sent.status === 408 || sent.status === 429 || sent.status >= 500)
  return sent.json().catch(() => { throw new ProviderError('provider_schema') })
}

function numeric(value: unknown) {
  return typeof value === 'number' || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)) ? Number(value) : NaN
}

function totals(count: unknown, average: unknown) {
  const total = numeric(count)
  const rating = total === 0 ? null : numeric(average)
  if (!Number.isSafeInteger(total) || total < 0 || total > 2147483647
    || (rating !== null && (!Number.isFinite(rating) || rating < 1 || rating > 5))) {
    throw new ProviderError('provider_schema')
  }
  return { total, rating }
}

const googleStars: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 }

async function google(provider: Extract<Provider, { platform: 'google' }>, knownIds: string[], transport: Transport): Promise<Observation> {
  const token = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: provider.clientId, client_secret: provider.secret,
      refresh_token: provider.refresh, grant_type: 'refresh_token' }),
  }, transport)
  if (typeof token.access_token !== 'string' || !token.access_token) throw new ProviderError('provider_schema')
  const options = { headers: { authorization: 'Bearer ' + token.access_token } }
  const location = provider.id.slice(provider.id.indexOf('locations/'))
  const profile = await request('https://mybusinessbusinessinformation.googleapis.com/v1/' + location + '?readMask=metadata', options, transport)
  if (profile.metadata?.placeId !== provider.placeId) throw new ProviderError('listing_identity_mismatch')

  const url = new URL('https://mybusiness.googleapis.com/v4/' + provider.id + '/reviews')
  url.searchParams.set('pageSize', '50')
  const reviews = new Map<string, Review>()
  const stars: Stars = [0, 0, 0, 0, 0]
  let aggregate: ReturnType<typeof totals> | undefined
  let page = 0
  const tokens = new Set<string>()
  do {
    if (++page > 80) throw new ProviderError('inventory_page_limit')
    const payload = await request(url, options, transport)
    if (!aggregate) aggregate = totals(payload.totalReviewCount, payload.averageRating)
    if (payload.reviews != null && !Array.isArray(payload.reviews)) throw new ProviderError('provider_schema')
    for (const row of payload.reviews ?? []) {
      const score = googleStars[row.starRating]
      if (typeof row.reviewId !== 'string' || !row.reviewId || !score
        || !Number.isFinite(Date.parse(row.createTime)) || !Number.isFinite(Date.parse(row.updateTime))) {
        throw new ProviderError('provider_schema')
      }
      if (reviews.has(row.reviewId)) throw new ProviderError('inventory_inconsistent', true)
      stars[score - 1]++
      reviews.set(row.reviewId, { provider_id: row.reviewId, published_at: row.createTime, edited_at: row.updateTime, stars: score })
    }
    if (!payload.nextPageToken) break
    if (typeof payload.nextPageToken !== 'string' || tokens.has(payload.nextPageToken)) throw new ProviderError('inventory_inconsistent', true)
    tokens.add(payload.nextPageToken)
    url.searchParams.set('pageToken', payload.nextPageToken)
  } while (true)

  if (!aggregate || aggregate.total !== reviews.size) throw new ProviderError('inventory_inconsistent', true)
  // Google's paginated listing can omit records. Confirm removals individually.
  const removed: string[] = []
  const missing = knownIds.filter(id => !reviews.has(id))
  for (let offset = 0; offset < missing.length; offset += 8) {
    const statuses = await Promise.all(missing.slice(offset, offset + 8).map(async id => {
      try {
        await request('https://mybusiness.googleapis.com/v4/' + provider.id + '/reviews/' + encodeURIComponent(id), options, transport)
        return null
      } catch (error) {
        if (error instanceof ProviderError && error.code === 'provider_http_404') return id
        throw error
      }
    }))
    for (const id of statuses) {
      if (id === null) throw new ProviderError('inventory_inconsistent', true)
      removed.push(id)
    }
  }
  return { ...aggregate, stars, reviews: [...reviews.values()], removed }
}

async function tripadvisor(provider: Extract<Provider, { platform: 'tripadvisor' }>, transport: Transport): Promise<Observation> {
  // This adapter targets the documented licensed Content API. Terra entitlement and shape are contract-specific.
  const url = new URL('https://api.content.tripadvisor.com/api/v1/location/' + provider.id + '/details')
  url.searchParams.set('key', provider.apiKey)
  url.searchParams.set('language', 'en')
  const detail = await request(url, { headers: { accept: 'application/json' } }, transport)
  if (String(detail.location_id) !== provider.id) throw new ProviderError('listing_identity_mismatch')
  const aggregate = totals(detail.num_reviews, detail.rating)
  const [one, two, three, four, five] = [1, 2, 3, 4, 5].map(n => numeric(detail.review_rating_count?.[n]))
  const counts: Stars = [one, two, three, four, five]
  const stars = counts.every(v => Number.isSafeInteger(v) && v >= 0)
    && counts.reduce((sum, value) => sum + value, 0) === aggregate.total ? counts : null
  return { ...aggregate, stars, reviews: null, removed: [] }
}

export async function fetchObservation(provider: Provider, knownIds: string[], transport: Transport = fetch) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await (provider.platform === 'google' ? google(provider, knownIds, transport) : tripadvisor(provider, transport))
    } catch (error) {
      if (!(error instanceof ProviderError) || !error.retryable || attempt === 2) throw error
      await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt))
    }
  }
}
