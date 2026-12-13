import type { IChartApi, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, Time, UTCTimestamp } from 'lightweight-charts'
import { sma, SWING_CONFIRM_BARS, swingPivots } from './indicators'
import { KST_OFFSET, type Candle } from './market/types'

type Side = 'support' | 'resistance'
type ZoneStatus = 'waiting' | 'contact' | 'breach' | 'reclaiming' | 'reclaimed'
export type Zone = { side: Side; low: number; high: number; touches: number; sweeps: number; confirmedAt: number; status: ZoneStatus; invalidation: number }
type Sweep = { start: number; atr: number; reclaimedAt?: number }
type Candidate = Omit<Zone, 'status' | 'invalidation'> & { lastReaction: number; sweep?: Sweep; recoveredAt?: number }

export const ZONE_STATUS: Record<ZoneStatus, string> = {
  waiting: '접촉 대기', contact: '접촉', breach: '이탈 중', reclaiming: '복귀 확인 중', reclaimed: '복귀 확인',
}

export const zoneKey = (z: Zone) => `${z.side}:${z.confirmedAt}:${z.low}`
export const overlappingZone = (zone: Zone, higher: readonly Zone[]) =>
  higher.some(h => h.side === zone.side && h.status !== 'breach' && h.low <= zone.high && h.high >= zone.low)

export function zoneDistances(zone: Zone, entry: number, zones: readonly Zone[]) {
  const direction = zone.side === 'support' ? 1 : -1
  const risk = direction * (entry - zone.invalidation)
  const opposing = zones.filter(z => z.side !== zone.side && z.status !== 'breach')
    .map(z => direction === 1 ? z.low : z.high)
    .filter(price => direction * (price - entry) > 0)
    .sort((a, b) => direction * (a - b))[0]
  const room = opposing === undefined ? undefined : direction * (opposing - entry)
  return { risk: risk > 0 ? risk : undefined, opposing, room, ratio: room !== undefined && risk > 0 ? room / risk : undefined }
}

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
    zone.recoveredAt = index
    recordReaction(zone, sweep.start, bar.time, true)
    zone.sweep = undefined
  } else if (index - sweep.reclaimedAt >= RECLAIM_BARS) {
    zone.sweep = undefined
  }
  return true
}

export function priceZones(history: readonly Candle[], { showPending = false, limit = 2 } = {}): Zone[] {
  const bars = history.slice(-240)
  const closed = bars.slice(0, -1)
  const last = closed.at(-1)
  const latest = last?.close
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

  const zones: Zone[] = []
  for (const { lastReaction: _lastReaction, sweep, recoveredAt, ...zone } of groups) {
    if (zone.touches < 2 || (!showPending && sweep && sweep.reclaimedAt === undefined)) continue
    let status: ZoneStatus = 'waiting'
    if (sweep) status = sweep.reclaimedAt === undefined ? 'breach' : 'reclaiming'
    else if (recoveredAt !== undefined && closed.length - 1 - recoveredAt <= RECLAIM_BARS) status = 'reclaimed'
    else if (last.low <= zone.high && last.high >= zone.low) status = 'contact'
    const depth = sweep?.atr ?? atr.at(-1) ?? 0
    const invalidation = zone.side === 'support' ? Math.max(0, zone.low - depth) : zone.high + depth
    zones.push({ ...zone, status, invalidation })
  }
  const distance = (zone: Zone) => Math.abs((zone.low + zone.high) / 2 - latest)
  const closest = (side: Side) => zones.filter((zone) => zone.side === side)
    .sort((a, b) => distance(a) - distance(b) || b.touches - a.touches).slice(0, limit)
  return [...closest('support'), ...closest('resistance')]
}

export function priceZoneOverlay(chart: IChartApi, series: ISeriesApi<'Candlestick'>) {
  let zones: Zone[] = []
  let higher: readonly Zone[] = []
  let higherLabel = ''
  let newspaper = false
  let shown: Record<Side, boolean> = { support: true, resistance: true }
  let redraw: (() => void) | undefined
  const renderer: IPrimitivePaneRenderer = {
    draw(target) {
      if (!shown.support && !shown.resistance) return
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize: { width, height } }) => {
        ctx.save()
        ctx.font = `${newspaper ? '600 ' : ''}11px system-ui, sans-serif`
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        for (const zone of zones) {
          if (!shown[zone.side]) continue
          const left = chart.timeScale().timeToCoordinate((zone.confirmedAt + KST_OFFSET) as UTCTimestamp)
          const top = series.priceToCoordinate(zone.high)
          const bottom = series.priceToCoordinate(zone.low)
          if (left == null || top == null || bottom == null || left >= width || top >= height || bottom <= 0) continue
          const x = Math.max(0, left)
          const y = Math.max(0, top)
          const bandHeight = Math.min(height, bottom) - y
          const support = zone.side === 'support'
          const rgb = newspaper ? (support ? '20,114,82' : '168,53,58') : (support ? '38,166,126' : '224,102,109')
          const overlap = overlappingZone(zone, higher)
          const breach = zone.status === 'breach'
          const fillOpacity = newspaper ? (breach ? .13 : .24) : (breach ? .05 : .12)
          const edgeOpacity = newspaper ? (overlap ? .92 : .70) : (overlap ? .65 : .34)
          ctx.setLineDash(breach ? [4, 3] : [])
          ctx.fillStyle = `rgba(${rgb},${fillOpacity})`
          ctx.strokeStyle = `rgba(${rgb},${edgeOpacity})`
          ctx.fillRect(x, y, width - x, bandHeight)
          ctx.strokeRect(x + .5, y + .5, width - x - 1, Math.max(0, bandHeight - 1))
          if (bandHeight >= 14) {
            const label = `${zone.side === 'support' ? '매수 후보' : '매도 후보'} · ${zone.touches}회`
            const detail = [zone.status !== 'waiting' && ZONE_STATUS[zone.status], overlap && `${higherLabel} 겹침`].filter(Boolean).join(' · ')
            const fullLabel = detail ? `${label} · ${detail}` : label
            const availableWidth = width - x - 18
            if (ctx.measureText(label).width <= availableWidth) {
              ctx.fillStyle = newspaper ? (support ? '#104936' : '#77252b') : `rgba(${rgb},.95)`
              ctx.fillText(ctx.measureText(fullLabel).width <= availableWidth ? fullLabel : label, width - 9, y + bandHeight / 2)
            }
          }
        }
        ctx.restore()
      })
    },
  }
  const view: IPrimitivePaneView = { zOrder: () => 'bottom', renderer: () => renderer }
  const primitive: ISeriesPrimitive<Time> = {
    attached: ({ requestUpdate }) => { redraw = requestUpdate },
    detached: () => { redraw = undefined },
    paneViews: () => [view],
  }
  series.attachPrimitive(primitive)
  return {
    setNewspaper(enabled: boolean) {
      newspaper = enabled
      redraw?.()
    },
    setVisible(support: boolean, resistance: boolean) {
      shown = { support, resistance }
      redraw?.()
    },
    update(visible: Zone[], parent: readonly Zone[], parentLabel: string) {
      zones = visible
      higher = parent
      higherLabel = parentLabel
      redraw?.()
    },
    pick(x: number, y: number) {
      const price = series.coordinateToPrice(y)
      if (price === null) return
      const zone = zones.find(z => {
        if (!shown[z.side]) return false
        const start = chart.timeScale().timeToCoordinate((z.confirmedAt + KST_OFFSET) as UTCTimestamp)
        return start !== null && x >= start && price >= z.low && price <= z.high
      })
      if (zone) return { key: zoneKey(zone), price, side: zone.side }
    },
  }
}
