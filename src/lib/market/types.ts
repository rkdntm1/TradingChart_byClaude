// Exchange-neutral market data types. Every data source (Bithumb, Binance, …)
// converts its own API responses into these shapes, so the chart, indicators,
// drawings and alerts never need to know which exchange they are looking at.

export type SourceId = 'bithumb' | 'binance' | 'us'
export type Quote = 'KRW' | 'USDT' | 'USD'

/** Shift used to render chart times in KST (lightweight-charts works in UTC). */
export const KST_OFFSET = 9 * 3600

export type Interval = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1D' | '1W' | '1M'

export const INTERVALS: { id: Interval; label: string }[] = [
  { id: '1m', label: '1분' },
  { id: '3m', label: '3분' },
  { id: '5m', label: '5분' },
  { id: '15m', label: '15분' },
  { id: '30m', label: '30분' },
  { id: '1h', label: '1시간' },
  { id: '4h', label: '4시간' },
  { id: '1D', label: '일' },
  { id: '1W', label: '주' },
  { id: '1M', label: '월' },
]

export interface Market {
  /** Unique code across sources, e.g. KRW-BTC (Bithumb) or BTCUSDT (Binance). */
  market: string
  source: SourceId
  base: string // BTC
  quote: Quote // KRW | USDT
  korean_name: string
  english_name: string
  /** Decimal places for prices; undefined = derive from the price itself. */
  priceDecimals?: number
}

export interface Candle {
  time: number // UTC seconds of the bar start
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Ticker {
  code: string
  trade_price: number
  signed_change_rate: number | null // 0.0123 = +1.23%, null until the reference price is known
  signed_change_price: number | null
  change: 'RISE' | 'EVEN' | 'FALL'
  acc_trade_price_24h: number // in the quote currency
  high_price: number
  low_price: number
  /** Time of the last trade (ms), when the source reports it. */
  timestamp?: number
}

export interface Trade {
  code: string
  trade_price: number
  trade_volume: number
  trade_timestamp: number // ms
}

export interface DataSource {
  id: SourceId
  quote: Quote
  /** Tab label in the market list. */
  label: string
  /** Seconds east of UTC that this exchange aligns its candles to. */
  candleTzOffset: number
  fetchMarkets(): Promise<Market[]>
  fetchTickers(markets: Market[]): Promise<Ticker[]>
  subscribeTickers(markets: Market[], onTicker: (t: Ticker) => void, initial: Ticker[]): () => void
  /** Up to 200 candles ending before `toUtcSec` (exclusive), oldest first. */
  fetchCandles(market: string, interval: Interval, toUtcSec?: number): Promise<Candle[]>
  /** Live trades; the chart builds the current candle from them (coins). */
  subscribeTrades?(market: string, onTrade: (t: Trade) => void): () => void
  /** Live finished/partial bars, for sources that can't stream trades (US stocks). */
  subscribeBars?(market: string, interval: Interval, onBar: (c: Candle) => void): () => void
}

export const INTERVAL_SEC: Record<Exclude<Interval, '1M'>, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1D': 86400,
  '1W': 604800,
}

/**
 * Start (UTC seconds) of the bar containing `tsMs`, for an exchange that aligns
 * candles to UTC+`tzOffset` (Bithumb: KST, Binance: UTC). Weekly bars start Monday.
 */
export function bucketStart(tsMs: number, interval: Interval, tzOffset = 0): number {
  const s = Math.floor(tsMs / 1000) + tzOffset
  if (interval === '1M') {
    const date = new Date(s * 1000)
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000 - tzOffset
  }
  let start: number
  if (interval === '1D' || interval === '1W') {
    const day = s - (s % 86400)
    // 1970-01-01 was a Thursday.
    start = interval === '1D' ? day : day - ((Math.floor(day / 86400) + 3) % 7) * 86400
  } else {
    const len = INTERVAL_SEC[interval]
    start = s - (s % len)
  }
  return start - tzOffset
}

/** Shift a candle's opening timestamp without treating calendar months as 30 days. */
export function shiftBucket(time: number, interval: Interval, count: number, tzOffset = 0): number {
  if (interval !== '1M') return time + count * INTERVAL_SEC[interval]
  const date = new Date((time + tzOffset) * 1000)
  date.setUTCMonth(date.getUTCMonth() + count, 1)
  return date.getTime() / 1000 - tzOffset
}

/** Newly listed coins with no trades yet can report a null price. */
export const isValidTicker = (t: Ticker) => Number.isFinite(t?.trade_price)
