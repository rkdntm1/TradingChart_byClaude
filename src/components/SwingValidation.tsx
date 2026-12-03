import { useMemo, useState } from 'react'
import { swingDate, swingResults } from '../lib/swingResults'
import { pairLabel, type Candle, type Interval } from '../lib/market'
import AnalysisDialog from './AnalysisDialog'

export default function SwingValidation({ bars, market, interval, onClose }: {
  bars: readonly Candle[]
  market: string
  interval: Interval
  onClose: () => void
}) {
  const closedDates = useMemo(() => [...new Set(bars.slice(0, -1).map((bar) => swingDate(bar.time)))], [bars])
  const first = closedDates[0]
  const last = closedDates[closedDates.length - 1]
  const [start, setStart] = useState(first)
  const [end, setEnd] = useState(last)
  const [part, setPart] = useState<'all' | 'early' | 'late'>('all')
  const dates = closedDates.filter((date) => date >= start && date <= end)
  const split = Math.ceil(dates.length / 2)
  const selected = part === 'early' ? dates.slice(0, split) : part === 'late' ? dates.slice(split) : dates
  const from = selected[0]
  const through = selected[selected.length - 1]
  const rows = useMemo(() => from && through ? swingResults(bars, from, through) : [], [bars, from, through])
  return (
    <AnalysisDialog title="고점·저점 신호 검증" onClose={onClose}>
      <p>{pairLabel(market)} · {interval} · 불러온 마감 {bars.length - 1}봉 · {first} ~ {last} (한국 날짜)</p>
      <div className="validation-range">
        <label>시작일 <input type="date" value={start} min={first} max={end}
          onChange={(event) => setStart(event.target.value || first)} /></label>
        <label>종료일 <input type="date" value={end} min={start} max={last}
          onChange={(event) => setEnd(event.target.value || last)} /></label>
        <label>기간 구분 <select value={part} onChange={(event) => {
          const value = event.target.value
          setPart(value === 'early' || value === 'late' ? value : 'all')
        }}>
          <option value="all">선택 기간 전체</option>
          <option value="early">전반</option>
          <option value="late">후반</option>
        </select></label>
      </div>
      {from ? <>
        <p>집계 기간 {from} ~ {through} · 봉이 있는 날짜 {selected.length}일</p>
        <p>확인 직후 첫 봉의 시가부터 5·10·20번째 봉 마감까지 계산합니다. 고점은 하락, 저점은 상승이 일치입니다.</p>
        <div className="analysis-table"><table>
          <thead><tr><th>기준</th><th>후보</th><th>기간</th><th>집계 / 신호</th><th>방향 일치</th><th>등락률 중앙값</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={String(row.filtered) + row.side + row.horizon}>
            <td>{row.filtered ? '가격·RSI·거래량' : '가격만'}</td><td>{row.side === 'high' ? '고점' : '저점'}</td>
            <td>{row.horizon}봉</td><td>{row.count} / {row.signals}</td>
            <td>{row.count ? `${(100 * row.matches / row.count).toFixed(1)}% (${row.matches}/${row.count})` : '—'}</td>
            <td>{row.median === null ? '—' : `${row.median.toFixed(2)}%`}</td>
          </tr>)}</tbody>
        </table></div>
      </> : <p role="status">이 기간에 집계할 봉이 없습니다.</p>}
      <p>진입일이 기간에 들어온 신호를 세고, 결과 봉까지 기간 내에 마감된 경우만 방향 일치율과 중앙값에 넣습니다. 수수료는 제외합니다.</p>
    </AnalysisDialog>
  )
}
