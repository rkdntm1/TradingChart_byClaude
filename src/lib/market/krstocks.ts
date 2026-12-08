import { getJson, poll } from './net'
import { fetchKrDaily } from './krDaily'
import { KST_OFFSET, type Candle, type DataSource, type Market, type Ticker } from './types'

const proxy = import.meta.env.VITE_KOSCOM_PROXY?.replace(/\/+$/, '')
const key = 'chartview:koscom-markets'
const codePattern = /^KR-(KOSPI|KOSDAQ)-(\d[A-Z0-9]{5})$/
const watched = new Map<string, Market>()
const periods = { '1D': 'D', '1W': 'W', '1M': 'M' } as const
export const koscomEnabled = Boolean(proxy)
export const isKrStock = (code: string) => codePattern.test(code)
export const isKrInterval = (interval: string): interval is keyof typeof periods =>
  interval === '1D' || (koscomEnabled && Object.hasOwn(periods, interval))

function paramsOf(code: string) {
  const match = codePattern.exec(code)
  if (!proxy || !match) throw new Error('Invalid Koscom market')
  return new URLSearchParams({ market: match[1].toLowerCase(), code: match[2] })
}

function stock(code: string, name: string): Market | null {
  const match = codePattern.exec(code)
  return match ? {
    market: code, base: match[2], korean_name: name, english_name: name, source: 'kr', quote: 'KRW', priceDecimals: 0,
  } : null
}

export function addKrStock(code: string, name: string, market: string) {
  const item = stock(`KR-${market}-${code}`, name)
  if (!item) return null
  if (!watched.has(item.market) && watched.size >= 20) return null
  watched.set(item.market, item)
  saveStocks()
  return item
}

export function removeKrStock(code: string) {
  if (watched.delete(code)) saveStocks()
}

function saveStocks() {
  try {
    localStorage.setItem(key, JSON.stringify([...watched.values()].map((m) => [m.market, m.korean_name])))
  } catch { /* storage may be unavailable */ }
}

interface Snapshot {
  price: number
  changePrice: number | null
  changeRate: number | null
  high: number | null
  low: number | null
  tradeValue: number | null
  timestamp?: number
}

async function snapshot(market: Market): Promise<Snapshot> {
  if (proxy) return getJson<Snapshot>(`${proxy}/kr/quote?${paramsOf(market.market)}`, 2)
  const bars = await fetchKrDaily(market.base)
  const latest = bars.at(-1)
  if (!latest) throw new Error('Korean daily history is empty')
  const previous = bars.at(-2)?.close
  return {
    price: latest.close, changePrice: previous === undefined ? null : latest.close - previous,
    changeRate: previous === undefined ? null : (latest.close - previous) / previous,
    high: latest.high, low: latest.low, tradeValue: null, timestamp: latest.time * 1000,
  }
}

async function fetchQuotes(markets: Market[]): Promise<Ticker[]> {
  const tickers: Ticker[] = []
  for (let i = 0; i < markets.length; i += 4) {
    const results = await Promise.allSettled(markets.slice(i, i + 4).map(async (market) => {
      const quote = await snapshot(market)
      if (!Number.isFinite(quote.price) || quote.price <= 0) throw new Error('Invalid stock price')
      return {
        code: market.market, trade_price: quote.price, signed_change_price: quote.changePrice,
        signed_change_rate: quote.changeRate, timestamp: quote.timestamp,
        change: (quote.changePrice ?? 0) > 0 ? 'RISE' : (quote.changePrice ?? 0) < 0 ? 'FALL' : 'EVEN',
        high_price: quote.high ?? NaN, low_price: quote.low ?? NaN, acc_trade_price_24h: quote.tradeValue ?? NaN,
      } satisfies Ticker
    }))
    for (const result of results) if (result.status === 'fulfilled') tickers.push(result.value)
  }
  return tickers
}

async function fetchBars(market: string, interval: keyof typeof periods, before?: number) {
  const params = paramsOf(market)
  params.set('period', periods[interval])
  if (before !== undefined) params.set('before', String(before))
  const { bars } = await getJson<{ bars: Candle[] }>(`${proxy}/kr/bars?${params}`, 2)
  return bars
}

export const krStocks: DataSource = {
  id: 'kr', quote: 'KRW', label: '한국주식', candleTzOffset: () => KST_OFFSET,
  async fetchMarkets() {
    try {
      const entries: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (Array.isArray(entries)) {
        for (const entry of entries.slice(0, 20)) {
          if (!Array.isArray(entry) || typeof entry[0] !== 'string' || typeof entry[1] !== 'string') continue
          const item = stock(entry[0], entry[1])
          if (item && !watched.has(item.market) && watched.size < 20) watched.set(item.market, item)
        }
      }
    } catch { /* storage may be unavailable */ }
    return [...watched.values()]
  },
  fetchTickers: fetchQuotes,
  subscribeTickers(_markets, onTicker) {
    return poll(async () => {
      for (const ticker of await fetchQuotes([...watched.values()])) onTicker(ticker)
    }, proxy ? 15_000 : 5 * 60_000)
  },
  async fetchCandles(market, interval, before) {
    if (!isKrInterval(interval)) return []
    if (!proxy) {
      const code = codePattern.exec(market)?.[2]
      if (!code) throw new Error('Invalid Korean market')
      const history = await fetchKrDaily(code)
      return (before === undefined ? history : history.filter((bar) => bar.time < before)).slice(-200)
    }
    const bars = await fetchBars(market, interval, before)
    const older = bars.length === 100 ? await fetchBars(market, interval, bars[0].time) : []
    return [...older, ...bars]
  },
}
