'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Banknote, MapPin } from 'lucide-react'
import { ReportToolbarMenu } from './ReportToolbarMenu'
import { playedGameLabel, type PlayableGame as CatalogEntry } from '../../lib/playedGameLabels'
import { useBookingRevision } from '../../hooks/useStaffPlayedGames'
import { orderedRange, previousPeriodRange, reportPresetRange } from '../../lib/staff/dates'
import { centreMallName, centreMallVenue } from '../../lib/centreMallEvent'
import { decisionFinancial, decisionPeriod, reportDayCount, reportVenue, reportVenuesForPeriod, type ReportVenue, type ReportVenueFilter } from '../../lib/staff/decisionReport'
import { reportOccupancy } from '../../lib/staff/reportOccupancy'
import type { StaffConsoleCopy } from '../../lib/staff/copy'
import type { ReportSlide } from './reportPowerPoint'
import { supabase } from '../../lib/supabase/client'
import { bookingCategoryCopy } from '../../lib/bookingMetadata'
import { bookingSourceLabel } from '../../lib/staff/reportDisplay'
import { loadDecisionReport } from './decisionReportData'
import MonthlyRevenueChart from './MonthlyRevenueChart'
import { ReportHeatmap, ReportPanel, ReportRanking, ReportTrend, ReportVenueBars, ReportVenueLegend, reportNumber, type ChartColor } from './reportCharts'
import styles from './ReportCharts.module.css'

type Props = {
  start: string; end: string; compareStart: string; compareEnd: string; compare: boolean
  language: 'en' | 'vi'; text: StaffConsoleCopy
  toolbar: (venueControl: ReactNode, exportPowerPoint?: () => Promise<void>) => ReactNode
}
type VenueMetric = 'revenue' | 'bookings' | 'players' | 'paidPlayers'
type Facts = Awaited<ReturnType<typeof loadDecisionReport>>
type Snapshot = { key: string; current: Facts; previous: Facts | null; locations: string[]; games: CatalogEntry[] }
const colors: Record<ReportVenue, ChartColor> = { 'ha-do-centrosa': 'hado', 'cafe-des-stagiaires': 'thao', [centreMallVenue]: 'secondary', other: 'other' }
const wholeDate = (date: string) => new Date(`${date}T00:00:00Z`)
const labelDate = (date: string, language: string) => new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-GB', {
  day: 'numeric', month: 'short', timeZone: 'UTC',
}).format(wholeDate(date))

const labels = {
  en: {
    venue: 'Venue', all: 'All accessible venues', other: 'Unassigned venue',
    sales: 'Booked sales', revenue: 'Revenue', net: 'Net sales', gross: 'Gross sales', grossUnavailable: 'Gross sales are unavailable for part of this period.', bookings: 'Bookings', players: 'Booked players', paid: 'Paid players',
    perDay: 'Players per day', perSession: 'Players per session',
    occupancy: 'Occupancy Rate', occupiedSessions: 'Sessions', occupiedPlayerSlots: 'Player slots',
    occupancyHelp: 'VR bookings during standard opening hours. Session occupancy measures time with a booking. Player-slot occupancy uses eight slots per venue at any time. Sim Racing is separate.',
    trend: 'Booking trend', trendDescription: 'Compare the same day or interval within each selected period.',
    day: 'Bookings by weekday', time: 'Bookings by start hour', heat: 'Peak booking slots',
    heatDescription: 'Bookings by weekday and local start hour. Cell values are bookings.',
    subGames: 'Most-played sub-games, maps and modes', subCoverage: 'sessions with recorded sub-games, maps or modes',
    subDescription: 'Each recorded option counts once per session. Sessions with only a main game are excluded.',
    moreSub: 'Show more', lessSub: 'Show fewer',
    games: 'Most-played games', gameDescription: 'Games recorded for sessions, including historical booked-game imports. Each game counts once per session, even across multiple maps or modes.',
    previous: 'Comparison', current: 'Selected period', noData: 'No data for this period.', load: 'Loading venue and booking metrics…',
    missing: 'The booking metrics could not load.', gameMissing: 'Recorded gameplay data could not load.',
    gameEmpty: 'No recorded games are available for this selection.', gameCoverage: 'sessions with recorded gameplay',
    venueComparison: 'Venue Comparison', sessions: 'Sessions', sessionCount: (formatted: string, value: number) => `${formatted} ${value === 1 ? 'session' : 'sessions'}`, millionVnd: 'million VND', paidPlayerCount: (formatted: string, value: number) => `${formatted} paid ${value === 1 ? 'player' : 'players'}`, viewVenueData: 'View venue data', priorUnavailable: 'Previous-period data could not load.',
    peak: 'Busiest', noShows: 'No-shows', retry: 'Retry', metric: 'Metric', period: 'Period',
    mix: 'Payment mix',
    more: 'More games', less: 'Show fewer games',
  },
  vi: {
    venue: 'Địa điểm', all: 'Tất cả địa điểm được phép', other: 'Chưa xác định địa điểm',
    sales: 'Doanh số đặt chỗ', revenue: 'Doanh thu', net: 'Doanh thu thuần', gross: 'Doanh thu gộp', grossUnavailable: 'Thiếu dữ liệu doanh thu gộp cho một phần của kỳ này.', bookings: 'Lượt đặt', players: 'Người chơi đã đặt', paid: 'Người chơi đã thanh toán',
    perDay: 'Người chơi mỗi ngày', perSession: 'Người chơi mỗi phiên',
    occupancy: 'Tỷ lệ lấp đầy', occupiedSessions: 'Phiên chơi', occupiedPlayerSlots: 'Chỗ người chơi',
    occupancyHelp: 'Tính lượt đặt VR trong giờ mở cửa tiêu chuẩn. Tỷ lệ phiên đo thời gian có lượt đặt. Mỗi địa điểm có tám chỗ chơi cùng lúc. Sim Racing được tính riêng.',
    trend: 'Xu hướng đặt chỗ', trendDescription: 'So sánh theo cùng vị trí ngày hoặc khoảng thời gian trong mỗi kỳ.',
    day: 'Lượt đặt theo ngày trong tuần', time: 'Lượt đặt theo giờ bắt đầu', heat: 'Khung giờ được đặt nhiều nhất',
    heatDescription: 'Lượt đặt theo ngày trong tuần và giờ bắt đầu tại Việt Nam.',
    subGames: 'Trò chơi phụ, bản đồ và chế độ được chơi nhiều nhất', subCoverage: 'phiên đã ghi nhận trò chơi phụ, bản đồ hoặc chế độ',
    subDescription: 'Mỗi lựa chọn chỉ được tính một lần mỗi phiên. Không tính các phiên chỉ ghi nhận trò chơi chính.',
    moreSub: 'Xem thêm', lessSub: 'Thu gọn',
    games: 'Trò chơi được chơi nhiều nhất', gameDescription: 'Trò chơi được ghi nhận cho các phiên, gồm dữ liệu cũ sao chép từ trò chơi đặt trước. Mỗi trò chơi chỉ được tính một lần mỗi phiên, kể cả khi chơi nhiều bản đồ hoặc chế độ.',
    previous: 'Kỳ so sánh', current: 'Kỳ đã chọn', noData: 'Không có dữ liệu trong kỳ này.', load: 'Đang tải số liệu địa điểm và đặt chỗ…',
    missing: 'Không thể tải số liệu đặt chỗ.', gameMissing: 'Không thể tải dữ liệu trò chơi đã chơi.',
    gameEmpty: 'Chưa ghi nhận trò chơi nào cho lựa chọn này.', gameCoverage: 'phiên đã ghi nhận trò chơi',
    venueComparison: 'So sánh địa điểm', sessions: 'Phiên', sessionCount: (formatted: string) => `${formatted} phiên`, millionVnd: 'triệu đồng', paidPlayerCount: (formatted: string) => `${formatted} người chơi đã thanh toán`, viewVenueData: 'Xem dữ liệu địa điểm', priorUnavailable: 'Không tải được dữ liệu kỳ trước.',
    peak: 'Cao nhất', noShows: 'Không đến', retry: 'Thử lại', metric: 'Chỉ số', period: 'Kỳ',
    mix: 'Cơ cấu thanh toán',
    more: 'Thêm trò chơi', less: 'Thu gọn',
  },
}

export default function BusinessReport({ start, end, compareStart, compareEnd, compare, language, text, toolbar }: Props) {
  const [selectedVenues, setSelectedVenues] = useState<ReadonlySet<ReportVenue> | null>(null)
  const [revenueBasis, setRevenueBasis] = useState<'net' | 'gross'>('net')
  const [metric, setMetric] = useState<'revenue' | 'sales' | 'bookings' | 'players' | 'paidPlayers'>('revenue')
  const [showSubGames, setShowSubGames] = useState(false)
  const [showGames, setShowGames] = useState(false)
  const [heatComparison, setHeatComparison] = useState(false)
  const bookingRevision = useBookingRevision(true, true)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [failed, setFailed] = useState('')
  const [retry, setRetry] = useState(0)
  const [from, to] = orderedRange(start, end)
  const [compareFrom, compareTo] = compare ? orderedRange(compareStart, compareEnd) : previousPeriodRange(from, to)
  const key = `${from}/${to}/${compare ? `${compareFrom}/${compareTo}` : ''}/${retry}`
  const t = labels[language]

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      try {
        const [current, previous, venues, games] = await Promise.all([
          loadDecisionReport({ start: from, end: to }, signal, true),
          loadDecisionReport({ start: compareFrom, end: compareTo }, signal).catch((error: unknown) => {
            if (compare) throw error
            return null
          }),
          supabase.rpc('staff_access_locations').abortSignal(signal),
          supabase.from('staff_playable_games').select('id,title,parent_slug,kind').abortSignal(signal),
        ])
        if (!signal.aborted) setSnapshot({
          key, current, previous,
          locations: (venues.data ?? []).map((row: { venue_key: string }) => row.venue_key),
          games: (games.data ?? []) as CatalogEntry[],
        })
      } catch {
        if (!signal.aborted) setFailed(key)
      }
    }
    void load()
    return () => controller.abort()
  }, [from, to, compare, compareFrom, compareTo, key, bookingRevision])

  const loaded = snapshot?.key === key ? snapshot : null
  const venueNames = { 'ha-do-centrosa': 'Hà Đô Centrosa', 'cafe-des-stagiaires': 'Thảo Điền', [centreMallVenue]: centreMallName, other: t.other }
  const periodVenues = reportVenuesForPeriod(from, to)
  const locations = periodVenues.filter((item) => snapshot?.locations.includes(item) || snapshot?.current.orders.some((order) =>
    item === reportVenue(order.sessions?.venue_key, order.arena_id)))
  const selected = selectedVenues ? locations.filter((item) => selectedVenues.has(item)) : locations
  const filter = selectedVenues === null ? 'all' : new Set(selected)
  const allSelected = selectedVenues === null || selected.length === locations.length && locations.length > 0
  const selectedVenueLabel = allSelected ? selected.map(item => venueNames[item]).join(', ') || t.all
    : selected.length ? selected.map(item => venueNames[item]).join(', ') : language === 'vi' ? 'Chưa chọn địa điểm' : 'No venues selected'
  const venueControl = <ReportToolbarMenu label={t.venue} hideLabel icon={<MapPin size={15} aria-hidden="true" />}
    value={allSelected ? t.all : selectedVenueLabel}>
    <label><input type="checkbox" checked={allSelected} disabled={!locations.length}
      ref={(node) => { if (node) node.indeterminate = !allSelected && selected.length > 0 }}
      onChange={(event) => setSelectedVenues(event.target.checked ? null : new Set())} />{t.all}</label>
    {locations.map((item) => <label key={item}>
      <input type="checkbox" checked={selected.includes(item)} onChange={(event) => {
        const next = new Set(selected)
        if (event.target.checked) next.add(item)
        else next.delete(item)
        setSelectedVenues(next.size === locations.length ? null : next)
      }} />
      <span className="venue-indicator" data-venue={item}>{venueNames[item]}</span>
    </label>)}
  </ReportToolbarMenu>

  const grossAvailable = Boolean(loaded?.current.netSales.every((sale) => sale.gross_sales != null)
    && (!compare || loaded.previous?.netSales.every((sale) => sale.gross_sales != null)))
  const useGross = revenueBasis === 'gross' && grossAvailable
  const revenueKey = useGross ? 'grossSales' : 'netSales'
  const revenueLabel = useGross ? t.gross : t.net
  const controls = <>{venueControl}
    <ReportToolbarMenu label={t.revenue} hideLabel icon={<Banknote size={15} aria-hidden="true" />} value={revenueLabel}>
      <button type="button" aria-pressed={!useGross} onClick={() => setRevenueBasis('net')}>{t.net}</button>
      <button type="button" aria-pressed={useGross} disabled={!grossAvailable}
        title={grossAvailable ? undefined : t.grossUnavailable} onClick={() => setRevenueBasis('gross')}>{t.gross}</button>
    </ReportToolbarMenu>
  </>

  const days = Math.max(reportDayCount(from, to), compare ? reportDayCount(compareFrom, compareTo) : 0)
  const binDays = days > 62 ? Math.ceil(days / (62 * 7)) * 7 : 1
  const catalog = new Map((loaded?.games ?? []).map((game) => [game.id, game]))
  const periods = loaded ? {
    current: decisionPeriod(from, to, loaded.current.orders, loaded.current.played ?? [], filter, binDays, loaded.current.netSales, catalog),
    previous: compare && loaded.previous ? decisionPeriod(compareFrom, compareTo, loaded.previous.orders, loaded.previous.played ?? [], filter, binDays, loaded.previous.netSales, catalog) : null,
  } : null
  const byLocation = periods && loaded ? selected.flatMap((item) =>
    periods.current.byVenue[item].bookings || periods.previous?.byVenue[item].bookings ||
    periods.current.byVenue[item][revenueKey] || periods.previous?.byVenue[item][revenueKey] ? [{
      item,
      current: decisionPeriod(from, to, loaded.current.orders, [], item, binDays, loaded.current.netSales).buckets,
      previous: compare && loaded.previous ? decisionPeriod(compareFrom, compareTo, loaded.previous.orders, [], item, binDays, loaded.previous.netSales).buckets : [],
    }] : []) : []

  const count = (value: number) => reportNumber(language, value)
  const money = (value: number) => `${count(value)} ₫`
  const shortMoney = (value: number) => {
    const absolute = Math.abs(value)
    return absolute >= 1e9 ? `${reportNumber(language, value / 1e9, 1)}B`
      : absolute >= 1e6 ? `${reportNumber(language, value / 1e6, 1)}M`
        : absolute >= 1e3 ? `${reportNumber(language, value / 1e3, 1)}k` : count(value)
  }
  if (!periods || !loaded) return <>{toolbar(controls)}<div className={styles.dashboard}>
    {failed === key
      ? <p role="alert">{t.missing} <button type="button" onClick={() => setRetry((value) => value + 1)}>{t.retry}</button></p>
      : <p role="status" className={styles.note}>{t.load}</p>}
  </div></>

  const { current, previous } = periods
  const venueMetrics = { revenue: revenueLabel, bookings: t.bookings, players: t.players, paidPlayers: t.paid }
  const metrics = { ...venueMetrics, sales: t.sales }
  const moneyMetric = metric === 'sales' || metric === 'revenue'
  const chartKey = metric === 'revenue' ? revenueKey : metric
  const displayMetric = moneyMetric ? money : count
  const dotColor = selected.length === 1 ? colors[selected[0]] : 'primary'
  const describeBin = (point: typeof current.buckets[number]) => point.from === point.to
    ? labelDate(point.from, language) : `${labelDate(point.from, language)}–${labelDate(point.to, language)}`
  const axis = Array.from({ length: Math.max(current.buckets.length, previous?.buckets.length ?? 0) }, (_, i) =>
    current.buckets[i] ? labelDate(current.buckets[i].from, language) : previous?.buckets[i] ? labelDate(previous.buckets[i].from, language) : '')
  const trendVenues: { item: ReportVenueFilter; current: typeof current.buckets; previous: typeof current.buckets }[] = byLocation.length
    ? byLocation : [{ item: selected.length === 1 ? selected[0] : 'all', current: current.buckets, previous: previous?.buckets ?? [] }]
  const trendSeries = trendVenues
    .flatMap(({ item, current: primary, previous: secondary }) => {
      const color = item === 'all' ? dotColor : colors[item]
      const venueName = item === 'all' ? '' : `${venueNames[item]} · `
      return [
        { label: `${venueName}${compare ? t.current : ''}`.replace(/ · $/, '') || t.current, color, values: primary.map((point) => point[chartKey]), dates: primary.map(describeBin) },
        ...(previous ? [{ label: `${venueName}${t.previous}`, color, values: secondary.map((point) => point[chartKey]), dates: secondary.map(describeBin), comparison: true }] : []),
      ]
    })
  const weekdayDates = [4, 5, 6, 7, 8, 9, 10]
  const weekdays = weekdayDates.map((date) => new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2026, 0, date + 1))))
  const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`
  const hourIndices = current.times.map((_, hour) => hour).filter((hour) => hour >= 9 && hour <= 22 || current.times[hour] || previous?.times[hour])
  const heat = heatComparison && previous ? previous : current
  const peakDay = current.weekdays.indexOf(Math.max(...current.weekdays))
  const peakHour = current.times.indexOf(Math.max(...current.times))
  const rankGames = (key: 'games' | 'subGames') => [...new Set([...current[key].keys(), ...(previous ? [...previous[key].keys()] : [])])].map((id) => {
    const totals = current[key].get(id)
    const former = previous?.[key].get(id)
    const parts = periodVenues.map((item) => ({ label: venueNames[item], value: totals?.[item] ?? 0, color: colors[item] })).filter((item) => item.value)
    const value = parts.reduce((total, entry) => total + entry.value, 0)
    const before = periodVenues.reduce((total, item) => total + (former?.[item] ?? 0), 0)
    const detail = [...parts.map((part) => `${part.label} ${count(part.value)}`), ...(previous ? [`${t.previous} ${count(before)}`] : [])].join(' · ')
    return { id, label: playedGameLabel(id, catalog), value, detail, parts }
  }).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  const games = rankGames('games')
  const subGames = rankGames('subGames')
  const visibleSubGames = showSubGames ? subGames : subGames.slice(0, 8)
  const subCoverage = loaded.current.played ? `${count(current.subGameSessions)} ${t.subCoverage}` : t.gameMissing
  const venueTotals = selected
  const venuePrevious = previous ?? (loaded.previous
    ? decisionPeriod(compareFrom, compareTo, loaded.previous.orders, [], filter, binDays, loaded.previous.netSales) : null)
  const venuePeriods = [venuePrevious, current]
  const venueTableMetrics = { ...venueMetrics, bookings: t.sessions }
  const venueMetricKeys = Object.keys(venueTableMetrics) as VenueMetric[]
  const priorGrossAvailable = Boolean(loaded.previous?.netSales.every((sale) => sale.gross_sales != null))
  const periodDate = new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  })
  const dateRange = (first: string, last: string) => periodDate.formatRange(wholeDate(first), wholeDate(last))
  const currentDates = dateRange(from, to)
  const previousDates = previous ? dateRange(compareFrom, compareTo) : null
  const comparedDates = previousDates ? `${currentDates} ${language === 'vi' ? 'so với' : 'vs.'} ${previousDates}` : currentDates
  const venueSeriesPeriods = [
    { label: t.previous, dates: dateRange(compareFrom, compareTo), comparison: true },
    { label: t.current, dates: currentDates },
  ]
  const venueValue = (period: typeof current | null, item: ReportVenue, metricKey: VenueMetric) =>
    !period || period === venuePrevious && metricKey === 'revenue' && useGross && !priorGrossAvailable
      ? null
      : period.byVenue[item][metricKey === 'revenue' ? revenueKey : metricKey]
  const formatVenueValue = (value: number | null, metricKey: VenueMetric) =>
    value === null ? '—' : (metricKey === 'revenue' ? money : count)(value)
  const scopedVenues = selected.filter(venue => loaded.locations.includes(venue))
  const occupancy = loaded.current.sessions && reportOccupancy(from, to, scopedVenues, loaded.current.sessions, loaded.current.orders)
  const previousFacts = compare ? loaded.previous : null
  const previousOccupancy = previousFacts?.sessions && reportOccupancy(compareFrom, compareTo, scopedVenues, previousFacts.sessions, previousFacts.orders)
  const percent = new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-GB', { style: 'percent', maximumFractionDigits: 1 })
  const occupancyRates = [
    { label: t.occupiedSessions, value: occupancy?.sessions, previous: previousOccupancy?.sessions },
    { label: t.occupiedPlayerSlots, value: occupancy?.playerSlots, previous: previousOccupancy?.playerSlots },
  ]
  const displayPercent = (value: number | null | undefined) => value == null ? '—' : percent.format(value)
  const summary = [
    { label: revenueLabel, value: current[revenueKey], previous: previous?.[revenueKey], format: money },
    { label: t.bookings, value: current.bookings, previous: previous?.bookings, format: count },
    { label: t.occupancy, rates: occupancyRates },
    { label: t.paid, value: current.paidPlayers, previous: previous?.paidPlayers, format: count },
    { label: language === 'vi' ? 'Người chơi miễn phí' : 'Complimentary players', value: current.complimentary, previous: previous?.complimentary, format: count },
    { label: language === 'vi' ? 'Lượt chơi trả phí' : 'Paid player sessions', value: current.tickets, previous: previous?.tickets, format: count },
    { label: t.perDay, value: current.playersPerDay, previous: previous?.playersPerDay, format: (value: number) => reportNumber(language, value, 1) },
    { label: t.perSession, value: current.playersPerSession, previous: previous?.playersPerSession, format: (value: number) => reportNumber(language, value, 1) },
    { label: bookingCategoryCopy[language].free_trial, value: current.freeTrials, previous: previous?.freeTrials, format: count },
    { label: t.noShows, value: current.noShows, previous: previous?.noShows, format: count },
  ]
  const [yesterday] = reportPresetRange('yesterday')
  const financial = decisionFinancial(loaded.current.orders, loaded.current.receipts, filter, yesterday, loaded.current.netSales)
  const payments = [
    { label: text.labels.cash, value: financial.methodTotals.cash },
    { label: text.labels.bankTransfer, value: financial.methodTotals.bank_transfer },
    { label: text.paymentMethods.card_manual, value: financial.methodTotals.card_manual },
    { label: text.paymentMethods.momo_manual, value: financial.methodTotals.momo_manual },
    { label: text.paymentMethods.vnpay, value: financial.methodTotals.vnpay },
    { label: text.paymentMethods.loyalty_points, value: financial.methodTotals.loyalty_points },
    { label: text.unpaid, value: financial.unpaidAmount },
  ].sort((a, b) => b.value - a.value)
  const paymentNotes = `${text.labels.totalPaid} ${money(financial.totalPaid)} · ${text.labels.discounts} ${money(financial.discounts)}`
  const sourcesTitle = language === 'vi' ? 'Nguồn đặt chỗ' : 'Booking sources'
  const sources = financial.bookingSources.map(item => ({
    label: bookingSourceLabel(item.source, text), value: item.bookings, detail: money(item.sales),
  })).sort((a, b) => b.value - a.value)
  const venueBars = venueTotals.map(item => ({
    id: item, name: venueNames[item], color: colors[item],
    values: venuePeriods.map(period => venueValue(period, item, 'revenue')),
    details: venuePeriods.map(period => {
      const totals = period?.byVenue[item]
      if (!totals) return ''
      const { bookings, paidPlayers } = totals
      return `${t.paidPlayerCount(count(paidPlayers), paidPlayers)} · ${t.sessionCount(count(bookings), bookings)}`
    }),
  }))
  const weekdaySeries = [
    { label: t.current, color: dotColor, values: current.weekdays },
    ...(previous ? [{ label: t.previous, color: dotColor, values: previous.weekdays, comparison: true }] : []),
  ]
  const hours = hourIndices.map(hourText)
  const hourlySeries = [
    { label: t.current, color: dotColor, values: hourIndices.map(hour => current.times[hour]) },
    ...(previous ? [{ label: t.previous, color: dotColor, values: hourIndices.map(hour => previous.times[hour]), comparison: true }] : []),
  ]
  const heatDates = heat === previous && previousDates ? previousDates : currentDates
  const heatValues = heat.hours.map(values => hourIndices.map(hour => values[hour]))
  const heatMax = Math.max(...heat.hours.flat())
  const visibleGames = showGames ? games : games.slice(0, 8)
  const venueAxis = `${revenueLabel} (${t.millionVnd})`
  const venueNumber = (value: number | null) => value === null ? '—' : reportNumber(language, value / 1e6, Math.abs(value) < 10_000 ? 6 : 2)
  const gameplayCoverage = loaded.current.played ? `${count(current.recordedSessions)} ${t.gameCoverage}` : t.gameMissing
  const gameplayEmpty = loaded.current.played ? t.gameEmpty : t.gameMissing

  const summaryRows = summary.map(item => item.rates ? {
    label: item.label,
    rates: item.rates.map(rate => ({
      label: rate.label,
      value: displayPercent(rate.value),
      previous: previous ? displayPercent(rate.previous) : undefined,
    })),
  } : {
    label: item.label,
    value: item.value == null ? '—' : item.format(item.value),
    previous: previous ? (item.previous == null ? '—' : item.format(item.previous)) : undefined,
  })

  async function exportPowerPoint() {
    const vnd = language === 'vi' ? 'đồng' : 'VND'
    const titles = { summary: language === 'vi' ? 'Tổng quan' : 'Overview', games: language === 'vi' ? 'Phiên chơi' : 'Sessions' }
    const slides: ReportSlide[] = [
      { kind: 'summary', title: titles.summary, period: comparedDates, previousLabel: t.previous, comparison: Boolean(previous),
        rows: summaryRows },
      { kind: 'trend', title: t.trend, period: comparedDates, unit: moneyMetric ? `${metrics[metric]} (${vnd})` : metrics[metric], labels: axis, series: trendSeries, format: moneyMetric ? shortMoney : count },
      ...(venueBars.length > 1 ? [{
        kind: 'venue' as const, title: t.venueComparison, period: currentDates, unit: venueAxis,
        groups: venueBars, periods: venueSeriesPeriods, valueLabel: venueNumber,
        format: (value: number) => reportNumber(language, value / 1e6, 6),
      }] : []),
      { kind: 'trend', title: t.day, period: comparedDates, unit: t.bookings, labels: weekdays, series: weekdaySeries, format: count, columns: true },
      { kind: 'trend', title: t.time, period: comparedDates, unit: t.bookings, labels: hours, series: hourlySeries, format: count, columns: true },
      { kind: 'heat', title: t.heat, period: heatDates, unit: t.bookings, labels: hours, rows: weekdays, values: heatValues, max: heatMax },
      { kind: 'ranking', title: t.games, period: comparedDates, unit: titles.games, rows: visibleGames,
        format: count, empty: gameplayEmpty, note: gameplayCoverage, legend: venueTotals.map(item => ({ label: venueNames[item], color: colors[item] })) },
      { kind: 'ranking', title: t.subGames, period: comparedDates, unit: titles.games, rows: visibleSubGames,
        format: count, empty: gameplayEmpty, note: subCoverage, legend: venueTotals.map(item => ({ label: venueNames[item], color: colors[item] })) },
      { kind: 'ranking', title: t.mix, period: currentDates, unit: vnd, rows: payments, format: money, empty: t.noData, note: paymentNotes },
      { kind: 'ranking', title: sourcesTitle, period: currentDates, unit: t.bookings, rows: sources, format: count, empty: t.noData },
    ]
    const { downloadReportPowerPoint } = await import('./reportPowerPoint')
    await downloadReportPowerPoint({ from, to, dates: currentDates, venue: selectedVenueLabel, slides })
  }
  return <>{toolbar(controls, exportPowerPoint)}<div className={styles.dashboard}>
    <dl className={styles.metrics}>{summaryRows.map((item) => item.rates ? <div key={item.label} title={t.occupancyHelp}>
      <dt>{item.label}</dt>
      <dd className={styles.occupancyValues}>{item.rates.map(rate => <span key={rate.label}>
        <small>{rate.label}</small><strong>{rate.value}</strong>
        {rate.previous !== undefined && <small>{t.previous} · {rate.previous}</small>}
      </span>)}</dd>
    </div> : <div key={item.label}>
      <dt>{item.label}</dt><dd>{item.value}</dd>
      {item.previous !== undefined && <small>{t.previous} · {item.previous}</small>}
    </div>)}</dl>
    <div className={styles.grid}>
      <ReportPanel title={t.trend} period={comparedDates} description={t.trendDescription} wide actions={<div className={styles.controls}>
        <label>{t.metric}<select aria-label={t.metric} value={metric} onChange={(event) => setMetric(event.target.value as typeof metric)}>
          {Object.entries(metrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>}>
        <ReportTrend label={metrics[metric]} labels={axis} series={trendSeries} valueLabel={displayMetric}
          tickLabel={moneyMetric ? shortMoney : count} language={language} />
      </ReportPanel>
      {venueTotals.length > 1 && <ReportPanel title={t.venueComparison} wide>
        <ReportVenueLegend periods={venueSeriesPeriods} />
        {!venuePrevious && <p className={styles.note} role="status">
          {t.priorUnavailable} <button type="button" onClick={() => setRetry((value) => value + 1)}>{t.retry}</button>
        </p>}
        <ReportVenueBars label={revenueLabel} periods={venueSeriesPeriods}
          venues={venueBars} axisLabel={venueAxis} formatValue={venueNumber}
          formatTick={(value) => reportNumber(language, value / 1e6, 6)} />
        <details className={`${styles.details} ${styles.venueData}`}>
          <summary>{t.viewVenueData}</summary>
          <div className={styles.tableWrap}><table className={styles.venueTable} role="table" aria-label={t.venueComparison}><thead><tr><th scope="col">{t.venue}</th><th scope="col">{t.period}</th>
          {Object.values(venueTableMetrics).map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{venueTotals.map((item) => venuePeriods.map((period, index) => <tr key={`${item}-${index}`}>
            <th scope="row" className={styles.venueLabel} data-color={colors[item]}>{venueNames[item]}</th>
            <td className={styles.venuePeriod}>{venueSeriesPeriods[index].dates}</td>
            {venueMetricKeys.map((key) => (
              <td key={key} className={styles.venueMetric}>
                <span className={styles.mobileMetricLabel} aria-hidden="true">{venueTableMetrics[key]}</span>
                <span>{formatVenueValue(venueValue(period, item, key), key)}</span>
              </td>
            ))}
          </tr>))}</tbody>
          </table></div>
        </details>
      </ReportPanel>}
      <ReportPanel title={t.day} period={comparedDates} description={current.weekdays[peakDay] ? `${t.peak} · ${weekdays[peakDay]} · ${count(current.weekdays[peakDay])}` : t.noData}>
        <ReportTrend label={t.day} labels={weekdays} mode="columns" series={weekdaySeries} valueLabel={count} language={language} />
      </ReportPanel>
      <ReportPanel title={t.time} period={comparedDates} description={current.times[peakHour] ? `${t.peak} · ${hourText(peakHour)} · ${count(current.times[peakHour])}` : t.noData}>
        <ReportTrend label={t.time} labels={hours} mode="columns" series={hourlySeries} valueLabel={count} language={language} />
      </ReportPanel>
      <ReportPanel title={t.heat} period={heatDates} description={t.heatDescription} wide actions={previous && <div className={styles.controls}>
        <label>{t.period}<select value={heatComparison ? 'previous' : 'current'} onChange={(event) => setHeatComparison(event.target.value === 'previous')}>
          <option value="current">{t.current}</option><option value="previous">{t.previous}</option>
        </select></label>
      </div>}>
        <ReportHeatmap rows={weekdays} columns={hours} values={heatValues}
          label={t.heat} legend={['0', count(heatMax)]} language={language} />
      </ReportPanel>
      <ReportPanel title={t.games} period={comparedDates} description={t.gameDescription} wide>
        <p className={styles.note}>{gameplayCoverage}</p>
        <div className={styles.legend}>{venueTotals.map((item) => <span key={item}><i data-color={colors[item]} />{venueNames[item]}</span>)}</div>
        <ReportRanking rows={visibleGames} valueLabel={count} empty={gameplayEmpty} />
        {games.length > 8 && <button type="button" className="secondary" onClick={() => setShowGames(!showGames)}>{showGames ? t.less : t.more}</button>}
      </ReportPanel>
      <ReportPanel title={t.subGames} period={comparedDates} description={t.subDescription} wide>
        <p className={styles.note}>{subCoverage}</p>
        <div className={styles.legend}>{venueTotals.map((item) => <span key={item}><i data-color={colors[item]} />{venueNames[item]}</span>)}</div>
        <ReportRanking rows={visibleSubGames} valueLabel={count} empty={gameplayEmpty} />
        {subGames.length > 8 && <button type="button" className="secondary" onClick={() => setShowSubGames(!showSubGames)}>{showSubGames ? t.lessSub : t.moreSub}</button>}
      </ReportPanel>
      <ReportPanel title={t.mix} period={currentDates} description={selectedVenueLabel}>
        <p className={styles.note}>{paymentNotes}</p>
        {current.closedDays > 0 && <details className={styles.details}>
          <summary>KiotViet · {current.closedDays} {language === 'vi' ? 'ngày theo cơ sở' : 'venue-days'} · {current.pending.length} {language === 'vi' ? 'cần kiểm tra' : 'to review'}</summary>
          <p className={styles.note}>{language === 'vi'
            ? 'Số người theo đơn đặt. Lượt chơi theo vé trên KiotViet cho ngày đã đối soát, theo đơn cho ngày còn lại.'
            : 'Players come from bookings. Paid sessions use tickets on reconciled days and booking quantities on other days.'}</p>
          <p className={styles.note}>{language === 'vi' ? 'Đua xe' : 'Racing'} · {count(current.racing)} · {language === 'vi' ? 'Hàng lưu niệm' : 'Merchandise'} · {money(current.merchandise)}</p>
          {current.pending.length > 0 && <p className={styles.note} style={{ overflowWrap: 'anywhere' }}>{current.pending.join(', ')}</p>}
        </details>}
        <ReportRanking rows={payments} valueLabel={money} empty={t.noData} />
      </ReportPanel>
      <ReportPanel title={sourcesTitle} period={currentDates} description={selectedVenueLabel}>
        <ReportRanking rows={sources} valueLabel={count} empty={t.noData} />
      </ReportPanel>
      <MonthlyRevenueChart language={language} allVenues={filter === 'all'}
        venues={periodVenues.map(key => ({ key, label: venueNames[key], color: colors[key], selected: selected.includes(key) }))}
        basis={revenueKey} revenueLabel={revenueLabel} formatValue={money} formatTick={shortMoney} />
    </div>
  </div></>
}
