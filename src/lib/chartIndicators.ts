// Wires the indicator math to lightweight-charts series.
import {
  BaselineSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPrimitivePaneView,
  type ISeriesApi,
  type SeriesType,
  type UTCTimestamp,
} from 'lightweight-charts'
import { bollinger, ema, macd, rsi, rsiDivergences, sma, type Series } from './indicators'
import { KST_OFFSET, type Candle } from './market'

export type IndicatorId = 'ma' | 'bb' | 'rsi' | 'macd'

export const INDICATORS: { id: IndicatorId; label: string; pane: 'overlay' | 'separate' }[] = [
  { id: 'ma', label: '이동평균', pane: 'overlay' },
  { id: 'bb', label: '볼린저밴드', pane: 'overlay' },
  { id: 'rsi', label: 'RSI', pane: 'separate' },
  { id: 'macd', label: 'MACD', pane: 'separate' },
]

// ---- user-configurable parameters ----

export interface IndicatorParams {
  ma: { type: 'sma' | 'ema'; periods: number[] } // 0 = line hidden
  bb: { length: number; mult: number; color: string }
  rsi: { length: number; overbought: number; oversold: number }
  macd: { fast: number; slow: number; signal: number }
}

export const DEFAULT_PARAMS: IndicatorParams = {
  ma: { type: 'sma', periods: [5, 20, 60, 120, 200] },
  bb: { length: 20, mult: 2, color: '#4f8cff' },
  rsi: { length: 14, overbought: 70, oversold: 30 },
  macd: { fast: 12, slow: 26, signal: 9 },
}

export const MA_COLORS = ['#f5b301', '#d64fd9', '#26a69a', '#ff7a45', '#818cf8']

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

/** Fill gaps and clamp values so a hand-edited or old saved object can't break the chart. */
export function normalizeParams(raw: unknown): IndicatorParams {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof IndicatorParams, Record<string, unknown>>>
  const d = DEFAULT_PARAMS
  const periods = Array.isArray(r.ma?.periods) ? (r.ma!.periods as unknown[]) : d.ma.periods
  const fast = clampInt(r.macd?.fast, 2, 100, d.macd.fast)
  const slow = clampInt(r.macd?.slow, 3, 200, d.macd.slow)
  const oversold = clampInt(r.rsi?.oversold, 5, 49, d.rsi.oversold)
  return {
    ma: {
      type: r.ma?.type === 'ema' ? 'ema' : 'sma',
      periods: d.ma.periods.map((fallback, i) => clampInt(periods[i], 0, 500, fallback)),
    },
    bb: {
      length: clampInt(r.bb?.length, 2, 200, d.bb.length),
      mult: Math.min(5, Math.max(0.5, Math.round(Number(r.bb?.mult ?? d.bb.mult) * 10) / 10 || d.bb.mult)),
      color: typeof r.bb?.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.bb.color) ? r.bb.color : d.bb.color,
    },
    rsi: {
      length: clampInt(r.rsi?.length, 2, 100, d.rsi.length),
      overbought: clampInt(r.rsi?.overbought, oversold + 1, 95, d.rsi.overbought),
      oversold,
    },
    // fast must stay below slow
    macd: { fast: Math.min(fast, slow - 1), slow, signal: clampInt(r.macd?.signal, 2, 50, d.macd.signal) },
  }
}

export interface LegendItem {
  label: string
  color: string
}

/** One value for the legend at a given bar. `price` values use the market's price format. */
export interface LegendValue {
  label: string
  color: string
  value: number | null
  kind: 'price' | 'plain'
}

export interface IndicatorGroup {
  id: IndicatorId
  /** Chart pane index (0 = price pane). */
  pane: number
  title: string
  series: ISeriesApi<SeriesType>[]
  legend: LegendItem[]
  /** Push data into the series; `lastOnly` updates just the newest bar. */
  render: (bars: Candle[], lastOnly: boolean) => void
  /** Values at bar index `i` of the last rendered bars (for the legend). */
  valuesAt: (i: number) => LegendValue[]
}

const UP_HIST = 'rgba(232,71,63,0.55)'
const DOWN_HIST = 'rgba(59,116,240,0.55)'

const t = (c: Candle) => (c.time + KST_OFFSET) as UTCTimestamp

function push(
  series: ISeriesApi<SeriesType>,
  bars: Candle[],
  values: Series,
  lastOnly: boolean,
  color?: (v: number) => string,
) {
  const point = (i: number) => ({ time: t(bars[i]), value: values[i]!, ...(color ? { color: color(values[i]!) } : {}) })
  if (lastOnly) {
    const i = bars.length - 1
    if (i >= 0 && values[i] !== null) series.update(point(i))
    return
  }
  const data = []
  for (let i = 0; i < bars.length; i++) if (values[i] !== null) data.push(point(i))
  series.setData(data)
}

const lineOpts = (color: string, extra: object = {}) => ({
  color,
  lineWidth: 1 as const,
  priceLineVisible: false,
  lastValueVisible: false,
  crosshairMarkerVisible: false,
  ...extra,
})

const at = (s: Series | undefined, i: number) => (s && i >= 0 && i < s.length ? s[i] : null)

export function buildIndicator(
  id: IndicatorId,
  chart: IChartApi,
  pane: number,
  precision: number,
  params: IndicatorParams = DEFAULT_PARAMS,
  rsiShading = true,
  isDivergenceBarClosed?: (bar: Candle) => boolean,
): IndicatorGroup {
  const priceFormat = { type: 'price' as const, precision, minMove: 1 / 10 ** precision }
  switch (id) {
    case 'ma': {
      const { type, periods } = params.ma
      const prefix = type === 'ema' ? 'EMA' : 'MA'
      const avg = type === 'ema' ? ema : sma
      const defs = periods.map((p, i) => ({ p, color: MA_COLORS[i] })).filter((d) => d.p > 0)
      const series = defs.map((d) => chart.addSeries(LineSeries, lineOpts(d.color, { priceFormat }), pane))
      let last: Series[] = []
      return {
        id,
        pane,
        title: type === 'ema' ? '지수이동평균' : '이동평균',
        series,
        legend: defs.map((d) => ({ label: `${prefix}${d.p}`, color: d.color })),
        render: (bars, lastOnly) => {
          const closes = bars.map((b) => b.close)
          last = defs.map((d) => avg(closes, d.p))
          defs.forEach((_, i) => push(series[i], bars, last[i], lastOnly))
        },
        valuesAt: (i) =>
          defs.map((d, k) => ({ label: `${prefix}${d.p}`, color: d.color, value: at(last[k], i), kind: 'price' })),
      }
    }
    case 'bb': {
      const color = params.bb.color
      const upper = chart.addSeries(LineSeries, lineOpts(color, { priceFormat }), pane)
      const mid = chart.addSeries(LineSeries, lineOpts(color, { priceFormat, lineStyle: LineStyle.Dashed }), pane)
      const lower = chart.addSeries(LineSeries, lineOpts(color, { priceFormat }), pane)
      let last: ReturnType<typeof bollinger> | null = null
      return {
        id,
        pane,
        title: `BB(${params.bb.length}, ${params.bb.mult})`,
        series: [upper, mid, lower],
        legend: [{ label: `BB(${params.bb.length}, ${params.bb.mult})`, color }],
        render: (bars, lastOnly) => {
          last = bollinger(bars.map((b) => b.close), params.bb.length, params.bb.mult)
          push(upper, bars, last.upper, lastOnly)
          push(mid, bars, last.mid, lastOnly)
          push(lower, bars, last.lower, lastOnly)
        },
        valuesAt: (i) => [
          { label: '상단', color, value: at(last?.upper, i), kind: 'price' },
          { label: '중심', color, value: at(last?.mid, i), kind: 'price' },
          { label: '하단', color, value: at(last?.lower, i), kind: 'price' },
        ],
      }
    }
    case 'rsi': {
      const color = '#a78bfa'
      const { length, overbought, oversold } = params.rsi
      const fill = (level: number, top: string, bottom: string) => chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: level },
        topFillColor1: top,
        topFillColor2: top,
        bottomFillColor1: bottom,
        bottomFillColor2: bottom,
        topLineColor: 'transparent',
        bottomLineColor: 'transparent',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      }, pane)
      const fills = rsiShading ? [
        fill(overbought, 'rgba(232,71,63,0.36)', 'transparent'),
        fill(oversold, 'transparent', 'rgba(59,116,240,0.38)'),
      ] : []
      const line = chart.addSeries(LineSeries, lineOpts(color, {
        lastValueVisible: true,
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
      }), pane)
      const scale = chart.timeScale()
      let bars: Candle[] = []
      let last: Series = []
      let divergences: ReturnType<typeof rsiDivergences> = []
      let previousClosedCount = -1
      const bands = [
        { level: overbought, direction: 1, color: 'rgba(232,71,63,0.10)' },
        { level: oversold, direction: -1, color: 'rgba(59,116,240,0.11)' },
      ]
      const background: IPrimitivePaneView = {
        zOrder: () => 'bottom',
        renderer: () => ({
          draw(target) {
            target.useMediaCoordinateSpace(({ context, mediaSize: { width, height } }) => {
              for (const { level, direction, color } of bands) {
                context.fillStyle = color
                const halfBar = scale.options().barSpacing / 2
                let start: number | null = null
                let previous: number | null = null
                for (let i = 0; i <= last.length; i++) {
                  const value = last[i] ?? null
                  const outside = value !== null && (value - level) * direction > 0
                  const wasOutside = previous !== null && (previous - level) * direction > 0
                  if (outside !== wasOutside) {
                    const left = i > 0 ? scale.timeToCoordinate(t(bars[i - 1])) : null
                    const right = i < bars.length ? scale.timeToCoordinate(t(bars[i])) : null
                    // Match the RSI line's crossing between candle centers.
                    const edge = previous !== null && value !== null && left !== null && right !== null
                      ? left + (right - left) * (level - previous) / (value - previous)
                      : outside ? (right === null ? null : right - halfBar)
                        : (left === null ? null : left + halfBar)
                    if (outside) {
                      start = edge
                    } else if (start !== null && edge !== null) {
                      const x = Math.max(0, start)
                      const end = Math.min(width, edge)
                      if (end > x) context.fillRect(x, 0, end - x, height)
                    }
                  }
                  previous = value
                }
              }
            })
          },
        }),
      }
      if (rsiShading) line.attachPrimitive({ paneViews: () => [background] })
      if (isDivergenceBarClosed) line.attachPrimitive({ paneViews: () => [{
        zOrder: () => 'top',
        renderer: () => ({
          draw: target => target.useMediaCoordinateSpace(({ context, mediaSize }) => {
            context.save()
            context.font = '600 11px system-ui, sans-serif'
            context.textBaseline = 'middle'
            context.lineWidth = 1.7
            let hasVisibleSignal = false
            const labels: { x: number; y: number; width: number; text: string; color: string; signalX: number }[] = []
            for (const { from, to, confirmedAt, direction } of divergences) {
              const x1 = scale.timeToCoordinate(t(bars[from]))
              const x2 = scale.timeToCoordinate(t(bars[to]))
              const signalX = scale.timeToCoordinate(t(bars[confirmedAt]))
              const fromRsi = last[from]
              const toRsi = last[to]
              if (x1 === null || x2 === null || fromRsi === null || toRsi === null) continue
              const lineVisible = x2 >= 0 && x1 <= mediaSize.width
              const markerVisible = signalX !== null && signalX >= 0 && signalX <= mediaSize.width
              if (!lineVisible && !markerVisible) continue
              const y1 = line.priceToCoordinate(fromRsi)
              const y2 = line.priceToCoordinate(toRsi)
              if (y1 === null || y2 === null) continue
              hasVisibleSignal = true
              const bullish = direction === 'bullish'
              const color = bullish ? '#53db9a' : '#ff7779'
              context.strokeStyle = context.fillStyle = color
              context.beginPath()
              context.moveTo(x1, y1)
              context.lineTo(x2, y2)
              context.stroke()
              for (const [x, y] of [[x1, y1], [x2, y2]]) {
                context.beginPath()
                context.arc(x, y, 2.8, 0, Math.PI * 2)
                context.fillStyle = '#151b23'
                context.fill()
                context.stroke()
              }
              const confirmedRsi = last[confirmedAt]
              const signalY = confirmedRsi === null ? null : line.priceToCoordinate(confirmedRsi)
              if (markerVisible && signalY !== null) {
                context.beginPath()
                context.moveTo(signalX, signalY - 4)
                context.lineTo(signalX + 4, signalY)
                context.lineTo(signalX, signalY + 4)
                context.lineTo(signalX - 4, signalY)
                context.closePath()
                context.fillStyle = color
                context.fill()
                const text = bullish ? '상승 확정' : '하락 확정'
                const width = Math.ceil(context.measureText(text).width) + 12
                const x = Math.max(4, Math.min(signalX + 7, mediaSize.width - width - 4))
                const y = Math.max(4, Math.min(signalY + (bullish ? 7 : -25), mediaSize.height - 22))
                labels.push({ x, y, width, text, color, signalX })
              }
            }
            const shown: typeof labels = []
            for (const label of labels.sort((a, b) => b.signalX - a.signalX)) {
              const { x, y, width, text, color } = label
              if (shown.some(box => x < box.x + box.width + 4 && x + width + 4 > box.x &&
                  y < box.y + 21 && y + 21 > box.y)) continue
              shown.push(label)
              context.beginPath()
              context.roundRect(x, y, width, 18, 4)
              context.fillStyle = '#151b23'
              context.fill()
              context.fillStyle = color
              context.fillText(text, x + 6, y + 9)
            }
            if (!hasVisibleSignal && last.some(value => value !== null)) {
              context.font = '11px system-ui, sans-serif'
              context.textAlign = 'right'
              context.fillStyle = '#a9b5c6'
              context.fillText('조건 충족 다이버전스 없음', mediaSize.width - 8, mediaSize.height - 10)
            }
            context.restore()
          }),
        }),
      }] })
      line.createPriceLine({ price: overbought, color: 'rgba(232,71,63,0.5)', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false })
      line.createPriceLine({ price: oversold, color: 'rgba(59,116,240,0.5)', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false })
      return {
        id,
        pane,
        title: `RSI(${length})`,
        series: [...fills, line],
        legend: [{ label: `RSI(${length})`, color }],
        render: (nextBars, lastOnly) => {
          bars = nextBars
          last = rsi(bars.map((b) => b.close), length)
          if (isDivergenceBarClosed) {
            const latest = bars.at(-1)
            const closedCount = latest && !isDivergenceBarClosed(latest) ? bars.length - 1 : bars.length
            if (!lastOnly || closedCount !== previousClosedCount) {
              divergences = rsiDivergences(bars, last, closedCount)
              previousClosedCount = closedCount
            }
          }
          for (const fill of fills) push(fill, bars, last, lastOnly)
          push(line, bars, last, lastOnly)
        },
        valuesAt: (i) => [{ label: 'RSI', color, value: at(last, i), kind: 'plain' }],
      }
    }
    case 'macd': {
      const fmt = { type: 'price' as const, precision: Math.max(precision, 2), minMove: 1 / 10 ** Math.max(precision, 2) }
      const hist = chart.addSeries(HistogramSeries, { priceFormat: fmt, priceLineVisible: false, lastValueVisible: false }, pane)
      const line = chart.addSeries(LineSeries, lineOpts('#4f8cff', { priceFormat: fmt }), pane)
      const sig = chart.addSeries(LineSeries, lineOpts('#ff7a45', { priceFormat: fmt }), pane)
      let last: ReturnType<typeof macd> | null = null
      return {
        id,
        pane,
        title: `MACD(${params.macd.fast}, ${params.macd.slow}, ${params.macd.signal})`,
        series: [hist, line, sig],
        legend: [
          { label: `MACD(${params.macd.fast}, ${params.macd.slow}, ${params.macd.signal})`, color: '#4f8cff' },
          { label: 'Signal', color: '#ff7a45' },
        ],
        render: (bars, lastOnly) => {
          last = macd(bars.map((b) => b.close), params.macd.fast, params.macd.slow, params.macd.signal)
          push(hist, bars, last.hist, lastOnly, (v) => (v >= 0 ? UP_HIST : DOWN_HIST))
          push(line, bars, last.line, lastOnly)
          push(sig, bars, last.signal, lastOnly)
        },
        valuesAt: (i) => [
          { label: 'MACD', color: '#4f8cff', value: at(last?.line, i), kind: 'price' },
          { label: 'Signal', color: '#ff7a45', value: at(last?.signal, i), kind: 'price' },
          { label: 'Hist', color: '#8a8f98', value: at(last?.hist, i), kind: 'price' },
        ],
      }
    }
  }
}
