import { centreMallDays, centreMallVenue } from '../centreMallEvent.ts'
import { CAFE_CLOSE_MINUTES, CAFE_OPEN_MINUTES, CAFE_SOFT_OPENING_DATE, CLOSE_MINUTES, OPEN_MINUTES, timeToMinutes } from '../booking/availability.ts'
import { reportDayCount, reportVenue, type ReportOrderFact, type ReportVenue } from './decisionReport.ts'

export type ReportOccupancySession = {
  id: string; date: string; venue_key: string | null; start_time: string; duration_minutes: number
  arena_count: number | null; confirmed_game_id: string | null; ticket_player_count: number | null
  session_participants: { deleted_at: string | null }[]
}

const playerCapacity = 8
const hours = {
  'ha-do-centrosa': { open: OPEN_MINUTES, close: CLOSE_MINUTES },
  'cafe-des-stagiaires': { open: CAFE_OPEN_MINUTES, close: CAFE_CLOSE_MINUTES },
} as const
function centreMallHours(date: string) {
  if (!centreMallDays.some(day => day === date)) return null
  return { open: date === centreMallDays[0] ? 570 : 540, close: 1320 }
}
const activeOrder = (order: ReportOrderFact) => !['draft', 'cancelled', 'refunded', 'no_show'].includes(order.order_status)
  && order.payment_status !== 'refunded'

export function reportOccupancy(start: string, end: string, venues: readonly ReportVenue[], sessions: ReportOccupancySession[], orders: ReportOrderFact[]) {
  let availableMinutes = 0
  for (const venue of venues) {
    if (venue === 'other') continue
    if (venue === centreMallVenue) {
      for (const day of centreMallDays) {
        if (day < start || day > end) continue
        const schedule = centreMallHours(day)!
        availableMinutes += schedule.close - schedule.open
      }
      continue
    }
    const firstDay = venue === 'cafe-des-stagiaires' && start < CAFE_SOFT_OPENING_DATE ? CAFE_SOFT_OPENING_DATE : start
    if (firstDay <= end) availableMinutes += reportDayCount(firstDay, end) * (hours[venue].close - hours[venue].open)
  }
  if (!availableMinutes) return { sessions: null, playerSlots: null }

  const linked = new Map<string, { active: boolean; players: number }>()
  for (const order of orders) {
    if (!order.session_id) continue
    const entry = linked.get(order.session_id) ?? { active: false, players: 0 }
    if (activeOrder(order)) {
      entry.active = true
      entry.players = Math.max(entry.players, order.players_count)
    }
    linked.set(order.session_id, entry)
  }

  const minutesByVenueDay = new Map<string, Int32Array>()
  for (const session of sessions) {
    const venue = reportVenue(session.venue_key)
    const order = linked.get(session.id)
    if (venue === 'other' || !venues.includes(venue) || session.date < start || session.date > end
      || (venue === 'cafe-des-stagiaires' && session.date < CAFE_SOFT_OPENING_DATE)
      || session.arena_count === 0 || session.confirmed_game_id === 'sim-racing' || order?.active === false) continue

    const schedule = venue === centreMallVenue ? centreMallHours(session.date) : hours[venue]
    if (!schedule) continue
    const { open, close } = schedule
    const bookingStart = timeToMinutes(session.start_time)
    const from = Math.max(open, bookingStart)
    const to = Math.min(close, bookingStart + session.duration_minutes)
    if (!Number.isFinite(from) || !(from < to)) continue
    const players = Math.max(order?.players ?? 0, session.ticket_player_count ?? 0,
      session.session_participants.filter(participant => !participant.deleted_at).length)
    if (!players) continue

    const key = `${venue}/${session.date}`
    const minutes = minutesByVenueDay.get(key) ?? new Int32Array(close - open + 1)
    // Start and end changes avoid walking every minute of overlapping sessions separately.
    minutes[from - open] += players
    minutes[to - open] -= players
    minutesByVenueDay.set(key, minutes)
  }

  let usedMinutes = 0
  let usedPlayerMinutes = 0
  for (const minutes of minutesByVenueDay.values()) {
    let players = 0
    for (const change of minutes) {
      players += change
      if (!players) continue
      usedMinutes++
      usedPlayerMinutes += Math.min(players, playerCapacity)
    }
  }
  return { sessions: usedMinutes / availableMinutes, playerSlots: usedPlayerMinutes / (playerCapacity * availableMinutes) }
}
