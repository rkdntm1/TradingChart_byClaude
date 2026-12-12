import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import AnalysisDialog from './AnalysisDialog'

const INDEXES = [
  { symbol: 'TOTAL', tab: 'TOTAL', name: '전체 암호화폐 시총' },
  { symbol: 'TOTAL2', tab: 'TOTAL2', name: '비트코인 제외 암호화폐 시총' },
  { symbol: 'TOTAL3', tab: 'TOTAL3', name: '비트코인·이더리움 제외 암호화폐 시총' },
  { symbol: 'BTC.D', tab: '비트 도미', name: '비트코인 시총 점유율' },
  { symbol: 'USDT.D', tab: '테더 도미', name: '테더 시총 점유율' },
] as const

function TradingViewChart({ symbol }: { symbol: typeof INDEXES[number]['symbol'] }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const widget = document.createElement('div')
    widget.className = 'tradingview-widget-container'
    const frameHost = document.createElement('div')
    frameHost.className = 'tradingview-widget-container__widget'
    const script = document.createElement('script')
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.async = true
    script.text = JSON.stringify({
      autosize: true,
      symbol: `CRYPTOCAP:${symbol}`,
      interval: 'D',
      timezone: 'Asia/Seoul',
      theme: 'dark',
      style: '1',
      locale: 'kr',
      hide_side_toolbar: true,
      hide_volume: true,
      allow_symbol_change: false,
      support_host: 'https://www.tradingview.com',
    })

    const timeout = window.setTimeout(() => setStatus('failed'), 12000)
    const onFrameLoad = (event: Event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return
      window.clearTimeout(timeout)
      setStatus('loaded')
    }
    const onScriptError = () => {
      window.clearTimeout(timeout)
      setStatus('failed')
    }
    widget.addEventListener('load', onFrameLoad, true)
    script.addEventListener('error', onScriptError)
    widget.append(frameHost, script)
    host.append(widget)

    return () => {
      window.clearTimeout(timeout)
      widget.removeEventListener('load', onFrameLoad, true)
      script.removeEventListener('error', onScriptError)
      widget.remove()
    }
  }, [symbol])

  return <div className="market-index-chart">
    <div ref={hostRef} className="market-index-widget" />
    {status !== 'loaded' && <p role="status" className="market-index-status">
      {status === 'loading' ? 'TradingView 차트를 불러오는 중…' : '차트를 불러오지 못했습니다. 아래 링크에서 열 수 있어요.'}
    </p>}
  </div>
}

export default function MarketIndexes({ onClose }: { onClose: () => void }) {
  const id = useId()
  const [selected, setSelected] = useState(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const index = INDEXES[selected]

  const navigate = (event: KeyboardEvent<HTMLButtonElement>, from: number) => {
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = (from + INDEXES.length - 1) % INDEXES.length; break
      case 'ArrowRight': next = (from + 1) % INDEXES.length; break
      case 'Home': next = 0; break
      case 'End': next = INDEXES.length - 1; break
      default: return
    }
    event.preventDefault()
    setSelected(next)
    tabs.current[next]?.focus()
  }

  return <AnalysisDialog title="도미" className="market-index-dialog" closeText="×" onClose={onClose}>
    <div className="market-index-tabs" role="tablist" aria-label="도미 차트 선택">
      {INDEXES.map(({ tab, symbol }, position) => <button key={symbol} type="button" role="tab"
        id={`${id}-${symbol}`} aria-controls={`${id}-chart`} aria-selected={position === selected}
        tabIndex={position === selected ? 0 : -1} ref={element => { tabs.current[position] = element }}
        onClick={() => setSelected(position)} onKeyDown={event => navigate(event, position)}>
        {tab}
      </button>)}
    </div>
    <div role="tabpanel" id={`${id}-chart`} aria-labelledby={`${id}-${index.symbol}`}>
      <p className="market-index-name">{index.name}</p>
      <TradingViewChart key={index.symbol} symbol={index.symbol} />
      <div className="tradingview-widget-copyright market-index-source">
        <a href={`https://www.tradingview.com/symbols/${index.symbol}/`} target="_blank" rel="noreferrer">
          TradingView에서 {index.symbol} 열기 ↗
        </a>
      </div>
    </div>
  </AnalysisDialog>
}
