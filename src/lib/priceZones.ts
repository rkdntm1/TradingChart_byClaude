import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, Time, UTCTimestamp } from 'lightweight-charts'
import { sma, SWING_CONFIRM_BARS, swingPivots } from './indicators'
import { KST_OFFSET, type Candle } from './market/types'

type Side = 'support' | 'resistance'
type Zone = { side: Side; low: number; high: number; touches: number; sweeps: number; confirmedAt: number }
type Sweep = { start: number; atr: number; reclaimedAt?: number }
type Candidate = Zone & { lastReaction: number; sweep?: Sweep }

const REACTION_GAP = 2 * SWING_CONFIRM_BARS + 1
const RECLAIM_BARS = 3

function recordReaction(zone: Candidate, index: number, time: number, sweep: boolean) {
  if (index - zone.lastReaction < REACTION_GAP) return
  zone.lastReaction = index
  zone.touches++
  if (sweep) zone.sweeps++
  if (zone.touches === 2) zone.confirmedAt = time
}

function trackSweep(zone: Candidate, bar: Candle, index: number, atr: number) {
  const direction = zone.side === 'support' ? 1 : -1
  const outer = direction === 1 ? zone.low : zone.high
  const inner = direction === 1 ? zone.high : zone.low
  const close = direction * (bar.close - outer)
  const extreme = direction * ((direction === 1 ? bar.low : bar.high) - outer)
  if (!zone.sweep && extreme < 0) zone.sweep = { start: index, atr }
  const sweep = zone.sweep
  if (!sweep) return true

  if (close < 0) {
    if (close <= -sweep.atr || index - sweep.start >= RECLAIM_BARS) return false
    sweep.reclaimedAt = undefined
    return true
  }
  sweep.reclaimedAt ??= index
  if (direction * (bar.close - inner) >= .5 * sweep.atr) {
    recordReaction(zone, sweep.start, bar.time, true)
    zone.sweep = undefined
  } else if (index - sweep.reclaimedAt >= RECLAIM_BARS) {
    zone.sweep = undefined
  }
  return true
}

export function priceZones(history: readonly Candle[]): Zone[] {
  const bars = history.slice(-240)
  const closed = bars.slice(0, -1)
  const latest = closed.at(-1)?.close
  if (!latest || closed.length < 20) return []

  const ranges = closed.map(({ high, low }, i) => {
    const previous = closed[i - 1]?.close ?? low
    return Math.max(high, previous) - Math.min(low, previous)
  })
  const atr = sma(ranges, 14)
  const pivots = swingPivots(bars, false)
  let nextPivot = 0
  let groups: Candidate[] = []
  for (let i = 19; i < closed.length; i++) {
    const bar = closed[i]
    groups = groups.filter(zone => trackSweep(zone, bar, i, atr[i - 1] ?? ranges[i]))

    // Confirm pivots in the order they became visible, so a broken group cannot collect later touches.
    while (pivots[nextPivot]?.index === i - SWING_CONFIRM_BARS) {
      const { index, side } = pivots[nextPivot++]
      const kind = side === 'low' ? 'support' : 'resistance'
      const price = bars[index][side]
      const group = groups.find(zone => zone.side === kind && price >= zone.low && price <= zone.high)
      if (group) {
        if (!group.sweep) recordReaction(group, index, bar.time, false)
      } else {
        const median = ranges.slice(i - 19, i + 1).sort((a, b) => a - b)[10]
        const padding = Math.max(price * .0025, Math.min(price * .012, median * .28))
        groups.push({ side: kind, low: price - padding, high: price + padding, touches: 1, sweeps: 0, confirmedAt: 0, lastReaction: index })
      }
    }
  }

  const zones = groups.filter(zone => zone.touches >= 2 && (!zone.sweep || zone.sweep.reclaimedAt !== undefined))
  const distance = (zone: Zone) => Math.abs((zone.low + zone.high) / 2 - latest)
  const closest = (side: Side) => zones.filter((zone) => zone.side === side)
    .sort((a, b) => distance(a) - distance(b) || b.touches - a.touches).slice(0, 2)
  return [...closest('support'), ...closest('resistance')]
}

export function priceZoneOverlay(chart: IChartApi, series: ISeriesApi<'Candlestick'>) {
  let zones: Zone[] = []
  const renderer: IPrimitivePaneRenderer = {
    draw(target) {
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize: { width, height } }) => {
        ctx.save()
        ctx.font = '11px system-ui, sans-serif'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        for (const zone of zones) {
          const left = chart.timeScale().timeToCoordinate((zone.confirmedAt + KST_OFFSET) as UTCTimestamp)
          const top = series.priceToCoordinate(zone.high)
          const bottom = series.priceToCoordinate(zone.low)
          if (left == null || top == null || bottom == null || left >= width || top >= height || bottom <= 0) continue
          const x = Math.max(0, left)
          const y = Math.max(0, top)
          const bandHeight = Math.min(height, bottom) - y
          const rgb = zone.side === 'support' ? '38,166,126' : '224,102,109'
          ctx.fillStyle = `rgba(${rgb},.12)`
          ctx.strokeStyle = `rgba(${rgb},.34)`
          ctx.fillRect(x, y, width - x, bandHeight)
          ctx.strokeRect(x + .5, y + .5, width - x - 1, Math.max(0, bandHeight - 1))
          if (bandHeight >= 14) {
            const label = `${zone.side === 'support' ? '매수 후보' : '매도 후보'} · ${zone.touches}회`
            const fullLabel = zone.sweeps ? `${label} · 복귀 ${zone.sweeps}회` : label
            const availableWidth = width - x - 18
            if (ctx.measureText(label).width <= availableWidth) {
              ctx.fillStyle = `rgba(${rgb},.95)`
              ctx.fillText(ctx.measureText(fullLabel).width <= availableWidth ? fullLabel : label, width - 9, y + bandHeight / 2)
            }
          }
        }
        ctx.restore()
      })
    },
  }
  const view: IPrimitivePaneView = { zOrder: () => 'bottom', renderer: () => renderer }
  const primitive: ISeriesPrimitive<Time> = { paneViews: () => [view] }
  series.attachPrimitive(primitive)
  return (bars: readonly Candle[]) => {
    zones = priceZones(bars)
    return zones.length
  }
}
