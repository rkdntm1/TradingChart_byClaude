// Bithumb public API v1 — KRW markets. No API key needed.
// Docs: https://apidocs.bithumb.com
//
// Bithumb's v1 API mirrors Upbit's shapes. Its native candles are
// aligned to KST, the `to` parameter is KST "yyyy-MM-dd HH:mm:ss", there are
// ~490 KRW markets (ticker requests are chunked), errors can arrive as HTTP 200
// with an `{ error }` body (see getJson), and untraded coins have null prices.
// (We moved here from Upbit, which limits browser requests to 1 per 10 seconds.)

import { subscribeDailyChanges } from './dailyChange'
import { getJson, openSocket } from './net'
import { bucketStart, INTERVAL_SEC, isValidTicker, KST_OFFSET, type Candle, type DataSource, type Interval, type Market, type Ticker } from './types'

const REST = 'https://api.bithumb.com/v1'
const WS = 'wss://ws-api.bithumb.com/websocket/v1'
/** Max market codes per /ticker request — longer URLs fail with 414. */
const TICKER_CHUNK = 100

const CANDLE_PATH: Record<Exclude<Interval, '1D'>, string> = {
  '1m': 'candles/minutes/1',
  '3m': 'candles/minutes/3',
  '5m': 'candles/minutes/5',
  '15m': 'candles/minutes/15',
  '30m': 'candles/minutes/30',
  '1h': 'candles/minutes/60',
  '4h': 'candles/minutes/240',
  '1W': 'candles/weeks',
  '1M': 'candles/months',
}

interface RawMarket {
  market: string
  korean_name: string
  english_name: string
}

interface RawCandle {
  candle_date_time_utc: string
  opening_price: number
  high_price: number
  low_price: number
  trade_price: number
  candle_acc_trade_volume: number
}

type RawTicker = Ticker & { market?: string }

const toTicker = (t: RawTicker): Ticker => ({
  code: t.code ?? t.market!,
  trade_price: t.trade_price,
  signed_change_rate: null,
  signed_change_price: null,
  change: 'EVEN',
  acc_trade_price_24h: t.acc_trade_price_24h,
  high_price: t.high_price,
  low_price: t.low_price,
})

function candleParams(market: string, count: number, toUtcSec?: number) {
  const params = new URLSearchParams({ market, count: String(count) })
  // The API reads `to` as a Korean wall-clock time and excludes that instant.
  if (toUtcSec !== undefined) params.set('to', new Date((toUtcSec + KST_OFFSET) * 1000).toISOString().slice(0, 19).replace('T', ' '))
  return params
}

const openTime = (candle: RawCandle) => Math.floor(Date.parse(candle.candle_date_time_utc + 'Z') / 1000)

async function fetchCandles(market: string, interval: Exclude<Interval, '1D'>, toUtcSec?: number, count = 200) {
  const params = candleParams(market, count, toUtcSec)
  const raw = await getJson<RawCandle[]>(`${REST}/${CANDLE_PATH[interval]}?${params}`)
  return raw.map((bar): Candle => ({
    time: openTime(bar),
    open: bar.opening_price,
    high: bar.high_price,
    low: bar.low_price,
    close: bar.trade_price,
    volume: bar.candle_acc_trade_volume,
  })).reverse()
}

async function previousClose(market: string, day: number) {
  const [bar] = await getJson<RawCandle[]>(`${REST}/${CANDLE_PATH['1h']}?${candleParams(market, 1, day)}`, 2)
  if (!bar) return null
  if (!(openTime(bar) < day && Number.isFinite(bar.trade_price) && bar.trade_price > 0)) {
    throw new Error('Invalid Bithumb previous close')
  }
  return bar.trade_price
}

const DAY = INTERVAL_SEC['1D']
// Eight days of hours fit in a single capped request, even for continuously traded coins.
const WINDOW = 8 * DAY

async function fetchDailyCandles(market: string, toUtcSec?: number): Promise<Candle[]> {
  const end = bucketStart(toUtcSec === undefined ? Date.now() : toUtcSec * 1000 - 1, '1D') + DAY
  const days: Candle[] = []
  const windowEnds = Array.from({ length: 25 }, (_, index) => end - (24 - index) * WINDOW)
  const appendHours = (hours: Candle[], from: number, before: number) => {
    for (const hour of hours) {
      if (hour.time < from || hour.time >= before) continue
      const time = bucketStart(hour.time * 1000, '1D')
      const day = days.at(-1)
      if (!day || day.time !== time) {
        days.push({ ...hour, time })
        continue
      }
      day.high = Math.max(day.high, hour.high)
      day.low = Math.min(day.low, hour.low)
      day.close = hour.close
      day.volume += hour.volume
    }
  }
  const historicalEnds = toUtcSec === undefined ? windowEnds.slice(0, -1) : windowEnds
  for (let i = 0; i < historicalEnds.length; i += 4) {
    const ends = historicalEnds.slice(i, i + 4)
    const pages = await Promise.all(ends.map((until) => fetchCandles(market, '1h', until, 192)))
    pages.forEach((hours, index) => appendHours(hours, ends[index] - WINDOW, ends[index]))
  }
  // Take the live snapshot after the historical pages to keep the latest candle current.
  if (toUtcSec === undefined) appendHours(await fetchCandles(market, '1h'), end - WINDOW, Infinity)
  return days.filter((bar) => toUtcSec === undefined || bar.time < toUtcSec).slice(-200)
}

export const bithumb: DataSource = {
  id: 'bithumb',
  quote: 'KRW',
  label: '원화 · 빗썸',
  candleTzOffset: (interval) => interval === '1D' ? 0 : KST_OFFSET,

  async fetchMarkets(): Promise<Market[]> {
    const all = await getJson<RawMarket[]>(`${REST}/market/all?is_details=false`)
    return all
      .filter((m) => m.market.startsWith('KRW-'))
      .map((m) => ({
        market: m.market,
        source: 'bithumb',
        base: m.market.slice(4),
        quote: 'KRW',
        korean_name: m.korean_name,
        english_name: m.english_name,
      }))
  },

  async fetchTickers(markets) {
    const codes = markets.map((m) => m.market)
    const out: Ticker[] = []
    // Sequential chunks: keeps URLs short and request bursts small.
    for (let i = 0; i < codes.length; i += TICKER_CHUNK) {
      const chunk = codes.slice(i, i + TICKER_CHUNK)
      const raw = await getJson<RawTicker[]>(`${REST}/ticker?markets=${chunk.join(',')}`)
      out.push(...raw.map(toTicker).filter(isValidTicker))
    }
    return out
  },

  subscribeTickers(markets, onTicker, initial) {
    const codes = markets.map((m) => m.market)
    return subscribeDailyChanges('bithumb', markets, initial, onTicker, previousClose, (publish) =>
      openSocket(
        WS,
        (ws) => ws.send(JSON.stringify([{ ticket: crypto.randomUUID() }, { type: 'ticker', codes }, { format: 'DEFAULT' }])),
        (msg) => {
          const t = toTicker(msg as RawTicker)
          if (isValidTicker(t)) publish(t)
        },
      ),
    )
  },

  fetchCandles(market, interval, toUtcSec) {
    return interval === '1D' ? fetchDailyCandles(market, toUtcSec) : fetchCandles(market, interval, toUtcSec)
  },

  subscribeTrades(market, onTrade) {
    return openSocket(
      WS,
      (ws) =>
        ws.send(JSON.stringify([{ ticket: crypto.randomUUID() }, { type: 'trade', codes: [market] }, { format: 'DEFAULT' }])),
      (msg) => {
        const t = msg as { code: string; trade_price: number; trade_volume: number; trade_timestamp: number }
        if (t.code === market) onTrade(t)
      },
    )
  },
}
