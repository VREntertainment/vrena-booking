import type { NextRequest } from 'next/server'
import { authenticateStaffKioskRequest, staffKioskCurrentRank, staffKioskJsonError } from '@/lib/security/staffKioskServer'
import { comparisonRange, localDay, type EmailReviewCount, type Source, validRange } from '@/lib/reputation/metrics'
import { configuredProvider, missingState } from '@/lib/reputation/providers'
import { synchronizeReputation } from '@/lib/reputation/sync'

export const maxDuration = 300
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } }

export async function GET(request: NextRequest) {
  const auth = await authenticateStaffKioskRequest(request)
  if (auth instanceof Response) return auth
  try {
    const rank = await staffKioskCurrentRank(auth)
    if (rank < 20) return staffKioskJsonError('Staff access required.', 403)
    const start = request.nextUrl.searchParams.get('start') ?? ''
    const end = request.nextUrl.searchParams.get('end') ?? ''
    const today = localDay()
    if (!validRange(start, end, today)) return staffKioskJsonError('Invalid report dates.', 400)
    const earliest = [comparisonRange({ start, end }, 'year')?.start ?? start,
      comparisonRange({ start, end }, 'previous')?.start ?? start].sort()[0]
    const [{ data, error }, email] = await Promise.all([
      auth.authClient.rpc('staff_reputation_report', { p_start: earliest, p_end: end }),
      auth.authClient.rpc('staff_reputation_email_counts', { p_start: start, p_end: end }),
    ])
    if (error) throw error
    const sources = (data as Source[]).map(source => ({
      ...source,
      state: !configuredProvider(source.venue, source.platform) ? missingState(source.venue, source.platform)
        : !source.latest ? source.lastAttempt ? 'failed' : 'pending'
        : source.lastAttempt && source.lastAttempt > source.latest.captured_at ? 'failed' : 'current',
    }))
    return Response.json({ sources, emailCounts: email.error ? undefined : email.data as EmailReviewCount[],
      canRefresh: rank >= 100 && sources.some(source => configuredProvider(source.venue, source.platform)) }, privateResponse)
  } catch {
    return staffKioskJsonError('Reviews report is temporarily unavailable.', 503)
  }
}

export async function POST(request: NextRequest) {
  const auth = await authenticateStaffKioskRequest(request)
  if (auth instanceof Response) return auth
  try {
    if (await staffKioskCurrentRank(auth) < 100) return staffKioskJsonError('Administrator access required.', 403)
    const run = await synchronizeReputation(auth.adminClient, false)
    return Response.json(run, { ...privateResponse, status: run.failures ? 502 : 200 })
  } catch {
    return staffKioskJsonError('Review synchronization is temporarily unavailable.', 503)
  }
}
