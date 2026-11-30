import assert from 'node:assert/strict'
import test from 'node:test'
import { reportOccupancy, type ReportOccupancySession } from './staff/reportOccupancy.ts'
import type { ReportOrderFact } from './staff/decisionReport.ts'

const date = '2026-10-10'
const haDo = 'ha-do-centrosa'
const thaoDien = 'cafe-des-stagiaires'
const booking = (id: string, start_time: string, players: number, fields: Partial<ReportOccupancySession> = {}): ReportOccupancySession => ({
  id, date, start_time, duration_minutes: 30, venue_key: haDo, arena_count: 1,
  ticket_player_count: players, confirmed_game_id: null, session_participants: [], ...fields,
})

test('venue time counts concurrent VR bookings once and caps player slots at eight', () => {
  const sessions = [
    booking('first', '09:00', 4),
    booking('overlap', '09:15', 6),
    booking('close', '21:45', 8),
    booking('racing', '11:00', 2, { confirmed_game_id: 'sim-racing', arena_count: 0 }),
    booking('unattended', '12:00', 4),
    booking('thao', '16:00', 2, { venue_key: thaoDien }),
  ]
  const orders: ReportOrderFact[] = [{
    id: 'order', session_id: 'unattended', booking_date: date, booking_time: '12:00',
    arena_id: 'arena-1', players_count: 4, total: 0, sessions: null,
    order_status: 'no_show', payment_status: 'unpaid',
  }]
  assert.deepEqual(reportOccupancy(date, date, [haDo], sessions, orders), {
    sessions: 60 / 780, playerSlots: 390 / (780 * 8),
  })
  assert.deepEqual(reportOccupancy(date, date, [haDo, thaoDien], sessions, orders), {
    sessions: 90 / 1230, playerSlots: 450 / (1230 * 8),
  })
  assert.deepEqual(reportOccupancy(date, date, [thaoDien], sessions, orders), {
    sessions: 30 / 450, playerSlots: 60 / (450 * 8),
  })
})

test('bookable days with no bookings show zero and pre-opening days have no denominator', () => {
  assert.deepEqual(reportOccupancy(date, date, [haDo], [], []), { sessions: 0, playerSlots: 0 })
  assert.deepEqual(reportOccupancy('2026-08-01', '2026-08-20', [thaoDien], [], []), { sessions: null, playerSlots: null })
})
