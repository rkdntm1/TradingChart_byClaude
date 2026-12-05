// Binance spot — USDT markets, via Binance's public market-data-only hosts
// (data-api.binance.vision / data-stream.binance.vision). No API key needed,
// and browser requests work directly (CORS allowed).
// Docs: https://developers.binance.com/docs/binance-spot-api-docs

import { getJson, openSocket } from './net'
import { bucketStart, INTERVAL_SEC, isValidTicker, KST_OFFSET, type Candle, type DataSource, type Interval, type Market, type Ticker } from './types'

const REST = 'https://data-api.binance.vision/api/v3'
const WS = 'wss://data-stream.binance.vision/ws'
const CLOSE_CACHE = 'chartview:binance-previous-closes'
const CLOSE_BATCH = 8
const kstDay = () => bucketStart(Date.now(), '1D', KST_OFFSET)

const KLINE_INTERVAL: Record<Interval, string> = {
  '1m': '1m',
  '3m': '3m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1h': '1h',
  '4h': '4h',
  '1D': '1d',
  '1W': '1w',
  '1M': '1M',
}

interface RawSymbol {
  symbol: string
  status: string
  baseAsset: string
  quoteAsset: string
  isSpotTradingAllowed: boolean
  filters: { filterType: string; tickSize?: string }[]
}

/** "0.01000000" → 2 decimals. */
function decimalsOf(tickSize?: string): number | undefined {
  if (!tickSize) return undefined
  const trimmed = tickSize.replace(/0+$/, '')
  const dot = trimmed.indexOf('.')
  return dot < 0 ? 0 : trimmed.length - dot - 1
}

interface MiniTicker {
  symbol: string
  highPrice: string
  lowPrice: string
  lastPrice: string
  quoteVolume: string
}

interface StreamMiniTicker {
  s: string // symbol
  c: string // close (last price)
  h: string
  l: string
  q: string // quote volume
}

function makeTicker(code: string, last: number, high: number, low: number, quoteVol: number): Ticker {
  return {
    code,
    trade_price: last,
    signed_change_price: null,
    signed_change_rate: null,
    change: 'EVEN',
    acc_trade_price_24h: quoteVol,
    high_price: high,
    low_price: low,
  }
}

function readCloses(day: number): Map<string, number | null> {
  try {
    const cached = JSON.parse(localStorage.getItem(CLOSE_CACHE) ?? 'null')
    if (cached?.day === day && cached.closes) {
      return new Map(Object.entries(cached.closes as Record<string, number | null>)
        .filter(([, price]) => price === null || (Number.isFinite(price) && price > 0)))
    }
  } catch { /* The cache is optional. */ }
  return new Map()
}

async function previousClose(symbol: string, day: number): Promise<number | null> {
  // endTime is UTC even when the candle boundary is set to KST.
  const params = new URLSearchParams({ symbol, interval: '1d', timeZone: '9', endTime: String(day * 1000 - 1), limit: '1' })
  const [bar] = await getJson<(string | number)[][]>(`${REST}/klines?${params}`, 2)
  if (!bar) return null
  const close = Number(bar[4])
  if (!(close > 0 && Number.isFinite(close) && Number(bar[6]) < day * 1000)) throw new Error('Invalid Binance previous close')
  return close
}

export const binance: DataSource = {
  id: 'binance',
  quote: 'USDT',
  label: 'USDT · 바이낸스',
  candleTzOffset: 0, // Binance candles are aligned to UTC

  async fetchMarkets(): Promise<Market[]> {
    // showPermissionSets=false cuts the payload from ~6MB to ~2.5MB.
    const info = await getJson<{ symbols: RawSymbol[] }>(
      `${REST}/exchangeInfo?permissions=SPOT&symbolStatus=TRADING&showPermissionSets=false`,
    )
    return info.symbols
      .filter((s) => s.quoteAsset === 'USDT' && s.status === 'TRADING' && s.isSpotTradingAllowed)
      .map((s) => ({
        market: s.symbol,
        source: 'binance',
        base: s.baseAsset,
        quote: 'USDT',
        // Binance has no Korean names; useMarketData fills them from Bithumb by symbol.
        korean_name: s.baseAsset,
        english_name: s.baseAsset,
        priceDecimals: decimalsOf(s.filters.find((f) => f.filterType === 'PRICE_FILTER')?.tickSize),
      }))
  },

  async fetchTickers(markets) {
    const wanted = new Set(markets.map((m) => m.market))
    const all = await getJson<MiniTicker[]>(`${REST}/ticker/24hr?type=MINI`)
    return all
      .filter((t) => wanted.has(t.symbol))
      .map((t) => makeTicker(t.symbol, +t.lastPrice, +t.highPrice, +t.lowPrice, +t.quoteVolume))
      .filter(isValidTicker)
  },

  subscribeTickers(markets, onTicker, initial) {
    const symbols = markets.map((m) => m.market)
    const wanted = new Set(symbols)
    const latest = new Map(initial.map((ticker) => [ticker.code, ticker]))
    let day = kstDay()
    let closes = readCloses(day)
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

    async function refreshCloses() {
      const currentDay = kstDay()
      if (currentDay !== day) {
        day = currentDay
        closes = readCloses(day)
      }
      for (const ticker of latest.values()) publish(ticker, currentDay)
      const missing = symbols.filter((symbol) => !closes.has(symbol))
      let updated = false
      for (let i = 0; i < missing.length && kstDay() === currentDay && !stopped; i += CLOSE_BATCH) {
        const batch = missing.slice(i, i + CLOSE_BATCH)
        const results = await Promise.allSettled(batch.map((symbol) => previousClose(symbol, currentDay)))
        if (stopped || kstDay() !== currentDay) break
        results.forEach((result, index) => {
          if (result.status !== 'fulfilled') return
          const symbol = batch[index]
          closes.set(symbol, result.value)
          updated = true
          const ticker = latest.get(symbol)
          if (ticker) publish(ticker, currentDay)
        })
        if (results.every((result) => result.status === 'rejected')) break
      }
      if (stopped) return
      if (updated) {
        try {
          localStorage.setItem(CLOSE_CACHE, JSON.stringify({ day: currentDay, closes: Object.fromEntries(closes) }))
        } catch { /* Quota or storage permissions should not stop prices. */ }
      }
      const untilMidnight = Math.max(0, (currentDay + INTERVAL_SEC['1D']) * 1000 - Date.now())
      const needsRetry = missing.some((symbol) => !closes.has(symbol))
      timer = setTimeout(refreshCloses, needsRetry ? Math.min(untilMidnight, 60000) : untilMidnight)
    }

    void refreshCloses()
    // One stream for every symbol; Binance pushes only the ones that changed, about once a second.
    const disconnect = openSocket(
      `${WS}/!miniTicker@arr`,
      () => {},
      (msg) => {
        if (!Array.isArray(msg)) return
        const currentDay = kstDay()
        for (const t of msg as StreamMiniTicker[]) {
          if (!wanted.has(t.s)) continue
          const ticker = makeTicker(t.s, +t.c, +t.h, +t.l, +t.q)
          if (!isValidTicker(ticker)) continue
          latest.set(t.s, ticker)
          publish(ticker, currentDay)
        }
      },
    )
    return () => {
      stopped = true
      clearTimeout(timer)
      disconnect()
    }
  },

  async fetchCandles(market, interval, toUtcSec) {
    const params = new URLSearchParams({ symbol: market, interval: KLINE_INTERVAL[interval], limit: '200' })
    if (toUtcSec) params.set('endTime', String(toUtcSec * 1000 - 1))
    // [openTime, open, high, low, close, volume, closeTime, ...]
    const raw = await getJson<(string | number)[][]>(`${REST}/klines?${params}`)
    return raw.map(
      (k): Candle => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: +k[1],
        high: +k[2],
        low: +k[3],
        close: +k[4],
        volume: +k[5],
      }),
    )
  },

  subscribeTrades(market, onTrade) {
    return openSocket(
      `${WS}/${market.toLowerCase()}@aggTrade`,
      () => {},
      (msg) => {
        const m = msg as { s: string; p: string; q: string; T: number }
        if (m.s === market) onTrade({ code: market, trade_price: +m.p, trade_volume: +m.q, trade_timestamp: m.T })
      },
    )
  },
}
