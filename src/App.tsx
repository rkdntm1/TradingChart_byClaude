import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import AlertPanel from './components/AlertPanel'
import Chart, { type ChartKind } from './components/Chart'
import ChartErrorBoundary from './components/ChartErrorBoundary'
import Toasts from './components/Toasts'
import { useAlerts } from './hooks/useAlerts'
import { INDICATORS, normalizeParams, type IndicatorId, type IndicatorParams } from './lib/chartIndicators'
import type { Zone } from './lib/priceZones'
import IndicatorSettings from './components/IndicatorSettings'
import CompareChart from './components/CompareChart'
import AnalysisDialog from './components/AnalysisDialog'
import AssetRankings from './components/AssetRankings'
import MarketIndexes from './components/MarketIndexes'
import DailyFortune from './components/DailyFortune'
import BitcoinFortune from './components/BitcoinFortune'
import MarketSentiment from './components/MarketSentiment'
import KimchiPremium from './components/KimchiPremium'
import mascotArrivalImage from './assets/mascot-arrival.png'
import mascotFarewellImage from './assets/mascot-farewell.png'
import Tooltips from './components/Tooltips'
import Watchlist from './components/Watchlist'
import MarketIcon from './components/MarketIcon'
import OptionPicker from './components/OptionPicker'
import Snowfall, { type SnowfallMode } from './components/Snowfall'
import AccountDialog, { type AccountDialogMode, type AccountGate } from './components/AccountDialog'
import BirthDetailsDialog from './components/BirthDetailsDialog'
import TalkDialog from './components/TalkDialog'
import TalkProfileDialog from './components/TalkProfileDialog'
import TalkAvatar from './components/TalkAvatar'
import { loadTalkMentions, loadTalkProfile, type TalkMention, type TalkProfile } from './lib/talk'
import type { BirthDetails } from './lib/cloudPreferences'
import { useAccount } from './hooks/useAccount'
import { browserPreferences, guestPreferences, type Preferences } from './lib/accountPreferences'
import { accountIdentifier, supabase } from './lib/supabase'
import { useMarketData } from './hooks/useMarketData'
import { LAYOUTS, useChartLayout, type LayoutId } from './hooks/useChartLayout'
import {
  baseOf,
  formatPrice,
  formatVolume,
  INTERVALS,
  pairLabel,
  priceDecimals,
  US_SESSION_LABEL,
  usSession,
} from './lib/market'
import './App.css'
import './newspaper.css'
import './classic-workspace.css'

const query = new URLSearchParams(window.location.search)
const chartPreview = query.get('style') === 'compact' || query.get('zones') === 'preview' || query.get('latest') === 'preview'
const authFailed = query.has('error') || new URLSearchParams(window.location.hash.slice(1)).has('error')
const THEMES = [
  { id: 'newspaper', label: '신문 테마' },
  { id: 'classic', label: '클래식 테마' },
] as const
type Theme = typeof THEMES[number]['id']

function usePersisted<T extends string>(key: string, initial: T, fallbackKey?: string, store = browserPreferences) {
  const [value, setValue] = useState<T>(() => {
    const saved = store.read(key) ?? (fallbackKey ? store.read(fallbackKey) : null)
    return (saved as T | null) ?? initial
  })
  // Only store user changes so existing local settings can be imported into an unused account.
  const [original] = useState(value)
  useEffect(() => {
    if (value !== original || store.read(key) !== null) store.write(key, value)
  }, [key, original, store, value])
  return [value, setValue] as const
}

const EMPTY: { id: string; price: number }[] = []
const MIN_WATCHLIST_WIDTH = 320
const MAX_WATCHLIST_WIDTH = 520

function clampWatchlistWidth(width: number) {
  return Math.min(MAX_WATCHLIST_WIDTH, Math.max(MIN_WATCHLIST_WIDTH, Math.round(width)))
}

/** True while the viewport is phone/tablet sized (matches the CSS breakpoint). */
function useNarrow(query = '(max-width: 900px)') {
  const [narrow, setNarrow] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return narrow
}

/** Small schematic of each layout for the toolbar buttons. */
function LayoutIcon({ id }: { id: LayoutId }) {
  const box = { x: 1.5, y: 2.5, w: 15, h: 13 }
  const lines =
    id === '2h' ? ['M9 2.5v13'] : id === '2v' ? ['M1.5 9h15'] : id === '4' ? ['M9 2.5v13', 'M1.5 9h15'] : []
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="1.5" />
      {lines.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export default function App() {
  const account = useAccount()
  const [theme, setTheme] = usePersisted<Theme>('chartview:appearance', 'newspaper')
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-newspaper', theme === 'newspaper')
    return () => document.documentElement.removeAttribute('data-newspaper')
  }, [theme])
  const [mode, setMode] = useState<AccountDialogMode | null>(authFailed ? 'login' : null)
  const [birthMode, setBirthMode] = useState<'account' | 'fortune' | null>(null)
  const [talk, setTalk] = useState<{ userId: string; mention?: TalkMention }>()
  const [profileEditorUserId, setProfileEditorUserId] = useState<string | null>(null)
  const [savedTalkProfile, setSavedTalkProfile] = useState<TalkProfile>()
  const userId = account.user?.id
  const [inbox, setInbox] = useState<{ userId: string; mentions: TalkMention[]; unavailable?: boolean }>()
  const talkInbox = inbox?.userId === userId ? inbox : undefined
  useEffect(() => {
    if (!userId) return
    let active = true
    let timer: number
    const refresh = async () => {
      try {
        const mentions = await loadTalkMentions(userId)
        if (active) setInbox({ userId, mentions })
      } catch {
        if (active) setInbox(previous => ({
          userId, mentions: previous?.userId === userId ? previous.mentions : [], unavailable: true,
        }))
      } finally {
        if (active) timer = window.setTimeout(refresh, 10000)
      }
    }
    void refresh()
    return () => { active = false; window.clearTimeout(timer) }
  }, [userId])
  const talkProfile = savedTalkProfile?.user_id === userId ? savedTalkProfile : undefined
  useEffect(() => {
    if (!userId) return
    let active = true
    void loadTalkProfile(userId).then(profile => {
      if (active) setSavedTalkProfile(current => current?.user_id === userId ? current : profile)
    }).catch(() => {})
    return () => { active = false }
  }, [userId])
  const openTalkProfile = () => {
    if (account.user) setProfileEditorUserId(account.user.id)
  }
  const [fortuneRequest, setFortuneRequest] = useState(0)
  const openFortune = () => setFortuneRequest(value => value + 1)
  const birth = account.profile?.gender ? account.profile : undefined
  const openBirthDetails = () => {
    if (account.profile) setBirthMode('fortune')
    else setMode(account.user ? 'account' : {
      title: '나만의 재물운 보기', description: '로그인하면 사주 정보를 저장하고 나만의 재물운을 볼 수 있습니다.',
    })
  }
  const [loginError, setLoginError] = useState(authFailed)
  const close = useCallback(() => {
    setMode(null)
    setLoginError(false)
  }, [])
  const dialogMode = mode === 'account' && !account.user ? null : mode === 'login' && account.user ? 'account' : mode
  const askLogin = (gate: AccountGate) => setMode(account.user ? 'account' : gate)
  const profile = account.user?.user_metadata
  const userLabel = [accountIdentifier(account.user?.email), profile?.full_name, profile?.name, profile?.preferred_username]
    .find((value): value is string => typeof value === 'string' && value.length > 0)
  const status = account.loadFailed ? '계정 설정을 불러오지 못했습니다.'
    : !account.store ? '계정 설정을 불러오는 중…'
      : account.syncStatus === 'saving' ? '계정에 저장 중…'
        : account.syncStatus === 'drawing-limit' ? '계정의 드로잉 한도로 일부 변경이 이 기기에만 보관 중입니다.'
          : account.syncStatus === 'error' ? '저장하지 못했습니다. 연결이 복구되면 다시 시도합니다.' : undefined

  return <>
    <ChartView key={account.store ? account.user?.id : 'guest'}
      preferences={account.store ?? guestPreferences} signedIn={Boolean(account.store)}
      theme={theme} onThemeChange={setTheme}
      birth={birth} fortuneRequest={fortuneRequest} onPersonal={openBirthDetails}
      onFortune={account.user ? openFortune : undefined}
      onTalk={() => {
        if (account.user) setTalk({ userId: account.user.id })
        else askLogin({ title: 'Talk', description: '로그인하면 게시글과 사진을 올리고 댓글을 달 수 있습니다.' })
      }}
      showFortune={account.user !== undefined && (!account.user || Boolean(account.profile) || account.loadFailed)}
      accountLabel={account.user ? '내 계정' : '로그인'}
      accountAvatar={talkProfile?.avatar_path}
      mentions={talkInbox?.mentions ?? []} mentionsUnavailable={Boolean(talkInbox?.unavailable)}
      mentionUserId={userId}
      onTalkMention={mention => { if (userId) setTalk({ userId, mention }) }}
      onAccount={() => setMode(account.user ? 'account' : 'login')} onLocked={askLogin} />
    {dialogMode && !birthMode && <AccountDialog mode={dialogMode} onClose={close} onLogin={() => setMode('login')}
      userLabel={userLabel ?? account.profile?.account_name ?? 'V.C. 회원'}
      talkProfile={talkProfile}
      onBirthDetails={account.profile ? () => setBirthMode('account') : undefined}
      onEditProfile={account.user ? openTalkProfile : undefined}
      hasBirthDetails={Boolean(birth)}
      status={status} error={loginError ? '로그인이 취소됐거나 완료되지 않았습니다.' : undefined}
      onRetry={account.loadFailed ? account.retry : account.syncStatus === 'error' && account.store
        ? () => { void account.store?.flush() } : undefined}
      onSignOut={async () => {
        setMode('account')
        await account.store?.flush()
        const result = await supabase?.auth.signOut({ scope: 'local' })
        if (result?.error) return '로그아웃하지 못했습니다. 다시 시도해 주세요.'
        setFortuneRequest(0)
        setTalk(undefined)
        setProfileEditorUserId(null)
        setSavedTalkProfile(undefined)
        setInbox(undefined)
        close()
      }} />}
    {talk && talk.userId === userId && <TalkDialog key={`talk:${talk.userId}:${talk.mention?.id ?? 'feed'}`}
      userId={talk.userId} ownProfile={talkProfile} mention={talk.mention}
      onEditProfile={openTalkProfile} onClose={() => setTalk(undefined)} />}
    {birthMode && account.profile && <BirthDetailsDialog key={`birth:${account.user?.id}`} birth={birth}
      onClose={() => setBirthMode(null)} onSave={async details => {
        await account.saveBirthDetails(details)
        setBirthMode(null)
        if (birthMode === 'fortune') openFortune()
      }} />}
    {account.user && profileEditorUserId === account.user.id && <TalkProfileDialog key={`talk-profile:${profileEditorUserId}`}
      userId={profileEditorUserId} onClose={() => setProfileEditorUserId(null)} onSave={profile => {
        setSavedTalkProfile(profile)
        setProfileEditorUserId(null)
      }} />}
  </>
}

function ChartView({ preferences, signedIn, theme, onThemeChange, accountLabel, accountAvatar, onAccount, onLocked, birth, fortuneRequest, onFortune, onTalk, onPersonal, showFortune, mentions, mentionsUnavailable, mentionUserId, onTalkMention }: {
  birth?: BirthDetails
  fortuneRequest: number
  onFortune?: () => void
  onTalk: () => void
  onPersonal: () => void
  showFortune: boolean
  preferences: Preferences
  signedIn: boolean
  theme: Theme
  onThemeChange: (theme: Theme) => void
  accountLabel: string
  accountAvatar?: string | null
  mentions: TalkMention[]
  mentionsUnavailable: boolean
  mentionUserId?: string
  onTalkMention: (mention: TalkMention) => void
  onAccount: () => void
  onLocked: (gate: AccountGate) => void
}) {
  // Up to four charts; the active one is what the header, market list and toolbar control.
  const [syncCharts, setSyncCharts] = usePersisted<'on' | 'off'>('chartview:sync', 'off')
  const { layout, setLayout, count, cells, activeIndex, setActive, market, interval, setMarket, setInterval } =
    useChartLayout(syncCharts === 'on')
  const [chartKind, setChartKind] = usePersisted<ChartKind>('chartview:kind', 'candles')
  const [chartSync] = useState(() => new EventTarget())
  // Phones: only the active chart is mounted (no hidden charts holding data connections).
  const narrow = useNarrow()
  const classicDesktop = theme === 'classic' && !narrow
  const classicMobile = theme === 'classic' && narrow
  const [classicWatchlist, setClassicWatchlist] = usePersisted<'shown' | 'hidden'>('chartview:classic-watchlist', 'shown')
  const watchlistHidden = classicDesktop && classicWatchlist === 'hidden'
  const [indicatorStr, setIndicatorStr] = usePersisted<string>('chartview:indicators', 'ma,rsi', undefined, preferences)
  const [showSwings, setShowSwings] = usePersisted<'on' | 'off'>('chartview:swings', 'on', undefined, preferences)
  const [showVolumeSpikes, setShowVolumeSpikes] = usePersisted<'on' | 'off'>('chartview:volume-spikes', 'on')
  const [christmasBackground, setChristmasBackground] = usePersisted<'auto' | 'on' | 'off'>('chartview:christmas-background', 'auto')
  const [snowfall, setSnowfall] = usePersisted<SnowfallMode>('chartview:snowfall', 'screen')
  const [showHalvings, setShowHalvings] = usePersisted<'on' | 'off'>('chartview:btc-halvings', 'on')
  const [showDrawings, setShowDrawings] = usePersisted<'on' | 'off'>('chartview:show-drawings', 'on', undefined, preferences)
  const [buyZones, setBuyZones] = usePersisted<'on' | 'off'>('chartview:preview-buy-zones', 'on', 'chartview:preview-zones', preferences)
  const [sellZones, setSellZones] = usePersisted<'on' | 'off'>('chartview:preview-sell-zones', 'on', 'chartview:preview-zones', preferences)
  const [rsiShading, setRsiShading] = usePersisted<'on' | 'off'>('chartview:rsi-shading', 'on', undefined, preferences)
  const [rsiDivergence, setRsiDivergence] = usePersisted<'on' | 'off'>('chartview:rsi-divergence', 'on')
  const toggleZones = (side: Zone['side']) => {
    if (!signedIn) {
      onLocked({ title: '매수·매도 후보 표시', description: '차트에 매수·매도 후보를 표시하려면 로그인해 주세요.' })
      return
    }
    const set = side === 'support' ? setBuyZones : setSellZones
    set(value => value === 'on' ? 'off' : 'on')
  }
  const [showMascot, setShowMascot] = usePersisted<'on' | 'off'>('chartview:mascot', 'on')
  const [mascotNotice, setMascotNotice] = useState<'on' | 'off' | null>(null)
  useEffect(() => {
    if (!mascotNotice) return
    const timer = window.setTimeout(() => setMascotNotice(null), 2000)
    return () => window.clearTimeout(timer)
  }, [mascotNotice])
  const toggleMascot = () => {
    const next = showMascot === 'on' ? 'off' : 'on'
    setShowMascot(next)
    setMascotNotice(next)
  }
  const indicators = useMemo(
    () => indicatorStr.split(',').filter((s): s is IndicatorId => INDICATORS.some((d) => d.id === s)),
    [indicatorStr],
  )
  const toggleIndicator = (id: IndicatorId) =>
    setIndicatorStr((prev) => {
      const cur = prev.split(',').filter(Boolean)
      return (cur.includes(id) ? cur.filter((i) => i !== id) : [...cur, id]).join(',')
    })
  const { markets, tickers, addUsMarket, removeUsMarket } = useMarketData()

  const nameOf = useCallback(
    (code: string) => markets.find((m) => m.market === code)?.korean_name ?? baseOf(code),
    [markets],
  )
  const { active, history, addAlert, removeAlert, acknowledgeHistory, toasts, dismissToast } = useAlerts(
    tickers,
    nameOf,
    setMarket,
  )
  const [drawingLimitOpen, setDrawingLimitOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const mentionReadKey = `chartview:mentions-seen:${mentionUserId ?? ''}`
  const [seenMentions, setSeenMentions] = useState<{ key: string; id: number }>()
  const lastSeenMention = seenMentions?.key === mentionReadKey
    ? seenMentions.id : Number(browserPreferences.read(mentionReadKey)) || 0
  const unreadMentions = mentions.filter(mention => mention.id > lastSeenMention)
  const unreadPriceAlerts = useMemo(() => history.filter(alert => !alert.read), [history])
  const unreadCount = alertsOpen ? 0 : unreadMentions.length + unreadPriceAlerts.length

  // Indicator periods etc., saved as JSON and validated on load.
  const [indicatorParams, setIndicatorParams] = useState<IndicatorParams>(() => {
    try {
      return normalizeParams(JSON.parse(preferences.read('chartview:indicator-params') ?? 'null'))
    } catch {
      return normalizeParams(null)
    }
  })
  const applyIndicatorParams = useCallback((p: IndicatorParams) => {
    setIndicatorParams(p)
    preferences.write('chartview:indicator-params', JSON.stringify(p))
  }, [preferences])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const [marketsOpen, setMarketsOpen] = useState(false)
  const closeMarkets = useCallback(() => setMarketsOpen(false), [])
  const selectMarket = useCallback((code: string) => {
    setMarket(code)
    closeMarkets()
    // Let the modal close and restore focus before moving the page.
    if (narrow) requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  }, [closeMarkets, narrow, setMarket])
  const addSearchedStock = useCallback((symbol: string, name: string) => addUsMarket(symbol, name)?.market ?? null, [addUsMarket])
  const [compareOpen, setCompareOpen] = useState(false)
  const [assetRankingsOpen, setAssetRankingsOpen] = useState(false)
  const [marketIndexesOpen, setMarketIndexesOpen] = useState(false)
  const [chartOnly, setChartOnly] = useState(false)
  const [savedWatchlistWidth, setSavedWatchlistWidth] = usePersisted<string>('chartview:watchlist-width', '')
  const [draggedWatchlistWidth, setDraggedWatchlistWidth] = useState<number>()
  const watchlistDrag = useRef({ x: 0, width: 0 })
  const canResizeWatchlist = !narrow && !watchlistHidden && !chartOnly
  const defaultWatchlistWidth = classicDesktop ? 350 : 380
  const watchlistWidth = clampWatchlistWidth(
    draggedWatchlistWidth ?? (Number(savedWatchlistWidth) || defaultWatchlistWidth),
  )
  const singleChart = narrow || chartOnly
  const chartKindPicker = (className: string) => (
    <select className={className} aria-label="차트 종류" value={chartKind} onChange={(event) => setChartKind(event.target.value as ChartKind)}>
      <option value="candles">캔들</option>
      <option value="line">라인</option>
      <option value="heikin">하이킨아시</option>
    </select>
  )

  useEffect(() => {
    const onFullscreen = () => {
      if (!document.fullscreenElement) setChartOnly(false)
    }
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [])

  const exitChartOnly = useCallback(() => {
    setChartOnly(false)
    if (document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen().catch(() => {})
    }
  }, [])

  const enterChartOnly = (index: number) => {
    if (index !== activeIndex) setActive(index)
    setChartOnly(true)
    if (!classicMobile && document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {})
    }
  }

  useEffect(() => {
    if (!chartOnly) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) exitChartOnly()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chartOnly, exitChartOnly])
  const closeAlerts = useCallback(() => {
    setAlertsOpen(false)
    if (unreadPriceAlerts.length) acknowledgeHistory(unreadPriceAlerts.map(alert => alert.id))
    if (mentionUserId && unreadMentions.length) {
      const id = Math.max(...unreadMentions.map(mention => mention.id))
      setSeenMentions({ key: mentionReadKey, id })
      browserPreferences.write(mentionReadKey, String(id))
    }
  }, [acknowledgeHistory, unreadPriceAlerts, mentionReadKey, mentionUserId, unreadMentions])
  const alertPricesByMarket = useMemo(() => {
    const map: Record<string, typeof EMPTY> = {}
    for (const a of active) (map[a.market] ??= []).push({ id: a.id, price: a.price })
    return map
  }, [active])
  const addAlertFor = (code: string, price: number) => {
    const cur = tickers[code]?.trade_price
    // Chart clicks give arbitrary decimals; round to the coin's price precision.
    if (cur !== undefined) addAlert(code, +price.toFixed(priceDecimals(code, cur)), cur)
  }

  /** US stocks: false while closed or on a holiday (no trade in 30 minutes during a session). */
  const isMarketOpen = (code: string) => {
    if (!code.startsWith('US-')) return true
    const s = usSession()
    const ts = tickers[code]?.timestamp
    const stale = ts !== undefined && Date.now() - ts > 30 * 60 * 1000
    return s !== 'closed' && !stale
  }

  const info = markets.find((m) => m.market === market)
  const t = tickers[market]
  const cls = !t || t.change === 'EVEN' ? '' : t.change === 'RISE' ? 'up' : 'down'
  const sign = (t?.signed_change_price ?? 0) > 0 ? '+' : ''

  // US stocks: is the market trading right now? A session with no trade in the
  // last 30 minutes is shown as a holiday (exchange holidays aren't in our clock).
  const isUs = market.startsWith('US-')
  const session = isUs ? usSession() : null
  const staleMs = t?.timestamp ? Date.now() - t.timestamp : null
  const holiday = session && session !== 'closed' && staleMs !== null && staleMs > 30 * 60 * 1000
  const lastTrade = t?.timestamp
    ? new Date(t.timestamp).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null
  const symbolTitle = <span className="symbol-title">
    <MarketIcon symbol={info?.base ?? baseOf(market)} stock={isUs} />
    <span className="symbol-name">{info?.korean_name ?? market}</span>
  </span>

  const toggleChartSync = () => {
    const enable = syncCharts !== 'on'
    if (enable) setInterval(interval, true)
    setSyncCharts(enable ? 'on' : 'off')
  }

  useEffect(() => {
    document.title = t ? `${formatPrice(t.trade_price, market)} ${pairLabel(market)} · V.C.` : 'V.C. — View Chart'
  }, [t, market])

  const marketTools = (
    <div className="topbar-market">
      {!isUs && <div className="market-badges">
        <MarketSentiment />
        <KimchiPremium base={baseOf(market)} tickers={tickers} />
      </div>}
      <div className="market-social-actions">
        {!isUs && <BitcoinFortune />}
        {onFortune && <button type="button" className="bitcoin-fortune-trigger daily-fortune-trigger"
          aria-haspopup="dialog" onClick={onFortune}>
          <span className="fortune-pouch-icon" aria-hidden="true">福</span>
          재물운
        </button>}
        <button type="button" className="tb-btn talk-trigger" aria-haspopup="dialog" onClick={onTalk}>Talk</button>
        <button type="button" className="tb-btn asset-rankings-trigger" aria-haspopup="dialog"
          onClick={() => setAssetRankingsOpen(true)}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor"
            strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M2 13.5h12M4 10.5V8m4 2.5V5m4 5.5V2.5" />
          </svg>
          시총
        </button>
        <button type="button" className="tb-btn market-index-trigger" aria-haspopup="dialog"
          onClick={() => setMarketIndexesOpen(true)}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor"
            strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 2v11h12m-9-3 3-3 2 1 4-4" />
          </svg>
          도미
        </button>
      </div>
    </div>
  )
  const marketStats = t && (
    <div className="stats">
      <div>
        고가<b className="up">{formatPrice(t.high_price, market)}</b>
      </div>
      <div>
        저가<b className="down">{formatPrice(t.low_price, market)}</b>
      </div>
      <div>
        거래대금(24H)<b>{formatVolume(t.acc_trade_price_24h, market)}</b>
      </div>
    </div>
  )

  const symbolQuote = t && <>
    <span className={`symbol-price ${cls}`}>{formatPrice(t.trade_price, market)}</span>
    <span className={`symbol-change ${cls}`}>
      {t.signed_change_rate === null || t.signed_change_price === null
        ? '-'
        : `${sign}${(t.signed_change_rate * 100).toFixed(2)}% ${sign}${formatPrice(t.signed_change_price, market, t.trade_price)}`}
    </span>
  </>
  const symbolSession = session && (
    <span
      className={`mkt-status ${holiday ? 'closed' : session}`}
      title={lastTrade ? `최근 체결 ${lastTrade} (한국 시간)` : undefined}
    >
      {holiday ? '휴장·거래 없음' : US_SESSION_LABEL[session]}
      {lastTrade && <small> · 최근 체결 {lastTrade}</small>}
    </span>
  )

  return (
    <div className={`app${chartOnly ? ' chart-only' : ''}${classicDesktop ? ' classic-workspace' : ''}${classicMobile ? ' classic-mobile' : ''}${watchlistHidden ? ' watchlist-hidden' : ''}${canResizeWatchlist ? ' watchlist-resizable' : ''}`}
      style={canResizeWatchlist ? { '--watchlist-width': `${watchlistWidth}px` } as CSSProperties : undefined}>
      <header className="topbar">
        <div className="brand">
          <img className="brand-mark" src={`${import.meta.env.BASE_URL}chartview-mark.svg?v=2`} width="24" height="24" alt="" />
          <span>V.C.</span>
        </div>
        <div className="symbol">
          {narrow ? (
            <button type="button" className="symbol-picker" aria-label="종목 검색 및 관심 목록"
              aria-haspopup="dialog" onClick={() => setMarketsOpen(true)}>
              {symbolTitle}
              <span className="symbol-code">{pairLabel(market)}</span>
              <span className="symbol-picker-chevron" aria-hidden="true">▾</span>
            </button>
          ) : <>
            {symbolTitle}
            <span className="symbol-code">{pairLabel(market)}</span>
          </>}
          {!classicMobile && symbolSession}
          {!classicMobile && symbolQuote}
        </div>
        {theme === 'classic' ? <details className="classic-market-menu">
          <summary className="tb-btn">시장 메뉴</summary>
          <div className="classic-market-panel">
            {classicMobile && (t || session) && <div className="classic-mobile-quote">{symbolQuote}{symbolSession}</div>}
            {marketTools}{marketStats}
          </div>
        </details> : marketTools}
        <div className="top-right">
          {theme === 'newspaper' && marketStats}
          {classicDesktop && <button type="button" className="tb-btn classic-watchlist-toggle"
            aria-controls="chart-watchlist" aria-expanded={!watchlistHidden}
            onClick={() => setClassicWatchlist(value => value === 'shown' ? 'hidden' : 'shown')}>
            {watchlistHidden ? '종목 목록 열기' : '종목 목록 접기'}
          </button>}
          <OptionPicker label="테마 변경" className="theme-picker" value={theme} options={THEMES} onChange={onThemeChange}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="3" y="4" width="14" height="12" rx="1" />
              <path d="M6 7.5h8M6 11h3m2 0h3m-8 2.5h3m2 0h3" />
            </svg>
            <span>테마 변경</span>
          </OptionPicker>
          <button
            className={`bell ${alertsOpen ? 'on' : ''}`}
            data-alert-toggle
            aria-label={`알림 (새 알림 ${unreadCount}개)`}
            title="알림"
            aria-expanded={alertsOpen}
            onClick={() => alertsOpen ? closeAlerts() : setAlertsOpen(true)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unreadCount > 0 && <span className="badge">{unreadCount}</span>}
          </button>
          <button type="button" className="tb-btn account-trigger" aria-label={accountLabel} aria-haspopup="dialog" onClick={onAccount}>
            {accountAvatar ? <TalkAvatar path={accountAvatar} fallback="나" /> : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" /><path d="M5 20v-2a7 7 0 0 1 14 0v2" />
            </svg>}
            <span>{accountLabel}</span>
          </button>
        </div>
      </header>
      {alertsOpen && (
        <AlertPanel
          mentions={unreadMentions}
          mentionsUnavailable={mentionsUnavailable}
          onTalkMention={mention => { closeAlerts(); onTalkMention(mention) }}
          tickers={tickers}
          active={active}
          history={history}
          nameOf={nameOf}
          onRemove={removeAlert}
          onOpenMarket={setMarket}
          onClose={closeAlerts}
        />
      )}
      <Toasts toasts={toasts} onDismiss={dismissToast} onOpen={setMarket} />
      <Tooltips />
      {!chartPreview && showFortune && <DailyFortune birth={birth} request={fortuneRequest} onPersonal={onPersonal} />}
      {drawingLimitOpen && <AnalysisDialog title="드로잉 저장 한도" className="notice-dialog" closeText="×"
        onClose={() => setDrawingLimitOpen(false)}>
        <p className="notice-copy">계정당 드로잉은 모든 종목을 합쳐 <strong>20개</strong>까지 저장할 수 있습니다. 새 드로잉을 추가하려면 기존 드로잉을 삭제해 주세요.</p>
        <button type="button" className="tb-btn notice-action" onClick={() => setDrawingLimitOpen(false)}>확인</button>
      </AnalysisDialog>}
      {compareOpen && <CompareChart key={market} market={market} markets={markets} onClose={() => setCompareOpen(false)} />}
      {assetRankingsOpen && <AssetRankings onClose={() => setAssetRankingsOpen(false)} />}
      {marketIndexesOpen && <MarketIndexes onClose={() => setMarketIndexesOpen(false)} />}

      <main className="main">
        <div className="toolbar">
          <div className="interval-strip" role="group" aria-label="시간봉">
          {narrow || classicDesktop ? <OptionPicker label="시간봉" className="mobile-interval-picker" value={interval} options={INTERVALS} onChange={setInterval}>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
              <circle cx="8" cy="8" r="5.7" /><path d="M8 4.6v3.8h2.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{INTERVALS.find(iv => iv.id === interval)?.label}</span>
          </OptionPicker> : INTERVALS.map((iv) => (
            <button
              key={iv.id}
              className={`tb-btn ${iv.id === interval ? 'on' : ''}`}
              aria-pressed={iv.id === interval}
              onClick={() => setInterval(iv.id)}
            >
              {iv.label}
            </button>
          ))}
          </div>
          <span className="sep" />
          <div className="chart-analysis-tools">
            {INDICATORS.map((d) => (
              <button
                key={d.id}
                className={`tb-btn ${indicators.includes(d.id) ? 'on' : ''}`}
                aria-pressed={indicators.includes(d.id)}
                onClick={() => toggleIndicator(d.id)}
              >
                {d.label}
              </button>
            ))}
            <button
              className={`tb-btn ${showSwings === 'on' ? 'on' : ''}`}
              aria-pressed={showSwings === 'on'}
              data-tooltip="가격 변동폭·RSI·거래량으로 선별한 고점·저점 후보 (이후 5봉 마감 시 표시)"
              onClick={() => setShowSwings(showSwings === 'on' ? 'off' : 'on')}
            >
              고점·저점
            </button>
            <button
              className={`tb-btn ${settingsOpen ? 'on' : ''}`}
              data-settings-toggle
              data-tooltip="지표 설정"
              aria-label="지표 설정"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((o) => !o)}
            >
              ⚙ 설정
            </button>
            {settingsOpen && (
              <IndicatorSettings params={indicatorParams} onApply={applyIndicatorParams} onClose={closeSettings} mobile={narrow} />
            )}
            <span className="layout-btns" role="group" aria-label="차트 배치">
              {LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  className={`tb-btn layout-btn ${layout === l.id ? 'on' : ''}`}
                  data-tooltip={l.label}
                  aria-label={l.label}
                  aria-pressed={layout === l.id}
                  onClick={() => setLayout(l.id)}
                >
                  <LayoutIcon id={l.id} />
                </button>
              ))}
            </span>
            {count > 1 && !narrow && (
              <button className={`tb-btn ${syncCharts === 'on' ? 'on' : ''}`} aria-pressed={syncCharts === 'on'} onClick={toggleChartSync}>
                차트 연동
              </button>
            )}
            {!narrow && <>
              {chartKindPicker('tb-btn')}
              <button className="tb-btn" type="button" disabled={markets.length < 2} onClick={() => setCompareOpen(true)}>종목 비교</button>
            </>}
          </div>
        </div>
        <div className={`chart-grid layout-${layout}`}>
          {cells.slice(0, count).map((c, i) => {
            if (narrow && i !== activeIndex) return null
            const tk = tickers[c.market]
            const tone = !tk || tk.change === 'EVEN' ? '' : tk.change === 'RISE' ? 'up' : 'down'
            return (
              <div
                key={i}
                className={`chart-cell ${i === activeIndex ? 'active' : ''}`}
                hidden={chartOnly && i !== activeIndex}
                onPointerDownCapture={() => i !== activeIndex && setActive(i)}
              >
                {count > 1 && (
                  <div className="cell-head" title="클릭하면 이 차트를 선택합니다">
                    <b>{nameOf(c.market)}</b>
                    <span>{pairLabel(c.market)}</span>
                    <span>· {INTERVALS.find((iv) => iv.id === c.interval)?.label}</span>
                    {tk && <span className={`cell-price ${tone}`}>{formatPrice(tk.trade_price, c.market)}</span>}
                  </div>
                )}
                <ChartErrorBoundary resetKey={c.market + '|' + c.interval}>
                <Chart
                  market={c.market}
                  interval={c.interval}
                  indicators={indicators}
                  preferences={preferences}
                  signedIn={signedIn}
                  onDrawingLimit={() => signedIn ? setDrawingLimitOpen(true) : onLocked({
                    title: '드로잉을 더 추가하려면 로그인',
                    description: '비로그인 드로잉은 종목당 3개까지 현재 화면에서만 쓸 수 있습니다. 저장하거나 더 그리려면 로그인해 주세요.',
                  })}
                  rsiShading={signedIn && rsiShading === 'on'}
                  rsiDivergence={rsiDivergence === 'on'}
                  onToggleRsiDivergence={() => setRsiDivergence(value => value === 'on' ? 'off' : 'on')}
                  onToggleRsiShading={() => {
                    if (signedIn) setRsiShading(value => value === 'on' ? 'off' : 'on')
                    else onLocked({ title: 'RSI 영역 음영', description: 'RSI 과매수·과매도 영역에 색을 표시하려면 로그인해 주세요.' })
                  }}
                  showSwings={showSwings === 'on'}
                  showVolumeSpikes={showVolumeSpikes === 'on'}
                  christmasBackground={christmasBackground}
                  onChristmasBackgroundChange={enabled => setChristmasBackground(enabled ? 'on' : 'off')}
                  snowfall={snowfall}
                  onSnowfallChange={setSnowfall}
                  showHalvings={showHalvings === 'on'}
                  onToggleHalvings={() => setShowHalvings(value => value === 'on' ? 'off' : 'on')}
                  onToggleVolumeSpikes={() => setShowVolumeSpikes(value => value === 'on' ? 'off' : 'on')}
                  showDrawings={showDrawings === 'on'}
                  onShowDrawings={(visible) => setShowDrawings(visible ? 'on' : 'off')}
                  showBuyZones={signedIn && buyZones === 'on'}
                  showSellZones={signedIn && sellZones === 'on'}
                  onToggleZones={toggleZones}
                  showMascot={showMascot === 'on'}
                  onToggleMascot={toggleMascot}
                  indicatorParams={indicatorParams}
                  alertPrices={alertPricesByMarket[c.market] ?? EMPTY}
                  onRemoveAlert={removeAlert}
                  onAlertAt={(price) => addAlertFor(c.market, price)}
                  canAlertAt={tk?.trade_price !== undefined}
                  fullscreen={chartOnly}
                  onToggleFullscreen={chartOnly ? exitChartOnly : () => enterChartOnly(i)}
                  marketOpen={isMarketOpen(c.market)}
                  active={i === activeIndex}
                  sync={syncCharts === 'on' && count > 1 && !singleChart ? chartSync : undefined}
                  kind={chartKind}
                  newspaper={theme === 'newspaper'}
                  mobileOptions={narrow && i === activeIndex && <div className="mobile-chart-options-primary">
                    {chartKindPicker('ctrl-btn')}
                    <button className="ctrl-btn" type="button" disabled={markets.length < 2} onClick={() => setCompareOpen(true)}>종목 비교</button>
                  </div>}
                />
                </ChartErrorBoundary>
              </div>
            )
          })}
        </div>
      </main>

      {canResizeWatchlist && <div className="watchlist-divider" role="separator" tabIndex={0}
        aria-label="종목 목록 너비 조절" aria-controls="chart-watchlist" aria-orientation="vertical"
        aria-valuemin={MIN_WATCHLIST_WIDTH} aria-valuemax={MAX_WATCHLIST_WIDTH} aria-valuenow={watchlistWidth}
        title="드래그하거나 좌우 방향키로 종목 목록 너비 조절"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          event.currentTarget.focus()
          event.currentTarget.setPointerCapture(event.pointerId)
          watchlistDrag.current = { x: event.clientX, width: watchlistWidth }
          setDraggedWatchlistWidth(watchlistWidth)
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          const { x, width } = watchlistDrag.current
          setDraggedWatchlistWidth(clampWatchlistWidth(width + x - event.clientX))
        }}
        onPointerUp={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          const { x, width } = watchlistDrag.current
          if (x !== event.clientX) setSavedWatchlistWidth(String(clampWatchlistWidth(width + x - event.clientX)))
        }}
        onLostPointerCapture={() => setDraggedWatchlistWidth(undefined)}
        onKeyDown={event => {
          const change = event.key === 'ArrowLeft' ? 16 : event.key === 'ArrowRight' ? -16 : 0
          if (!change) return
          event.preventDefault()
          setSavedWatchlistWidth(String(clampWatchlistWidth(watchlistWidth + change)))
        }} />}
      <Watchlist
        preferences={preferences}
        signedIn={signedIn}
        onFavoriteLocked={() => {
          closeMarkets()
          onLocked({ title: '관심종목 등록', description: '관심종목을 등록하고 목록을 저장하려면 로그인해 주세요.' })
        }}
        markets={markets}
        tickers={tickers}
        selected={market}
        onSelect={selectMarket}
        onCloseSheet={narrow && marketsOpen ? closeMarkets : undefined}
        onAddUs={addSearchedStock}
        onRemoveUs={(code) => {
          removeUsMarket(code)
          if (code === market) setMarket('US-AAPL')
        }}
      />
      <div className="mascot-toggle-popup" hidden={!mascotNotice} aria-hidden="true">
        <img className="mascot-arrival-image" src={mascotArrivalImage} width="447" height="447" alt="" hidden={mascotNotice !== 'on'} />
        <img src={mascotFarewellImage} width="567" height="338" alt="" hidden={mascotNotice !== 'off'} />
      </div>
      {snowfall === 'screen' && <Snowfall scope="screen" />}
    </div>
  )
}
