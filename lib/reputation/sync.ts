import { randomUUID, timingSafeEqual } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { reputationPlatforms, reputationVenues } from './metrics'
import { configuredProvider, fetchObservation, ProviderError } from './providers'

export function validCronSecret(header: string | null) {
  const secret = process.env.CRON_SECRET
  if (!header || !secret) return false
  const expected = Buffer.from('Bearer ' + secret)
  const received = Buffer.from(header)
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export function reputationService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
}

async function previouslyPublished(db: SupabaseClient, venue: string, platform: string) {
  const ids: string[] = []
  const pageSize = 500
  for (let cursor = 0; ; cursor += pageSize) {
    const { data, error } = await db.from('reputation_reviews').select('provider_id')
      .eq('venue', venue).eq('platform', platform).is('removed_at', null)
      .order('provider_id').range(cursor, cursor + pageSize - 1)
    if (error) throw new ProviderError('database_read')
    ids.push(...data.map(row => row.provider_id as string))
    if (data.length < pageSize) return ids
  }
}

async function alertAdministrator(failures: string[], scheduled: boolean) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.NOTIFICATION_FROM_EMAIL
  const to = (process.env.REPUTATION_ADMIN_EMAILS || process.env.TEAM_NOTIFICATION_EMAILS || '')
    .split(/[;,\s]+/).filter(Boolean)
  if (!apiKey || !from || !to.length) return false
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject: 'VRena review synchronization failed',
      text: ['VRena staff report · ' + (scheduled ? 'scheduled' : 'manual') + ' sync', ...failures].join('\n') }),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null)
  return response?.ok ?? false
}

export async function synchronizeReputation(db: SupabaseClient, scheduled: boolean) {
  const results = await Promise.all(reputationVenues.flatMap(venue => reputationPlatforms.map(async platform => {
    const source = { venue, platform }
    const provider = configuredProvider(venue, platform)
    if (!provider) return { ...source, result: 'unconfigured' }
    const lock = { p_venue: venue, p_platform: platform, p_lease: randomUUID() }
    const claim = await db.rpc('claim_reputation_sync', { ...lock, p_scheduled: scheduled })
    if (claim.error) return { ...source, result: 'database_claim' }
    if (!claim.data) return { ...source, result: 'skipped' }
    let result = 'ok'
    let observation: Awaited<ReturnType<typeof fetchObservation>> | null = null
    try {
      const existing = provider.platform === 'google' ? await previouslyPublished(db, venue, platform) : []
      const deadline = AbortSignal.timeout(220_000)
      observation = await fetchObservation(provider, existing, (input, init) => fetch(input, {
        ...init, signal: init?.signal ? AbortSignal.any([deadline, init.signal]) : deadline,
      }))
    } catch (error) {
      result = error instanceof ProviderError ? error.code : 'sync_failed'
    }
    const saved = await db.rpc('finish_reputation_sync', {
      ...lock, p_result: result, p_total: observation?.total ?? null,
      p_rating: observation?.rating ?? null, p_stars: observation?.stars ?? null,
      p_reviews: observation?.reviews ?? null, p_removed: observation?.removed ?? [],
    })
    if (saved.error || !saved.data) {
      await db.rpc('finish_reputation_sync', { ...lock, p_result: 'database_write',
        p_total: null, p_rating: null, p_stars: null, p_reviews: null, p_removed: [] })
      result = 'database_write'
    }
    return { ...source, result }
  })))
  const failures = results.filter(row => !['unconfigured', 'skipped', 'ok'].includes(row.result))
  const notified = failures.length
    ? await alertAdministrator(failures.map(row => [row.venue, row.platform, row.result].join(' / ')), scheduled)
    : null
  if (notified === false) console.error('Review synchronization administrator notification failed.')
  return { results, failures: failures.length, notified }
}
