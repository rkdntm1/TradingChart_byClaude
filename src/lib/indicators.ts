// Technical indicators. Each returns an array aligned with the input
// (null where there is not enough history yet).

export type Series = (number | null)[]

type PriceBar = { high: number; low: number; close: number; volume: number }

const RSI_DIVERGENCE_CONFIRM_BARS = 3
const RSI_DIVERGENCE_LOOKBACK = 5

export function rsiDivergences(
  bars: readonly Omit<PriceBar, 'volume'>[], momentum: Series,
  closedCount: number,
) {
  const signals: { from: number; to: number; confirmedAt: number; direction: 'bullish' | 'bearish' }[] = []
  const end = Math.min(closedCount, bars.length, momentum.length)
  const atr: Series = []
  let averageRange = 0
  for (let i = 0; i < end; i++) {
    const bar = bars[i]
    const previousClose = bars[i - 1]?.close ?? bar.close
    const range = Math.max(bar.high, previousClose) - Math.min(bar.low, previousClose)
    averageRange = i < 14 ? averageRange + range / 14 : (averageRange * 13 + range) / 14
    atr.push(i >= 13 ? averageRange : null)
  }
  for (const side of ['low', 'high'] as const) {
    const bullish = side === 'low'
    const orientation = bullish ? 1 : -1
    const previous: { index: number; priceIndex: number; price: number; rsi: number }[] = []
    for (let i = RSI_DIVERGENCE_LOOKBACK; i + RSI_DIVERGENCE_CONFIRM_BARS < end; i++) {
      const value = momentum[i]
      if (value === null) continue
      const pivot = momentum.slice(i - RSI_DIVERGENCE_LOOKBACK, i + RSI_DIVERGENCE_CONFIRM_BARS + 1)
        .every((neighbor, j) => j === RSI_DIVERGENCE_LOOKBACK ||
          (neighbor !== null && (neighbor - value) * orientation > 0))
      if (!pivot) continue
      let priceIndex = i
      for (let j = Math.max(0, i - 2); j < Math.min(end, i + 3); j++) {
        const difference = (bars[j][side] - bars[priceIndex][side]) * orientation
        if (difference < 0 || (difference === 0 && Math.abs(j - i) < Math.abs(priceIndex - i))) priceIndex = j
      }
      const price = bars[priceIndex][side]
      const pivotAtr = atr[i]
      for (const candidate of previous) {
        const distance = i - candidate.index
        if (distance < 5 || distance > 60 || pivotAtr === null || pivotAtr <= 0) continue
        if (bullish ? candidate.rsi > 40 : candidate.rsi < 60) continue
        if ((value - candidate.rsi) * orientation < 2 ||
            (candidate.price - price) * orientation < pivotAtr * .3) continue
        const rsiClear = momentum.slice(candidate.index + 1, i).every((middle, offset) => {
          const rsiLine = candidate.rsi + (value - candidate.rsi) * (offset + 1) / distance
          return middle !== null && (middle - rsiLine) * orientation >= 0
        })
        if (!rsiClear) continue
        const priceDistance = priceIndex - candidate.priceIndex
        const priceClear = bars.slice(candidate.priceIndex + 1, priceIndex).every((bar, offset) => {
          const priceLine = candidate.price + (price - candidate.price) * (offset + 1) / priceDistance
          return (bar.close - priceLine) * orientation >= -pivotAtr * .2
        })
        if (!priceClear) continue
        signals.push({ from: candidate.index, to: i, confirmedAt: i + RSI_DIVERGENCE_CONFIRM_BARS,
          direction: bullish ? 'bullish' : 'bearish' })
        break
      }
      previous.unshift({ index: i, priceIndex, price, rsi: value })
      if (previous.length > 3) previous.pop()
    }
  }
  return signals
}

/** Require a clear local extreme, a two-sided move, and a confirming close. */
export const SWING_CONFIRM_BARS = 5

export function swingPivots(bars: readonly PriceBar[], useFilters = true) {
  const window = SWING_CONFIRM_BARS
  const ranges = bars.map((bar, i) => {
    const previous = bars[i - 1]?.close ?? bar.close
    return Math.max(bar.high, previous) - Math.min(bar.low, previous)
  })
  const averageRanges = sma(ranges, 14)
  const momentum = rsi(bars.map((bar) => bar.close), 14)
  const averageVolumes = sma(bars.map((bar) => bar.volume), 20)
  const pivots: { index: number; side: 'high' | 'low' }[] = []
  // The newest candle may still be forming.
  for (let i = 20; i + window < bars.length - 1; i++) {
    const pivot = bars[i]
    const averageRange = averageRanges[i]
    const averageVolume = averageVolumes[i - 1]
    const pivotRsi = momentum[i]
    const confirmingRsi = momentum[i + window]
    if (averageRange === null || averageRange <= 0) continue
    const peakVolume = Math.max(pivot.volume, bars[i + 1].volume, bars[i + 2].volume)
    if (useFilters && (averageVolume === null || averageVolume <= 0 || peakVolume < 1.25 * averageVolume)) continue
    const threshold = 1.5 * averageRange
    const confirmingClose = bars[i + window].close
    const sides = [bars.slice(i - window, i), bars.slice(i + 1, i + window + 1)]
    if ((!useFilters || (pivotRsi !== null && confirmingRsi !== null && pivotRsi >= 60 && pivotRsi - confirmingRsi >= 5)) &&
      pivot.high - confirmingClose >= averageRange &&
      sides.every((side) => side.every((bar) => bar.high < pivot.high) &&
      side.some((bar) => pivot.high - bar.low >= threshold))) {
      pivots.push({ index: i, side: 'high' })
    }
    if ((!useFilters || (pivotRsi !== null && confirmingRsi !== null && pivotRsi <= 40 && confirmingRsi - pivotRsi >= 5)) &&
      confirmingClose - pivot.low >= averageRange &&
      sides.every((side) => side.every((bar) => bar.low > pivot.low) &&
      side.some((bar) => bar.high - pivot.low >= threshold))) {
      pivots.push({ index: i, side: 'low' })
    }
  }
  return pivots
}

export function sma(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null)
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= period) sum -= values[i - period]
    if (i >= period - 1) out[i] = sum / period
  }
  return out
}

export function ema(values: number[], period: number): Series {
  const out: Series = new Array(values.length).fill(null)
  if (values.length < period) return out
  const k = 2 / (period + 1)
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period
  out[period - 1] = prev
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k)
    out[i] = prev
  }
  return out
}

export function bollinger(values: number[], period = 20, mult = 2) {
  const mid = sma(values, period)
  const upper: Series = new Array(values.length).fill(null)
  const lower: Series = new Array(values.length).fill(null)
  for (let i = period - 1; i < values.length; i++) {
    const m = mid[i]!
    let v = 0
    for (let j = i - period + 1; j <= i; j++) v += (values[j] - m) ** 2
    const sd = Math.sqrt(v / period)
    upper[i] = m + mult * sd
    lower[i] = m - mult * sd
  }
  return { upper, mid, lower }
}

/** Wilder's RSI. */
export function rsi(values: number[], period = 14): Series {
  const out: Series = new Array(values.length).fill(null)
  if (values.length <= period) return out
  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1]
    if (d >= 0) gain += d
    else loss -= d
  }
  gain /= period
  loss /= period
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss)
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1]
    gain = (gain * (period - 1) + Math.max(d, 0)) / period
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss)
  }
  return out
}

export function macd(values: number[], fast = 12, slow = 26, signal = 9) {
  const f = ema(values, fast)
  const s = ema(values, slow)
  const line: Series = values.map((_, i) => (f[i] !== null && s[i] !== null ? f[i]! - s[i]! : null))
  const start = line.findIndex((v) => v !== null)
  const sig: Series = new Array(values.length).fill(null)
  if (start >= 0) {
    const e = ema(line.slice(start) as number[], signal)
    e.forEach((v, i) => (sig[start + i] = v))
  }
  const hist: Series = line.map((v, i) => (v !== null && sig[i] !== null ? v - sig[i]! : null))
  return { line, signal: sig, hist }
}
