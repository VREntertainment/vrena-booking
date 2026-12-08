'use client'

import { useId, useState } from 'react'
import css from './Reputation.module.css'

export type Series = { name: string; color: number; variant?: boolean }
export type ChartRow = { label: string; values: (number | null)[]; dates?: (string | null)[] }
export type Formatter = (value: number | null) => string

export function Legend({ series }: { series: Series[] }) {
  return <ul className={css.legend}>{series.map(line => <li key={line.name}>
    <i data-color={line.color} data-variant={line.variant || undefined} aria-hidden="true" />{line.name}
  </li>)}</ul>
}

export function Timeline({ heading, series, rows, line, rating, format, vi }: {
  heading: string; series: Series[]; rows: ChartRow[]; line?: boolean; rating?: boolean; format: Formatter; vi: boolean
}) {
  const caption = useId()
  const [selection, setSelection] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const index = Math.min(hover ?? selection, rows.length - 1)
  const active = rows[index]
  const usable = rows.some(row => row.values.some(value => value !== null))
  const step = rating ? 1 : Math.max(1, Math.ceil(Math.max(0, ...rows.flatMap(row => row.values.map(v => v ?? 0))) / 4))
  const min = rating ? 1 : 0
  const max = rating ? 5 : step * 4
  const y = (value: number) => 148 - (value - min) / (max - min) * 135
  const band = 550 / Math.max(1, rows.length)
  const x = (slot: number) => 48 + band * (slot + 0.5)
  const bar = Math.min(34, band * 0.82 / Math.max(1, series.length))
  const tickEvery = Math.max(1, Math.ceil(rows.length / 5))
  return <figure className={css.chart} aria-labelledby={caption}>
    <figcaption id={caption}>{heading}{rating && <small>1–5</small>}</figcaption>
    {!usable ? <p className={css.empty}>{vi ? 'Chưa có dữ liệu cho khoảng này.' : 'No data for this period.'}</p> : <>
      <Legend series={series} />
      <svg viewBox="0 0 610 176" className={css.timeline} aria-hidden="true"
        onPointerMove={event => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const point = (event.clientX - bounds.left) / bounds.width * 610
          setHover(Math.max(0, Math.min(rows.length - 1, Math.floor((point - 48) / band))))
        }}
        onPointerLeave={() => setHover(null)}
        onPointerUp={() => { if (hover !== null) setSelection(hover) }}>
        {[0, 1, 2, 3, 4].map(tick => {
          const value = min + step * tick
          return <g key={tick}>
            <line className={css.gridline} x1={48} y1={y(value)} x2={598} y2={y(value)} />
            <text className={css.axis} x={43} y={y(value) + 4} textAnchor="end">{value.toLocaleString(vi ? 'vi' : 'en')}</text>
          </g>
        })}
        {rows.map((row, slot) => slot % tickEvery === 0
          ? <text key={slot} className={css.axis} x={Math.max(70, Math.min(575, x(slot)))} y={168}
            textAnchor="middle">{row.label.slice(5, 10)}</text> : null)}
        <line className={css.cursor} x1={x(index)} y1={13} x2={x(index)} y2={148} />
        {series.map((item, s) => <g key={item.name} data-color={item.color} data-variant={item.variant || undefined}>
          {rows.map((row, i) => {
            const value = row.values[s]
            if (value == null) return null
            const previous = rows[i - 1]?.values[s]
            if (line) return <g key={i}>
              {previous != null && <line className={css.seriesLine} x1={x(i - 1)} y1={y(previous)} x2={x(i)} y2={y(value)} />}
              {(i === index || (previous == null && rows[i + 1]?.values[s] == null)) &&
                <circle className={css.seriesFill} cx={x(i)} cy={y(value)} r={3} />}
            </g>
            return <rect className={css.seriesFill} key={i} x={x(i) + (s - series.length / 2) * bar}
              y={y(value)} width={Math.max(0.65, bar * 0.86)} height={Math.max(value === 0 ? 1 : 0, 148 - y(value))} />
          })}
        </g>)}
      </svg>
      <label className={css.pointControl}>{vi ? 'Điểm dữ liệu' : 'Data point'}
        <input type="range" min={0} max={Math.max(0, rows.length - 1)} value={index}
          disabled={rows.length < 2} aria-valuetext={active.label}
          onChange={event => { setHover(null); setSelection(Number(event.target.value)) }} />
      </label>
      <div className={css.tooltip}>
        <strong>{active.label}</strong>
        {series.map((item, s) => <span key={item.name}>{item.name} <b>{format(active.values[s])}</b>
          {active.dates?.[s] && <small>{active.dates[s]}</small>}</span>)}
      </div>
      <details className={css.details}><summary>{vi ? 'Bảng dữ liệu' : 'Data table'}</summary>
        <div className={css.scroller} tabIndex={0} role="region" aria-label={heading}>
          <table><thead><tr><th scope="col">{vi ? 'Ngày' : 'Date'}</th>{series.map(item => <th key={item.name} scope="col">{item.name}</th>)}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>
              {row.values.map((value, i) => <td key={i}>{format(value)}{row.dates?.[i] && <small>{row.dates[i]}</small>}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </>}
  </figure>
}

export function Horizontal({ heading, series, groups, format, ceiling, vi }: {
  heading: string; series: Series[]; groups: ChartRow[]; format: Formatter; ceiling?: number; vi: boolean
}) {
  const id = useId()
  const max = ceiling ?? Math.max(1, ...groups.flatMap(row => row.values.map(value => value ?? 0)))
  return <figure className={css.chart} aria-labelledby={id}>
    <figcaption id={id}>{heading}{ceiling !== undefined && <small>0–{ceiling}</small>}</figcaption>
    {groups.some(row => row.values.some(value => value !== null)) ? <>
      <Legend series={series} />
      {groups.map(group => <div className={css.barGroup} key={group.label}>
        <strong>{group.label}</strong>
        {series.map((item, i) => <div className={css.barRow} key={item.name} data-color={item.color} data-variant={item.variant || undefined}>
          <span>{item.name}</span>
          <div className={css.barRail} aria-hidden="true"><i style={{ width: (group.values[i] ?? 0) * 100 / max + '%' }} /></div>
          <b>{format(group.values[i])}</b>
        </div>)}
      </div>)}
    </> : <p className={css.empty}>{vi ? 'Chưa có dữ liệu cho khoảng này.' : 'No data for this period.'}</p>}
  </figure>
}
