import { useEffect, useState } from 'react'
import { getJson } from '../lib/market/net'

const CATALOG = 'https://aikstockdata.com/data/public/search_index_rows.json'
const CODE = /^\d[A-Z0-9]{5}$/
type Stock = [code: string, name: string, market: string]
const exchange = { KS: 'KOSPI', KQ: 'KOSDAQ' } as const
const POPULAR: Stock[] = [
  ['005930', '삼성전자', 'KOSPI'],
  ['000660', 'SK하이닉스', 'KOSPI'],
  ['005380', '현대차', 'KOSPI'],
  ['035420', 'NAVER', 'KOSPI'],
  ['035720', '카카오', 'KOSPI'],
  ['247540', '에코프로비엠', 'KOSDAQ'],
  ['086520', '에코프로', 'KOSDAQ'],
  ['196170', '알테오젠', 'KOSDAQ'],
]

export default function KoreanStocks({ onClose, onNative }: {
  onClose: () => void
  onNative: (code: string, name: string, market: string) => boolean
}) {
  const [catalog, setCatalog] = useState<Stock[]>([])
  const [query, setQuery] = useState('')
  const [full, setFull] = useState(false)

  useEffect(() => {
    let active = true
    void getJson<{ rows?: unknown[] }>(CATALOG, 2).then(({ rows }) => {
      if (!active || !Array.isArray(rows)) return
      setCatalog(rows.filter((row): row is Stock => Array.isArray(row) && row.length === 3
        && typeof row[0] === 'string' && CODE.test(row[0]) && typeof row[1] === 'string'
        && (row[2] === 'KOSPI' || row[2] === 'KOSDAQ')))
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const normalized = query.trim().toUpperCase()
  const [, lookup, suffix] = normalized.match(/^(\d[A-Z0-9]{5})(?:\.(KS|KQ))?$/) ?? []
  const source = catalog.length ? catalog : POPULAR
  const matches = normalized ? source.filter(([code, name]) =>
    code.includes(normalized) || name.toUpperCase().includes(normalized)).slice(0, 8) : POPULAR
  const exact = lookup && source.find(([code, , market]) =>
    code === lookup && (!suffix || (suffix === 'KS' || suffix === 'KQ') && market === exchange[suffix]))
  const markets = suffix === 'KS' || suffix === 'KQ' ? [exchange[suffix]] : Object.values(exchange)
  const direct: Stock[] = lookup && !exact
    ? markets.map((market) => [lookup, lookup, market])
    : []
  const results = exact ? [exact] : direct.length ? direct : matches
  const match = results.length === 1 || !direct.length ? results[0] : undefined
  const select = (stock: Stock) => {
    setFull(!onNative(...stock))
  }

  return (
    <section className="korean-stocks" aria-label="한국주식 차트">
      <div className="korean-stocks-heading">
        <h1>한국주식 차트</h1>
        <button className="tb-btn" type="button" onClick={onClose}>이전 차트</button>
      </div>
      <form className="korean-stocks-search" onSubmit={(event) => {
        event.preventDefault()
        if (match) select(match)
      }}>
        <input className="search" value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label="한국주식 종목 검색" placeholder="종목명 또는 종목코드" autoComplete="off" />
        <button className="tb-btn" type="submit" disabled={!match}>차트 보기</button>
      </form>
      <div className="korean-stocks-results" role="group" aria-label="한국주식 종목">
        {results.map((stock) => (
          <button className="tb-btn" type="button" key={`${stock[0]}-${stock[2]}`} onClick={() => select(stock)}>
            {stock[1]} <small>{stock[0] === stock[1] ? stock[2] : stock[0]}</small>
          </button>
        ))}
        {!results.length && <p>검색 결과가 없습니다. 종목코드로도 조회할 수 있습니다.</p>}
      </div>
      {full && <p role="status">저장할 수 있는 국내주식은 최대 20종목입니다.</p>}
      <p className="korean-stocks-source">종목 목록 <a href="https://aikstockdata.com/en/api" target="_blank" rel="noreferrer">한국주식데이터</a> · 원천 금융감독원 DART·금융위원회 공공데이터포털</p>
    </section>
  )
}
