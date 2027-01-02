import assert from 'node:assert/strict'
import test from 'node:test'
import { reportPresetRange } from './staff/dates.ts'
import { decisionFinancial, decisionPeriod, monthlyReportRevenue, reportVenuesForPeriod, type ReportOrderFact } from './staff/decisionReport.ts'

test('Centre Mall appears only when the selected report period includes an event day', () => {
  const regular = ['ha-do-centrosa', 'cafe-des-stagiaires', 'other']
  assert.deepEqual(reportVenuesForPeriod('2026-11-19', '2026-12-18'), regular)
  assert.deepEqual(reportVenuesForPeriod('2026-12-01', '2026-12-31'), regular)
  // The previous three days cover the entire event, but the selected dates do not.
  assert.deepEqual(reportVenuesForPeriod('2027-01-04', '2027-01-06'), regular)
  for (const [from, to] of [
    ['2026-12-31', '2027-01-01'], ['2027-01-02', '2027-01-02'],
    ['2027-01-03', '2027-01-04'], ['2026-12-15', '2027-01-15'],
  ]) {
    assert.deepEqual(reportVenuesForPeriod(from, to), ['ha-do-centrosa', 'cafe-des-stagiaires', 'centre-mall-vo-van-kiet', 'other'])
  }
})

function order(id: string, overrides: Partial<ReportOrderFact> = {}): ReportOrderFact {
  return {
    id, session_id: 'linked', booking_date: '2026-11-23', booking_time: '09:20:00',
    arena_id: 'arena-1', players_count: 2, total: 200_000, order_status: 'confirmed', payment_status: 'paid',
    sessions: { date: '2026-11-23', venue_key: 'ha-do-centrosa' }, ...overrides,
  }
}

test('paid players, per-day averages and linked sessions use distinct denominators', () => {
  const result = decisionPeriod('2026-11-23', '2026-11-24', [
    order('a'), order('b', { payment_status: 'partially_paid' }),
    order('c', { session_id: null, sessions: null, booking_date: '2026-11-24', booking_time: '16:00:00', arena_id: 'cafe:arena-1' }),
    order('d', { order_status: 'cancelled' }), order('e', { payment_status: 'refunded' }),
  ], [], 'all', 1)
  assert.equal(result.paidPlayers, 4)
  assert.equal(result.playersPerDay, 3)
  assert.equal(result.playersPerSession, 3)
  assert.equal(result.sessions, 2)
  assert.equal(result.cancelled, 1)
  assert.deepEqual(result.weekdays, [2, 1, 0, 0, 0, 0, 0])
  assert.equal(result.hours[0][9], 2)
  assert.equal(result.times[16], 1)
  assert.equal(result.byVenue['cafe-des-stagiaires'].paidPlayers, 2)
})

test('played games count each game once per recorded session and respect date and venue filters', () => {
  const session = { date: '2026-11-23', venue_key: 'ha-do-centrosa' }
  const result = decisionPeriod('2026-11-23', '2026-11-25', [
    order('a'), order('b', { arena_id: 'arena-1', sessions: { ...session, venue_key: 'cafe-des-stagiaires' } }),
  ], [
    { session_id: 'a', game_ids: ['laser-tag','laser-tag','other-game'], sessions: session },
    { session_id: 'b', game_ids: ['laser-tag'], sessions: { ...session, venue_key: 'cafe-des-stagiaires' } },
    { session_id: 'c', game_ids: ['laser-tag'], sessions: { ...session, date: '2026-11-22' } },
    { session_id: 'd', game_ids: ['laser-tag'], sessions: { ...session, status: 'cancelled' } },
  ], 'ha-do-centrosa', 2)
  assert.equal(result.games.get('laser-tag')?.['ha-do-centrosa'], 1)
  assert.equal(result.games.get('other-game')?.['ha-do-centrosa'], 1)
  assert.equal(result.recordedSessions, 1)
  assert.equal(result.bookings, 1)
  assert.deepEqual(result.buckets.map((bin) => [bin.from, bin.to, bin.bookings]), [
    ['2026-11-23', '2026-11-24', 1], ['2026-11-25', '2026-11-25', 0],
  ])
})

test('venue checkboxes filter aggregate metrics while preserving per-venue comparison totals', () => {
  const date = '2026-11-23'
  const orders = [
    order('ha-do'),
    order('thao-dien', { session_id: null, sessions: null, arena_id: 'cafe:arena-1' }),
    order('unassigned', { session_id: null, sessions: null, arena_id: null }),
  ]
  const result = decisionPeriod(date, date, orders, [], new Set(['ha-do-centrosa', 'cafe-des-stagiaires']), 1)
  assert.equal(result.bookings, 2)
  assert.equal(result.sales, 400_000)
  assert.equal(result.byVenue.other.bookings, 1)
  assert.equal(decisionPeriod(date, date, orders, [], new Set(), 1).bookings, 0)
})

test('net sales follow receipt dates and the venue filter independently of booked sales', () => {
  const start = '2026-11-23'
  const end = '2026-11-26'
  const venue = 'cafe-des-stagiaires'
  const bookings = [
    order('reservation', { sessions: { date: start, venue_key: venue }, payment_status: 'unpaid' }),
    order('future', { booking_date: end, sessions: { date: end, venue_key: venue }, payment_status: 'unpaid' }),
  ]
  const result = decisionPeriod(start, end, bookings, [], venue, 2, [
    { sale_date: '2026-11-25', venue_key: venue, net_sales: 275_500, gross_sales: 315_500 },
    { sale_date: '2026-11-25', venue_key: 'ha-do-centrosa', net_sales: 240_000, gross_sales: 240_000 },
    { sale_date: '2026-11-27', venue_key: venue, net_sales: 420_000 },
  ])
  assert.equal(result.sales, 400_000)
  assert.equal(result.netSales, 275_500)
  assert.equal(result.grossSales, 315_500)
  assert.deepEqual(result.buckets.map((bin) => bin.grossSales), [0, 315_500])
  assert.deepEqual(result.buckets.map((bin) => bin.netSales), [0, 275_500])
  assert.equal(result.byVenue['ha-do-centrosa'].netSales, 240_000)
})

test('the default reporting window uses the last 30 completed days', () => {
  assert.deepEqual(reportPresetRange('last_30', '2026-11-27'), ['2026-10-28', '2026-11-26'])
})

test('this month uses completed days after the first day', () => {
  assert.deepEqual(reportPresetRange('this_month', '2026-11-28'), ['2026-11-01', '2026-11-27'])
  assert.deepEqual(reportPresetRange('this_month', '2026-12-02'), ['2026-12-01', '2026-12-01'])
  assert.deepEqual(reportPresetRange('this_month', '2028-02-29'), ['2028-02-01', '2028-02-28'])
})

test('this month stays selectable on day one, including New Year and after leap day', () => {
  for (const day of ['2026-12-01', '2027-01-01', '2028-03-01']) {
    assert.deepEqual(reportPresetRange('this_month', day), [day, day])
  }
  assert.deepEqual(reportPresetRange('last_30', '2027-01-01'), ['2026-12-02', '2026-12-31'])
})

test('Unpaid includes only eligible bookings through yesterday in the selected venue', () => {
  const orders = [
    order('part', { booking_date: '2026-11-27', payment_status: 'partially_paid' }),
    order('cancelled', { booking_date: '2026-11-27', order_status: 'cancelled', payment_status: 'unpaid' }),
    order('no-show', { booking_date: '2026-11-27', order_status: 'no_show', payment_status: 'unpaid' }),
    order('today', { booking_date: '2026-11-28', payment_status: 'unpaid' }),
    order('future', { booking_date: '2026-11-29', payment_status: 'unpaid' }),
    order('other', { booking_date: '2026-11-27', payment_status: 'unpaid', sessions: { date: '2026-11-27', venue_key: 'cafe-des-stagiaires' } }),
  ]
  const totals = decisionFinancial(orders, [{ order_id: 'part', amount: 50_000, payment_method: 'cash' }], 'ha-do-centrosa', '2026-11-27')
  assert.equal(totals.unpaidAmount, 150_000)
  assert.equal(totals.methodTotals.cash, 50_000)
})

test('loyalty points settle a balance and appear separately in the payment mix', () => {
  const orders = [order('split', { total: 200_000, payment_status: 'paid' })]
  const result = decisionFinancial(orders, [
    { order_id: 'split', amount: 150_000, payment_method: 'cash' },
    { order_id: 'split', amount: 50_000, payment_method: 'loyalty_points' },
  ], 'ha-do-centrosa', '2026-11-29')

  assert.equal(result.totalPaid, 200_000)
  assert.equal(result.unpaidAmount, 0)
  assert.equal(result.methodTotals.cash, 150_000)
  assert.equal(result.methodTotals.loyalty_points, 50_000)
})

test('the free trial metric counts unique active sessions in the selected dates and venues', () => {
  const trial = { date: '2026-11-23', venue_key: 'ha-do-centrosa', booking_category: 'free_trial' }
  const orders = [
    order('trial', { session_id: 'trial', sessions: trial, players_count: 4, total: 0 }),
    order('duplicate', { session_id: 'trial', sessions: trial }),
    order('standard', { total: 0 }),
    order('other-venue', { session_id: 'other', sessions: { ...trial, venue_key: 'cafe-des-stagiaires' } }),
    order('other-date', { session_id: 'prior', booking_date: '2026-11-22', sessions: { ...trial, date: '2026-11-22' } }),
    order('cancelled-order', { session_id: 'cancelled-order', order_status: 'cancelled', sessions: trial }),
    order('cancelled-session', { session_id: 'cancelled-session', sessions: { ...trial, status: 'cancelled' } }),
    order('deleted-session', { session_id: 'deleted-session', sessions: { ...trial, deleted_at: '2026-11-23T12:00:00Z' } }),
    order('refunded', { session_id: 'refunded', payment_status: 'refunded', sessions: trial }),
    order('no-show', { session_id: 'no-show', order_status: 'no_show', sessions: trial }),
  ]
  const count = (period: string, venue: Parameters<typeof decisionPeriod>[4]) =>
    decisionPeriod(period, period, orders, [], venue, 1).freeTrials
  assert.equal(count('2026-11-23', 'ha-do-centrosa'), 1)
  assert.equal(count('2026-11-23', 'all'), 2)
  assert.equal(count('2026-11-22', 'ha-do-centrosa'), 1)
  assert.equal(count('2026-11-22', 'cafe-des-stagiaires'), 0)
})

test('monthly revenue starts in January, filters venues and stops at the end of the reporting day', () => {
  const rows = [
    { sale_date: '2025-12-31', venue_key: 'ha-do-centrosa', net_sales: 100 },
    { sale_date: '2026-01-01', venue_key: 'ha-do-centrosa', net_sales: 18.5, gross_sales: 20 },
    { sale_date: '2026-01-31', venue_key: 'ha-do-centrosa', net_sales: 9.25, gross_sales: 10 },
    { sale_date: '2026-01-31', venue_key: 'cafe-des-stagiaires', net_sales: 9.25 },
    { sale_date: '2026-03-01', venue_key: 'ha-do-centrosa', net_sales: 37, gross_sales: 40 },
    { sale_date: '2026-03-02', venue_key: 'ha-do-centrosa', net_sales: 100 },
  ]
  const through = '2026-03-01'
  assert.deepEqual(monthlyReportRevenue(through, rows, new Set(['ha-do-centrosa'])), [
    { start: '2026-01-01', netSales: 27.75, grossSales: 30 },
    { start: '2026-02-01', netSales: 0, grossSales: 0 },
    { start: '2026-03-01', netSales: 37, grossSales: 40 },
  ])
  assert.deepEqual(monthlyReportRevenue(through, rows, 'all')[0], {
    start: '2026-01-01', netSales: 37, grossSales: null,
  })
})

test('replacing or clearing games on one booking updates rankings without changing bookings or revenue', () => {
  const date = '2026-12-15'
  const sessions = { date, venue_key: 'cafe-des-stagiaires' }
  const rows = [order('td', { booking_date: date, sessions })]
  const report = (game_ids: string[]) => decisionPeriod(date, date, rows, [
    { session_id: 'linked', game_ids, sessions },
  ], 'cafe-des-stagiaires', 1, [{ sale_date: date, venue_key: sessions.venue_key, net_sales: 180000, gross_sales: 200000 }])
  const updated = report(['portal-mafia:modes:deathmatch', 'portal-zombie'])
  assert.equal(updated.games.get('portal-mafia')?.['cafe-des-stagiaires'], 1)
  assert.equal(updated.subGames.get('portal-mafia:modes:deathmatch')?.['cafe-des-stagiaires'], 1)
  assert.equal(updated.games.get('portal-zombie')?.['cafe-des-stagiaires'], 1)
  assert.equal(updated.recordedSessions, 1)
  assert.equal(report([]).games.size, 0)
  for (const snapshot of [report(['city-z']), updated, report([])]) {
    assert.equal(snapshot.bookings, 1)
    assert.equal(snapshot.sales, 200000)
    assert.equal(snapshot.netSales, 180000)
    assert.equal(snapshot.grossSales, 200000)
  }
})

test('maps, modes and mini-games roll up once per game per session across venues', () => {
  const date = '2026-12-20'
  const mansion = 'portal-zombie:maps:mansion'
  const survival = 'portal-zombie:modes:survival'
  const sessions = { date, venue_key: 'ha-do-centrosa' }
  const result = decisionPeriod(date, date, [], [
    { session_id: 'a', sessions, game_ids: ['portal-zombie', mansion, mansion, survival, 'mini'] },
    { session_id: 'b', sessions, game_ids: [mansion, survival] },
    { session_id: 'c', sessions: { ...sessions, venue_key: 'cafe-des-stagiaires' }, game_ids: [survival] },
    { session_id: 'd', sessions, game_ids: ['portal-zombie'] },
    { session_id: 'e', sessions: { ...sessions, status: 'cancelled' }, game_ids: [mansion] },
  ], 'all', 1, [], new Map([['mini', { parent_slug: 'party-games' }]]))
  assert.deepEqual([...result.games.keys()], ['portal-zombie', 'party-games'])
  assert.equal(result.games.get('portal-zombie')?.['ha-do-centrosa'], 3)
  assert.equal(result.games.get('portal-zombie')?.['cafe-des-stagiaires'], 1)
  assert.deepEqual([...result.subGames.keys()], [mansion, survival, 'mini'])
  assert.equal(result.subGames.get(mansion)?.['ha-do-centrosa'], 2)
  assert.equal(result.subGames.get(survival)?.['cafe-des-stagiaires'], 1)
  assert.equal(result.recordedSessions, 4)
  assert.equal(result.subGameSessions, 3)
})

test('receipt close replaces only matching venue and date without inflating players', () => {
  const day = '2026-11-23'
  const rows = [{ sale_date: day, venue_key: 'ha-do-centrosa', tickets: 5, racing: 1, merchandise: 40,
    merchandise_orders: ['shirt'], net_sales: 300, gross_sales: 330, tenders: { cash: 330 }, discounts: 10 }]
  const orders = [order('group'), order('merch', { order_number: 'shirt' }), order('trial', { total: 0 }),
    order('second', { sessions: { date: day, venue_key: 'cafe-des-stagiaires' }, session_count: 2, payment_method: 'vnpay' })]
  const period = decisionPeriod(day, day, orders, [], 'all', 1, rows)
  assert.deepEqual([period.paidPlayers, period.complimentary, period.tickets, period.bookings], [4, 2, 9, 3])
  const money = decisionFinancial(orders, [], 'all', day, rows)
  assert.deepEqual([money.totalPaid, money.methodTotals.cash, money.discounts], [200330, 330, 10])
  assert.equal(decisionFinancial(orders, [], 'cafe-des-stagiaires', day, rows).totalPaid, 200000)
})
