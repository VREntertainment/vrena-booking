'use client'

import { useEffect, useState } from 'react'
import { reportPresetRange } from '../../lib/staff/dates'
import { monthlyReportRevenue, reportVenue, type ReportNetSale, type ReportVenue } from '../../lib/staff/decisionReport'
import { loadReportNetSales } from './decisionReportData'
import { ReportPanel, ReportTrend, type ChartColor } from './reportCharts'
import styles from './ReportCharts.module.css'

type Props = {
  language: 'en' | 'vi'
  allVenues: boolean
  venues: { key: ReportVenue; label: string; color: ChartColor; selected: boolean }[]
  basis: 'netSales' | 'grossSales'
  revenueLabel: string
  formatValue: (value: number) => string
  formatTick: (value: number) => string
}

export default function MonthlyRevenueChart({ language, allVenues, venues, basis, revenueLabel, formatValue, formatTick }: Props) {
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
  const sourceVenues = new Set(revenue?.map(row => reportVenue(row.venue_key)))
  const includedVenues = venues.filter(item => item.selected || allVenues && sourceVenues.has(item.key))
  const months = Array.from({ length: Number(end.slice(5, 7)) }, (_, index) => month.format(new Date(Date.UTC(Number(end.slice(0, 4)), index, 1))))
  const series = includedVenues.map(({ key, label, color }) => ({
    label, color, values: monthlyReportRevenue(end, revenue ?? [], key).map(item => item[basis]),
  }))

  return <ReportPanel title={title} period={period.formatRange(date(start), date(end))}
    description={revenueLabel} wide>
    {revenue ? <ReportTrend label={title} labels={months} showAllLabels showTotal={series.length > 1} mode="columns"
      series={series}
      valueLabel={formatValue} tickLabel={formatTick} language={language} />
      : loaded ? <p role="alert" className={styles.note}>
        {vi ? 'Không thể tải doanh thu theo tháng.' : 'Monthly revenue could not load.'}{' '}
        <button type="button" onClick={() => { setResult(null); setRetry(value => value + 1) }}>{vi ? 'Thử lại' : 'Retry'}</button>
      </p>
        : <p role="status" className={styles.note}>{vi ? 'Đang tải doanh thu theo tháng…' : 'Loading monthly revenue…'}</p>}
  </ReportPanel>
}
