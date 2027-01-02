'use client'

import { centreMallVenue } from '../../lib/centreMallEvent'
import { supabase } from '../../lib/supabase/client'
import type { ReportNetSale, ReportOrderFact, ReportPlayedFact, ReportReceipt } from '../../lib/staff/decisionReport'
import type { ReportOccupancySession } from '../../lib/staff/reportOccupancy'

type Range = { start: string; end: string }
const pageSize = 500

type Page<T> = { data: T[] | null; error: { message: string } | null }

async function allPages<T>(load: (cursor: string | undefined) => PromiseLike<Page<T>>, id: (row: T) => string) {
  const rows: T[] = []
  let cursor: string | undefined
  for (;;) {
    const { data, error } = await load(cursor)
    if (error) throw new Error(error.message)
    if (!data?.length) return rows
    rows.push(...data)
    if (data.length < pageSize) return rows
    cursor = id(data[data.length - 1])
  }
}

export async function loadReportNetSales(range: Range, signal: AbortSignal) {
  const { data, error } = await supabase.rpc('staff_business_net_sales', {
    p_start_date: range.start, p_end_date: range.end,
  }).abortSignal(signal)
  const summary = data as unknown as { days: ReportNetSale[] } | null
  if (error || !Array.isArray(summary?.days)) throw new Error(error?.message || 'Net sales are unavailable.')
  return summary.days
}

export async function loadDecisionReport(range: Range, signal: AbortSignal, includePayments = false) {
  const orders = allPages<ReportOrderFact>((cursor) => {
    let query = supabase.from('staff_orders').select(
      'id,order_number,session_count,session_id,booking_date,booking_time,arena_id,players_count,total,order_status,payment_status,discount_total,payment_method,booking_source,sessions(date,venue_key,booking_category,status,deleted_at)'
    ).gte('booking_date', range.start).lte('booking_date', range.end).order('id').limit(pageSize)
    if (cursor) query = query.gt('id', cursor)
    return query.abortSignal(signal).returns<ReportOrderFact[]>()
  }, (order) => order.id)

  const played = allPages<ReportPlayedFact>((cursor) => {
    let query = supabase.from('staff_session_games_played').select('session_id,game_ids,sessions!inner(date,venue_key,status)')
      .gte('sessions.date', range.start).lte('sessions.date', range.end).order('session_id').limit(pageSize)
    if (cursor) query = query.gt('session_id', cursor)
    return query.abortSignal(signal).returns<ReportPlayedFact[]>()
  }, (row) => row.session_id).catch(() => null)

  const netSales = loadReportNetSales(range, signal)

  const sessions = allPages<ReportOccupancySession>((cursor) => {
    let query = supabase.from('sessions').select(
      'id,date,venue_key,start_time,duration_minutes,arena_count,confirmed_game_id,ticket_player_count,session_participants(deleted_at)'
    ).gte('date', range.start).lte('date', range.end).is('deleted_at', null).in('status', ['open', 'completed'])
      .in('venue_key', ['ha-do-centrosa', 'cafe-des-stagiaires', centreMallVenue]).order('id').limit(pageSize)
    if (cursor) query = query.gt('id', cursor)
    return query.abortSignal(signal).returns<ReportOccupancySession[]>()
  }, (session) => session.id).catch(() => null)

  const [orderRows, playedRows, sales, sessionRows] = await Promise.all([orders, played, netSales, sessions])
  const receipts: ReportReceipt[] = []
  if (includePayments) {
    for (let index = 0; index < orderRows.length; index += 150) {
      const ids = orderRows.slice(index, index + 150).map((order) => order.id)
      receipts.push(...await allPages<ReportReceipt & { id: string }>((cursor) => {
        let query = supabase.from('staff_order_payments').select('id,order_id,amount,payment_method')
          .in('order_id', ids).order('id').limit(pageSize)
        if (cursor) query = query.gt('id', cursor)
        return query.abortSignal(signal).returns<(ReportReceipt & { id: string })[]>()
      }, (receipt) => receipt.id))
    }
  }
  return { orders: orderRows, played: playedRows, netSales: sales, receipts, sessions: sessionRows }
}
