import { bucketStart, INTERVAL_SEC, type Market, type SourceId, type Ticker } from './types'

const BATCH_SIZE = 8
const RETRY_MS = 60_000
const tradingDay = () => bucketStart(Date.now(), '1D')

export function subscribeDailyChanges(
  source: SourceId,
  markets: Market[],
  initial: Ticker[],
  onTicker: (ticker: Ticker) => void,
  previousClose: (code: string, day: number) => Promise<number | null>,
  connect: (publish: (ticker: Ticker) => void) => () => void,
) {
  const cacheKey = `chartview:${source}-previous-closes-utc`
  const latest = new Map(initial.map((ticker) => [ticker.code, ticker]))
  const symbols = markets.map((market) => market.market).sort((a, b) =>
    (latest.get(b)?.acc_trade_price_24h ?? 0) - (latest.get(a)?.acc_trade_price_24h ?? 0))
  let day = 0
  let closes = new Map<string, number | null>()
  let stopped = false
  let timer: ReturnType<typeof setTimeout>

  function publish(ticker: Ticker, currentDay: number) {
    const close = day === currentDay ? closes.get(ticker.code) : undefined
    if (close == null) {
      onTicker(ticker)
      return
    }
    const diff = ticker.trade_price - close
    onTicker({
      ...ticker,
      signed_change_price: diff,
      signed_change_rate: diff / close,
      change: diff > 0 ? 'RISE' : diff < 0 ? 'FALL' : 'EVEN',
    })
  }

  async function refresh() {
    const currentDay = tradingDay()
    if (day !== currentDay) {
      day = currentDay
      closes = new Map()
      try {
        const cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null')
        if (cached?.day === day && cached.closes) {
          closes = new Map(Object.entries(cached.closes as Record<string, number | null>)
            .filter(([, price]) => price === null || (Number.isFinite(price) && price > 0)))
        }
      } catch { /* The cache is optional. */ }
    }
    for (const ticker of latest.values()) publish(ticker, currentDay)
    const missing = symbols.filter((symbol) => !closes.has(symbol))
    let updated = false
    for (let i = 0; i < missing.length && tradingDay() === currentDay && !stopped; i += BATCH_SIZE) {
      const batch = missing.slice(i, i + BATCH_SIZE)
      const [results] = await Promise.all([
        Promise.allSettled(batch.map((code) => previousClose(code, currentDay))),
        new Promise<void>((resolve) => setTimeout(resolve, 100)),
      ])
      if (stopped || tradingDay() !== currentDay) break
      results.forEach((result, index) => {
        if (result.status !== 'fulfilled') return
        const code = batch[index]
        closes.set(code, result.value)
        updated = true
        const ticker = latest.get(code)
        if (ticker) publish(ticker, currentDay)
      })
      if (results.every((result) => result.status === 'rejected')) break
    }
    if (stopped) return
    if (updated) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ day: currentDay, closes: Object.fromEntries(closes) }))
      } catch { /* Quota or storage permissions should not stop prices. */ }
    }
    const untilNextDay = Math.max(0, (currentDay + INTERVAL_SEC['1D']) * 1000 - Date.now())
    const needsRetry = missing.some((code) => !closes.has(code))
    timer = setTimeout(refresh, needsRetry ? Math.min(untilNextDay, RETRY_MS) : untilNextDay)
  }

  void refresh()
  const disconnect = connect((ticker) => {
    latest.set(ticker.code, ticker)
    publish(ticker, tradingDay())
  })
  return () => {
    stopped = true
    clearTimeout(timer)
    disconnect()
  }
}
