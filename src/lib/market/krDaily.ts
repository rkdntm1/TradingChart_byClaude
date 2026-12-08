import { getJson } from './net'
import type { Candle } from './types'

const cache = new Map<string, { expires: number; bars: Promise<Candle[]> }>()

export function fetchKrDaily(code: string) {
  const cached = cache.get(code)
  if (cached && cached.expires > Date.now()) return cached.bars
  const bars = getJson<{ columns: string[]; rows: unknown[] }>(
    `https://aikstockdata.com/data/public/s/${encodeURIComponent(code)}_history.json`, 2,
  ).then(({ columns, rows }) => {
    const fields = ['date', 'open', 'high', 'low', 'close', 'volume'].map((field) => columns.indexOf(field))
    if (fields.includes(-1) || !Array.isArray(rows)) throw new Error('Invalid Korean daily history')
    const parsed = new Map<number, Candle>()
    for (const row of rows) {
      if (!Array.isArray(row)) continue
      const [date, open, high, low, close, volume] = fields.map((index) => row[index])
      const day = String(date)
      if (!/^\d{8}$/.test(day)) continue
      const time = Date.parse(`${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T00:00:00+09:00`) / 1000
      if (!Number.isFinite(time) || ![open, high, low, close].every((price) => Number.isFinite(price) && price > 0)
        || high < Math.max(open, low, close) || low > Math.min(open, close)
        || !Number.isFinite(volume) || volume < 0) continue
      parsed.set(time, { time, open, high, low, close, volume })
    }
    return [...parsed.values()].sort((a, b) => a.time - b.time)
  }).catch((error) => {
    if (cache.get(code)?.bars === bars) cache.delete(code)
    throw error
  })
  cache.set(code, { expires: Date.now() + 5 * 60_000, bars })
  if (cache.size > 24) cache.delete(cache.keys().next().value!)
  return bars
}
