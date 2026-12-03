import { SWING_CONFIRM_BARS, swingPivots } from './indicators'
import { KST_OFFSET, type Candle } from './market/types'

export const swingDate = (time: number) => new Date((time + KST_OFFSET) * 1000).toISOString().slice(0, 10)

export function swingResults(bars: readonly Candle[], from: string, through: string) {
  const dates = bars.map((bar) => swingDate(bar.time))
  return [false, true].flatMap((filtered) => {
    const pivots = swingPivots(bars, filtered)
    return (['high', 'low'] as const).flatMap((side) =>
      [5, 10, 20].map((horizon) => {
        const returns: number[] = []
        let signals = 0
        for (const pivot of pivots) {
          if (pivot.side !== side) continue
          const entry = pivot.index + SWING_CONFIRM_BARS + 1
          if (dates[entry] < from || dates[entry] > through) continue
          signals++
          const exit = entry + horizon - 1
          if (exit >= bars.length - 1 || dates[exit] > through || bars[entry].open <= 0) continue
          const change = (bars[exit].close / bars[entry].open - 1) * 100
          if (Number.isFinite(change)) returns.push(change)
        }
        returns.sort((a, b) => a - b)
        const count = returns.length
        const mid = Math.floor(count / 2)
        const median = count === 0 ? null : count % 2 ? returns[mid] : (returns[mid - 1] + returns[mid]) / 2
        const matches = returns.filter((value) => side === 'low' ? value > 0 : value < 0).length
        return { filtered, side, horizon, signals, count, median, matches }
      })
    )
  })
}
