import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  cleanName,
  formatPrice,
  formatVolume,
  isLegacyKoreanStock,
  isUserAddedUs,
  MAX_EXTRA_US,
  pairLabel,
  searchUsAssets,
  SOURCES,
  sourceOf,
  usStocksEnabled,
  type Market,
  type SourceId,
  type Ticker,
} from '../lib/market'
import { useDialogBackdrop } from '../hooks/useDialogBackdrop'
import { favoriteKey, type Preferences } from '../lib/accountPreferences'
import MarketIcon from './MarketIcon'

type Tab = SourceId | 'fav'
type SearchScope = Tab | 'all'
const SOURCE_NAMES: Record<SourceId, string> = { bithumb: '빗썸', binance: '바이낸스', us: '미국주식' }
type SortKey = 'value' | 'change' | 'price'
interface Sort {
  key: SortKey
  dir: 1 | -1 // 1 = ascending
}
const DEFAULT_SORT: Sort = { key: 'value', dir: -1 }
const MARKET_ROW_HEIGHT = 46
const MARKET_ROW_BUFFER = 6

type FavoriteSection = { id: string; name: string; codes: string[] }
const DEFAULT_SECTION = 'default'

function loadSections(preferences: Preferences): FavoriteSection[] {
  const codes = (value: unknown) => Array.isArray(value)
    ? [...new Set(value.filter(code => typeof code === 'string' && !isLegacyKoreanStock(code)))] : []
  const defaultSection = { id: DEFAULT_SECTION, name: '관심종목', codes: [] as string[] }
  try {
    const saved: unknown = JSON.parse(preferences.read(favoriteKey) ?? '[]')
    if (Array.isArray(saved)) return [{ ...defaultSection, codes: codes(saved) }]
    if (saved && typeof saved === 'object' && 'sections' in saved && Array.isArray(saved.sections)) {
      const seenIds = new Set<string>()
      const seenCodes = new Set<string>()
      const sections = saved.sections.flatMap((item): FavoriteSection[] => {
        if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim() || seenIds.has(item.id)) return []
        seenIds.add(item.id)
        const members = codes(item.codes).filter(code => !seenCodes.has(code))
        members.forEach(code => seenCodes.add(code))
        return [{ id: item.id, name: item.name, codes: members }]
      })
      return seenIds.has(DEFAULT_SECTION) ? sections : [defaultSection, ...sections]
    }
  } catch { /* use the default section */ }
  return [defaultSection]
}

interface Props {
  preferences: Preferences
  signedIn: boolean
  onFavoriteLocked: () => void
  markets: Market[]
  tickers: Record<string, Ticker>
  selected: string
  onSelect: (market: string) => void
  /** Add a searched US stock; returns its market code, or null when the list is full. */
  onAddUs: (symbol: string, name: string) => string | null
  onRemoveUs: (market: string) => void
  onCloseSheet?: () => void
}

export default function Watchlist({ preferences, signedIn, onFavoriteLocked, markets, tickers, selected, onSelect, onAddUs, onRemoveUs, onCloseSheet }: Props) {
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [tab, setTab] = useState<Tab>(() => sourceOf(selected).id)
  const [searchScope, setSearchScope] = useState<SearchScope>('all')
  const [highlighted, setHighlighted] = useState<string>()
  const [recent, setRecent] = useState<string[]>([])
  const [stockSearch, setStockSearch] = useState<{ term: string; markets: Market[]; failed?: boolean }>()
  const [stockLimitReached, setStockLimitReached] = useState(false)
  const term = query.trim().toLowerCase()
  const scope = term ? searchScope : tab
  const searchStocks = usStocksEnabled && Boolean(term) && (scope === 'all' || scope === 'us')
  const stockResult = searchStocks && stockSearch?.term === term ? stockSearch : undefined
  useEffect(() => {
    if (!searchStocks) return
    let cancelled = false
    const timer = setTimeout(() => {
      searchUsAssets(term).then(results => {
        if (cancelled) return
        setStockSearch({ term, markets: results.map(({ symbol, name }) => ({
          market: `US-${symbol}`, source: 'us', base: symbol, quote: 'USD', korean_name: cleanName(name), english_name: name,
        })) })
      }).catch(() => {
        if (!cancelled) setStockSearch({ term, markets: [], failed: true })
      })
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [searchStocks, term])
  const [initialSections] = useState(() => loadSections(preferences))
  const [sections, setSections] = useState(initialSections)
  const favorites = useMemo(() => sections.flatMap(section => section.codes), [sections])
  const [sectionEditor, setSectionEditor] = useState<{ id?: string; name: string }>()
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [listHeight, setListHeight] = useState(0)
  const sheetRef = useRef<HTMLDialogElement>(null)
  const backdrop = useDialogBackdrop(onCloseSheet)
  useLayoutEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = 0
  }, [onCloseSheet, scope, term, sort])
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      setListHeight(list.clientHeight)
      setScrollTop(list.scrollTop)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    measure()
    return () => observer.disconnect()
  }, [onCloseSheet])
  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet || !onCloseSheet) return
    sheet.showModal()
    return () => sheet.close()
  }, [onCloseSheet])
  const [dragged, setDragged] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ code: string; after: boolean } | null>(null)
  const [dropSection, setDropSection] = useState<string>()
  const manualOrder = scope === 'fav' && sort.key === 'value' && sort.dir === -1

  const clearDrag = () => {
    setDragged(null)
    setDropTarget(null)
    setDropSection(undefined)
  }
  const moveFavorite = (code: string, sectionId: string, target?: string, after = false) => {
    setSections(current => {
      const source = current.find(section => section.codes.includes(code))
      if (!source || code === target || (!target && source.id === sectionId) ||
          !current.some(section => section.id === sectionId)) return current
      return current.map(section => {
        if (section.id !== source.id && section.id !== sectionId) return section
        const next = section.codes.filter(item => item !== code)
        if (section.id === sectionId) {
          const index = target === undefined ? -1 : next.indexOf(target)
          next.splice(index < 0 ? next.length : index + Number(after), 0, code)
        }
        return { ...section, codes: next }
      })
    })
  }
  const lowerHalf = (event: DragEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return event.clientY >= rect.top + rect.height / 2
  }

  useEffect(() => {
    if (signedIn && sections !== initialSections) preferences.write(favoriteKey, JSON.stringify({ sections }))
  }, [sections, initialSections, preferences, signedIn])

  // Follow the selected market across exchanges (e.g. opened from an alert), unless on favorites.
  useEffect(() => {
    setTab((t) => (t === 'fav' ? t : sourceOf(selected).id))
  }, [selected])

  const toggleFav = (code: string) => {
    if (!signedIn) {
      onFavoriteLocked()
      return
    }
    setSections(current => {
      if (current.some(section => section.codes.includes(code))) {
        return current.map(section => section.codes.includes(code)
          ? { ...section, codes: section.codes.filter(item => item !== code) } : section)
      }
      return current.map(section => section.id === DEFAULT_SECTION ? { ...section, codes: [...section.codes, code] } : section)
    })
  }

  // Order by 24h trade value; re-sorting every tick would make rows jump, so only
  // re-sort when the market list, tab, query or the first tickers change.
  const tickersRef = useRef(tickers)
  tickersRef.current = tickers
  const tickerCount = Object.keys(tickers).length
  const changeCount = sort.key === 'change' ? Object.values(tickers).filter((ticker) => ticker.signed_change_rate != null).length : 0
  const knownMarkets = useMemo(() => new Map(markets.map(m => [m.market, m])), [markets])
  const rows = useMemo(() => {
    const q = term
    const t = tickersRef.current
    const matches = (m: Market) =>
      !q ||
      m.korean_name.toLowerCase().includes(q) ||
      m.english_name.toLowerCase().includes(q) ||
      m.market.toLowerCase().includes(q) || pairLabel(m.market).toLowerCase().includes(q)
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
    if (scope === 'fav') {
      // Favorites mix KRW, USDT and USD, so by default keep the order they were added in.
      const favs = favorites.map((c) => knownMarkets.get(c)).filter((m): m is Market => !!m && matches(m))
      return sort.key === 'value' && sort.dir === -1 ? favs : favs.sort(bySort)
    }
    const listed = markets.filter((m) => (scope === 'all' || m.source === scope) && matches(m))
    if (!q) return listed.sort(bySort)
    const rank = (m: Market) => {
      if ([m.base, m.market, pairLabel(m.market), m.korean_name, m.english_name].some(value => value.toLowerCase() === q)) return 0
      return m.base.toLowerCase().startsWith(q) ? 1 : 2
    }
    const additional = stockResult?.markets.filter(m => !knownMarkets.has(m.market)) ?? []
    return [...listed, ...additional].sort((a, b) => rank(a) - rank(b)
      || (scope === 'all' ? a.base.localeCompare(b.base) : bySort(a, b)))
    // tickerCount: re-sort once each source's first tickers arrive
  }, [markets, knownMarkets, scope, favorites, term, sort, stockResult, tickerCount > 0, Math.floor(tickerCount / 100), changeCount])

  // Click a column to sort by it (descending first); click again to flip; a third time resets.
  const onSort = (key: SortKey) =>
    setSort((cur) => {
      if (cur.key !== key) return { key, dir: -1 }
      if (cur.dir === -1) return { key, dir: 1 }
      return DEFAULT_SORT
    })
  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === -1 ? ' ▼' : ' ▲') : '')
  const windowSize = Math.ceil(listHeight / MARKET_ROW_HEIGHT) + 2 * MARKET_ROW_BUFFER + 1
  const rowStart = scope === 'fav' ? 0 : Math.max(0, Math.min(
    Math.floor(scrollTop / MARKET_ROW_HEIGHT) - MARKET_ROW_BUFFER, rows.length - windowSize,
  ))
  const rowEnd = scope === 'fav' ? rows.length : Math.min(rows.length, rowStart + windowSize)

  const openMarket = useCallback((market: Market) => {
    const code = knownMarkets.has(market.market) ? market.market : onAddUs(market.base, market.english_name)
    if (!code) { setStockLimitReached(true); return }
    setQuery('')
    setHighlighted(undefined)
    setStockLimitReached(false)
    if (code !== selected) {
      setRecent(current => [selected, ...current.filter(item => item !== selected && item !== code)].slice(0, 5))
    }
    onSelect(code)
  }, [knownMarkets, onAddUs, onSelect, selected])

  const renderRows = (items: Market[], section?: FavoriteSection) => items.map((m, index) => (
    <Row
      key={m.market}
      market={m}
      ticker={tickers[m.market]}
      selected={m.market === selected}
      highlighted={m.market === highlighted}
      showSource={scope === 'all'}
      favorite={favorites.includes(m.market)}
      onSelect={openMarket}
      onToggleFav={knownMarkets.has(m.market) ? toggleFav : undefined}
      onRemove={isUserAddedUs(m.market) ? onRemoveUs : undefined}
      sectionMove={section && sections.length > 1 ? (
        <select aria-label={`${m.korean_name} ${pairLabel(m.market)} 섹션 이동`} value={section.id}
          onChange={event => moveFavorite(m.market, event.target.value)}>
          {sections.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
        </select>
      ) : undefined}
      reorder={signedIn && section ? {
        canMoveUp: manualOrder && index > 0,
        canMoveDown: manualOrder && index + 1 < items.length,
        dragging: dragged === m.market,
        drop: dropTarget?.code === m.market ? (dropTarget.after ? 'after' : 'before') : undefined,
        start: (event) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', m.market)
          setDragged(m.market)
        },
        end: clearDrag,
        over: (event) => {
          if (!dragged || dragged === m.market || (!manualOrder && section.codes.includes(dragged))) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          setDropSection(undefined)
          const after = lowerHalf(event)
          setDropTarget(prev => prev?.code === m.market && prev.after === after ? prev : { code: m.market, after })
        },
        finish: (event) => {
          if (!dragged || (!manualOrder && section.codes.includes(dragged))) return
          event.preventDefault()
          moveFavorite(dragged, section.id, m.market, lowerHalf(event))
          clearDrag()
        },
        step: (delta) => {
          const target = items[index + delta]
          if (target) moveFavorite(m.market, section.id, target.market, delta > 0)
        },
      } : undefined}
    />
  ))
  const favoriteGroups = scope === 'fav' ? sections.map(section => ({
    section, items: rows.filter(row => section.codes.includes(row.market)),
  })) : []
  const keyboardRows = scope === 'fav' ? favoriteGroups.flatMap(group => group.items) : rows
  const currentResult = keyboardRows.find(row => row.market === highlighted)
  const recentMarkets = recent.filter(code => code !== selected).flatMap(code => knownMarkets.get(code) ?? [])
  const sectionForm = (label: string) => sectionEditor && (
    <form className="favorite-section-tools" onSubmit={event => {
      event.preventDefault()
      const name = sectionEditor.name.trim()
      if (!name) return
      const id = sectionEditor.id ?? crypto.randomUUID()
      setSections(current => sectionEditor.id
        ? current.map(section => section.id === id ? { ...section, name } : section)
        : [...current, { id, name, codes: [] }])
      setSectionEditor(undefined)
    }}>
      <input className="search" aria-label="섹션 이름" placeholder="섹션 이름" value={sectionEditor.name}
        maxLength={32} autoFocus onChange={event => setSectionEditor({ ...sectionEditor, name: event.target.value })}
        onKeyDown={event => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.stopPropagation()
            setSectionEditor(undefined)
          }
        }} />
      <button type="submit" className="tb-btn" disabled={!sectionEditor.name.trim()}>{label}</button>
      <button type="button" className="tb-btn" onClick={() => setSectionEditor(undefined)}>취소</button>
    </form>
  )

  const content = (
    <aside className="side" id="chart-watchlist">
      {!onCloseSheet && <h2 className="newspaper-watchlist-heading">종목 목록</h2>}
      {onCloseSheet && <div className="ap-head">
        <b>종목 선택</b>
        <button type="button" className="ap-x" onClick={onCloseSheet} aria-label="종목 목록 닫기">✕</button>
      </div>}
      <div className="side-head">
        <input
          className="search"
          aria-label="종목명 또는 심볼 검색"
          placeholder="종목명 또는 심볼 검색"
          value={query}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onChange={(e) => {
            if (!term) setSearchScope('all')
            setQuery(e.target.value)
            setHighlighted(undefined)
            setStockLimitReached(false)
          }}
          onKeyDown={(event) => {
            if (!term || event.nativeEvent.isComposing || !keyboardRows.length) return
            if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            if (event.key === 'Enter') {
              if (currentResult || !searchStocks || stockResult || keyboardRows[0].base.toLowerCase() === term) {
                openMarket(currentResult ?? keyboardRows[0])
              }
              return
            }
            const index = currentResult ? keyboardRows.indexOf(currentResult) : (event.key === 'ArrowDown' ? -1 : keyboardRows.length)
            const nextIndex = Math.max(0, Math.min(keyboardRows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
            const next = keyboardRows[nextIndex]
            setHighlighted(next.market)
            const list = listRef.current
            if (!list) return
            if (scope === 'fav') {
              list.querySelector(`[data-market="${CSS.escape(next.market)}"]`)?.scrollIntoView({ block: 'nearest' })
            } else {
              const start = nextIndex * MARKET_ROW_HEIGHT
              if (start < list.scrollTop) list.scrollTop = start
              else if (start + MARKET_ROW_HEIGHT > list.scrollTop + list.clientHeight) {
                list.scrollTop = start + MARKET_ROW_HEIGHT - list.clientHeight
              }
              setScrollTop(list.scrollTop)
            }
          }}
        />
        <span className="watchlist-announcement" role="status">
          {searchFocused && currentResult ? `${currentResult.korean_name}, ${pairLabel(currentResult.market)}, ${SOURCE_NAMES[currentResult.source]}` : ''}
        </span>
        <div className="tabs">
          {term && <button type="button" className={`tb-btn ${scope === 'all' ? 'on' : ''}`} aria-pressed={scope === 'all'}
            onClick={() => { setSearchScope('all'); setHighlighted(undefined) }}>전체 시장</button>}
          {SOURCES.map((s) => (
            <button key={s.id} className={`tb-btn ${scope === s.id ? 'on' : ''}`} aria-pressed={scope === s.id}
              onClick={() => { if (term) setSearchScope(s.id); else setTab(s.id); setHighlighted(undefined) }}>
              {s.label}
            </button>
          ))}
          <button className={`tb-btn ${scope === 'fav' ? 'on' : ''}`} aria-pressed={scope === 'fav'}
            onClick={() => { if (term) setSearchScope('fav'); else setTab('fav'); setHighlighted(undefined) }}>
            관심 {favorites.length}
          </button>
        </div>
        {!term && recentMarkets.length > 0 && <div className="watchlist-recent" aria-label="최근 본 종목">
          <span>최근 본 종목</span>
          {recentMarkets.map(m => <button type="button" className="tb-btn" key={m.market}
            onClick={() => openMarket(m)}>{pairLabel(m.market)}</button>)}
        </div>}
        {searchStocks && (!stockResult || stockResult.failed) && <small className="watchlist-search-status" role="status">
          {stockResult?.failed ? '미국 전체 종목을 불러오지 못했습니다.' : '미국 전체 종목 검색 중…'}
        </small>}
        {stockLimitReached && <small className="watchlist-search-status" role="alert">
          미국주식 목록이 가득 찼습니다 (최대 {MAX_EXTRA_US}개). 추가한 종목을 빼고 다시 시도하세요.
        </small>}
      </div>
      {scope === 'fav' && !manualOrder && (
        <button className="tb-btn" onClick={() => setSort(DEFAULT_SORT)}>저장한 순서로 보기</button>
      )}
      {scope === 'fav' && signedIn && <div className="favorite-section-tools">
        <button type="button" className="tb-btn" onClick={() => setSectionEditor({ name: '' })}>+ 섹션 추가</button>
      </div>}
      {scope === 'fav' && signedIn && sectionEditor && !sectionEditor.id && sectionForm('추가')}
      <div className="list-head">
        <i />
        <i>종목</i>
        {scope === 'all' ? <><i>현재가</i><i>전일대비</i><i>거래대금</i></> : <>
        <button className={`sort-btn ${sort.key === 'price' ? 'on' : ''}`} onClick={() => onSort('price')}>
          현재가{arrow('price')}
        </button>
        <button className={`sort-btn ${sort.key === 'change' ? 'on' : ''}`} onClick={() => onSort('change')}>
          전일대비
          {arrow('change')}
        </button>
        <button className={`sort-btn ${sort.key === 'value' ? 'on' : ''}`} onClick={() => onSort('value')}>
          거래대금{arrow('value')}
        </button>
        </>}
      </div>
      <div className="list" role="region" aria-label="종목 목록" tabIndex={0}
        ref={listRef} onScroll={event => setScrollTop(event.currentTarget.scrollTop)}>
        {scope === 'fav' && signedIn ? favoriteGroups.map(({ section, items }) => (
          <section key={section.id} aria-label={section.name}>
            <header className={`favorite-section-heading${dropSection === section.id ? ' is-drop-target' : ''}`}
              onDragOver={event => {
                if (!dragged) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropTarget(null)
                setDropSection(section.id)
              }}
              onDragLeave={event => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropSection(undefined)
              }}
              onDrop={event => {
                if (!dragged) return
                event.preventDefault()
                moveFavorite(dragged, section.id)
                clearDrag()
              }}>
              {sectionEditor?.id === section.id ? sectionForm('변경') : (
                <button type="button" className="favorite-section-name" title="클릭해서 섹션 이름 변경"
                  onClick={() => setSectionEditor({ id: section.id, name: section.name })}>{section.name}</button>
              )}
            </header>
            {renderRows(items, section)}
          </section>
        )) : <>
          {rowStart > 0 && <div aria-hidden="true" style={{ height: rowStart * MARKET_ROW_HEIGHT }} />}
          {renderRows(rows.slice(rowStart, rowEnd))}
          {rowEnd < rows.length && <div aria-hidden="true" style={{ height: (rows.length - rowEnd) * MARKET_ROW_HEIGHT }} />}
        </>}
        {!rows.length && (!searchStocks || stockResult) && <div className="empty">
            {scope === 'fav' && !signedIn ? '로그인하면 저장한 관심종목을 볼 수 있습니다.'
              : scope === 'fav' && !term && !favorites.length ? '종목 옆 별을 눌러 관심종목에 추가하세요.'
              : markets.length ? '검색 결과가 없습니다' : '불러오는 중…'}
        </div>}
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
    <dialog ref={sheetRef} className="mobile-sheet market-sheet" aria-label="종목 선택" {...backdrop}
      onCancel={(event) => { event.preventDefault(); onCloseSheet() }}>
      {content}
    </dialog>
  ) : content
}

interface RowProps {
  market: Market
  ticker?: Ticker
  selected: boolean
  highlighted: boolean
  showSource: boolean
  favorite: boolean
  onSelect: (market: Market) => void
  onToggleFav?: (market: string) => void
  /** Present for user-added US stocks: removes the row from the list. */
  onRemove?: (market: string) => void
  sectionMove?: React.ReactNode
  reorder?: {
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

const Row = memo(function Row({ market, ticker, selected, highlighted, showSource, favorite, onSelect, onToggleFav, onRemove, reorder, sectionMove }: RowProps) {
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
    <div className={`row ${selected ? 'sel' : ''} ${highlighted ? 'row-highlighted' : ''} ${reorder ? 'row-order-editing' : ''} ${reorder?.dragging ? 'row-dragging' : ''} ${reorder?.drop ? `row-drop-${reorder.drop}` : ''}`}
      data-market={market.market}
      draggable={Boolean(reorder)} onDragStart={reorder?.start} onDragEnd={reorder?.end}
      onClick={() => onSelect(market)} onDragOver={reorder?.over} onDrop={reorder?.finish}>
      {onToggleFav ? <button
        className={`star ${favorite ? 'on' : ''}`}
        title={favorite ? '관심종목 해제' : '관심종목 추가'}
        onClick={(e) => {
          e.stopPropagation()
          onToggleFav(market.market)
        }}
      >
        {favorite ? '★' : '☆'}
      </button> : <span />}
      <div className="watchlist-symbol">
        {reorder && <span className="fav-grip" aria-hidden="true">⠿</span>}
        <MarketIcon symbol={market.base} stock={market.market.startsWith('US-')} />
        <div className="name">
          <button type="button" className="watchlist-open-market" aria-current={selected ? 'true' : undefined}
            title={market.korean_name}
            aria-label={`${market.korean_name} ${pairLabel(market.market)} ${SOURCE_NAMES[market.source]}`}
            onClick={(event) => { event.stopPropagation(); onSelect(market) }}>
            {market.korean_name}
          </button>
          <small>
            <span>{pairLabel(market.market)}</span>
            {showSource && <span className="watchlist-source">{SOURCE_NAMES[market.source]}</span>}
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
      </div>
      <span className={`num ${cls} ${flash}`}>{ticker ? formatPrice(ticker.trade_price, market.market) : '-'}</span>
      <span className={`num ${cls}`}>
        {ticker?.signed_change_rate != null ? `${ticker.signed_change_rate > 0 ? '+' : ''}${(ticker.signed_change_rate * 100).toFixed(2)}%` : '-'}
      </span>
      <span className="num vol">{ticker ? formatVolume(ticker.acc_trade_price_24h, market.market) : '-'}</span>
      {sectionMove && <div className="favorite-section-move" onClick={event => event.stopPropagation()}>{sectionMove}</div>}
      {reorder && <div className="favorite-order-actions" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="tb-btn" disabled={!reorder.canMoveUp}
          aria-label={`${market.korean_name} ${pairLabel(market.market)} 위로 이동`} onClick={() => reorder.step(-1)}>↑ 위</button>
        <button type="button" className="tb-btn" disabled={!reorder.canMoveDown}
          aria-label={`${market.korean_name} ${pairLabel(market.market)} 아래로 이동`} onClick={() => reorder.step(1)}>↓ 아래</button>
      </div>}
    </div>
  )
})
