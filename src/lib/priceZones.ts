import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, Time, UTCTimestamp } from 'lightweight-charts'
import { SWING_CONFIRM_BARS, swingPivots } from './indicators'
import { KST_OFFSET, type Candle } from './market/types'

type Side = 'support' | 'resistance'
type Zone = { side: Side; low: number; high: number; touches: number; confirmedAt: number }

const REACTION_GAP = 2 * SWING_CONFIRM_BARS + 1

export function priceZones(history: readonly Candle[]): Zone[] {
  const bars = history.slice(-240)
  const closed = bars.slice(0, -1)
  const latest = closed.at(-1)?.close
  if (!latest || closed.length < 20) return []

  const ranges = closed.slice(-20).map(({ high, low }, i) => {
    const previous = closed[closed.length - 21 + i]?.close ?? low
    return Math.max(high, previous) - Math.min(low, previous)
  }).sort((a, b) => a - b)
  const padding = Math.max(latest * .0025, Math.min(latest * .012, ranges[10] * .28))
  const groups: { side: Side; min: number; max: number; indices: number[] }[] = []

  for (const { index, side } of swingPivots(bars, false)) {
    const kind = side === 'low' ? 'support' : 'resistance'
    const price = bars[index][side]
    const group = groups.find((g) => g.side === kind && Math.max(g.max, price) - Math.min(g.min, price) <= 2 * padding)
    if (!group) {
      groups.push({ side: kind, min: price, max: price, indices: [index] })
    } else if (index - group.indices.at(-1)! >= REACTION_GAP) {
      group.min = Math.min(group.min, price)
      group.max = Math.max(group.max, price)
      group.indices.push(index)
    }
  }

  const zones: Zone[] = []
  for (const { side, min, max, indices } of groups) {
    if (indices.length < 2) continue
    const center = (min + max) / 2
    const halfWidth = Math.max(padding, (max - min) / 2 + padding * .25)
    const low = center - halfWidth
    const high = center + halfWidth
    const through = (price: number) => side === 'support' ? price < low : price > high
    if (through(latest)) continue

    // The first completed reaction confirms nothing by itself. A two-close break invalidates the confirmed band.
    const afterTouch = closed.slice(indices.at(-1)! + 1)
    if (afterTouch.some(({ close }, i) => i > 0 && through(close) && through(afterTouch[i - 1].close))) continue
    zones.push({ side, low, high, touches: indices.length, confirmedAt: bars[indices[1] + SWING_CONFIRM_BARS].time })
  }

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
          if (width - x >= 110 && bandHeight >= 14) {
            ctx.fillStyle = `rgba(${rgb},.95)`
            ctx.fillText(`${zone.side === 'support' ? '매수 후보' : '매도 후보'} · ${zone.touches}회`, width - 9, y + bandHeight / 2)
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
