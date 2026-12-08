import assert from 'node:assert/strict'
import test from 'node:test'
import { buckets, comparisonRange, completeSum, localDay, published, validRange, weighted, type Snapshot, type Source } from './reputation/metrics.ts'
import { fetchObservation, type Provider } from './reputation/providers.ts'

const snapshot = (total: number, rating: number | null): Snapshot => ({
  day: '2026-12-08', captured_at: '2026-12-08T04:00:00Z', total, rating, stars: null, complete: true,
})

test('uses Vietnam dates, Monday-start weeks and leap-year comparisons', () => {
  assert.equal(localDay(new Date('2026-12-07T17:00:00Z')), '2026-12-08')
  assert.equal(validRange('2026-02-30', '2026-12-08', '2026-12-08'), false)
  assert.equal(validRange('2025-12-08', '2026-12-08', '2026-12-08'), true)
  assert.deepEqual(comparisonRange({ start: '2024-02-29', end: '2024-03-01' }, 'year'), {
    start: '2023-02-28', end: '2023-03-01',
  })
  assert.deepEqual(comparisonRange({ start: '2026-12-07', end: '2026-12-08' }, 'previous'), {
    start: '2026-12-05', end: '2026-12-06',
  })
  assert.deepEqual(buckets({ start: '2026-12-05', end: '2026-12-08' }, 'week'), [
    { start: '2026-12-05', end: '2026-12-06' }, { start: '2026-12-07', end: '2026-12-08' },
  ])
  assert.equal(buckets({ start: '2026-11-25', end: '2026-12-08' }, 'month').length, 2)
})

test('weights ratings and preserves unknown and genuine zero', () => {
  assert.equal(weighted([snapshot(90, 5), snapshot(10, 4)]), 4.9)
  assert.equal(weighted([snapshot(90, 5), snapshot(0, null)]), 5)
  assert.equal(weighted([snapshot(90, 5), null]), null)
  assert.equal(completeSum([2, null]), null)
  const source: Source = {
    venue: 'ha-do-centrosa', platform: 'google', state: 'current', lastAttempt: null, snapshots: [],
    latest: snapshot(90, 5), publication: { '2026-12-07': 4 }, imported: {}, historyFrom: '2026-12-01',
  }
  assert.equal(published(source, { start: '2026-12-08', end: '2026-12-08' }), 0)
  assert.equal(published(source, { start: '2026-12-07', end: '2026-12-08' }), 4)
  assert.equal(published(source, { start: '2026-11-30', end: '2026-12-08' }), null)
  assert.equal(published(source, { start: '2026-12-08', end: '2026-12-09' }), null)
})

test('Google validates location identity, retries errors, paginates and confirms a removed review', async () => {
  const provider: Provider = { platform: 'google', id: 'accounts/1/locations/2', placeId: 'place',
    clientId: 'id', secret: 'test', refresh: 'test' }
  const row = (reviewId: string, starRating: string) => ({
    reviewId, starRating, createTime: '2026-12-01T15:00:00Z', updateTime: '2026-12-02T15:00:00Z',
  })
  let failures = 0
  const transport: typeof fetch = async input => {
    const url = new URL(String(input))
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'test' })
    if (url.hostname === 'mybusinessbusinessinformation.googleapis.com') return Response.json({ metadata: { placeId: 'place' } })
    if (url.pathname.endsWith('/removed')) return new Response(null, { status: 404 })
    if (!failures++) return new Response(null, { status: 429 })
    return url.searchParams.has('pageToken') ? Response.json({ reviews: [row('B', 'THREE')] })
      : Response.json({ totalReviewCount: 2, averageRating: 4, reviews: [row('A', 'FIVE')], nextPageToken: 'next' })
  }
  const result = await fetchObservation(provider, ['removed'], transport)
  assert.equal(result.total, 2)
  assert.deepEqual(result.stars, [0, 0, 1, 0, 1])
  assert.deepEqual(result.removed, ['removed'])
  await assert.rejects(fetchObservation({ ...provider, placeId: 'different' }, [], transport), /listing_identity_mismatch/)
})

test('Tripadvisor aggregate access does not imply publication coverage or a complete star breakdown', async () => {
  const result = await fetchObservation({ platform: 'tripadvisor', id: '12', apiKey: 'test' }, [], async () =>
    Response.json({ location_id: '12', num_reviews: '120', rating: '4.5', review_rating_count: { 5: 80 } }))
  assert.equal(result.total, 120)
  assert.equal(result.reviews, null)
  assert.equal(result.stars, null)
})
