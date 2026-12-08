export const reputationVenues = ['ha-do-centrosa', 'cafe-des-stagiaires'] as const
export const reputationPlatforms = ['google', 'tripadvisor'] as const
export const reputationTimeZone = 'Asia/Ho_Chi_Minh'
export type Venue = typeof reputationVenues[number]
export type Platform = typeof reputationPlatforms[number]
export type Stars = [number, number, number, number, number]
export type Range = { start: string; end: string }
export type Aggregation = 'day' | 'week' | 'month'
export type Comparison = 'off' | 'previous' | 'year'
export type Snapshot = {
  day: string; captured_at: string; total: number; rating: number | null
  stars: Stars | null; complete: boolean
}
export type Source = {
  venue: Venue; platform: Platform; state: 'unverified' | 'authorization' | 'pending' | 'failed' | 'current'
  lastAttempt: string | null; latest: Snapshot | null; snapshots: Snapshot[]
  publication: Record<string, number>; imported: Record<string, number>; historyFrom: string | null; log?: { at: string; result: string }[]
}
export type EmailReviewCount = { venue: Venue; window_end_day: string; review_count: number }
export type ReputationData = { sources: Source[]; canRefresh: boolean; emailCounts?: EmailReviewCount[] }

export const publicListings: Partial<Record<Venue, Partial<Record<Platform, string>>>> = {
  'ha-do-centrosa': { google: 'https://maps.app.goo.gl/u9WMHu8u825yhyru7' },
  'cafe-des-stagiaires': { google: 'https://maps.app.goo.gl/C8w2hgXa1auGpqZW9' },
}

export function localDay(value: Date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: reputationTimeZone }).format(value)
}

function iso(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function shift(day: string, by: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + by)
  return iso(date)
}

export function validRange(start: string, end: string, today: string): boolean {
  const date = (value: string) => /^20\d{2}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && iso(new Date(value)) === value
  return date(start) && date(end) && start <= end && end <= today && start >= shift(end, -365)
}

export function comparisonRange({ start, end }: Range, comparison: Comparison): Range | null {
  if (comparison === 'off') return null
  if (comparison === 'year') {
    const previousYear = (day: string) => {
      const year = Number(day.slice(0, 4)) - 1
      const last = new Date(Date.UTC(year, Number(day.slice(5, 7)), 0)).getUTCDate()
      return year + day.slice(4, 8) + String(Math.min(last, Number(day.slice(8)))).padStart(2, '0')
    }
    return { start: previousYear(start), end: previousYear(end) }
  }
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1
  return { start: shift(start, -days), end: shift(start, -1) }
}

export function buckets(range: Range, aggregation: Aggregation): Range[] {
  const result: Range[] = []
  for (let day = range.start; day <= range.end;) {
    const date = new Date(day + 'T00:00:00Z')
    const monthEnd = iso(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)))
    const cutoff = aggregation === 'day' ? day : aggregation === 'week'
      ? shift(day, (7 - date.getUTCDay()) % 7) : monthEnd
    const end = cutoff < range.end ? cutoff : range.end
    result.push({ start: day, end })
    day = shift(end, 1)
  }
  return result
}

export function endSnapshot(source: Source, range: Range) {
  return source.snapshots.findLast(row => row.day >= range.start && row.day <= range.end) ?? null
}

export function published(source: Source, range: Range): number | null {
  if (!source.latest?.complete || !source.historyFrom || range.start < source.historyFrom
    || range.end > source.latest.day) return null
  return Object.entries(source.publication).reduce(
    (sum, [day, count]) => day >= range.start && day <= range.end ? sum + count : sum, 0,
  )
}

export function difference(current: number | null, previous: number | null) {
  return current === null || previous === null ? null : current - previous
}

export function completeSum(values: (number | null)[]) {
  return values.length && values.every(value => value !== null)
    ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null
}

export function weighted(snapshots: (Snapshot | null)[]) {
  if (!snapshots.length || snapshots.some(row => !row || (row.total > 0 && row.rating === null))) return null
  const total = snapshots.reduce((sum, row) => sum + (row?.total ?? 0), 0)
  return total ? snapshots.reduce((sum, row) => sum + (row?.total ?? 0) * (row?.rating ?? 0), 0) / total : null
}
