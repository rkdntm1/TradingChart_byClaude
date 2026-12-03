import { useEffect, useRef, useState } from 'react'
import { ColorType, createChart, LineSeries, type UTCTimestamp } from 'lightweight-charts'
import { pairLabel, sourceOf, type Market } from '../lib/market'
import { compareReturns } from '../lib/compareReturns'
import AnalysisDialog from './AnalysisDialog'

const COLORS = ['#4f8cff', '#ff9a62']

export default function CompareChart({ market, markets, onClose }: { market: string; markets: Market[]; onClose: () => void }) {
  const others = markets.filter((m) => m.market !== market)
  const [other, setOther] = useState(() => others.find((m) => m.source === sourceOf(market).id)?.market ?? others[0]?.market ?? '')
  const [result, setResult] = useState<{ market: string; other: string; rows: ReturnType<typeof compareReturns> } | null>(null)
  const [failed, setFailed] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const requestKey = market + '|' + other
  const rows = result?.market === market && result.other === other ? result.rows : null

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
      <label>비교할 종목 <select value={other} aria-label="비교할 종목" onChange={(event) => {
        setResult(null)
        setFailed('')
        setOther(event.target.value)
      }}>
        <option value="" disabled>종목 선택</option>
        {others.map((m) => <option key={m.market} value={m.market}>{m.korean_name} · {pairLabel(m.market)}</option>)}
      </select></label>
      <p>두 종목 모두 일봉 종가가 있는 첫 날짜를 0%로 놓고 비교합니다. 마지막 일봉은 계산에서 제외하며, 각 종목의 표시 통화를 사용합니다.</p>
      <p>
        <b style={{ color: COLORS[0] }}>{pairLabel(market)}{fmt(last?.left)}</b>{other && <>　<b style={{ color: COLORS[1] }}>{pairLabel(other)}{fmt(last?.right)}</b></>}
      </p>
      {other && !rows && <p role="status">{failed === requestKey ? '일봉을 불러오지 못했습니다.' : '일봉 불러오는 중…'}</p>}
      {rows && rows.length < 2 && <p>비교할 공통 날짜가 부족합니다.</p>}
      <div ref={host} className="comparison-chart" hidden={!rows || rows.length < 2} />
    </AnalysisDialog>
  )
}
