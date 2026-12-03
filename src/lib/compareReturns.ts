import { KST_OFFSET, type Candle } from './market/types'

export function compareReturns(left: readonly Candle[], right: readonly Candle[]) {
  const day = (time: number) => Math.floor((time + KST_OFFSET) / 86400) * 86400
  const closed = (bars: readonly Candle[]) => new Map(bars.slice(0, -1)
    .filter((bar) => Number.isFinite(bar.close) && bar.close > 0)
    .map((bar) => [day(bar.time), bar.close]))
  const first = closed(left)
  const second = closed(right)
  const common = [...first.keys()].filter((date) => second.has(date)).sort((a, b) => a - b)
  return common.map((date) => ({
    date,
    left: (first.get(date)! / first.get(common[0])! - 1) * 100,
    right: (second.get(date)! / second.get(common[0])! - 1) * 100,
  }))
}
