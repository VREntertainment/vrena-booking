'use client'

import { useEffect, useState } from 'react'
import { reportPresetRange } from '../../lib/staff/dates'
import { monthlyReportRevenue, type ReportNetSale, type ReportVenue, type ReportVenueFilter } from '../../lib/staff/decisionReport'
import { loadReportNetSales } from './decisionReportData'
import { ReportPanel, ReportTrend, type ChartColor } from './reportCharts'
import styles from './ReportCharts.module.css'

type Props = {
  language: 'en' | 'vi'
  venue: ReportVenueFilter | ReadonlySet<ReportVenue>
  venueLabel: string
  basis: 'netSales' | 'grossSales'
  revenueLabel: string
  color: ChartColor
  formatValue: (value: number) => string
  formatTick: (value: number) => string
}

export default function MonthlyRevenueChart({ language, venue, venueLabel, basis, revenueLabel, color, formatValue, formatTick }: Props) {
  const [end] = reportPresetRange('today')
  const start = `${end.slice(0, 4)}-01-01`
  const [result, setResult] = useState<{ end: string; rows: ReportNetSale[] | null } | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void loadReportNetSales({ start, end }, signal).then(
      (rows) => { if (!signal.aborted) setResult({ end, rows }) },
      () => { if (!signal.aborted) setResult({ end, rows: null }) },
    )
    return () => controller.abort()
  }, [start, end, retry])

  const vi = language === 'vi'
  const locale = vi ? 'vi-VN' : 'en-GB'
  const title = vi ? 'Doanh thu theo tháng' : 'Monthly revenue'
  const date = (value: string) => new Date(`${value}T00:00:00Z`)
  const period = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const loaded = result?.end === end ? result : null
  const revenue = loaded?.rows
  const months = revenue ? monthlyReportRevenue(end, revenue, venue) : []

  return <ReportPanel title={title} period={period.formatRange(date(start), date(end))}
    description={venueLabel} wide>
    {revenue ? <ReportTrend label={title} labels={months.map(item => month.format(date(item.start)))} showAllLabels mode="columns"
      series={[{ label: revenueLabel, color, values: months.map(item => item[basis]) }]}
      valueLabel={formatValue} tickLabel={formatTick} language={language} />
      : loaded ? <p role="alert" className={styles.note}>
        {vi ? 'Không thể tải doanh thu theo tháng.' : 'Monthly revenue could not load.'}{' '}
        <button type="button" onClick={() => { setResult(null); setRetry(value => value + 1) }}>{vi ? 'Thử lại' : 'Retry'}</button>
      </p>
        : <p role="status" className={styles.note}>{vi ? 'Đang tải doanh thu theo tháng…' : 'Loading monthly revenue…'}</p>}
  </ReportPanel>
}
