import { memo, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  cleanName,
  formatPrice,
  formatVolume,
  isUserAddedUs,
  MAX_EXTRA_US,
  pairLabel,
  searchUsAssets,
  SOURCES,
  sourceOf,
  type Market,
  type SourceId,
  type Ticker,
  type UsAsset,
} from '../lib/market'
import { isPlainKey, isTypingTarget } from '../lib/shortcuts'

type Tab = SourceId | 'fav'
type SortKey = 'value' | 'change' | 'price'
interface Sort {
  key: SortKey
  dir: 1 | -1 // 1 = ascending
}
const DEFAULT_SORT: Sort = { key: 'value', dir: -1 }

const FAV_KEY = 'chartview:favorites'

function loadFavorites(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) ?? '["KRW-BTC","KRW-ETH","KRW-XRP"]')
  } catch {
    return ['KRW-BTC', 'KRW-ETH', 'KRW-XRP']
  }
}

interface Props {
  markets: Market[]
  tickers: Record<string, Ticker>
  selected: string
  onSelect: (market: string) => void
  /** Add a searched US stock; returns its market code, or null when the list is full. */
  onAddUs: (symbol: string, name: string) => string | null
  onRemoveUs: (market: string) => void
  onCloseSheet?: () => void
}

export default function Watchlist({ markets, tickers, selected, onSelect, onAddUs, onRemoveUs, onCloseSheet }: Props) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>(() => sourceOf(selected).id)
  const [favorites, setFavorites] = useState<string[]>(loadFavorites)
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const [editingOrder, setEditingOrder] = useState(false)
  const sheetRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet || !onCloseSheet) return
    sheet.showModal()
    return () => sheet.close()
  }, [onCloseSheet])
  const [dragged, setDragged] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ code: string; after: boolean } | null>(null)
  const manualOrder = tab === 'fav' && sort.key === 'value' && sort.dir === -1

  const clearDrag = () => {
    setDragged(null)
    setDropTarget(null)
  }
  const moveFavorite = (code: string, target: string, after: boolean) => {
    setFavorites((current) => {
      if (code === target || !current.includes(code) || !current.includes(target)) return current
      const next = current.filter((item) => item !== code)
      next.splice(next.indexOf(target) + Number(after), 0, code)
      return next
    })
  }
  const lowerHalf = (event: DragEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return event.clientY >= rect.top + rect.height / 2
  }

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites))
    } catch {
      /* storage unavailable */
    }
  }, [favorites])

  // Follow the selected market across exchanges (e.g. opened from an alert), unless on favorites.
  useEffect(() => {
    setTab((t) => (t === 'fav' ? t : sourceOf(selected).id))
  }, [selected])

  const toggleFav = (code: string) =>
    setFavorites((f) => (f.includes(code) ? f.filter((c) => c !== code) : [...f, code]))

  // Order by 24h trade value; re-sorting every tick would make rows jump, so only
  // re-sort when the market list, tab, query or the first tickers change.
  const tickersRef = useRef(tickers)
  tickersRef.current = tickers
  const tickerCount = Object.keys(tickers).length
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const t = tickersRef.current
    const matches = (m: Market) =>
      !q ||
      m.korean_name.toLowerCase().includes(q) ||
      m.english_name.toLowerCase().includes(q) ||
      m.market.toLowerCase().includes(q)
    const metric = (m: Market) => {
      const tk = t[m.market]
      if (!tk) return null
      return sort.key === 'change' ? tk.signed_change_rate : sort.key === 'price' ? tk.trade_price : tk.acc_trade_price_24h
    }
    const bySort = (a: Market, b: Market) => {
      const va = metric(a)
      const vb = metric(b)
      if (va === null) return vb === null ? 0 : 1 // no data → bottom
      if (vb === null) return -1
      return (va - vb) * sort.dir
    }
    if (tab === 'fav') {
      // Favorites mix KRW, USDT and USD, so by default keep the order they were added in.
      const byCode = new Map(markets.map((m) => [m.market, m]))
      const favs = favorites.map((c) => byCode.get(c)).filter((m): m is Market => !!m && matches(m))
      return sort.key === 'value' && sort.dir === -1 ? favs : favs.sort(bySort)
    }
    return markets.filter((m) => m.source === tab && matches(m)).sort(bySort)
    // tickerCount: re-sort once each source's first tickers arrive
  }, [markets, tab, favorites, query, sort, tickerCount > 0, Math.floor(tickerCount / 100)])

  // Click a column to sort by it (descending first); click again to flip; a third time resets.
  const onSort = (key: SortKey) =>
    setSort((cur) => {
      if (cur.key !== key) return { key, dir: -1 }
      if (cur.dir === -1) return { key, dir: 1 }
      return DEFAULT_SORT
    })
  // Keyboard: ↑/↓ move through the visible list (also from the search box);
  // Enter in the search box opens the first result.
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isPlainKey(e)) return
      const target = e.target as HTMLElement | null
      const inSearch = !!target?.classList?.contains('search')
      if (isTypingTarget(e) && !inSearch) return
      const list = rowsRef.current
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!list.length) return
        e.preventDefault()
        const i = list.findIndex((m) => m.market === selectedRef.current)
        const next = e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1)
        onSelectRef.current(list[next].market)
        requestAnimationFrame(() => document.querySelector('.row.sel')?.scrollIntoView({ block: 'nearest' }))
      } else if (e.key === 'Enter' && inSearch && list[0]) {
        e.preventDefault()
        onSelectRef.current(list[0].market)
        setQuery('')
        target?.blur()
      } else if (e.key === 'Escape' && inSearch) {
        setQuery('')
        target?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === -1 ? ' ▼' : ' ▲') : '')

  const content = (
    <aside className="side">
      {onCloseSheet && <div className="ap-head">
        <b>종목 선택</b>
        <button type="button" className="ap-x" onClick={onCloseSheet} aria-label="종목 목록 닫기">✕</button>
      </div>}
      <div className="side-head">
        <input
          className="search"
          placeholder="종목명 / 심볼 검색 ( / )"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="tabs">
          {SOURCES.map((s) => (
            <button key={s.id} className={`tb-btn ${tab === s.id ? 'on' : ''}`} onClick={() => setTab(s.id)}>
              {s.label}
            </button>
          ))}
          <button className={`tb-btn ${tab === 'fav' ? 'on' : ''}`} onClick={() => setTab('fav')}>
            관심 {favorites.length}
          </button>
        </div>
      </div>
      {tab === 'fav' && !manualOrder && (
        <button className="tb-btn" onClick={() => setSort(DEFAULT_SORT)}>저장한 순서로 보기</button>
      )}
      {manualOrder && <button type="button" className="tb-btn favorite-order-toggle"
        aria-pressed={editingOrder} onClick={() => setEditingOrder((editing) => !editing)}>
        {editingOrder ? '순서 편집 완료' : '순서 편집'}
      </button>}
      <div className="list-head">
        <i />
        <i>종목</i>
        <button className={`sort-btn ${sort.key === 'price' ? 'on' : ''}`} onClick={() => onSort('price')}>
          현재가{arrow('price')}
        </button>
        <button className={`sort-btn ${sort.key === 'change' ? 'on' : ''}`} onClick={() => onSort('change')}>
          {tab === 'binance' ? '24h' : '전일대비'}
          {arrow('change')}
        </button>
        <button className={`sort-btn ${sort.key === 'value' ? 'on' : ''}`} onClick={() => onSort('value')}>
          거래대금{arrow('value')}
        </button>
      </div>
      <div className="list">
        {rows.map((m, index) => (
          <Row
            key={m.market}
            market={m}
            ticker={tickers[m.market]}
            selected={m.market === selected}
            favorite={favorites.includes(m.market)}
            onSelect={onSelect}
            onToggleFav={toggleFav}
            onRemove={isUserAddedUs(m.market) ? onRemoveUs : undefined}
            reorder={manualOrder ? {
              editing: editingOrder,
              canMoveUp: index > 0,
              canMoveDown: index + 1 < rows.length,
              dragging: dragged === m.market,
              drop: dropTarget?.code === m.market ? (dropTarget.after ? 'after' : 'before') : undefined,
              start: (event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', m.market)
                setDragged(m.market)
              },
              end: clearDrag,
              over: (event) => {
                if (!dragged || dragged === m.market) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                const after = lowerHalf(event)
                setDropTarget((prev) => prev?.code === m.market && prev.after === after ? prev : { code: m.market, after })
              },
              finish: (event) => {
                if (!dragged) return
                event.preventDefault()
                moveFavorite(dragged, m.market, lowerHalf(event))
                clearDrag()
              },
              step: (delta) => {
                const target = rows[index + delta]
                if (target) moveFavorite(m.market, target.market, delta > 0)
              },
            } : undefined}
          />
        ))}
        {tab === 'us' && query.trim() ? (
          <UsSearch
            query={query}
            listed={new Set(markets.filter((m) => m.source === 'us').map((m) => m.market))}
            onAdd={(a) => {
              const code = onAddUs(a.symbol, a.name)
              if (code) {
                onSelect(code)
                setQuery('')
              }
              return code !== null
            }}
          />
        ) : (
          !rows.length && <div className="empty">{markets.length ? '검색 결과가 없습니다' : '불러오는 중…'}</div>
        )}
      </div>
      <div className="foot">
        시세: 빗썸 · 바이낸스 · Alpaca(IEX) · 차트:{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          TradingView Lightweight Charts
        </a>
      </div>
    </aside>
  )
  return onCloseSheet ? (
    <dialog ref={sheetRef} className="mobile-sheet market-sheet" aria-label="종목 선택"
      onCancel={(event) => { event.preventDefault(); onCloseSheet() }}>
      {content}
    </dialog>
  ) : content
}

interface RowProps {
  market: Market
  ticker?: Ticker
  selected: boolean
  favorite: boolean
  onSelect: (market: string) => void
  onToggleFav: (market: string) => void
  /** Present for user-added US stocks: removes the row from the list. */
  onRemove?: (market: string) => void
  reorder?: {
    editing: boolean
    canMoveUp: boolean
    canMoveDown: boolean
    dragging: boolean
    drop?: 'before' | 'after'
    start: (event: DragEvent<HTMLDivElement>) => void
    end: () => void
    over: (event: DragEvent<HTMLDivElement>) => void
    finish: (event: DragEvent<HTMLDivElement>) => void
    step: (delta: number) => void
  }
}

const Row = memo(function Row({ market, ticker, selected, favorite, onSelect, onToggleFav, onRemove, reorder }: RowProps) {
  const prev = useRef(ticker?.trade_price)
  const [flash, setFlash] = useState('')

  useEffect(() => {
    const p = ticker?.trade_price
    if (p !== undefined && prev.current !== undefined && p !== prev.current) {
      setFlash(p > prev.current ? 'flash-up' : 'flash-down')
      const id = setTimeout(() => setFlash(''), 500)
      prev.current = p
      return () => clearTimeout(id)
    }
    prev.current = p
  }, [ticker?.trade_price])

  const cls = !ticker || ticker.change === 'EVEN' ? '' : ticker.change === 'RISE' ? 'up' : 'down'
  return (
    <div className={`row ${selected ? 'sel' : ''} ${reorder?.editing ? 'row-order-editing' : ''} ${reorder?.dragging ? 'row-dragging' : ''} ${reorder?.drop ? `row-drop-${reorder.drop}` : ''}`}
      draggable={Boolean(reorder)} onDragStart={reorder?.start} onDragEnd={reorder?.end}
      onClick={() => onSelect(market.market)} onDragOver={reorder?.over} onDrop={reorder?.finish}>
      <button
        className={`star ${favorite ? 'on' : ''}`}
        title={favorite ? '관심종목 해제' : '관심종목 추가'}
        onClick={(e) => {
          e.stopPropagation()
          onToggleFav(market.market)
        }}
      >
        {favorite ? '★' : '☆'}
      </button>
      <div className="name">
        {reorder && (
          <button type="button" className="fav-grip"
            title="드래그 또는 Alt+↑/↓로 순서 변경"
            aria-label={`${market.korean_name} 순서 변경`}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
              event.preventDefault()
              reorder.step(event.key === 'ArrowUp' ? -1 : 1)
            }}>⠿</button>
        )}
        <b>{market.korean_name}</b>
        <small>
          {pairLabel(market.market)}
          {onRemove && (
            <button
              className="row-rm"
              title="목록에서 빼기"
              aria-label={`${market.base} 목록에서 빼기`}
              onClick={(e) => {
                e.stopPropagation()
                onRemove(market.market)
              }}
            >
              빼기
            </button>
          )}
        </small>
      </div>
      <span className={`num ${cls} ${flash}`}>{ticker ? formatPrice(ticker.trade_price, market.market) : '-'}</span>
      <span className={`num ${cls}`}>
        {ticker ? `${ticker.signed_change_rate > 0 ? '+' : ''}${(ticker.signed_change_rate * 100).toFixed(2)}%` : '-'}
      </span>
      <span className="num vol">{ticker ? formatVolume(ticker.acc_trade_price_24h, market.market) : '-'}</span>
      {reorder?.editing && <div className="favorite-order-actions" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="tb-btn" disabled={!reorder.canMoveUp}
          aria-label={`${market.korean_name} ${pairLabel(market.market)} 위로 이동`} onClick={() => reorder.step(-1)}>↑ 위</button>
        <button type="button" className="tb-btn" disabled={!reorder.canMoveDown}
          aria-label={`${market.korean_name} ${pairLabel(market.market)} 아래로 이동`} onClick={() => reorder.step(1)}>↓ 아래</button>
      </div>}
    </div>
  )
})

/** Search every listed US stock (downloaded on first use) and add one to the list. */
function UsSearch({ query, listed, onAdd }: { query: string; listed: Set<string>; onAdd: (a: UsAsset) => boolean }) {
  const [results, setResults] = useState<UsAsset[] | null>(null)
  const [error, setError] = useState(false)
  const [full, setFull] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError(false)
    // Debounce typing a little; the first call also downloads the symbol list.
    const id = setTimeout(() => {
      searchUsAssets(query)
        .then((r) => !cancelled && setResults(r))
        .catch(() => !cancelled && setError(true))
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
  }, [query])

  const others = (results ?? []).filter((a) => !listed.has(`US-${a.symbol}`))
  return (
    <div className="us-search">
      <div className="us-search-head">미국 전체 종목에서 찾기</div>
      {error && <div className="empty">종목 목록을 불러오지 못했습니다</div>}
      {!error && results === null && <div className="empty">종목 목록 불러오는 중…</div>}
      {!error && results !== null && !others.length && <div className="empty">추가할 종목이 없습니다</div>}
      {full && <div className="empty">목록이 가득 찼습니다 (최대 {MAX_EXTRA_US}개). 추가한 종목을 빼고 다시 시도하세요.</div>}
      {others.map((a) => (
        <button key={a.symbol} className="us-result" onClick={() => setFull(!onAdd(a))} title={a.name}>
          <b>{a.symbol}</b>
          <span>{cleanName(a.name)}</span>
          <em>+ 추가</em>
        </button>
      ))}
    </div>
  )
}
