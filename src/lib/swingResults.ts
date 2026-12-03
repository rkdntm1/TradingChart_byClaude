import { SWING_CONFIRM_BARS, swingPivots } from './indicators'
import type { Candle } from './market/types'

export function swingResults(bars: readonly Candle[]) {
  return [false, true].flatMap((filtered) => {
    const pivots = swingPivots(bars, filtered)
    return (['high', 'low'] as const).flatMap((side) =>
      [5, 10, 20].map((horizon) => {
        const returns: number[] = []
        let signals = 0
        for (const pivot of pivots) {
          if (pivot.side !== side) continue
          signals++
          const entry = pivot.index + SWING_CONFIRM_BARS + 1
          const exit = entry + horizon - 1
          if (exit >= bars.length - 1 || bars[entry].open <= 0) continue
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
