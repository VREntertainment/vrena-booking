import { buildReportPowerPoint } from '../../lib/staff/reportPowerPointPackage'
import { vrenaPalette } from '../../lib/theme/vrenaPalette'
import { reportScale, type ChartColor } from './reportCharts'

type Point = number | null
type Series = { label: string; color: ChartColor; values: Point[]; comparison?: boolean }
type RankingRow = { label: string; value: number; detail?: string; parts?: { label: string; value: number; color: ChartColor }[] }
type SlideHeader = { title: string; period: string }
type Trend = SlideHeader & { kind: 'trend'; unit: string; labels: string[]; series: Series[]; format: (value: number) => string; columns?: boolean }
type Venue = SlideHeader & { kind: 'venue'; unit: string; groups: { name: string; color: ChartColor; values: Point[]; details?: string[] }[]; periods: { label: string; dates: string; comparison?: boolean }[]; valueLabel: (value: Point) => string; format: (value: number) => string }
type Heat = SlideHeader & { kind: 'heat'; unit: string; labels: string[]; rows: string[]; values: number[][]; max: number }
type Ranking = SlideHeader & { kind: 'ranking'; unit: string; rows: RankingRow[]; format: (value: number) => string; empty: string; note?: string; legend?: { label: string; color: ChartColor }[] }
type SummaryValue = { label: string; value: string; previous?: string }
type SummaryTheme = {
  background: string; surface: string; border: string; ink: string; muted: string
  accentSurface: string; accentBorder: string; accentInk: string
}
type Summary = SlideHeader & {
  kind: 'summary'; previousLabel: string; comparison: boolean; theme: SummaryTheme
  rows: (SummaryValue | { label: string; rates: SummaryValue[] })[]
}
export type ReportSlide = Trend | Venue | Heat | Ranking | Summary
type Deck = { from: string; to: string; dates: string; venue: string; slides: ReportSlide[] }
type Drawing = CanvasRenderingContext2D

const width = 1600
const height = 900
const ink = vrenaPalette.neutral[950]
const muted = vrenaPalette.neutral[600]
const axisColor = vrenaPalette.neutral[300]
const grid = vrenaPalette.neutral[200]
const palette: Record<ChartColor, string> = {
  hado: vrenaPalette.blue[600], thao: vrenaPalette.orange[500], other: vrenaPalette.neutral[500],
  primary: vrenaPalette.cyan[700], secondary: vrenaPalette.purple[600],
}

function rect(ctx: Drawing, x: number, y: number, w: number, h: number, color: string, alpha = 1) {
  ctx.fillStyle = color
  ctx.globalAlpha = alpha
  ctx.fillRect(x, y, w, h)
  ctx.globalAlpha = 1
}

function line(ctx: Drawing, x: number, y: number, endX: number, endY: number, color: string, weight = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = weight
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(endX, endY)
  ctx.stroke()
}

function label(ctx: Drawing, value: string, x: number, y: number, opts: {
  size?: number; weight?: number; color?: string; align?: CanvasTextAlign; width?: number
} = {}) {
  const { size = 23, weight = 400, color = ink, align = 'left', width: limit } = opts
  ctx.font = `${weight} ${size}px "VRena Slide Inter", Arial, sans-serif`
  ctx.fillStyle = color
  ctx.textAlign = align
  if (limit) ctx.fillText(value, x, y, limit)
  else ctx.fillText(value, x, y)
}

function plotScale(values: Point[], min: number, max: number) {
  const scale = reportScale(values.filter((value): value is number => value != null))
  return { ticks: scale.ticks, position: (value: number) => min + (max - min) * scale.y(value) / 100 }
}

function plotLegend(ctx: Drawing, items: { label: string; color: string; comparison?: boolean }[], y = 242) {
  const spacing = 1430 / Math.max(1, items.length)
  items.forEach((item, index) => {
    const x = 84 + index * spacing
    ctx.setLineDash(item.comparison ? [7, 5] : [])
    line(ctx, x, y - 7, x + 28, y - 7, item.color, 4)
    ctx.setLineDash([])
    label(ctx, item.label, x + 38, y, { size: 20, color: muted, width: spacing - 52 })
  })
}

function header(ctx: Drawing, slide: SlideHeader, venue: string, logo: HTMLImageElement, page: number, theme?: SummaryTheme) {
  label(ctx, slide.title, 84, 104, { size: 54, weight: 740, color: theme?.ink, width: 1390 })
  label(ctx, slide.period, 86, 150, { size: 25, color: theme?.muted ?? muted, width: 1370 })
  line(ctx, 84, 181, 1516, 181, theme?.border ?? grid, 2)
  line(ctx, 84, 812, 1516, 812, theme?.border ?? grid, 2)
  drawLogo(ctx, logo, 84, 832, 95)
  label(ctx, venue, 205, 852, { size: 19, color: theme?.muted ?? muted, width: 1170 })
  label(ctx, String(page), 1516, 852, { size: 19, color: theme?.muted ?? muted, align: 'right' })
}

function drawLogo(ctx: Drawing, logo: HTMLImageElement, x: number, y: number, w: number) {
  ctx.drawImage(logo, x, y, w, w * logo.naturalHeight / logo.naturalWidth)
}

function drawTrend(ctx: Drawing, slide: Trend) {
  const left = 175, right = 1490, top = 310, bottom = 720
  const scale = plotScale(slide.series.flatMap(series => series.values), top, bottom)
  const span = right - left
  const count = slide.labels.length
  const slot = span / Math.max(count, 1)
  const xFor = (i: number) => slide.columns || count <= 1 ? left + (i + .5) * slot : left + i * span / (count - 1)
  label(ctx, slide.unit, 85, 279, { size: 21, color: muted })
  plotLegend(ctx, slide.series.map(series => ({ ...series, color: palette[series.color] })), 230)
  scale.ticks.forEach(tick => {
    const y = scale.position(tick)
    line(ctx, left, y, right, y, tick === 0 ? axisColor : grid, 1.5)
    label(ctx, slide.format(tick), left - 15, y + 7, { size: 20, color: muted, align: 'right', width: 72 })
  })
  const skip = Math.max(1, Math.ceil(count / (slide.columns ? 20 : 9)))
  slide.labels.forEach((name, i) => {
    if (i % skip !== 0 && i !== count - 1) return
    if (i !== count - 1 && i > 0 && count - 1 - i < skip) return
    label(ctx, name, xFor(i), bottom + 37, { size: 20, color: muted, align: 'center', width: Math.max(36, slot * skip - 4) })
  })
  slide.series.forEach((series, seriesIndex) => {
    const color = palette[series.color]
    if (slide.columns) {
      const bar = Math.min(68, slot * .74 / Math.max(1, slide.series.length))
      const zero = scale.position(0)
      series.values.forEach((value, index) => {
        if (value == null) return
        const x = xFor(index) + (seriesIndex - slide.series.length / 2) * bar
        const y = scale.position(value)
        rect(ctx, x + 2, Math.min(y, zero), bar - 4, Math.abs(y - zero), color, series.comparison ? .43 : 1)
        if (value && bar > 25) label(ctx, slide.format(value), x + bar / 2, Math.min(y, zero) - 8, { size: 16, align: 'center', width: bar + 4 })
      })
      return
    }
    ctx.strokeStyle = color
    ctx.lineWidth = 4
    ctx.setLineDash(series.comparison ? [10, 8] : [])
    ctx.beginPath()
    let penDown = false
    series.values.forEach((value, index) => {
      if (value == null) { penDown = false; return }
      const x = xFor(index), y = scale.position(value)
      if (penDown) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
      penDown = true
    })
    ctx.stroke()
    ctx.setLineDash([])
    if (series.values.filter(value => value != null).length === 1) {
      const index = series.values.findIndex(value => value != null)
      rect(ctx, xFor(index) - 4, scale.position(series.values[index]!) - 4, 8, 8, color)
    }
  })
}

function venueBar(ctx: Drawing, x: number, y: number, w: number, h: number, color: string, comparison?: boolean) {
  rect(ctx, x, y, w, h, color, comparison ? .16 : 1)
  if (!comparison) return
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = color
  ctx.setLineDash([7, 5])
  ctx.strokeRect(x, y, w, h)
  ctx.restore()
}

function drawVenue(ctx: Drawing, slide: Venue) {
  const left = 450, right = 1175, top = 304, bottom = 700
  const scale = plotScale(slide.groups.flatMap(group => group.values), right, left)
  const zero = scale.position(0)
  const groupSlot = (bottom - top) / slide.groups.length
  const rowHeight = Math.min(60, (groupSlot - 14) / slide.periods.length)

  slide.periods.forEach((period, index) => {
    const x = 84 + index * 715
    venueBar(ctx, x, 225, 42, 16, muted, period.comparison)
    label(ctx, period.label, x + 56, 241, { size: 25, weight: 700, width: 620 })
    label(ctx, period.dates, x + 56, 272, { size: 22, color: muted, width: 620 })
  })

  scale.ticks.forEach(tick => {
    const x = scale.position(tick)
    line(ctx, x, top, x, bottom, tick === 0 ? axisColor : grid, 1.5)
    label(ctx, slide.format(tick), x, bottom + 40, { size: 21, color: muted, align: 'center', width: 92 })
  })
  slide.groups.forEach((group, index) => {
    const center = top + (index + .5) * groupSlot
    label(ctx, group.name, 84, center + 8, { size: 26, weight: 680, width: 190 })
    slide.periods.forEach((period, bin) => {
      const value = group.values[bin] ?? null
      const y = center + (bin - (slide.periods.length - 1) / 2) * rowHeight
      const x = value == null ? zero : scale.position(value)
      const color = palette[group.color]
      label(ctx, period.label, left - 20, y + 7, { size: 21, color: period.comparison ? muted : ink, weight: period.comparison ? 500 : 680, align: 'right', width: 145 })
      if (value) venueBar(ctx, Math.min(zero, x), y - 15, Math.abs(x - zero), 30, color, period.comparison)
      const detail = group.details?.[bin]
      label(ctx, slide.valueLabel(value), right + 30, y + (detail ? 0 : 8), { size: 24, weight: 710, width: 310 })
      if (detail) label(ctx, detail, right + 30, y + 22, { size: 18, color: muted, width: 310 })
    })
  })
  label(ctx, slide.unit, (left + right) / 2, bottom + 78, { size: 23, color: muted, align: 'center' })
}

function drawHeat(ctx: Drawing, slide: Heat) {
  const left = 159, top = 314, cellWidth = 1339 / slide.labels.length, cellHeight = 55
  label(ctx, slide.unit, 85, 240, { size: 23, color: muted })
  slide.labels.forEach((name, index) => label(ctx, name, left + (index + .5) * cellWidth, top - 18,
    { size: 20, align: 'center', color: muted, width: cellWidth - 7 }))
  slide.values.forEach((row, index) => {
    const y = top + index * cellHeight
    label(ctx, slide.rows[index], 85, y + 34, { weight: 650, size: 22, width: 67 })
    row.forEach((value, i) => {
      const heat = value / Math.max(1, slide.max)
      const x = left + i * cellWidth
      rect(ctx, x + 2, y + 2, cellWidth - 4, cellHeight - 4, palette.primary, value ? .19 + heat * .81 : .045)
      label(ctx, String(value), x + cellWidth / 2, y + 35, { size: 22, weight: 640, align: 'center', color: heat > .69 ? '#fff' : ink, width: cellWidth - 6 })
    })
  })
  const x = 1240, y = 759
  for (let i = 0; i < 14; i++) rect(ctx, x + i * 14, y - 12, 14, 10, palette.primary, .045 + i * .073)
  label(ctx, '0', x - 13, y, { align: 'right', size: 19, color: muted })
  label(ctx, String(slide.max), x + 206, y, { size: 19, color: muted })
}

function drawRanking(ctx: Drawing, slide: Ranking) {
  const left = 490, right = 1370, top = 298, bottom = 716
  if (slide.note) label(ctx, slide.note, 85, 226, { size: 22, color: muted, width: 1410 })
  if (slide.legend?.length) plotLegend(ctx, slide.legend.map(item => ({ ...item, color: palette[item.color] })), 264)
  if (!slide.rows.length) { label(ctx, slide.empty, 84, 379, { size: 29, color: muted }); return }
  const scale = plotScale(slide.rows.map(row => row.value), right, left)
  const zero = scale.position(0)
  scale.ticks.forEach(tick => {
    const x = scale.position(tick)
    line(ctx, x, top, x, bottom, tick === 0 ? axisColor : grid, 1.5)
    label(ctx, slide.format(tick), x, bottom + 38, { size: 19, color: muted, align: 'center', width: 155 })
  })
  const slot = (bottom - top) / Math.max(slide.rows.length, 4)
  slide.rows.forEach((row, index) => {
    const y = top + slot * (index + .5)
    label(ctx, row.label, 84, y + (row.detail ? -2 : 8), { size: 24, weight: 625, width: 385 })
    if (row.detail) label(ctx, row.detail, 84, y + 21, { size: 18, color: muted, width: 385 })
    let x = zero
    const bar = Math.min(32, slot * .58)
    if (row.parts?.length) {
      for (const part of row.parts) {
        const w = scale.position(part.value) - zero
        rect(ctx, x, y - bar / 2, w, bar, palette[part.color])
        x += w
      }
    } else {
      x = scale.position(row.value)
      rect(ctx, Math.min(zero, x), y - bar / 2, Math.abs(x - zero), bar, palette.primary)
    }
    label(ctx, slide.format(row.value), Math.max(x, zero) + 12, y + 8, { size: 23, weight: 700, width: 140 })
  })
  label(ctx, slide.unit, (left + right) / 2, bottom + 72, { size: 21, color: muted, align: 'center' })
}

function drawSummary(ctx: Drawing, slide: Summary) {
  const { theme, comparison } = slide
  const gap = 14
  const cardWidth = (1432 - 3 * gap) / 4
  const heights = comparison ? [194, 174] : [156, 134]
  slide.rows.forEach((row, index) => {
    const rowIndex = Math.floor(index / 4)
    const x = 84 + index % 4 * (cardWidth + gap)
    const y = 224 + rowIndex * (heights[0] + gap)
    const cardHeight = heights[rowIndex]
    const accent = index === 0
    const contentX = x + 26
    const contentWidth = cardWidth - 52
    const valueY = y + cardHeight - (comparison ? 64 : 33)
    ctx.beginPath()
    ctx.roundRect(x, y, cardWidth, cardHeight, 20)
    ctx.fillStyle = accent ? theme.accentSurface : theme.surface
    ctx.fill()
    ctx.strokeStyle = accent ? theme.accentBorder : theme.border
    ctx.lineWidth = 1.5
    ctx.stroke()
    label(ctx, row.label, contentX, y + 45, { size: 21, weight: 600, color: accent ? theme.accentInk : theme.muted, width: contentWidth })

    const drawPrevious = (previous: string | undefined, start: number, limit: number) => {
      if (previous !== undefined) label(ctx, slide.previousLabel + ' · ' + previous, start, valueY + 33,
        { size: 18, weight: 500, color: theme.muted, width: limit })
    }
    if ('rates' in row) {
      const columnWidth = (contentWidth - 14) / 2
      row.rates.forEach((rate, column) => {
        const start = contentX + column * (columnWidth + 14)
        label(ctx, rate.label, start, valueY - 36, { size: 18, weight: 500, color: theme.muted, width: columnWidth })
        label(ctx, rate.value, start, valueY, { size: 34, weight: 730, color: theme.ink, width: columnWidth })
        drawPrevious(rate.previous, start, columnWidth)
      })
      return
    }
    label(ctx, row.value, contentX, valueY, { size: 39, weight: 730, color: accent ? theme.accentInk : theme.ink, width: contentWidth })
    drawPrevious(row.previous, contentX, contentWidth)
  })
}

function drawCover(ctx: Drawing, deck: Deck, logo: HTMLImageElement) {
  drawLogo(ctx, logo, 100, 96, 237)
  rect(ctx, 100, 305, 94, 7, vrenaPalette.purple[600])
  label(ctx, 'VRena Report', 93, 453, { size: 114, weight: 790, width: 1390 })
  label(ctx, deck.dates, 101, 544, { size: 40, weight: 575, width: 1390 })
  label(ctx, deck.venue, 103, 605, { size: 34, color: muted, width: 1390 })
}

async function loadLogo(theme: 'light' | 'dark') {
  const logo = new Image()
  logo.src = `/brand/vrena-logo-full-${theme}.png`
  await logo.decode()
  return logo
}

async function slideAssets() {
  const darkSummary = window.matchMedia('(prefers-color-scheme: dark)').matches
  const font = new FontFace('VRena Slide Inter', 'url("/fonts/InterVariable.woff2")', { weight: '100 900' })
  const [logo, summaryLogo] = await Promise.all([
    loadLogo('light'), darkSummary ? loadLogo('dark') : null, font.load(),
  ])
  document.fonts.add(font)
  return { logo, summaryLogo: summaryLogo ?? logo }
}

async function renderSlide(draw: (context: Drawing) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width * 1.5
  canvas.height = height * 1.5
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Chart export is unavailable in this browser.')
  context.scale(1.5, 1.5)
  rect(context, 0, 0, width, height, '#ffffff')
  draw(context)
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('A report chart could not be rendered.')), 'image/png')
  })
  return new Uint8Array(await png.arrayBuffer())
}

const drawings = {
  trend: drawTrend, venue: drawVenue, heat: drawHeat, ranking: drawRanking, summary: drawSummary,
}

export async function downloadReportPowerPoint(deck: Deck) {
  const { logo, summaryLogo } = await slideAssets()
  const images = [{ title: 'VRena Report', image: await renderSlide(ctx => drawCover(ctx, deck, logo)) }]
  const slides = deck.slides.flatMap(slide => slide.kind === 'ranking' && slide.rows.length > 8
    ? Array.from({ length: Math.ceil(slide.rows.length / 8) }, (_, index) => ({
      ...slide, title: slide.title + ' (' + (index + 1) + '/' + Math.ceil(slide.rows.length / 8) + ')',
      rows: slide.rows.slice(index * 8, (index + 1) * 8),
    })) : [slide])
  for (const [index, slide] of slides.entries()) {
    const image = await renderSlide(ctx => {
      const theme = slide.kind === 'summary' ? slide.theme : undefined
      if (theme) rect(ctx, 0, 0, width, height, theme.background)
      header(ctx, slide, deck.venue, theme ? summaryLogo : logo, index + 2, theme)
      switch (slide.kind) {
        case 'trend': drawings.trend(ctx, slide); break
        case 'venue': drawings.venue(ctx, slide); break
        case 'heat': drawings.heat(ctx, slide); break
        case 'ranking': drawings.ranking(ctx, slide); break
        case 'summary': drawings.summary(ctx, slide); break
      }
    })
    images.push({ title: slide.title, image })
  }
  const bytes = buildReportPowerPoint(images)
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'VRena-Report-' + deck.from + '-' + deck.to + '.pptx'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
