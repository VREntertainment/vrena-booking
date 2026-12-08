import { reputationService, synchronizeReputation, validCronSecret } from '@/lib/reputation/sync'

export const maxDuration = 300

export async function GET(request: Request) {
  if (!validCronSecret(request.headers.get('authorization'))) return new Response(null, { status: 401 })
  const db = reputationService()
  if (!db) return Response.json({ error: 'Database unavailable' }, { status: 503 })
  const run = await synchronizeReputation(db, true)
  const inactive = run.results.every(row => row.result === 'unconfigured')
  return Response.json(run, { status: run.failures ? 502 : inactive ? 503 : 200 })
}
