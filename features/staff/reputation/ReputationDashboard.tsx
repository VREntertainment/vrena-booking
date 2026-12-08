'use client'

import { cloneElement, useId, useState, type ReactElement, type ReactNode } from 'react'
import {
  buckets, comparisonRange, completeSum, difference, endSnapshot, publicListings, published,
  reputationPlatforms, reputationTimeZone, reputationVenues, shift, validRange, weighted,
  type Aggregation, type Comparison, type Platform, type Range, type ReputationData, type Source, type Venue,
} from '../../../lib/reputation/metrics'
import { Horizontal, Timeline, type Series } from './ReputationCharts'
import css from './Reputation.module.css'

const venues: Record<Venue, string> = { 'ha-do-centrosa': 'Hà Đô', 'cafe-des-stagiaires': 'Thảo Điền' }
const platforms: Record<Platform, string> = { google: 'Google', tripadvisor: 'Tripadvisor' }
const text = (vi: boolean, en: string, vn: string) => vi ? vn : en
const listingName = ({ venue, platform }: Source) => venues[venue] + ' · ' + platforms[platform]

function Field({ label, children }: { label: string; children: ReactElement<{ 'aria-labelledby'?: string }> }) {
  const labelId = useId()
  return <label className={css.field}>
    <span id={labelId}>{label}</span>
    {cloneElement(children, { 'aria-labelledby': labelId })}
  </label>
}

export function ReputationDashboard({ vi, today, range, setRange, data, loading, error, refresh, retry }: {
  vi: boolean; today: string; range: Range; setRange: (range: Range) => void; data: ReputationData | null
  error?: string; loading?: boolean; refresh?: () => void; retry?: () => void
}) {
  const [openedAt] = useState(() => Date.now())
  const [venue, selectVenue] = useState<Venue | 'all'>('all')
  const [platform, selectPlatform] = useState<Platform | 'all'>('all')
  const [aggregation, setAggregation] = useState<Aggregation>('week')
  const [comparison, setComparison] = useState<Comparison>('previous')
  const [draft, setDraft] = useState(range)
  const [exportFailed, setExportFailed] = useState(false)
  const t = (en: string, vn: string) => text(vi, en, vn)
  const loc = vi ? 'vi-VN' : 'en-GB'
  const unavailable = '—'
  const number = (value: number | null) => value === null ? unavailable : new Intl.NumberFormat(loc).format(value)
  const rating = (value: number | null) => value === null ? unavailable : new Intl.NumberFormat(loc, {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(value)
  const signed = (value: number | null, digits = 0) => value === null ? unavailable : new Intl.NumberFormat(loc, {
    signDisplay: 'always', maximumFractionDigits: digits,
  }).format(value)
  const timestamp = (value: string | null) => value === null ? unavailable : new Intl.DateTimeFormat(loc, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: reputationTimeZone,
  }).format(new Date(value))
  const sources = (data?.sources ?? []).filter(row => (venue === 'all' || row.venue === venue)
    && (platform === 'all' || row.platform === platform))
  const prior = comparisonRange(range, comparison)
  const periods = buckets(range, aggregation)
  const month = { start: today.slice(0, 8) + '01', end: today }
  const readings = sources.map(source => ({
    source, selected: endSnapshot(source, range), prior: prior && endSnapshot(source, prior),
    newToday: published(source, { start: today, end: today }), newMonth: published(source, month),
    newPeriod: published(source, range), newPrior: prior && published(source, prior),
  }))
  const summary = readings.map(row => {
    const change = difference(row.newPeriod, row.newPrior)
    const startSnapshot = endSnapshot(row.source, { start: shift(range.start, -1), end: shift(range.start, -1) })
    const end = row.selected?.day === range.end ? row.selected.total : null
    return {
      ...row, change, percent: change !== null && row.newPrior ? change / row.newPrior * 100 : null,
      ratingChange: difference(row.selected?.rating ?? null, row.prior?.rating ?? null),
      net: difference(end, startSnapshot?.total ?? null),
    }
  })
  const series: Series[] = sources.map(source => ({
    name: listingName(source), color: reputationVenues.indexOf(source.venue), variant: source.platform === 'tripadvisor',
  }))
  const orderedVenues = reputationVenues.filter(key => sources.some(item => item.venue === key))
  const orderedPlatforms = reputationPlatforms.filter(key => sources.some(item => item.platform === key))
  const platformSeries = orderedPlatforms.map(key => ({ name: platforms[key], color: 0, variant: key === 'tripadvisor' }))
  const sourceRead = (key: Venue, provider: Platform) => summary.find(row => row.source.venue === key && row.source.platform === provider)
  const currentComparison = (measure: 'total' | 'newPeriod' | 'rating') => orderedVenues.map(key => ({
    label: venues[key],
    values: orderedPlatforms.map(provider => {
      const row = sourceRead(key, provider)
      return measure === 'newPeriod' ? row?.newPeriod ?? null : row?.selected?.[measure] ?? null
    }),
  }))
  const acquisition = orderedPlatforms.map(provider => ({
    label: platforms[provider], values: orderedVenues.map(key => sourceRead(key, provider)?.newPeriod ?? null),
  }))
  const dataRows = (measure: 'total' | 'rating') => periods.map(period => {
    const snapshots = sources.map(source => endSnapshot(source, period))
    return { label: period.start, values: snapshots.map(row => row?.[measure] ?? null), dates: snapshots.map(row => row?.day ?? null) }
  })
  const publicationRows = periods.map(period => ({ label: period.start, values: sources.map(source => published(source, period)) }))
  const emailVenues = platform === 'tripadvisor' ? [] : orderedVenues
  const emailHistory = (data?.emailCounts ?? []).filter(row => emailVenues.includes(row.venue))
  const emailSeries: Series[] = emailVenues.map(key => ({ name: venues[key], color: reputationVenues.indexOf(key) }))
  const emailPeriods = periods.map(period => ({ label: period.start, values: emailVenues.map(key => {
    const rows = emailHistory.filter(row => row.venue === key && row.window_end_day >= period.start && row.window_end_day <= period.end)
    return rows.length ? rows.reduce((total, row) => total + row.review_count, 0) : null
  }) }))
  const historyRows = sources.flatMap(source => periods.map(period => {
    const snapshot = endSnapshot(source, period)
    const acquired = published(source, period)
    return {
      Venue: venues[source.venue], Platform: platforms[source.platform], 'Period start': period.start, 'Period end': period.end,
      'Snapshot date': snapshot?.day ?? null, 'Snapshot total': snapshot?.total ?? null,
      'Snapshot rating': snapshot?.rating ?? null, 'Published reviews': acquired,
      'From initial import': acquired === null ? null : Object.entries(source.imported).reduce(
        (sum, [day, n]) => day >= period.start && day <= period.end ? sum + n : sum, 0,
      ),
    }
  }))

  async function download(extension: 'xlsx' | 'csv') {
    setExportFailed(false)
    try {
      const { downloadCsvFile, downloadExcelFile } = await import('../../../lib/staffDownloadFiles')
      const filename = 'VRena-reviews-' + range.start + '-' + range.end + '.' + extension
      const overview = summary.map(row => ({
        Venue: venues[row.source.venue], Platform: platforms[row.source.platform], Status: row.source.state,
        'Current total': row.source.latest?.total ?? null, 'Current rating': row.source.latest?.rating ?? null,
        'New today': row.newToday, 'New this month': row.newMonth, 'New in period': row.newPeriod,
        'Net change in listing count': row.net, 'New in comparison period': row.newPrior,
        'Comparison start': prior?.start ?? null, 'Comparison end': prior?.end ?? null,
        'Review volume difference': row.change, 'Review volume change (%)': row.percent, 'Rating difference': row.ratingChange,
        'Last successful sync (UTC)': row.source.latest?.captured_at ?? null,
      }))
      const stars = sources.flatMap(source => {
        const distribution = endSnapshot(source, range)?.stars
        return [1, 2, 3, 4, 5].map(n => ({
          Venue: venues[source.venue], Platform: platforms[source.platform], Stars: n, Count: distribution?.[n - 1] ?? null,
        }))
      })
      const email = emailHistory.map(row => ({
        Venue: venues[row.venue], Platform: platforms.google, 'Window ending date (23:00 Vietnam time)': row.window_end_day,
        'New reviews observed in Gmail': row.review_count,
      }))
      if (extension === 'xlsx') downloadExcelFile(filename, [
        { title: 'Summary', rows: overview }, { title: 'History', rows: historyRows }, { title: 'Rating distribution', rows: stars },
        ...(email.length ? [{ title: 'Google review emails', rows: email }] : []),
      ], unavailable)
      else downloadCsvFile(filename, [
        ...overview.map(row => ({ Section: 'Summary', ...row })),
        ...historyRows.map(row => ({ Section: 'History', ...row })),
        ...stars.map(row => ({ Section: 'Rating distribution', ...row })),
        ...email.map(row => ({ Section: 'Google review emails', ...row })),
      ], unavailable)
    } catch {
      setExportFailed(true)
    }
  }

  const status = (source: Source) => {
    if (source.state === 'failed') return t('Sync failed', 'Đồng bộ thất bại')
    if (source.state === 'unverified') return t('Listing unverified', 'Chưa xác minh trang')
    if (source.state === 'authorization') return t('Authorization required', 'Cần cấp quyền')
    if (source.state === 'pending') return t('Awaiting first sync', 'Chờ đồng bộ lần đầu')
    const launchTime = new Date(today + 'T23:00:00+07:00').getTime()
    const expected = openedAt >= launchTime + 3_600_000 ? today : shift(today, -1)
    return source.latest && source.latest.day < expected ? t('Outdated', 'Dữ liệu cũ') : t('Synced', 'Đã đồng bộ')
  }
  const labels = [
    t('Current rating', 'Điểm hiện tại'), t('Published reviews', 'Lượt đánh giá đã đăng'),
    t('New today', 'Mới hôm nay'), t('New in period', 'Mới trong kỳ'), t('New this month', 'Mới tháng này'),
    t('Rating change', 'Thay đổi điểm'), t('New review change', 'Thay đổi lượt mới'),
    t('Net listing count change', 'Thay đổi ròng trên trang'), t('Last successful sync', 'Đồng bộ thành công gần nhất'),
  ]
  const details = (values: ReactNode[]) => <dl>{values.map((value, i) => <div key={labels[i]}><dt>{labels[i]}</dt><dd>{value}</dd></div>)}</dl>
  const current = sources.map(row => row.latest)
  const aggregate = weighted(current)
  const aggregateChange = difference(weighted(summary.map(row => row.selected)), weighted(summary.map(row => row.prior)))
  const sum = (metric: 'newToday' | 'newMonth' | 'newPeriod' | 'change' | 'net') => completeSum(summary.map(row => row[metric]))
  const dateError = !validRange(draft.start, draft.end, today)

  return <section className={css.dashboard} aria-label={t('Reviews & Reputation', 'Đánh giá và danh tiếng')}>
    <header className={css.header}>
      <div><h2>{t('Reviews & Reputation', 'Đánh giá và danh tiếng')}</h2><p>{t('Vietnam time (UTC+7)', 'Giờ Việt Nam (UTC+7)')}</p></div>
      <div className={css.actions}>
        {data?.canRefresh && refresh && <button type="button" disabled={loading} onClick={refresh}>{t('Sync now', 'Đồng bộ ngay')}</button>}
        <button type="button" disabled={loading || !sources.length} onClick={() => void download('csv')}>CSV</button>
        <button type="button" disabled={loading || !sources.length} onClick={() => void download('xlsx')}>Excel</button>
      </div>
    </header>
    <form className={css.filters} aria-label={t('Review filters', 'Bộ lọc đánh giá')} onSubmit={event => {
      event.preventDefault()
      if (!dateError) setRange(draft)
    }}>
      <Field label={t('Venue', 'Địa điểm')}><select value={venue} onChange={e => selectVenue(e.target.value as typeof venue)}>
        <option value="all">{t('All venues', 'Tất cả địa điểm')}</option>
        {reputationVenues.filter(key => data?.sources.some(row => row.venue === key)).map(key => <option key={key} value={key}>{venues[key]}</option>)}
      </select></Field>
      <Field label={t('Platform', 'Nền tảng')}><select value={platform} onChange={e => selectPlatform(e.target.value as typeof platform)}>
        <option value="all">{t('All platforms', 'Tất cả nền tảng')}</option>
        {reputationPlatforms.map(key => <option key={key} value={key}>{platforms[key]}</option>)}
      </select></Field>
      <Field label={t('From', 'Từ ngày')}><input type="date" value={draft.start} max={today} required aria-invalid={dateError}
        onChange={e => setDraft({ ...draft, start: e.target.value })} /></Field>
      <Field label={t('To', 'Đến ngày')}><input type="date" value={draft.end} max={today} required aria-invalid={dateError}
        onChange={e => setDraft({ ...draft, end: e.target.value })} /></Field>
      <button type="submit" disabled={dateError || loading || (range.start === draft.start && range.end === draft.end)}>{t('Apply dates', 'Áp dụng ngày')}</button>
      <Field label={t('Group by', 'Nhóm theo')}><select value={aggregation} onChange={e => setAggregation(e.target.value as Aggregation)}>
        <option value="day">{t('Daily', 'Ngày')}</option><option value="week">{t('Weekly', 'Tuần')}</option>
        <option value="month">{t('Monthly', 'Tháng')}</option>
      </select></Field>
      <Field label={t('Compare with', 'So sánh với')}><select value={comparison} onChange={e => setComparison(e.target.value as Comparison)}>
        <option value="off">{t('Off', 'Tắt')}</option><option value="previous">{t('Previous period', 'Kỳ trước')}</option>
        <option value="year">{t('Previous year', 'Năm trước')}</option>
      </select></Field>
    </form>
    {dateError && <p role="status" className={css.error}>{t('Choose a valid range of up to 366 days.', 'Chọn khoảng ngày hợp lệ tối đa 366 ngày.')}</p>}
    {error && <p role="alert" className={css.error}>{error} {retry && <button onClick={retry}>{t('Retry', 'Thử lại')}</button>}</p>}
    {exportFailed && <p role="alert" className={css.error}>{t('Export unavailable. Try again.', 'Không thể xuất. Vui lòng thử lại.')}</p>}
    <p className={css.context} role="status">
      {loading && <span>{t('Loading review data…', 'Đang tải dữ liệu…')} </span>}
      {range.start} – {range.end}{prior && <> · {t('Comparison', 'So sánh')} {prior.start} – {prior.end}</>}
    </p>
    {data && !sources.length && <p className={css.empty}>{t('No sources available for these filters.', 'Không có nguồn phù hợp với bộ lọc.')}</p>}
    {data && emailVenues.length > 0 && <div>
      {emailHistory.length > 0 && <Timeline heading={t('New Google reviews observed in Gmail', 'Đánh giá Google mới ghi nhận qua Gmail')}
        series={emailSeries} rows={emailPeriods} format={number} vi={vi} />}
      <p className={css.context}>{emailHistory.length
        ? t('Email counts use complete runs for 24-hour windows ending at 23:00 Vietnam time. Unrecorded windows are excluded.',
          'Số liệu Gmail dùng các kỳ đã ghi nhận đầy đủ, mỗi kỳ 24 giờ kết thúc lúc 23:00 giờ Việt Nam. Các kỳ chưa ghi nhận được bỏ qua.')
        : t('Google review email counts are unavailable for these dates.', 'Chưa có số liệu đánh giá Google qua Gmail cho khoảng ngày này.')}</p>
    </div>}
    {sources.length > 0 && <>
      <div className={css.cards}>
        {summary.map(row => <article className={css.card} key={listingName(row.source)} data-color={reputationVenues.indexOf(row.source.venue)}
          data-variant={row.source.platform === 'tripadvisor' || undefined}>
          <header><h3>{listingName(row.source)}</h3><span>{status(row.source)}</span></header>
          {details([row.source.latest?.rating == null ? unavailable : rating(row.source.latest.rating) + ' / 5',
            number(row.source.latest?.total ?? null), number(row.newToday), number(row.newPeriod), number(row.newMonth),
            signed(row.ratingChange, 2), signed(row.change) + (row.percent === null ? '' : ' (' + signed(row.percent, 1) + '%)'),
            signed(row.net), timestamp(row.source.latest?.captured_at ?? null)])}
          {publicListings[row.source.venue]?.[row.source.platform] &&
            <a href={publicListings[row.source.venue]?.[row.source.platform]} target="_blank" rel="noreferrer">{t('View listing', 'Xem trang')} <span aria-hidden="true">↗</span></a>}
        </article>)}
        {sources.length > 1 && <article className={css.card}>
          <header><h3>{t('Consolidated', 'Tổng hợp')}</h3><span>{sources.length} {t('sources', 'nguồn')}</span></header>
          {details([aggregate === null ? unavailable : rating(aggregate) + ' / 5',
            number(completeSum(current.map(row => row?.total ?? null))), number(sum('newToday')), number(sum('newPeriod')),
            number(sum('newMonth')), signed(aggregateChange, 2), signed(sum('change')), signed(sum('net'))])}
        </article>}
      </div>
      <p className={css.context}>{t('Current ratings and totals use the latest successful sync. Trends use recorded snapshots. New review counts use publication dates from available review inventories, including the initial import. — means unavailable.',
        'Điểm và tổng hiện tại theo lần đồng bộ thành công gần nhất. Biểu đồ xu hướng dùng số liệu ghi nhận. Lượt mới theo ngày đăng từ dữ liệu đánh giá, gồm lần nhập đầu tiên. — là chưa có dữ liệu.')}</p>
      <div className={css.charts}>
        <Timeline heading={t('Cumulative review count', 'Tổng lượt đánh giá theo thời gian')} series={series} rows={dataRows('total')} line format={number} vi={vi} />
        <Timeline heading={t('New reviews received', 'Lượt đánh giá mới')} series={series} rows={publicationRows} format={number} vi={vi} />
        <Timeline heading={t('Average rating over time', 'Điểm trung bình theo thời gian')} series={series} rows={dataRows('rating')} line rating format={rating} vi={vi} />
        <figure className={css.chart}><figcaption>{t('Rating distribution', 'Phân bố điểm đánh giá')}</figcaption>
          {summary.map(({ source, selected }, i) => <div key={listingName(source)} className={css.distribution}
            data-color={series[i].color} data-variant={series[i].variant || undefined}>
            <strong>{listingName(source)}</strong>
            {!selected?.stars ? <span>{unavailable}</span> : selected.stars.map((_, idx, stars) => {
              const score = 5 - idx
              const n = stars[score - 1]
              const ratio = selected.total ? n / selected.total : null
              return <div className={css.barRow} key={score}>
                <span>{score} ★</span><div className={css.barRail} aria-hidden="true"><i style={{ width: (ratio ?? 0) * 100 + '%' }} /></div>
                <b>{number(n)} · {ratio === null ? unavailable : new Intl.NumberFormat(loc, { style: 'percent', maximumFractionDigits: 1 }).format(ratio)}</b>
              </div>
            })}
          </div>)}
        </figure>
        <Horizontal heading={t('Venue comparison · Total reviews', 'So sánh địa điểm · Tổng đánh giá')} series={platformSeries} groups={currentComparison('total')} format={number} vi={vi} />
        <Horizontal heading={t('Venue comparison · New reviews', 'So sánh địa điểm · Đánh giá mới')} series={platformSeries} groups={currentComparison('newPeriod')} format={number} vi={vi} />
        <Horizontal heading={t('Venue comparison · Average rating', 'So sánh địa điểm · Điểm trung bình')} series={platformSeries} groups={currentComparison('rating')} format={rating} ceiling={5} vi={vi} />
        <Horizontal heading={t('Platform comparison · New reviews', 'So sánh nền tảng · Đánh giá mới')}
          series={orderedVenues.map(key => ({ name: venues[key], color: reputationVenues.indexOf(key) }))} groups={acquisition} format={number} vi={vi} />
      </div>
      <details className={css.details}><summary>{t('Publication history and initial import', 'Lịch sử đăng và dữ liệu nhập ban đầu')}</summary>
        <div className={css.scroller} tabIndex={0} role="region" aria-label={t('Publication history', 'Lịch sử đăng')}>
          <table><thead><tr><th>{t('Source', 'Nguồn')}</th><th>{t('From', 'Từ ngày')}</th><th>{t('To', 'Đến ngày')}</th>
            <th>{t('Published', 'Đã đăng')}</th><th>{t('From initial import', 'Nhập lần đầu')}</th></tr></thead>
            <tbody>{historyRows.map(row => <tr key={[row.Venue, row.Platform, row['Period start']].join('/')}>
              <th scope="row">{row.Venue} · {row.Platform}</th><td>{row['Period start']}</td><td>{row['Period end']}</td>
              <td>{number(row['Published reviews'])}</td><td>{number(row['From initial import'])}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
      {sources.some(source => source.log) && <details className={css.details}><summary>{t('Synchronization log', 'Nhật ký đồng bộ')}</summary>
        <div className={css.scroller} tabIndex={0} role="region" aria-label={t('Synchronization log', 'Nhật ký đồng bộ')}>
          <table><thead><tr><th>{t('Source', 'Nguồn')}</th><th>{t('Time', 'Thời gian')}</th><th>{t('Result', 'Kết quả')}</th></tr></thead>
            <tbody>{sources.flatMap(source => (source.log ?? []).map(log => <tr key={listingName(source) + log.at}>
              <th scope="row">{listingName(source)}</th><td>{timestamp(log.at)}</td><td>{log.result}</td>
            </tr>))}</tbody>
          </table>
        </div>
      </details>}
    </>}
  </section>
}
