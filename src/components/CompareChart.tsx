import { useEffect, useRef, useState } from 'react'
import { ColorType, createChart, LineSeries, type UTCTimestamp } from 'lightweight-charts'
import { pairLabel, sourceOf, type Market } from '../lib/market'
import { compareReturns } from '../lib/compareReturns'
import AnalysisDialog from './AnalysisDialog'

const COLORS = ['#4f8cff', '#ff9a62']

export default function CompareChart({ market, markets, onClose }: { market: string; markets: Market[]; onClose: () => void }) {
  const others = markets.filter((m) => m.market !== market)
  const [other, setOther] = useState(() => others.find((m) => m.source === sourceOf(market).id)?.market ?? others[0]?.market ?? '')
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<{ market: string; other: string; rows: ReturnType<typeof compareReturns> } | null>(null)
  const [failed, setFailed] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const requestKey = market + '|' + other
  const rows = result?.market === market && result.other === other ? result.rows : null
  const term = query.trim().toLowerCase()
  const matches = term ? others
    .map((m) => {
      const symbols = [m.market, m.base, pairLabel(m.market)].map((value) => value.toLowerCase())
      const fields = [...symbols, m.korean_name.toLowerCase(), m.english_name.toLowerCase()]
      const rank = symbols.includes(term) ? 0 : fields.some((value) => value.startsWith(term)) ? 1
        : fields.some((value) => value.includes(term)) ? 2 : 3
      return { m, rank }
    })
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank || Number(b.m.source === sourceOf(market).id) - Number(a.m.source === sourceOf(market).id))
    : []
  const selectMarket = (code: string) => {
    setQuery('')
    search.current?.focus()
    if (code === other) return
    setResult(null)
    setFailed('')
    setOther(code)
  }

  useEffect(() => {
    if (!other || other === market) return
    let cancelled = false
    Promise.all([sourceOf(market).fetchCandles(market, '1D'), sourceOf(other).fetchCandles(other, '1D')])
      .then(([left, right]) => { if (!cancelled) setResult({ market, other, rows: compareReturns(left, right) }) })
      .catch(() => { if (!cancelled) setFailed(requestKey) })
    return () => { cancelled = true }
  }, [market, other, requestKey])

  useEffect(() => {
    const el = host.current
    if (!el || !rows || rows.length < 2) return
    const css = getComputedStyle(el)
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: css.getPropertyValue('--text-dim').trim() },
      grid: { vertLines: { color: css.getPropertyValue('--border').trim() }, horzLines: { color: css.getPropertyValue('--border').trim() } },
    })
    const left = chart.addSeries(LineSeries, { color: COLORS[0], priceFormat: { type: 'percent' } })
    const right = chart.addSeries(LineSeries, { color: COLORS[1], priceFormat: { type: 'percent' } })
    left.setData(rows.map((row) => ({ time: row.date as UTCTimestamp, value: row.left })))
    right.setData(rows.map((row) => ({ time: row.date as UTCTimestamp, value: row.right })))
    chart.timeScale().fitContent()
    return () => chart.remove()
  }, [rows])

  const last = rows?.at(-1)
  const fmt = (value?: number) => value === undefined ? '' : ` ${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
  return (
    <AnalysisDialog title="종목 수익률 비교" onClose={onClose}>
      <div className="comparison-search">
        <label htmlFor="compare-market-search">비교할 종목</label>
        <div className="comparison-search-field" onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && query) {
            event.preventDefault()
            setQuery('')
            search.current?.focus()
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          const buttons = Array.from(results.current?.querySelectorAll('button') ?? [])
          if (!buttons.length) return
          event.preventDefault()
          const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next = event.key === 'ArrowDown' ? buttons[i + 1] ?? buttons[0]
            : i === -1 ? buttons.at(-1) : buttons[i - 1] ?? search.current
          next?.focus()
        }}>
          <input id="compare-market-search" ref={search} type="search" autoFocus autoComplete="off" value={query}
            placeholder="종목명 또는 심볼 검색"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing && matches[0]) {
                event.preventDefault()
                selectMarket(matches[0].m.market)
              }
            }} />
          {term && <div className="comparison-search-results">
            {matches.length ? (
              <ul ref={results} aria-label="비교 종목 검색 결과">
                {matches.slice(0, 12).map(({ m }) => (
                  <li key={m.market}>
                    <button type="button" className={`tb-btn ${m.market === other ? 'on' : ''}`}
                      onClick={() => selectMarket(m.market)}>
                      <span>{m.korean_name}</span><small>{pairLabel(m.market)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p role="status">일치하는 종목이 없습니다.</p>}
            {matches.length > 12 && <p>상위 12개를 표시합니다. 검색어를 더 입력해 주세요.</p>}
          </div>}
        </div>
      </div>
      <p>두 종목 모두 일봉 종가가 있는 첫 날짜를 0%로 놓고 비교합니다. 마지막 일봉은 계산에서 제외하며, 각 종목의 표시 통화를 사용합니다.</p>
      <p>
        <b style={{ color: COLORS[0] }}>{pairLabel(market)}{fmt(last?.left)}</b>{other && <>　<b style={{ color: COLORS[1] }}>{pairLabel(other)}{fmt(last?.right)}</b></>}
      </p>
      <div className="comparison-chart">
        <div ref={host} className="comparison-chart-canvas" hidden={!rows || rows.length < 2} />
        {other && !rows && <p role="status">{failed === requestKey ? '일봉을 불러오지 못했습니다.' : '일봉 불러오는 중…'}</p>}
        {rows && rows.length < 2 && <p role="status">비교할 공통 날짜가 부족합니다.</p>}
      </div>
    </AnalysisDialog>
  )
}
