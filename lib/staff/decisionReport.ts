import { centreMallArenaId, centreMallDays, centreMallVenue } from '../centreMallEvent.ts'

export const reportVenueKeys = ['ha-do-centrosa', 'cafe-des-stagiaires', centreMallVenue, 'other'] as const
export type ReportVenue = typeof reportVenueKeys[number]
export type ReportVenueFilter = ReportVenue | 'all'
type LinkedSession = { date: string; venue_key: string | null; status?: string; booking_category?: string | null; deleted_at?: string | null }
export type ReportOrderFact = {
  order_number?: string; session_count?: number
  id: string; session_id: string | null; booking_date: string; booking_time: string
  arena_id: string | null; players_count: number; total: number; order_status: string; payment_status: string
  discount_total?: number; payment_method?: string; booking_source?: string | null
  sessions: LinkedSession | null
}
export type ReportNetSale = { sale_date: string; venue_key: string; net_sales: number; gross_sales?: number | null
  tickets?: number | null; racing?: number; merchandise?: number; merchandise_orders?: string[]
  tenders?: Record<string, number>; discounts?: number; pending?: string[]
}
export type ReportPlayedFact = { session_id: string; game_ids: string[]; sessions: LinkedSession }
const excluded = new Set(['draft', 'cancelled', 'refunded'])

export function reportVenuesForPeriod(start: string, end: string) {
  return reportVenueKeys.filter(key => key !== centreMallVenue || centreMallDays.some(day => start <= day && day <= end))
}

export function reportVenue(key: string | null | undefined, arena?: string | null): ReportVenue {
  if (key) return key === 'ha-do-centrosa' || key === 'cafe-des-stagiaires' || key === centreMallVenue ? key : 'other'
  if (arena === centreMallArenaId) return centreMallVenue
  if (arena === 'cafe:arena-1') return 'cafe-des-stagiaires'
  return arena && ['arena-1', 'arena-2', 'sim-racing-1', 'sim-racing-2'].includes(arena) ? 'ha-do-centrosa' : 'other'
}

function venueMatches(venue: ReportVenueFilter | ReadonlySet<ReportVenue>, key: ReportVenue) {
  return typeof venue === 'string' ? venue === 'all' || venue === key : venue.has(key)
}

export function monthlyReportRevenue(through: string, rows: ReportNetSale[], venue: ReportVenueFilter | ReadonlySet<ReportVenue>) {
  const year = through.slice(0, 4)
  const months = Array.from({ length: Number(through.slice(5, 7)) }, (_, index) => ({
    start: `${year}-${String(index + 1).padStart(2, '0')}-01`,
    netSales: 0,
    grossSales: 0 as number | null,
  }))
  for (const row of rows) {
    if (row.sale_date < `${year}-01-01` || row.sale_date > through || !venueMatches(venue, reportVenue(row.venue_key))) continue
    const month = months[Number(row.sale_date.slice(5, 7)) - 1]
    if (!month) continue
    month.netSales += Number(row.net_sales)
    month.grossSales = month.grossSales == null || row.gross_sales == null ? null : month.grossSales + Number(row.gross_sales)
  }
  return months
}

const dayMs = 86400000
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / dayMs
const dateString = (days: number) => new Date(days * dayMs).toISOString().slice(0, 10)
export const reportDayCount = (start: string, end: string) => Math.max(1, dayNumber(end) - dayNumber(start) + 1)

export function decisionPeriod(start: string, end: string, orders: ReportOrderFact[], played: ReportPlayedFact[], venue: ReportVenueFilter | ReadonlySet<ReportVenue>, binDays: number, netSales: ReportNetSale[] = [], catalog?: ReadonlyMap<string, { parent_slug: string }>) {
  const includesVenue = (key: ReportVenue) => venueMatches(venue, key)
  const days = reportDayCount(start, end)
  const first = dayNumber(start)
  const buckets = Array.from({ length: Math.ceil(days / binDays) }, (_, i) => ({
    from: dateString(first + i * binDays),
    to: dateString(Math.min(first + (i + 1) * binDays - 1, dayNumber(end))),
    sales: 0, netSales: 0, grossSales: 0, bookings: 0, players: 0, paidPlayers: 0,
  }))
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const weekdays = Array<number>(7).fill(0)
  const times = Array<number>(24).fill(0)
  const byVenue = Object.fromEntries(reportVenueKeys.map((key) => [key, { sales: 0, netSales: 0, grossSales: 0, bookings: 0, players: 0, paidPlayers: 0 }])) as Record<ReportVenue, {
    sales: number; netSales: number; grossSales: number; bookings: number; players: number; paidPlayers: number
  }>
  const games = new Map<string, Record<ReportVenue, number>>()
  const subGames = new Map<string, Record<ReportVenue, number>>()
  let subGameSessions = 0
  const recordedSessions = new Set<string>()
  const reservedSessions = new Set<string>()
  const freeTrialSessions = new Set<string>()
  let sales = 0, bookings = 0, players = 0, paidPlayers = 0, cancelled = 0, noShows = 0
  let complimentary = 0, tickets = 0, merchandise = 0, racing = 0, closedDays = 0
  const pending: string[] = []
  const closed = new Map(netSales.filter(row => row.tickets != null).map(row => [row.sale_date + row.venue_key, row]))
  for (const order of orders) {
    const date = dayNumber(order.booking_date)
    const orderVenue = reportVenue(order.sessions?.venue_key, order.arena_id)
    if (!Number.isFinite(date) || date < first || date > dayNumber(end)) continue
    const close = closed.get(order.booking_date + orderVenue)
    if (order.order_number && close?.merchandise_orders?.includes(order.order_number)) continue
    const selected = includesVenue(orderVenue)
    if (selected && order.order_status === 'cancelled') cancelled++
    if (excluded.has(order.order_status) || order.payment_status === 'refunded') continue
    const count = Number(order.players_count) || 0
    const total = Number(order.total) || 0
    const active = order.order_status !== 'no_show' && !order.sessions?.deleted_at && order.sessions?.status !== 'cancelled'
    const trial = order.sessions?.booking_category === 'free_trial'
    const paid = active && !trial && total > 0 && order.payment_status === 'paid' ? count : 0
    if (selected && active && (trial || (total === 0 && order.payment_status === 'paid'))) complimentary += count
    if (selected && !close) tickets += paid * Math.max(1, order.session_count ?? 1)
    const location = byVenue[orderVenue]
    location.sales += total
    location.bookings++
    location.players += count
    location.paidPlayers += paid
    if (!selected) continue

    bookings++
    sales += total
    players += count
    paidPlayers += paid
    if (order.order_status === 'no_show') noShows++
    if (order.session_id && order.sessions?.booking_category === 'free_trial'
      && order.order_status !== 'no_show' && order.sessions.status !== 'cancelled' && !order.sessions.deleted_at) {
      freeTrialSessions.add(order.session_id)
    }
    reservedSessions.add(order.session_id ?? order.id)
    const bucket = buckets[Math.floor((date - first) / binDays)]
    bucket.sales += total
    bucket.bookings++
    bucket.players += count
    bucket.paidPlayers += paid
    const weekday = (new Date(date * dayMs).getUTCDay() + 6) % 7
    weekdays[weekday]++
    const hour = Number(order.booking_time?.split(':')[0] || NaN)
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) {
      times[hour]++
      hours[weekday][hour]++
    }
  }

  let netTotal = 0
  let grossTotal = 0
  for (const sale of netSales) {
    const date = dayNumber(sale.sale_date)
    if (!Number.isFinite(date) || date < first || date >= first + days) continue
    const venue = reportVenue(sale.venue_key)
    const net = Number(sale.net_sales)
    const gross = Number(sale.gross_sales ?? 0)
    byVenue[venue].netSales += net
    byVenue[venue].grossSales += gross
    if (!includesVenue(venue)) continue
    if (sale.tickets != null) {
      closedDays++
      tickets += sale.tickets
      merchandise += sale.merchandise ?? 0
      racing += sale.racing ?? 0
      pending.push(...(sale.pending ?? []))
    }
    netTotal += net
    grossTotal += gross
    const bucket = buckets[Math.floor((date - first) / binDays)]
    bucket.netSales += net
    bucket.grossSales += gross
  }

  for (const record of played) {
    const gameVenue = reportVenue(record.sessions.venue_key)
    if (!includesVenue(gameVenue) || record.sessions.date < start || record.sessions.date > end
      || record.sessions.status === 'cancelled' || !record.game_ids.length) continue
    recordedSessions.add(record.session_id)
    // One row per session. Historical options may no longer be in the active catalog.
    const parents = new Set<string>()
    const options = new Set<string>()
    for (const id of record.game_ids) {
      const parent = catalog?.get(id)?.parent_slug ?? /^([^:]+):(?:games|maps|modes):/.exec(id)?.[1] ?? id
      parents.add(parent)
      if (parent !== id) options.add(id)
    }
    if (options.size) subGameSessions++
    for (const [ranking, ids] of [[games, parents], [subGames, options]] as const) {
      for (const id of ids) {
        const tally = ranking.get(id) ?? { 'ha-do-centrosa': 0, 'cafe-des-stagiaires': 0, [centreMallVenue]: 0, other: 0 }
        tally[gameVenue]++
        ranking.set(id, tally)
      }
    }
  }

  return {
    complimentary, tickets, merchandise, racing, closedDays, pending,
    sales, netSales: netTotal, grossSales: grossTotal, bookings, players, paidPlayers, cancelled, freeTrials: freeTrialSessions.size, noShows, byVenue, buckets, games, weekdays, times, hours,
    recordedSessions: recordedSessions.size, subGames, subGameSessions,
    playersPerDay: players / days,
    playersPerSession: reservedSessions.size ? players / reservedSessions.size : null,
    sessions: reservedSessions.size,
  }
}

export type ReportReceipt = { order_id: string; payment_method: string; amount: number }

export function decisionFinancial(orders: ReportOrderFact[], receipts: ReportReceipt[], venue: ReportVenueFilter | ReadonlySet<ReportVenue>, yesterday: string, sales: ReportNetSale[] = []) {
  const paymentByOrder = new Map<string, ReportReceipt[]>()
  for (const receipt of receipts) {
    const group = paymentByOrder.get(receipt.order_id) ?? []
    group.push(receipt)
    paymentByOrder.set(receipt.order_id, group)
  }
  const methodTotals = { cash: 0, bank_transfer: 0, card_manual: 0, momo_manual: 0, vnpay: 0, loyalty_points: 0 }
  function recordMethod(method: string, amount: number) {
    if (Object.hasOwn(methodTotals, method)) methodTotals[method as keyof typeof methodTotals] += amount
  }
  const bookingSources = new Map<string, { source: string; bookings: number; sales: number }>()
  const closed = new Set(sales.filter(row => row.tenders).map(row => row.sale_date + row.venue_key))
  let totalPaid = 0
  let unpaidAmount = 0
  let discounts = 0
  for (const order of orders) {
    const location = reportVenue(order.sessions?.venue_key, order.arena_id)
    if (typeof venue === 'string' ? venue !== 'all' && venue !== location : !venue.has(location)) continue
    const payments = paymentByOrder.get(order.id)
    const paid = payments?.reduce((sum, payment) => sum + payment.amount, 0) ?? (order.payment_status === 'paid' ? order.total : 0)
    const reconciled = closed.has(order.booking_date + location)
    if (!reconciled) {
      totalPaid += paid
      discounts += order.discount_total ?? 0
    }
    if (order.booking_date <= yesterday && !excluded.has(order.order_status) && order.order_status !== 'no_show' && order.payment_status !== 'refunded') {
      unpaidAmount += Math.max(0, order.total - paid)
    }
    if (!reconciled && payments) for (const payment of payments) recordMethod(payment.payment_method, payment.amount)
    else if (!reconciled && order.payment_status === 'paid') recordMethod(order.payment_method ?? '', order.total)

    const source = order.booking_source || 'unspecified'
    const bucket = bookingSources.get(source) ?? { source, bookings: 0, sales: 0 }
    bucket.bookings++
    bucket.sales += order.total
    bookingSources.set(source, bucket)
  }
  for (const row of sales) {
    if (!row.tenders || !venueMatches(venue, reportVenue(row.venue_key))) continue
    discounts += row.discounts ?? 0
    for (const [method, amount] of Object.entries(row.tenders)) {
      recordMethod(method, amount)
      totalPaid += amount
    }
  }
  return { totalPaid, unpaidAmount, discounts, methodTotals, bookingSources: [...bookingSources.values()] }
}
