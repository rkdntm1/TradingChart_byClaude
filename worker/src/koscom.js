const API = 'https://oap.k-mydata.org/v3/market'
const MARKETS = new Set(['kospi', 'kosdaq'])
const PERIODS = new Set(['D', 'W', 'M'])
const CODE = /^\d[A-Z0-9]{5}$/
const DAY = 86_400
const KST = 9 * 3600
const memo = new Map()

const dateKey = (utc) => new Date((utc + KST) * 1000).toISOString().slice(0, 10).replaceAll('-', '')

function dayTime(value) {
  const date = String(value)
  if (!/^\d{8}$/.test(date)) return NaN
  return Date.parse(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T00:00:00+09:00`) / 1000
}

function barTime(date, period) {
  const day = dayTime(date)
  if (period === 'W') return day - ((new Date((day + KST) * 1000).getUTCDay() + 6) % 7) * DAY
  if (period === 'M') return dayTime(String(date).slice(0, 6) + '01')
  return day
}

function candle(price, time) {
  const { opnprc: open, hgprc: high, lwprc: low, trdPrc: close, accTrdvol: volume } = price ?? {}
  if (!Number.isFinite(time) || ![open, high, low, close].every((value) => Number.isFinite(value) && value > 0)
    || !Number.isFinite(volume) || volume < 0 || high < Math.max(open, low, close) || low > Math.min(open, close)) return null
  return { time, open, high, low, close, volume }
}

async function koscom(path, env, seconds) {
  const cached = memo.get(path)
  if (cached?.until > Date.now()) return cached.result
  const result = (async () => {
    const response = await fetch(API + path, {
      headers: { apikey: env.KOSCOM_API_KEY, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error('Koscom request failed')
    const json = await response.json()
    if (!json.result || json.error) throw new Error('Invalid Koscom response')
    return json.result
  })()
  const entry = { result, until: Date.now() + seconds * 1000 }
  memo.set(path, entry)
  if (memo.size > 256) memo.delete(memo.keys().next().value)
  try {
    return await result
  } catch (error) {
    if (memo.get(path) === entry) memo.delete(path)
    throw error
  }
}

export async function koscomRoute(url, env, headers) {
  const json = (body, status = 200) => Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } })
  const enabled = Boolean(env.KOSCOM_API_KEY)
  if (url.pathname === '/kr/status') return json({ enabled })
  if (!enabled) return json({ error: 'Koscom is not configured' }, 503)
  const market = url.searchParams.get('market')
  const code = url.searchParams.get('code')
  if (!MARKETS.has(market) || !CODE.test(code ?? '')) return json({ error: 'Invalid market or code' }, 400)
  try {
    if (url.pathname === '/kr/quote') {
      const result = await koscom(`/realtime/${market}/stocks/${code}/price`, env, 10)
      if (result.isuSrtCd !== code || !Number.isFinite(result.trdPrc) || result.trdPrc <= 0) throw new Error('Invalid quote')
      const diff = Number.isFinite(result.cmpprevddPrc) ? result.cmpprevddPrc : null
      const previous = diff === null ? null : result.trdPrc - diff
      return json({
        price: result.trdPrc,
        changePrice: diff,
        changeRate: diff !== null && previous > 0 ? diff / previous : null,
        high: result.hgprc > 0 ? result.hgprc : null,
        low: result.lwprc > 0 ? result.lwprc : null,
        tradeValue: Number.isFinite(result.accTrdval) && result.accTrdval >= 0 ? result.accTrdval : null,
      })
    }
    if (url.pathname === '/kr/bars') {
      const period = url.searchParams.get('period')
      const now = Math.floor(Date.now() / 1000)
      const before = url.searchParams.has('before') ? Number(url.searchParams.get('before')) : now + 1
      if (!PERIODS.has(period) || !Number.isSafeInteger(before) || before < 315532800 || before > now + 60) {
        return json({ error: 'Invalid period or time' }, 400)
      }
      const end = before - 1
      const start = end - (period === 'M' ? 3650 : period === 'W' ? 800 : 200) * DAY
      const query = new URLSearchParams({ trnsmCycleTpCd: period, inqStrtDd: dateKey(start), inqEndDd: dateKey(end), reqCnt: '100' })
      const result = await koscom(`/closed/${market}/${code}/history?${query}`, env, 600)
      if (result.isuSrtCd !== code || !Array.isArray(result.hisLists)) throw new Error('Invalid history')
      const bars = result.hisLists.map((row) => candle(row, barTime(row?.trdDd, period)))
        .filter((bar) => bar && bar.time < before).sort((a, b) => a.time - b.time)
      return json({ bars: [...new Map(bars.map((bar) => [bar.time, bar])).values()] })
    }
    return json({ error: 'Unknown Korea market endpoint' }, 404)
  } catch {
    return json({ error: 'Koscom market data unavailable' }, 502)
  }
}
